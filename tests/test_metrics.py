"""Every metric against an answer that can be worked out by hand."""

import json
from datetime import UTC, date, datetime, timedelta

import pytest

from vo2ss import physiology as phys
from vo2ss.cli import main
from vo2ss.duplicates import refresh_duplicates
from vo2ss.metrics import Metrics, pace
from vo2ss.model import Activity
from vo2ss.recovery import compare, latest, load_health, unread_health
from vo2ss.report import as_text, build
from vo2ss.store import Store
from vo2ss.summary import LONGEST_ACTIVITY_S, summarize

TODAY = date(2026, 11, 29)  # a Sunday
HOUR = 3600


def add(store, days_ago=0, *, sport="ride", seconds=HOUR, **streams):
    """An activity at noon. A stream is one steady value, or a list with a value per second."""
    start = datetime.combine(TODAY - timedelta(days=days_ago), datetime.min.time(), UTC)
    lists = {
        name: value if isinstance(value, list) else [value] * (seconds + 1)
        for name, value in streams.items()
    }
    distance = lists.get("distance")
    store.add(
        Activity(
            source="file",
            source_id=f"{sport}-{days_ago}-{len(store.activities())}",
            sport=sport,
            start=start + timedelta(hours=12),
            duration_s=seconds,
            distance_m=distance[-1] if distance else None,
            streams={"t": list(range(seconds + 1)), **lists},
        )
    )


def steady(speed, seconds=HOUR):
    return [speed * t for t in range(seconds + 1)]


def only_load(store):
    m = Metrics(store, TODAY)
    [workout] = m.workouts
    load, basis = m.load(workout)
    return round(load, 1), basis


# --- load


def test_an_hour_at_threshold_is_100_by_power(store):
    store.set_profile(ftp_w=250, on=TODAY)
    add(store, power=250)
    assert only_load(store) == (100, "power")


def test_easy_riding_counts_with_the_square(store):
    store.set_profile(ftp_w=250, on=TODAY)
    add(store, power=125, seconds=2 * HOUR)
    assert only_load(store) == (50, "power")


def test_an_hour_at_threshold_is_100_by_pace(store):
    store.set_profile(threshold_pace=250, on=TODAY)
    add(store, sport="run", distance=steady(4.0))
    assert only_load(store) == (pytest.approx(100, abs=0.2), "pace")


@pytest.mark.parametrize("sex", [None, "female", "male"])
def test_an_hour_at_threshold_is_100_by_heart_rate(store, sex):
    store.set_profile(max_hr=190, threshold_hr=170, resting_hr=50, on=TODAY)
    if sex:
        store.set_profile(sex=sex, on=TODAY)
    add(store, sport="swim", hr=170)
    assert only_load(store) == (100, "heart rate")


def test_heart_rate_load_uses_the_reserve_and_the_sex(store):
    # Halfway between rest and maximum, with the threshold at the maximum.
    store.set_profile(max_hr=190, threshold_hr=190, resting_hr=50, sex="male", on=TODAY)
    add(store, hr=120)
    assert only_load(store) == (19.1, "heart rate")  # 100 * 0.5 * e^(-0.96)
    store.set_profile(sex="female", on=TODAY)
    assert only_load(store) == (21.7, "heart rate")  # 100 * 0.5 * e^(-0.835)


def test_a_copy_counts_once_and_is_not_summarized(store):
    store.set_profile(ftp_w=200, on=TODAY)
    add(store, power=200)
    add(store, hr=150)
    assert refresh_duplicates(store) == 1
    assert only_load(store) == (100, "power")
    assert len(store.summaries()) == 1


def test_a_wrong_clock_is_left_out():
    streams = {"t": [0, 1, 2, LONGEST_ACTIVITY_S + 1], "hr": [100] * 4}
    assert summarize("ride", streams) == {}


def test_without_sensors_only_time_counts(store):
    add(store, sport="strength", hr=100)
    assert only_load(store) == (phys.LOAD_PER_HOUR["strength"], "time")


def test_a_pause_adds_no_load(store):
    store.set_profile(ftp_w=250, on=TODAY)
    half = list(range(1800))
    times = [*half, *(t + 1800 + HOUR for t in range(1801))]
    streams = {"t": times, "power": [250] * len(times)}
    summary = summarize("ride", streams)
    assert summary["seconds"] == pytest.approx(HOUR, abs=1)
    assert summary["power"] == pytest.approx(250)
    # But the clock runs on for a best effort: half an hour of riding in 90 minutes.
    assert "3600" in summary["best_power"]
    assert summary["best_power"]["3600"]["value"] == pytest.approx(125, abs=1)


