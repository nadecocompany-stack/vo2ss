import gzip
import json
import stat
from datetime import date, timedelta
from pathlib import Path

import make
import pytest
import requests
from garmin_personal_api import HttpError

from vo2ss import keys
from vo2ss.recovery import load_health
from vo2ss.sources import garmin, mywhoosh
from vo2ss.sources.common import Result, SourceProblem
from vo2ss.sources.local import import_path
from vo2ss.sources.server import ServerClient

SINCE, TODAY = date(2026, 9, 20), date(2026, 11, 10)


# --- files on this computer


def test_strava_archive(store, tmp_path):
    archive = tmp_path / "export.zip"
    archive.write_bytes(
        make.zipped(
            {
                "activities.csv": b"Activity ID,Activity Type,Filename\n"
                b"11,Ride,activities/11.fit.gz\n12,Run,activities/12.gpx\n",
                "activities/11.fit.gz": gzip.compress(make.fit()),
                "activities/12.gpx": make.gpx(start=make.START + timedelta(days=1), kind="9"),
                "activities/13.fit": b"broken",
                "profile.csv": b"x",
            }
        )
    )
    first = import_path(store, archive)
    assert (first.added, len(first.skipped)) == (2, 1)
    rows = store.activities()
    assert [(r["source"], r["source_id"], r["sport"]) for r in rows] == [
        ("strava", "11", "ride"),
        ("strava", "12", "run"),
    ]
    again = import_path(store, archive)
    assert (again.added, again.known) == (0, 2)


def test_folder_and_missing_path(store, tmp_path):
    (tmp_path / "in").mkdir()
    (tmp_path / "in" / "a.fit").write_bytes(make.fit())
    (tmp_path / "in" / "notes.txt").write_text("x")
    assert import_path(store, tmp_path / "in").added == 1
    with pytest.raises(SourceProblem):
        import_path(store, tmp_path / "nothing")


# --- Garmin


def http_error(status):
    return HttpError(status_code=status, method="GET", url="x", response_text="private details")


class FakeGarmin:
    """Answers like Garmin's client. "files" is activity number to ZIP or to an error."""

    def __init__(self, files, broken_health=None):
        self.files, self.broken_health = files, broken_health or {}
        self.downloads, self.health = [], []

    def search_activities(self, *, start, limit, start_date, end_date):
        return [{"activityId": n} for n in self.files][start : start + limit]

    def download_activity(self, activity_id):
        self.downloads.append(activity_id)
        answer = self.files[int(activity_id)]
        if isinstance(answer, Exception):
            raise answer
        return answer

    def __getattr__(self, name):
        if not name.startswith("get_"):
            raise AttributeError(name)

        def fetch(first, last=None):
            if name in self.broken_health:
                raise http_error(self.broken_health[name])
            self.health.append((name, first, last))
            return [{"from": first.isoformat()}]

        return fetch


def sync(store, client, today=TODAY):
    return garmin.sync(store, client, since=SINCE, today=today, pause_s=0)


def test_garmin_fetches_each_activity_once(store):
    client = FakeGarmin({1: make.zipped({"1_ACTIVITY.fit": make.fit()}), 2: http_error(404)})
    first = sync(store, client)
    assert (first.added, len(first.skipped), first.notes) == (1, 1, [])
    second = sync(store, client)
    assert (second.added, second.known) == (0, 2)
    assert client.downloads == ["1", "2"]


def test_garmin_reads_every_page(store):
    count = garmin.PAGE * 2 + 3
    client = FakeGarmin({n: http_error(404) for n in range(1, count + 1)})
    sync(store, client)
    assert len(client.downloads) == count


def test_garmin_limit_keeps_what_was_saved_and_continues_later(store):
    day = timedelta(days=1)
    good = [make.zipped({"a.fit": make.fit(start=make.START + n * day)}) for n in range(2)]
    client = FakeGarmin({1: good[0], 2: http_error(429)})
    stopped = sync(store, client)
    assert stopped.added == 1
    assert "slow down" in stopped.notes[0] and "private" not in stopped.notes[0]
    client.files[2] = good[1]
    assert sync(store, client).added == 1
    assert client.downloads == ["1", "2", "2"]


