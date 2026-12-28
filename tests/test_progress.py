"""Period against period, trends, records, and what a watch counts in a day."""

import json
from datetime import UTC, date, datetime, timedelta

import pytest
from test_metrics import TODAY

from vo2ss.export import as_markdown
from vo2ss.metrics import Metrics
from vo2ss.model import Activity
from vo2ss.progress import compare, records, rides, trends
from vo2ss.recovery import load_health
from vo2ss.report import as_text, build
from vo2ss.sources.mywhoosh import _only_used
from vo2ss.summary import summarize
from vo2ss.webapp import WebApp


def ago(n):
    return TODAY - timedelta(days=n)


def run(store, days_ago, *, km=10, minutes=50, hr=None, ascent_m=0):
    times = list(range(0, minutes * 60 + 1, 10))
    store.add(
        Activity(
            source="file",
            source_id=str(len(store.activities())),
            sport="run",
            start=datetime.combine(ago(days_ago), datetime.min.time(), UTC) + timedelta(hours=12),
            duration_s=minutes * 60,
            distance_m=km * 1000,
            ascent_m=ascent_m,
            streams={"t": times} | ({"hr": [hr] * len(times)} if hr else {}),
        )
    )


def a_day(day, **parts):
    return {"calendarDate": str(day)} | parts


def steps_on(store, values, goal=8000):
    """values: steps for today, yesterday, and so on."""
    days = [
        a_day(ago(n), movement={"steps": {"value": v, "goal": goal}}) for n, v in enumerate(values)
    ]
    store.save_health("summary", "2026-11", {"data": days}, TODAY)


def test_what_a_watch_counts_in_a_day(store):
    day = a_day(
        TODAY,
        movement={"steps": {"value": 9000, "goal": 8000}, "floorsAscended": {"value": 12}},
        calories={"burnedActive": 640},
        intensityMinutes={"moderate": 10, "vigorous": 25},
        stress={"avgLevel": 31},
        bodyBattery={"maxValue": 88, "minValue": 20},
    )
    store.save_health("summary", "2026-11", {"data": [day]}, TODAY)
    health = load_health(store)
    want = {"steps": 9000, "steps_goal": 8000, "floors": 12, "active_kcal": 640}
    want |= {"intensity_min": 60, "stress": 31, "body_battery": 88}
    assert {name: health[name].get(TODAY) for name in want} == want


def test_a_day_without_the_watch_is_no_day_without_steps(store):
    zeros = {"intensityMinutes": {"moderate": 0, "vigorous": 0}, "calories": {"burnedActive": 0}}
    days = [
        a_day(ago(n), movement={"steps": {"value": v}, "floorsAscended": {"value": 0}}) | zeros
        for n, v in enumerate((35, None))
    ]
    store.save_health("summary", "2026-11", {"data": days}, TODAY)
    assert not any(load_health(store).values())
    # Worn, but not everything was measured.
    part = {"stress": {"avgLevel": -1}, "intensityMinutes": {"moderate": None, "vigorous": 1}}
    day = a_day(TODAY, movement={"steps": {"value": 900}, "floorsAscended": None}) | part
    store.save_health("summary", "2026-11", {"data": [day]}, TODAY)
    assert {name for name, series in load_health(store).items() if series} == {"steps"}


@pytest.mark.parametrize(
    ("clock", "hours"),
    [
        (datetime(2026, 11, 29, 23, 30, tzinfo=UTC), -0.5),
        (datetime(2026, 11, 30, 1, tzinfo=UTC), 1),
    ],
)
def test_sleep_stages_and_bedtime(store, clock, hours):
    night = {"calendarDate": "2026-11-30", "sleepTimeSeconds": 27000, "deepSleepSeconds": 5400}
    night |= {"remSleepSeconds": 0, "averageRespirationValue": 14}
    night["sleepStartTimestampLocal"] = int(clock.timestamp() * 1000)
    store.save_health("sleep", "2026-11", [night], TODAY)
    health = load_health(store)
    day = date(2026, 11, 30)
    assert health["bedtime"][day] == hours and health["deep_h"][day] == 1.5
    assert health["breathing"][day] == 14 and not health["rem_h"]


def test_strange_bedtimes_do_not_crash(store):
    nights = [{"calendarDate": "2026-11-30", "sleepStartTimestampLocal": x} for x in ("x", 1e30, 5)]
    store.save_health("sleep", "2026-11", [*nights, {"sleepStartTimestampLocal": 5}], TODAY)
    assert load_health(store)["bedtime"] == {}


def test_average_pace_counts_every_kilometre(store):
    run(store, 3, km=10, minutes=50)  # 5:00 per km
    run(store, 5, km=5, minutes=30)  # 6:00 per km
    total = compare(Metrics(store, TODAY), 28)["now"]["training"]
    assert 1000 / total["sports"]["run"]["speed"] == pytest.approx(80 * 60 / 15)  # not 5:30
    assert (total["count"], total["days"]) == (2, 2)
    assert total["sports"]["run"]["longest_km"] == 10


