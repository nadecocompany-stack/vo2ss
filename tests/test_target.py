"""A time to run within some weeks: the sums, the verdict, and the plan that follows."""

from argparse import ArgumentTypeError
from datetime import timedelta

import pytest
from make import workout
from test_plan import FRIENDS, HEALTHY, SPEED, TODAY, ago, follow, meet, race, train

from vo2ss import library as lib
from vo2ss import physiology as phys
from vo2ss.advice import HARD_PER_WEEK, advise
from vo2ss.cli import main
from vo2ss.details import duration, remove_target, set_target
from vo2ss.metrics import Metrics
from vo2ss.plan import WEEKDAYS, Planner, as_json, as_text
from vo2ss.target import (
    AMBITIOUS,
    Level,
    Target,
    clock,
    level,
    outlook,
    possible,
    weeks_needed,
)

RUNNERS = [name for name, (told, _) in FRIENDS.items() if "run" in told["sports"]]


def aim(store, time="25:00", km="5", weeks="10", day=TODAY):
    set_target(store, km, time, weeks, today=day)


def view(store, day=TODAY):
    planner = Planner(Metrics(store, day))
    weeks = planner.weeks()
    return as_json(planner, weeks)["target"], planner, weeks


def all_out(store, day, seconds, metres=5000, hr=185):
    """An all-out run. The heart rate shows that it was hard."""
    parts = ((600, 0.7), (seconds, metres / seconds / SPEED), (300, 0.7))
    workout(store, day, sport="run", parts=parts, top=SPEED, hr=hr)


@pytest.fixture
def runner(store):
    """40 minutes every other day, long enough for a 5 km test."""
    time = dict.fromkeys(WEEKDAYS, 60)
    store.set_profile(on=ago(90), max_hr=190, safety=HEALTHY, sports=["run"], time=time)
    store.set_profile(on=ago(90), days_per_week=4)
    for days in range(2, 80, 2):
        train(store, ago(days), "run", ((2700, 0.72),))
    return store


# --- the sums


def test_a_time_and_a_vo2max_go_both_ways():
    for metres in (3000, 5000, 10000, 21097, 42195):
        for vo2max in (20, 35, 50, 80):
            time = phys.race_time(vo2max, metres)
            assert phys.vo2max_from_race(metres, time) == pytest.approx(vo2max, abs=0.01)
    # What the tables of Daniels say for 5 km in 20:00.
    v = phys.vo2max_from_race(5000, 1200)
    assert v == pytest.approx(49.8, abs=0.1)
    assert clock(phys.race_time(v, 10000)) == "41:28"
    assert [clock(1000 / phys.speed_at(v, s)) for s in (0.88, 0.975)] == ["4:16", "3:56"]


def test_what_is_possible_in_a_period():
    assert possible(1500, 6) == pytest.approx(1500 * 0.97)
    assert possible(1500, 12) == pytest.approx(1500 * 0.97**2)
    assert possible(1500, 24) == pytest.approx(1500 * 0.97**3)  # after 12 weeks it goes slower
    for wanted in (1500, 1450, 1400, 1351):
        assert possible(1500, weeks_needed(1500, wanted)) == pytest.approx(wanted)


def test_no_promise_that_goes_further_than_the_studies():
    assert possible(1500, 52) == possible(1500, 40) == pytest.approx(1350)
    assert possible(1500, 52, AMBITIOUS) == pytest.approx(1275)
    assert weeks_needed(1500, 1340) is None
    now = Level(phys.vo2max_from_race(5000, 1500), "", TODAY, True)
    found = outlook(
        Target(5, 1200, TODAY, TODAY + timedelta(weeks=52)), now, TODAY + timedelta(weeks=52)
    )
    assert (found.verdict, found.aim, found.when) == ("too soon", 1350, None)


@pytest.mark.parametrize(
    ("seconds", "verdict"),
    [(1500, "there"), (1430, "realistic"), (1400, "ambitious"), (1360, "too soon")],
)
def test_the_verdict(seconds, verdict):
    now = Level(phys.vo2max_from_race(5000, 1499), "", TODAY, True)
    goal = Target(5, seconds, TODAY, TODAY + timedelta(weeks=10))
    found = outlook(goal, now, goal.by)
    assert found.verdict == verdict
    if verdict == "too soon":
        # What it offers instead must be realistic itself, and so must the later date.
        other = Target(5, found.aim, TODAY, goal.by)
        assert outlook(other, now, goal.by).verdict == "realistic"
        later = Target(5, seconds, TODAY, found.when)
        assert outlook(later, now, found.when).verdict == "realistic"
        assert outlook(later, now, found.when - timedelta(weeks=2)).verdict != "realistic"
    else:
        assert found.aim == seconds and found.when is None


