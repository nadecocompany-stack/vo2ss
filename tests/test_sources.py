import gzip
import stat
from datetime import date, timedelta

import make
import pytest
import requests
from garmin_personal_api import HttpError

from vo2ss import keys
from vo2ss.sources import garmin, mywhoosh
from vo2ss.sources.common import SourceProblem
from vo2ss.sources.local import import_path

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

        def fetch(first, last):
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

    def get(self, url, **options):
        self.urls.append(url)
        response = requests.Response()
        response.status_code = self.status
        if url.endswith("/file"):
            response._content = self.file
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


# --- keys


def test_keys_are_private(private_folder):
    with pytest.raises(keys.KeyMissing):
        keys.load_key("garmin")
    path = keys.save_key("garmin", " made-up-key-123 \n")
    keys.save_key("garmin", "another-key-456")
    assert keys.load_key("garmin") == "another-key-456"
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    assert stat.S_IMODE(private_folder.stat().st_mode) == 0o700