@pytest.mark.parametrize("damaged", [b"not a zip", make.zipped({"a.fit": b"broken"})])
def test_garmin_damaged_download_is_tried_again(store, damaged):
    client = FakeGarmin({1: damaged})
    assert len(sync(store, client).skipped) == 1
    client.files[1] = make.zipped({"a.fit": make.fit()})
    assert sync(store, client).added == 1


def test_health_month_fetched_halfway_is_completed_later(store):
    client = FakeGarmin({})
    sync(store, client, today=date(2026, 11, 10))
    client.health.clear()
    sync(store, client, today=date(2027, 1, 20))
    sleep = [(a, b) for name, a, b in client.health if name == "get_daily_sleep_summaries"]
    assert sleep == [
        (date(2026, 11, 1), date(2026, 11, 30)),
        (date(2026, 12, 1), date(2026, 12, 31)),
        (date(2027, 1, 1), date(2027, 1, 20)),
    ]


def test_missing_health_data_does_not_stop_the_rest(store):
    client = FakeGarmin({}, {"get_daily_hrv_summaries": 404})
    result = sync(store, client)
    assert result.notes == ["Garmin has no hrv (404)"]
    assert store.health_months("weight") and not store.health_months("hrv")


# --- MyWhoosh


class FakeIntervals:
    def __init__(self, rides, file=b"", status=200):
        self.rides, self.file, self.status, self.urls = rides, file, status, []
        self.wellness, self.no_file = [], None

    def get(self, url, **options):
        self.urls.append(url)
        response = requests.Response()
        response.status_code = self.status
        if self.no_file and f"/{self.no_file}/" in url:
            response.status_code = 422
        elif url.endswith("/file"):
            response._content = self.file
        elif url.endswith("/wellness"):
            response._content = json.dumps(self.wellness).encode()
        else:
            response._content = str(self.rides).replace("'", '"').encode()
        return response


def test_mywhoosh_takes_only_its_own_rides(store):
    rides = [{"id": "i1", "device_name": "MyWhoosh"}, {"id": "i2", "source": "GARMIN_CONNECT"}]
    session = FakeIntervals(rides, gzip.compress(make.fit()))
    assert mywhoosh.sync(store, session, since=SINCE, today=TODAY, pause_s=0).added == 1
    assert mywhoosh.sync(store, session, since=SINCE, today=TODAY, pause_s=0).known == 1
    assert sum(url.endswith("/i1/file") for url in session.urls) == 1
    assert not any("i2" in url for url in session.urls)


def test_mywhoosh_refused_key(store):
    with pytest.raises(SourceProblem, match="refused"):
        mywhoosh.sync(store, FakeIntervals([], status=401), since=SINCE, today=TODAY)


def test_intervals_takes_everything_if_asked(store):
    rides = [
        {"id": "i1", "device_name": "MyWhoosh"},
        {"id": "i2", "source": "GARMIN_CONNECT", "file_type": "fit"},
        {"id": "i3", "source": "STRAVA"},
    ]
    session = FakeIntervals(rides, gzip.compress(make.fit()))
    session.wellness = [
        {"id": "2026-11-02", "hrv": 61, "restingHR": 48, "sleepSecs": 27000, "sleepScore": 82}
        | {"mood": 4, "comments": "private"}
    ]
    result = Result()
    list(mywhoosh.steps(store, session, result, since=SINCE, today=TODAY, everything=True))
    assert result.added == 2 and "Strava keeps those closed" in result.notes[0]
    health = load_health(store)
    assert health["sleep_h"] == {date(2026, 11, 2): 7.5}
    assert [health[n][date(2026, 11, 2)] for n in ("hrv", "sleep_score")] == [61, 82]
    assert "private" not in str(store.health("wellness"))
    asked = len(session.urls)
    list(mywhoosh.steps(store, session, result, since=SINCE, today=TODAY, everything=True))
    assert not any(url.endswith("/file") for url in session.urls[asked:])


def test_intervals_without_a_file_goes_on(store):
    session = FakeIntervals([{"id": "i1"}, {"id": "i2"}], gzip.compress(make.fit()))
    session.no_file = "i1"
    result = Result()
    list(mywhoosh.steps(store, session, result, since=SINCE, today=TODAY, everything=True))
    assert (result.added, len(result.skipped)) == (1, 1)