def test_without_any_run_it_does_not_guess(store):
    meet(store, "new, only running")
    store.forget("threshold_pace")
    aim(store)
    a, _, _ = view(store)
    assert a["verdict"] == "unknown" and a["now"] is None and "test" in a["words"]
    assert a["often"] and a["how"] and a["compare"][0]["goal"] == "25:00"


# --- where somebody is now


def test_an_easy_run_is_only_a_guess_and_a_hard_one_counts(runner):
    guess = level(Metrics(runner, TODAY))
    assert not guess.sure
    all_out(runner, ago(1), 1500)
    now = level(Metrics(runner, TODAY))
    assert now.sure and "best 5 km (25:0" in now.basis
    assert now.seconds(5) == pytest.approx(1500, abs=5) and now.vo2max > guess.vo2max


def test_a_test_day_counts_without_a_heart_rate(runner):
    all_out(runner, ago(1), 1500, hr=None)
    assert not level(Metrics(runner, TODAY)).sure
    runner.set_profile(on=ago(1), advised={"kind": "test", "sport": "run"})
    assert level(Metrics(runner, TODAY)).sure


def test_training_since_the_last_proof_counts(runner):
    """Halfway, a goal that was realistic does not become too soon because nothing was tested."""
    all_out(runner, ago(1), 1500)
    aim(runner, "24:00")
    assert view(runner)[0]["verdict"] == "realistic"
    later = TODAY + timedelta(weeks=8)
    for n in range(1, 56, 2):
        train(runner, TODAY + timedelta(days=n), "run", ((2700, 0.72),))
    assert view(runner, later)[0]["verdict"] == "realistic"


# --- the plan


def test_the_plan_runs_until_the_goal_day(runner):
    aim(runner, weeks="10")
    a, planner, weeks = view(runner)
    by = TODAY + timedelta(weeks=10)
    assert 0 <= (by - a["day"]).days < 7
    assert weeks[-1].phase == "race" and a["day"] in weeks[-1].events
    last = {d: p for w in weeks for d, p in w.days.items() if 0 < (a["day"] - d).days <= 7}
    lighter = sum(p.session.seconds for plans in last.values() for p in plans) / 60
    assert lighter < 0.6 * max(w.minutes for w in weeks)
    assert "aim for" in as_text(planner, weeks) and "5 km test" in as_text(planner, weeks)
    kinds = {s.kind for w in weeks for s in w.sessions}
    assert {"vo2max", "threshold", "test", "long", "easy"} <= kinds and "tempo" not in kinds


def test_tests_come_early_and_every_five_weeks(runner):
    aim(runner, weeks="16")
    a, _, _ = view(runner)
    days = [s["day"] for s in a["steps"]]
    assert 2 <= (days[0] - TODAY).days <= 12 and a["steps"][0]["time"] is None
    gaps = [(y - x).days for x, y in zip(days, days[1:], strict=False)]
    assert len(days) >= 4 and all(35 <= gap <= 48 for gap in gaps[:-1]) and gaps[-1] >= 14
    times = [s["time"] for s in a["steps"][1:]]
    assert times == sorted(times, reverse=True)


def test_after_a_recent_hard_run_the_test_waits(runner):
    all_out(runner, ago(1), 1500)
    aim(runner)
    a, _, _ = view(runner)
    assert (a["steps"][0]["day"] - ago(1)).days >= 35 and a["steps"][0]["time"]


def test_a_missed_test_comes_back(runner):
    aim(runner)
    first = view(runner)[0]["steps"][0]["day"]
    train(runner, first, "run", ((1800, 0.72),))  # something else instead
    again = view(runner, first + timedelta(days=1))[0]["steps"][0]["day"]
    assert first < again <= first + timedelta(days=9)


@pytest.mark.parametrize("name", RUNNERS)
@pytest.mark.parametrize("goal", [("5", "22:00"), ("21.1", "1:50:00")])
def test_no_safety_rule_gets_weaker(store, name, goal):
    told = meet(store, name)
    aim(store, goal[1], goal[0], "12")
    planner = Planner(Metrics(store, TODAY))
    most = HARD_PER_WEEK[told.get("level", "recreational")]
    runs = [(d.day, d.metres) for d in planner.history if d.sport == "run"]
    hard, long = [], []
    for week in planner.weeks():
        assert len(week.days) <= told.get("days_per_week", 6)
        for day, plans in week.days.items():
            time = sum(p.session.seconds for p in plans) / 60
            assert time <= told["time"].get(WEEKDAYS[day.weekday()], 0)
            for s in (p.session for p in plans):
                if lib.LEVEL[s.kind] >= lib.MODERATE:
                    hard.append((day, s.kind))
                if s.kind == "long":
                    long.append(day)
                if s.sport == "run":
                    longest = max((m for d, m in runs if 0 < (day - d).days < 30), default=None)
                    metres = s.metres(SPEED)
                    assert metres <= longest * 1.1 + 1 if longest else s.seconds <= 25 * 60
                    runs.append((day, metres))
    days = [d for d, _ in hard]
    for day, kind in hard:
        assert day + timedelta(days=1) not in days
        assert sum(0 <= (day - other).days < 7 for other in days) <= most
        assert kind != "test" or day - timedelta(days=1) not in long
        assert not 0 < (planner.target_day - day).days <= 2