# --- thresholds


def test_ftp_is_95_percent_of_a_hard_20_minutes(store):
    store.set_profile(max_hr=190, on=TODAY)
    watts = [150] * 1200 + [300] * 1200 + [150] * 1201
    beats = [130] * 1200 + [175] * 1200 + [140] * 1201
    add(store, power=watts, hr=beats)
    ftp = Metrics(store, TODAY).ftp(TODAY)
    assert (round(ftp.value), ftp.hard, ftp.usable) == (285, True, True)


def test_an_easy_ride_is_not_an_ftp_test(store):
    store.set_profile(max_hr=190, resting_hr=50, threshold_hr=170, on=TODAY)
    add(store, power=150, hr=120)
    ftp = Metrics(store, TODAY).ftp(TODAY)
    assert (ftp.hard, ftp.usable) == (False, False)
    # Power would call this easy hour a full 100.
    load, basis = only_load(store)
    assert basis == "heart rate" and load < 50


def test_critical_speed_finds_the_line_it_was_made_from(store):
    speed, reserve = 4.0, 200
    times = {d: (d - reserve) / speed for d in (400, 800, 5000)}
    assert phys.critical_speed(times) == pytest.approx(speed)
    assert phys.critical_speed({400: 80, 800: 170}) is None


def test_an_old_ride_keeps_the_ftp_of_its_time(store):
    store.set_profile(ftp_w=200, on=TODAY - timedelta(days=60))
    store.set_profile(ftp_w=250, on=TODAY - timedelta(days=5))
    for days_ago in (90, 30, 1):
        add(store, days_ago, power=200)
    m = Metrics(store, TODAY)
    assert [round(m.load(w)[0]) for w in m.workouts] == [100, 100, 64]


def test_efforts_older_than_90_days_do_not_count(store):
    add(store, 200, power=300)
    add(store, 1, power=200)
    m = Metrics(store, TODAY)
    assert m.estimate_ftp(TODAY).value == pytest.approx(200)  # the best hour, not 95%
    bests = m.bests()["power_w"][1200]
    assert (bests["recent"]["value"], bests["ever"]["value"]) == (200, 300)


def test_news_only_after_a_hard_effort(store):
    store.set_profile(ftp_w=200, max_hr=190, on=TODAY)
    add(store, 3, power=230, hr=120)
    assert Metrics(store, TODAY).news() == []
    add(store, 2, power=240, hr=175)
    [line] = Metrics(store, TODAY).news()
    assert "240 W" in line and "200 W" in line


def test_vo2max_from_5_minutes(store):
    store.set_profile(weight_kg=70, on=TODAY)
    add(store, power=350, seconds=400)
    [estimate] = Metrics(store, TODAY).vo2max(TODAY)
    assert estimate.value == pytest.approx(16.6 + 8.87 * 5)


# --- best efforts and hills


def test_best_power_and_a_sensor_error():
    watts = [100] * 600 + [400] * 60 + [100] * 541
    watts[50] = 9000
    best = summarize("ride", {"t": list(range(1201)), "power": watts})["best_power"]
    assert best["60"]["value"] == 400
    assert best["5"]["value"] == 400


def test_best_run_inside_a_longer_run():
    distance = [0.0]
    for second in range(2400):
        distance.append(distance[-1] + (5.0 if 600 <= second < 800 else 2.5))
    best = summarize("run", {"t": list(range(2401)), "distance": distance})["best_run"]
    assert best["1000"]["value"] == 200
    assert best["5000"]["value"] == 1800  # 1000 m in 200 s and 4000 m in 1600 s


def test_a_gps_jump_is_not_a_record():
    distance = [2.5 * t + (3000 if t > 900 else 0) for t in range(1801)]
    best = summarize("run", {"t": list(range(1801)), "distance": distance})["best_run"]
    assert best["1000"]["value"] == pytest.approx(400, abs=2)
    assert "5000" not in best