def test_a_period_next_to_the_one_before(store):
    run(store, 27, km=8)
    run(store, 28, km=5)
    run(store, 55, km=6)
    run(store, 56, km=30)  # before both periods
    period = compare(Metrics(store, TODAY), 28)
    assert period["now"]["training"]["km"] == 8
    assert period["before"]["training"]["km"] == 11
    assert (period["from"], period["before_from"]) == (ago(27), ago(55))


def test_no_comparison_with_a_period_that_is_only_partly_known(store):
    run(store, 3)
    run(store, 47)
    assert compare(Metrics(store, TODAY), 28)["before"]["training"] is None
    run(store, 48)
    assert compare(Metrics(store, TODAY), 28)["before"]["training"]["count"] == 2


def test_steps_of_today_do_not_lower_the_average(store):
    steps_on(store, [500] + [10000, 7000] * 14 + [4000] * 28)
    period = compare(Metrics(store, TODAY), 28)
    assert period["now"]["body"]["steps"] == pytest.approx((14 * 10000 + 13 * 7000) / 27)
    assert period["before"]["body"]["steps"] == pytest.approx((7000 + 27 * 4000) / 28)
    assert period["steps_goal"] == {"of": 27, "reached": 14}


def test_steps_on_today_come_with_the_goal(store, tmp_path):
    app = WebApp(tmp_path / "web.db", today=TODAY)
    steps_on(app.store, [2100] + [9000] * 30, goal=7500)
    steps = json.loads(app.call("today"))["body"]["steps"]
    assert (steps["value"], steps["goal"], steps["day"]) == (2100, 7500, str(TODAY))
    assert round(steps["usual_from"]) == 9000
    app.store.db.close()


def test_steps_from_intervals(store):
    day = {"id": str(ago(1)), "steps": 8100, "respiration": 13.5, "vo2max": 50, "comments": "x"}
    store.save_health("wellness", "2026-11", [_only_used(day)], TODAY)
    health = load_health(store)
    assert {name: list(health[name].values()) for name in health if health[name]} == {
        "steps": [8100],
        "breathing": [13.5],
        "vo2max_garmin": [50],
    }


def test_a_few_days_are_no_average_but_one_weight_is(store):
    steps_on(store, [500] + [9000] * 9)
    scale = {"summaryDate": str(ago(20)), "latestWeight": {"weight": 70000}}
    store.save_health("weight", "2026-11", {"dailyWeightSummaries": [scale]}, TODAY)
    assert compare(Metrics(store, TODAY), 28)["now"]["body"] == {"weight_kg": 70}
    steps_on(store, [500] + [9000] * 10)
    assert compare(Metrics(store, TODAY), 28)["now"]["body"]["steps"] == 9000


def test_trend_is_the_average_of_four_weeks(store):
    for days_ago, minutes in ((60, 70), (32, 60), (5, 50), (4, 40), (0, 45)):
        run(store, days_ago, minutes=minutes, hr=150)
    found = trends(Metrics(store, TODAY), ago(30))["run"]
    assert [day for day, _ in found["speed"]["points"]] == [ago(5), ago(4), TODAY]
    # The run of 32 days ago still counts for 5 days ago, and no longer for 4 days ago.
    paces = [round(1000 / v) for _, v in found["speed"]["average"]]
    assert paces == [330, 270, 270]
    assert found["hr"]["average"][-1] == [TODAY, 150]
    assert "power" not in found and "cadence" not in found


def test_football_is_training_but_no_running_pace(store):
    for days_ago in (1, 2, 3):
        run(store, days_ago, km=10, minutes=60, hr=150)
    run(store, 4, km=5, minutes=80, hr=120)  # 16:00 per km
    m = Metrics(store, TODAY)
    total = compare(m, 28)["now"]["training"]["sports"]["run"]
    assert (total["count"], total["km"], total["not_steady"]) == (4, 35, 1)
    assert 1000 / total["speed"] == pytest.approx(360) and total["hr"] == 150
    assert len(trends(m, ago(30))["run"]["speed"]["points"]) == 3


def test_two_workouts_are_no_trend(store):
    run(store, 1)
    run(store, 2)
    assert trends(Metrics(store, TODAY), ago(30)) == {}


@pytest.mark.parametrize(
    ("sport", "values", "want"),
    [("run", [85], 170), ("run", [170], 170), ("ride", [90, 0], 90), ("swim", [30], None)],
)
def test_cadence(sport, values, want):
    times = list(range(101))
    streams = {"t": times, "cadence": [values[t % len(values)] for t in times]}
    assert summarize(sport, streams).get("cadence") == want