def test_following_the_plan_with_a_target(runner):
    """Every day the same plan, today's advice agrees, and the test sets the level."""
    aim(runner, "23:30")
    expected, tests = {}, 0
    for n in range(30):
        day = TODAY + timedelta(days=n)
        metrics = Metrics(runner, day)
        planner = Planner(metrics)
        week, planned = planner.week(planner.monday, planner.history), planner.for_today()
        kinds = {d: [p.session.kind for p in plans] for d, plans in week.days.items()}
        if day.weekday() == 0 or n == 0:
            expected = kinds
        assert kinds.get(day, []) == expected.get(day, []), f"changed on {day}"
        session = advise(metrics, planned=planned)["session"]
        assert session["kind"] == planned[0].session.kind
        runner.set_profile(on=day, advised={"kind": session["kind"], "sport": session["sport"]})
        if session["kind"] == "test":
            tests += 1
            all_out(runner, day, 1500)
            assert level(Metrics(runner, day)).sure
        elif planned[0].session.sport == "run":
            follow(runner, planned[0].session, day)
    assert tests == 1


def test_running_comes_first_but_other_sports_stay(store):
    meet(store, "runner who wants to ride too")
    store.set_profile(on=TODAY, goal="ftp")
    aim(store)
    _, planner, weeks = view(store)
    for week in [w for w in weeks if w.phase == "build" and w.monday > planner.monday]:
        sports = [s.sport for s in week.sessions]
        assert sports.count("run") >= 3 and "ride" in sports


def test_a_race_over_the_same_distance_is_the_goal_day(runner):
    day = TODAY + timedelta(weeks=9, days=3)
    runner.set_profile(on=TODAY, races=[race("City run", str(day), km=5)])
    aim(runner)
    planner = Planner(Metrics(runner, TODAY))
    assert planner.target_day == day and len(planner.races) == 1


def test_a_target_in_the_past_says_so_and_plans_normally(runner):
    aim(runner, weeks="4")
    later = TODAY + timedelta(weeks=5)
    a, _, weeks = view(runner, later)
    assert a["over"] and a["often"] == [] and len(weeks) == 4


def test_a_bad_night_moves_the_test(runner):
    aim(runner)
    day = view(runner)[0]["steps"][0]["day"]
    metrics = Metrics(runner, day)
    planned = Planner(metrics).for_today()
    assert planned[0].session.kind == "test"
    advice = advise(metrics, planned=planned, minutes=30)
    assert advice["session"]["kind"] == "easy" and "it moves" in advice["reasons"][0].text
    assert advise(metrics, planned=planned, minutes=60)["session"]["kind"] == "test"


# --- what somebody types


@pytest.mark.parametrize(("text", "seconds"), [("20:00", 1200), ("1:45:00", 6300), ("9:05", 545)])
def test_a_time_in_words(text, seconds):
    assert duration(text) == seconds and clock(seconds) == text


@pytest.mark.parametrize(
    ("km", "time", "weeks"),
    [
        ("5", "20", "10"),
        ("5", "20:75", "10"),
        ("5", "", "10"),
        ("5", "11:00", "10"),  # faster than the world record
        ("5", "2:00:00", "10"),  # walking
        ("1", "3:30", "10"),
        ("100", "9:00:00", "10"),
        ("5", "20:00", "2"),
        ("5", "20:00", "80"),
        ("", "20:00", "10"),
    ],
)
def test_a_target_that_cannot_be_right(store, km, time, weeks):
    with pytest.raises(ArgumentTypeError):
        aim(store, time, km, weeks)
    assert "target" not in store.profile()


def test_a_target_needs_running(store):
    store.set_profile(on=TODAY, sports=["ride"])
    with pytest.raises(ArgumentTypeError, match="Running is not"):
        aim(store)


def test_a_target_can_be_removed(runner):
    aim(runner)
    remove_target(runner, today=TODAY)
    a, _, weeks = view(runner)
    assert a is None and len(weeks) == 4


def test_the_goal_command(private_folder, capsys):
    main(["profile", "--sports", "run", "--time", "mon 45, wed 60, sat 90"])
    capsys.readouterr()
    assert main(["goal", "5", "20:00", "--weeks", "10"]) == 0
    out = capsys.readouterr().out
    assert out.startswith("5 km in 20:00, by ") and "How often" in out and "On the way" in out
    assert main(["goal", "5"]) == 1 and main(["goal", "5", "fast"]) == 1
    assert main(["goal", "--remove"]) == 0
    assert "No goal with a time yet" in capsys.readouterr().out