def test_uphill_running_counts_as_faster():
    seconds, grade = 1801, 0.10
    streams = {
        "t": list(range(seconds)),
        "distance": [2.5 * t for t in range(seconds)],
        "altitude": [2.5 * t * grade for t in range(seconds)],
    }
    speed = summarize("run", streams)["speed"]
    assert speed == pytest.approx(2.5 * phys.hill_factor(grade), rel=0.01)
    assert phys.hill_factor(0) == 1
    # Measured by Minetti: 18.93 at +45% and 1.73 at -20%, against 3.40 on the flat.
    assert phys.hill_factor(0.45) * 3.6 == pytest.approx(18.93, abs=1.74)
    assert phys.hill_factor(-0.20) * 3.6 == pytest.approx(1.73, abs=0.36)


@pytest.mark.parametrize(
    "streams",
    [
        {},
        {"t": [0]},
        {"t": [0, 1, 2], "power": [0, 0, 0]},
        {"t": [0, 1, 2], "distance": [0, 0, 0]},
        {"t": [0, 1, 2], "hr": [None, 0, None]},
    ],
)
@pytest.mark.parametrize("sport", ["run", "ride", "other"])
def test_empty_or_strange_streams_do_not_crash(sport, streams):
    summary = summarize(sport, streams)
    assert "power" not in summary and "speed" not in summary and "hr_peak" not in summary


# --- fitness, weeks, intensity, progress


def test_fitness_follows_the_daily_load(store):
    store.set_profile(ftp_w=200, on=TODAY)
    for days_ago in range(42):
        add(store, days_ago, power=200)
    days = Metrics(store, TODAY).fitness()
    assert len(days) == 42
    assert days[-1]["fitness"] == pytest.approx(100 * (1 - (41 / 42) ** 42))
    assert days[-1]["fatigue"] == pytest.approx(100 * (1 - (6 / 7) ** 42))
    assert days[-1]["form"] == pytest.approx(days[-2]["fitness"] - days[-2]["fatigue"])


def test_rest_days_lower_fatigue_first(store):
    store.set_profile(ftp_w=200, on=TODAY)
    for days_ago in range(10, 60):
        add(store, days_ago, power=200)
    days = Metrics(store, TODAY).fitness()
    assert days[-1]["day"] == TODAY and days[-1]["load"] == 0
    assert days[-1]["form"] > 0 > days[-11]["form"]


def test_weeks_start_on_monday_and_keep_empty_weeks(store):
    add(store, 0, sport="run", distance=steady(3.0))
    add(store, 6, power=200)  # Monday of the same week
    add(store, 14, power=200)
    weeks = Metrics(store, TODAY).weeks(3)
    assert [w["week"] for w in weeks] == [date(2026, 11, d) for d in (9, 16, 23)]
    assert [sorted(w["sports"]) for w in weeks] == [["ride"], [], ["ride", "run"]]
    assert weeks[2]["sports"]["run"]["km"] == pytest.approx(10.8)


def test_intensity_shares(store):
    store.set_profile(ftp_w=200, on=TODAY)
    add(store, 1, power=100, seconds=5400)
    add(store, 2, power=180, seconds=1200)
    add(store, 3, power=240, seconds=600)
    add(store, 4, seconds=1800)  # no sensors
    add(store, 28, power=240)  # too long ago
    mix = Metrics(store, TODAY).intensity()
    assert mix["shares"] == pytest.approx({"easy": 0.75, "moderate": 1 / 6, "hard": 1 / 12})
    assert mix["unknown_hours"] == pytest.approx(0.5)


def test_more_power_at_the_same_heart_rate(store):
    store.set_profile(threshold_hr=170, on=TODAY)
    add(store, 40, power=180, hr=140)
    add(store, 5, power=200, hr=140)
    add(store, 4, power=300, hr=168)  # too hard to compare
    same = Metrics(store, TODAY).same_heart_rate()
    assert same["power_w"] == pytest.approx({"2026-10": 180, "2026-11": 200})


# --- recovery