# --- Garmin through the person's own server


class FakeServer:
    def __init__(self, status=200, body=None):
        self.status, self.body, self.asked = status, body, []

    def get(self, url, *, params, headers, timeout):
        self.asked.append((url, params, headers))
        response = requests.Response()
        response.status_code = self.status
        response._content = json.dumps(self.body if self.body is not None else []).encode()
        return response


PASSWORD = "made-up-password-for-tests"


def test_sync_through_the_server_asks_what_the_server_knows(store):
    session = FakeServer()
    client = ServerClient(session, "my-server.example/some/path", PASSWORD)
    result = Result()
    list(garmin.steps(store, client, result, since=SINCE, today=TODAY))
    kinds = {url.removeprefix("https://my-server.example/garmin/") for url, *_ in session.asked}
    health = {"sleep", "hrv", "body_battery", "summary", "vo2max", "weight", "heart_rate"}
    assert kinds == {"activities"} | health and result.notes == []
    code = (Path(__file__).parents[1] / "server/src/index.js").read_text()
    assert all(f"{kind}:" in code or f'"{kind}"' in code for kind in kinds)
    assert max(p["end"] for url, p, _ in session.asked if url.endswith("/sleep")) == str(TODAY)
    for _, params, headers in session.asked:
        assert headers == {"Authorization": f"Bearer {PASSWORD}"} and PASSWORD not in str(params)
        if "end" in params and "limit" not in params:
            days = date.fromisoformat(params["end"]) - date.fromisoformat(params["start"])
            assert days.days < 31  # the most the server allows


@pytest.mark.parametrize(
    ("status", "kind", "words"),
    [(401, "password", "not right"), (429, "slow", "slow down"), (502, "garmin", "not right")],
)
def test_server_problems_in_words(store, status, kind, words):
    session = FakeServer(status, {"error": kind, "message": "It is not right"})
    result = Result()
    client = ServerClient(session, "https://x.example", PASSWORD)
    list(garmin.steps(store, client, result, since=SINCE, today=TODAY))
    assert len(result.notes) == 1 and words in result.notes[0]


def test_a_watch_without_some_health_data_still_gives_the_rest(store):
    session = FakeServer()
    client = ServerClient(session, "https://x.example", PASSWORD)
    real = client._get

    def get(path, params=None):
        session.status, session.body = 200, None
        if path == "/garmin/hrv":
            session.status, session.body = 502, {"error": "refused", "message": "x"}
        return real(path, params)

    client._get = get
    result = Result()
    list(garmin.steps(store, client, result, since=SINCE, today=TODAY))
    assert result.notes == ["Garmin has no hrv (403)"] and store.health_months("weight")


@pytest.mark.parametrize("address", ["", "http://x.example", "https://a@x.example", "ftp://x"])
def test_only_a_safe_server_address(address):
    with pytest.raises(SourceProblem):
        ServerClient(FakeServer(), address, PASSWORD)


def test_average_heart_rate_per_day_is_asked_once(store):
    asked = []

    class Client(FakeGarmin):
        def get_daily_heart_rate(self, day):
            asked.append(day)
            beats = [[n, 60 if n % 2 else 70] for n in range(400)] + [[401, None]]
            return {"heartRateValues": beats[: 100 if day == date(2026, 11, 1) else None]}

    sync(store, Client({}))
    assert len(asked) == (TODAY - SINCE).days and TODAY not in asked
    average = load_health(store)["average_hr"]
    assert average[date(2026, 11, 2)] == 65
    assert date(2026, 11, 1) not in average  # the watch was off for most of that day
    asked.clear()
    sync(store, Client({}))
    assert asked == [TODAY - timedelta(days=2), TODAY - timedelta(days=1)]


# --- keys


def test_keys_are_private(private_folder):
    with pytest.raises(keys.KeyMissing):
        keys.load_key("garmin")
    path = keys.save_key("garmin", " made-up-key-123 \n")
    keys.save_key("garmin", "another-key-456")
    assert keys.load_key("garmin") == "another-key-456"
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    assert stat.S_IMODE(private_folder.stat().st_mode) == 0o700