def test_records(store):
    run(store, 1, km=12, ascent_m=80)
    run(store, 2, km=12, ascent_m=300)
    run(store, 9, km=5)
    run(store, 16, km=5)
    run(store, 30, km=5)  # after a week without training
    run(store, 40, km=21, minutes=90)
    steps_on(store, [500, 21000, 9000])
    found = {r["what"]: (round(r["value"], 2), r["day"]) for r in records(Metrics(store, TODAY))}
    assert found["longest_run_km"] == (21, ago(40))
    assert found["most_climbing_m"] == (300, ago(2))
    assert found["most_steps"] == (21000, ago(1))
    assert found["weeks_in_a_row"][0] == 3
    assert found["biggest_week_h"][0] == pytest.approx(100 / 60, abs=0.01)  # two runs
    assert "longest_ride_km" not in found
    assert records(Metrics(store, ago(400)))[0]["what"] == "most_steps"


def test_report_shows_the_period_before(store):
    assert build(Metrics(store, TODAY))["period"]["now"]["training"]["count"] == 0
    run(store, 3, km=10, minutes=50)
    run(store, 170, km=10, minutes=60)
    run(store, 175, km=10, minutes=60)
    text = as_text(build(Metrics(store, TODAY)))
    assert "Run, pace          5:00 per km (6:00 per km)" in text
    assert "Workouts           1 (2)" in text


def test_export_has_movement_and_leaves_today_out(store):
    steps_on(store, [500, 9100])
    watch = [{"generic": {"calendarDate": str(ago(2)), "vo2MaxPreciseValue": 51.4}}]
    store.save_health("vo2max", "2026-11", watch, TODAY)
    night = {"calendarDate": str(ago(1)), "sleepTimeSeconds": 27000}
    asleep = datetime.combine(ago(2), datetime.min.time(), UTC) + timedelta(hours=23, minutes=5)
    night["sleepStartTimestampLocal"] = asleep.timestamp() * 1000
    store.save_health("sleep", "2026-11", [night], TODAY)
    text = as_markdown(Metrics(store, TODAY), ago(10), TODAY)
    assert f"day,sleep_h,asleep_at,steps\n{ago(1)},7.5,23:05,9100\n```" in text
    assert f"{ago(2)},51.4" in text


def ride(store, days_ago, *, watts=200, km=30, minutes=60, name="", hr=None):
    seconds = minutes * 60
    streams = {"t": list(range(seconds + 1))}
    streams["distance"] = [km * 1000 * i / seconds for i in range(seconds + 1)]
    if watts:
        streams["power"] = [watts] * (seconds + 1)
    if hr:
        streams["hr"] = [hr] * (seconds + 1)
    store.add(
        Activity(
            source="file",
            source_id=f"ride {days_ago}",
            sport="ride",
            name=name,
            start=datetime.combine(ago(days_ago), datetime.min.time(), UTC) + timedelta(hours=12),
            duration_s=seconds,
            distance_m=km * 1000,
            streams=streams,
        )
    )


def test_every_ride_with_its_numbers(store):
    ride(store, 400, watts=None, km=20)
    ride(store, 10, watts=150, km=25, hr=140, name="The valley")
    ride(store, 1, watts=250, km=35)
    run(store, 2)
    found = rides(Metrics(store, TODAY))
    assert [r["km"] for r in found["rides"]] == [35, 25, 20]
    last, middle, first = found["rides"]
    assert last["average_power"] == last["best_20min"] == pytest.approx(250)
    assert last["speed"] * 3.6 == pytest.approx(35)
    assert middle["name"] == "The valley" and middle["hr"] == pytest.approx(140)
    assert "power" not in first and first["best_20min"] is None
    month, ever = found["totals"]["month"], found["totals"]["ever"]
    assert (month["count"], ever["count"]) == (2, 3)
    assert ever["speed"] * 3.6 == pytest.approx(80 / 3)
    assert ever["average_power"] == pytest.approx(200)  # the ride without watts says nothing


def test_a_ride_without_a_heart_rate_counts_the_same(store):
    store.set_profile(ftp_w=250, max_hr=190, on=ago(30))
    ride(store, 3, watts=200, hr=150)
    ride(store, 2, watts=200)
    m = Metrics(store, TODAY)
    [(with_hr, _), (without, basis)] = [m.load(w) for w in m.workouts]
    assert with_hr == without and basis == "power"
    assert m.intensity()["unknown_hours"] == 0
    assert m.news() == []
    ride(store, 1, watts=290)
    [line] = Metrics(store, TODAY).news()
    assert "290 W" in line and "250 W" in line


def test_no_rides(store):
    found = rides(Metrics(store, TODAY))
    assert found["rides"] == [] and found["totals"]["ever"] is None