def garmin_health(store, days=80, hrv=lambda n: 60 + n % 5):
    """Answers in the form of Garmin's Personal API, in one block."""
    dates = [(TODAY - timedelta(days=n)).isoformat() for n in range(days)]
    answers = {
        "hrv": {
            "hrvSummaries": [
                {"calendarDate": d, "lastNightAvg": hrv(n)} for n, d in enumerate(dates)
            ]
        },
        "summary": {
            "data": [
                {"calendarDate": d, "heartRate": {"restingValue": 50 + n % 3}}
                for n, d in enumerate(dates)
            ]
        },
        "sleep": [{"calendarDate": d, "sleepTimeSeconds": 27000} for d in dates],
        "weight": {
            "dailyWeightSummaries": [{"summaryDate": dates[-1], "latestWeight": {"weight": 71500}}]
        },
        "vo2max": [{"generic": {"calendarDate": dates[2], "vo2MaxPreciseValue": 52.3}}],
    }
    for kind, answer in answers.items():
        store.save_health(kind, "2026-11", answer, TODAY)


def test_health_is_read_in_the_right_units(store):
    garmin_health(store)
    health = load_health(store)
    assert health["sleep_h"][TODAY] == 7.5
    assert health["resting_hr"][TODAY] == 50
    assert health["weight_kg"] == {TODAY - timedelta(days=79): 71.5}
    assert health["vo2max_garmin"] == {TODAY - timedelta(days=2): 52.3}
    assert Metrics(store, TODAY).weight(TODAY) == 71.5


def test_days_without_a_measurement_are_skipped(store):
    store.save_health("hrv", "2026-11", {"hrvSummaries": [{"calendarDate": None}, None]}, TODAY)
    store.save_health("sleep", "2026-11", None, TODAY)
    store.save_health("summary", "2026-11", {"data": [{"heartRate": None}]}, TODAY)
    store.save_health("weight", "2026-11", {"other": 1}, TODAY)
    health = load_health(store)
    assert not any(health.values())
    assert unread_health(store, health) == ["hrv", "summary", "weight"]


@pytest.mark.parametrize(("last_week", "status"), [(45, "low"), (62, "normal"), (80, "high")])
def test_hrv_against_your_own_normal(store, last_week, status):
    garmin_health(store, hrv=lambda n: last_week if n < 7 else 60 + n % 5)
    result = compare(load_health(store)["hrv"], TODAY, log=True)
    assert result["status"] == status
    assert result["average"] == pytest.approx(last_week)
    assert 60 < result["normal_from"] < 62 < result["normal_to"] < 64


@pytest.mark.parametrize("days", [3, 20, 27])
def test_no_verdict_without_enough_nights(store, days):
    garmin_health(store, days=days)
    assert compare(load_health(store)["hrv"], TODAY, log=True)["status"] == "too little data"


# --- the report


def test_report_as_text_and_json(private_folder, capsys):
    assert main(["metrics"]) == 0
    assert "No activities yet" in capsys.readouterr().out
    main(["profile", "--threshold-pace", "4:10", "--weight-kg", "70", "--ftp-w", "250"])
    with Store() as store:
        add(store, 1, power=250, hr=160)
        add(store, 2, sport="run", distance=steady(3.5, 1800), seconds=1800)
        garmin_health(store)
        text = as_text(build(Metrics(store, TODAY)))
    for part in ("4:10 per km", "250 W (3.5 W/kg)", "Still building up", "HRV", "Run  1 km"):
        assert part in text
    capsys.readouterr()
    assert main(["metrics", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["thresholds"]["ftp_w"]["value"] == 250


def test_summaries_are_saved_and_renewed(store, monkeypatch):
    add(store, power=200)
    first = store.summaries()
    monkeypatch.setattr("vo2ss.store.summarize", lambda *_: {"new": True})
    assert store.summaries() == first
    monkeypatch.setattr("vo2ss.store.SUMMARY_VERSION", 999)
    assert list(store.summaries().values()) == [{"new": True}]


def test_pace_text():
    assert pace(1000 / 299.6) == "5:00"


@pytest.mark.parametrize("text", ["4:75", "445", "1:00", "a:b", "-4:10"])
def test_impossible_pace_is_refused(text):
    with pytest.raises(SystemExit):
        main(["profile", f"--threshold-pace={text}"])


def test_latest_value_next_to_what_is_usual():
    today = date(2026, 12, 1)
    series = {today - timedelta(days=n): 50 + n % 3 for n in range(1, 40)}
    assert latest(series, today)["value"] == 51  # last night has no value yet
    assert latest(series, today)["usual_from"] < 51 < latest(series, today)["usual_to"]
    assert latest(series, today + timedelta(days=5)) is None  # too old to show as now
    assert "usual_from" not in latest({today: 50}, today)
