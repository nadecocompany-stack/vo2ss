"""Plans for very different people. Every promise must hold for all of them."""

import json
from datetime import date, timedelta

import make
import pytest

from vo2ss import library as lib
from vo2ss.advice import HARD_PER_WEEK, MIN_EASY_SHARE, Advisor, advise
from vo2ss.cli import main
from vo2ss.metrics import Metrics
from vo2ss.plan import WEEKDAYS, NotReady, Planner, as_text
from vo2ss.store import Store

TODAY = date(2026, 12, 2)  # a Wednesday
MONDAY = date(2026, 11, 30)
HEALTHY = {"symptoms": False, "disease": False, "cleared": False}
SPEED = 3.57
TOP = {"run": SPEED, "ride": 230}


def ago(days):
    return TODAY - timedelta(days=days)


def race(name="Race", day="2027-03-14", sport="run", km=21.1, main=True):
    return {"name": name, "day": day, "sport": sport, "km": km, "main": main}


# What each friend can do, and what they did until now: sports, minutes and every how many days.
FRIENDS = {
    "new, only running": (
        {"sports": ["run"], "time": {"tue": 30, "thu": 30, "sat": 45}, "level": "beginner"},
        None,
    ),
    "new, only swimming": (
        {"sports": ["swim"], "time": {"mon": 45, "fri": 45}, "level": "beginner"},
        None,
    ),
    "half marathon": (
        {
            "sports": ["run", "strength"],
            "time": {"mon": 60, "tue": 60, "thu": 75, "sat": 150, "sun": 60},
            "races": [race(), race("Small", "2027-01-24", km=10, main=False)],
        },
        (("run",), 45, 3),
    ),
    "all sports, much time": (
        {
            "sports": ["run", "ride", "swim", "strength"],
            "time": {**dict.fromkeys(WEEKDAYS, 60), "sat": 240, "sun": 120},
            "level": "competitive",
        },
        (("run", "ride", "swim"), 60, 1),
    ),
    "rider with football and a holiday": (
        {
            "sports": ["ride"],
            "time": {"mon": 60, "wed": 60, "fri": 45, "sun": 180},
            "goal": "ftp",
            "fixed": {"thu": {"name": "Football", "minutes": 90}},
            "away": [["2026-12-19", "2027-01-02"]],
        },
        (("ride",), 75, 2),
    ),
    "swim race, few days": (
        {
            "sports": ["swim", "strength"],
            "time": {"tue": 60, "thu": 60, "sat": 60},
            "days_per_week": 2,
            "races": [race("Lake", "2027-02-07", "swim", 2)],
        },
        (("swim",), 40, 3),
    ),
    "runner who wants to ride too": (
        {"sports": ["run", "ride"], "time": dict.fromkeys(WEEKDAYS, 90), "days_per_week": 5},
        (("run",), 40, 2),
    ),
    "marathon": (
        {
            "sports": ["run"],
            "time": {**dict.fromkeys(WEEKDAYS, 75), "sun": 240},
            "level": "competitive",
            "races": [race("Marathon", "2027-04-18", km=42.2)],
        },
        (("run",), 60, 2),
    ),
}


def meet(store, name):
    details, habit = FRIENDS[name]
    store.set_profile(
        on=ago(90), ftp_w=230, threshold_pace=280, max_hr=190, safety=HEALTHY, **details
    )
    if habit:
        sports, minutes, every = habit
        for n, days in enumerate(range(80, 0, -every)):
            train(store, ago(days), sports[n % len(sports)], ((minutes * 60, 0.72),))
    return details


def train(store, day, sport, parts):
    def beats(part):  # 83% of the threshold heart rate when easy, 100% at threshold
        easy, slope = (0.77, 0.72) if sport == "run" else (0.655, 0.53)
        return round(190 * 0.88 * (0.83 + (part - easy) * slope))

    # No heart rate in the pool.
    hr = None if sport == "swim" else beats
    make.workout(store, day, sport=sport, parts=parts, top=TOP.get(sport, 0), hr=hr)


def follow(store, session, day):
    parts = [(s.seconds, (s.low + s.high) / 2) for s in session.steps]
    train(store, day, session.sport, parts)


@pytest.fixture(params=FRIENDS)
def friend(request, store):
    return store, meet(store, request.param)


def test_every_promise_holds_for_every_friend(friend):
    store, told = friend
    planner = Planner(Metrics(store, TODAY))
    weeks = planner.weeks(12)
    races = {date.fromisoformat(r["day"]): r for r in told.get("races", [])}
    main_races = [d for d, r in races.items() if r["main"]]
    away = [(date.fromisoformat(a), date.fromisoformat(b)) for a, b in told.get("away", [])]
    level = told.get("level", "recreational")

    runs = [(d.day, d.metres) for d in planner.history if d.sport == "run"]
    trained = {d.day for d in planner.history}
    hard, seconds = [], {"easy": 0, "hard": 0}
    for week in weeks:
        days = [d for d, plans in week.days.items() if plans]
        assert len(days) <= told.get("days_per_week", 6)
        assert all(week.monday <= d <= week.monday + timedelta(days=6) for d in days)
        trained |= set(days) | {d for d, what in week.events.items() if what != "Away"}
        for day, plans in week.days.items():
            assert day >= TODAY
            sessions = [p.session for p in plans]
            weekday = WEEKDAYS[day.weekday()]
            # Only the sports, the days and the time somebody has.
            assert {s.sport for s in sessions} <= set(told["sports"])
            assert sum(s.seconds for s in sessions) / 60 <= told["time"].get(weekday, 0)
            assert day not in races and weekday not in told.get("fixed", {})
            assert not any(a <= day <= b for a, b in away)
            for s in sessions:
                is_hard = lib.LEVEL[s.kind] >= lib.MODERATE
                if is_hard:
                    hard.append(day)
                    assert not any(-2 <= (day - r).days <= 7 for r in main_races)
                    assert not any(-2 <= (day - r).days <= 0 for r in races)
                if s.kind == "long":
                    assert not any(0 < (r - day).days <= 6 for r in main_races)
                if s.sport == "run":
                    longest = max((m for d, m in runs if 0 < (day - d).days < 30), default=None)
                    metres = s.metres(SPEED)
                    assert metres <= longest * 1.1 + 1 if longest else s.seconds <= 25 * 60
                    runs.append((day, metres))
                if s.sport in lib.SPORTS:
                    work = sum(x.seconds for x in s.steps if x.name == "work") if is_hard else 0
                    seconds["hard"] += work
                    seconds["easy"] += s.seconds - work

    for day in hard:
        assert day + timedelta(days=1) not in hard
        assert sum(0 <= (day - other).days < 7 for other in hard) <= HARD_PER_WEEK[level]
    for n in range(12 * 7):
        week = {TODAY + timedelta(days=n + m) for m in range(7)}
        assert not week <= trained, "seven days in a row"
    # The same limit as in the advice. With two sessions a week, one of them is hard.
    assert seconds["easy"] / sum(seconds.values()) >= MIN_EASY_SHARE


def test_volume_grows_slowly(friend):
    store, _ = friend
    weeks = Planner(Metrics(store, TODAY)).weeks(12)
    before = [week.minutes for week in weeks[1:]]
    for n, minutes in enumerate(before[1:], 1):
        recent = max(before[max(0, n - 4) : n])
        assert minutes <= max(recent * 1.35, recent + 45), before


@pytest.mark.parametrize(
    "name", ["new, only running", "half marathon", "all sports, much time", "swim race, few days"]
)
def test_following_the_plan(store, name):
    """Somebody who does what it says sees the same plan every day, and today's advice agrees."""
    meet(store, name)
    expected = {}
    for n in range(26):
        day = TODAY + timedelta(days=n)
        metrics = Metrics(store, day)
        planner = Planner(metrics)
        week = planner.week(planner.monday, planner.history)
        planned = planner.for_today()
        kinds = {d: [p.session.kind for p in plans] for d, plans in week.days.items()}
        if day.weekday() == 0 or n == 0:
            expected = kinds
        assert kinds.get(day, []) == expected.get(day, []), f"changed on {day}"
        advice = advise(metrics, planned=planned)
        assert advice["session"]["kind"] == planned[0].session.kind, (day, advice["reasons"])
        session = advice["session"]
        store.set_profile(on=day, advised={"kind": session["kind"], "sport": session["sport"]})
        for plan in planned:
            if plan.session.sport in lib.SPORTS:
                follow(store, plan.session, day)
            elif plan.session.sport == "strength":
                make.workout(store, day, sport="strength", parts=((plan.session.seconds, 0),))


# --- one thing at a time


@pytest.fixture
def runner(store):
    store.set_profile(
        on=ago(90),
        threshold_pace=280,
        safety=HEALTHY,
        sports=["run"],
        time=dict.fromkeys(WEEKDAYS, 60),
        days_per_week=4,
    )
    for days in range(2, 80, 2):
        train(store, ago(days), "run", ((2400, 0.72),))
    return store


def this_week(store, day=TODAY):
    planner = Planner(Metrics(store, day))
    return planner.week(planner.monday, planner.history)


def kinds(week):
    return [s.kind for s in week.sessions]


def test_an_extra_hard_workout_changes_the_rest_of_the_week(runner):
    monday = date(2026, 12, 7)
    hard = [d for d, p in this_week(runner, monday).days.items() if _hard(p)]
    assert hard[0] == monday
    train(runner, monday, "run", ((900, 0.65), (1500, 1.03)))
    train(runner, monday + timedelta(days=1), "run", ((2400, 0.72),))
    # Hard where it was not planned: no second hard day right after, and not three in a week.
    train(runner, monday + timedelta(days=2), "run", ((900, 0.65), (1500, 1.03)))
    rest = this_week(runner, monday + timedelta(days=3))
    assert not any(_hard(p) for p in rest.days.values())
    assert len(rest.days) == 1  # four days a week were chosen


def _hard(plans):
    return lib.LEVEL[plans[0].session.kind] >= lib.MODERATE


def test_a_missed_session_is_not_piled_up(runner):
    monday = date(2026, 12, 7)
    full = this_week(runner, monday)
    late = this_week(runner, monday + timedelta(days=4))  # nothing done until Friday
    assert len(late.days) <= 3 < len(full.days) + 1
    assert late.minutes <= full.minutes + 5  # lengths go in steps of 5 minutes
    assert sum(_hard(p) for p in late.days.values()) <= 1


def test_tired_people_get_an_easier_week(runner):
    normal = this_week(runner)
    assert normal.phase == "build"
    for days in range(3, 17, 2):
        train(runner, ago(days), "run", ((5400, 0.85),))
    week = this_week(runner)
    assert week.phase == "recovery" and "fatigue" in week.why


@pytest.mark.parametrize("weeks", range(6, 14))
def test_the_same_week_over_and_over_is_not_tiring(store, weeks):
    """Fitness starts at zero and fills up slowly, so this used to look like too much."""
    details = {"sports": ["run"], "time": dict.fromkeys(WEEKDAYS, 60)}
    store.set_profile(on=ago(120), threshold_pace=280, safety=HEALTHY, **details)
    monday = TODAY - timedelta(days=TODAY.weekday())
    for week in range(1, weeks + 1):
        for day, seconds in ((1, 2400), (3, 2400), (6, 6600)):
            train(
                store,
                monday - timedelta(weeks=week) + timedelta(days=day),
                "run",
                ((seconds, 0.75),),
            )
    assert Planner(Metrics(store, today=TODAY))._tired() is None


def test_low_hrv_gives_an_easier_week(runner):
    low_from = date(2026, 11, 23)
    for month in ("2026-09", "2026-10", "2026-11"):
        nights = [date.fromisoformat(f"{month}-01") + timedelta(days=n) for n in range(30)]
        answer = [
            {"calendarDate": str(d), "lastNightAvg": 45 if d >= low_from else 60 + d.day % 4}
            for d in nights
        ]
        runner.save_health("hrv", month, {"hrvSummaries": answer}, TODAY)
    week = this_week(runner)
    assert week.phase == "recovery" and "HRV" in week.why


def test_easing_off_before_a_race(runner):
    runner.set_profile(on=ago(1), races=[race(day="2027-01-24")])
    weeks = Planner(Metrics(runner, TODAY)).weeks()
    assert (weeks[-1].phase, weeks[-2].phase) == ("race", "taper") or weeks[-1].phase == "race"
    top = max(week.minutes for week in weeks)
    assert weeks[-1].minutes < 0.6 * top
    # The intensity stays: there still is hard work in the last two weeks.
    assert any(_hard(p) for week in weeks[-2:] for p in week.days.values())


def test_the_long_run_grows_towards_a_long_race(store):
    meet(store, "half marathon")
    weeks = Planner(Metrics(store, TODAY)).weeks()
    long = [s.seconds / 60 for w in weeks for s in w.sessions if s.kind == "long"]
    assert max(long) >= 90 and long[0] <= 50


def test_a_warning_when_the_race_comes_too_soon(store):
    meet(store, "new, only running")
    store.set_profile(on=TODAY, races=[race(day="2027-01-24", km=42.2)])
    planner = Planner(Metrics(store, TODAY))
    [note] = planner.warnings(planner.weeks())
    assert "race of 42.2 km" in note


def test_a_new_sport_comes_in_gently(store):
    meet(store, "runner who wants to ride too")
    weeks = Planner(Metrics(store, TODAY)).weeks(6)
    rides = [[s for s in w.sessions if s.sport == "ride"] for w in weeks]
    assert len(rides[1]) == 1 and len(rides[5]) >= 2
    first_month = [s for week in rides[:3] for s in week]
    assert not any(lib.LEVEL[s.kind] >= lib.MODERATE for s in first_month)


def test_the_race_sport_comes_first(store):
    meet(store, "runner who wants to ride too")
    store.set_profile(on=TODAY, races=[race(km=10)])
    weeks = Planner(Metrics(store, TODAY)).weeks(10)
    sessions = [s for w in weeks for s in w.sessions]
    hard = [s.sport for s in sessions if lib.LEVEL[s.kind] >= lib.MODERATE]
    assert set(hard) == {"run"}
    assert sum(s.sport == "run" for s in sessions) > sum(s.sport == "ride" for s in sessions) > 0


@pytest.mark.parametrize("name", ["half marathon", "all sports, much time"])
def test_strength_is_not_the_day_before_something_big(store, name):
    meet(store, name)
    days = {}
    for week in Planner(Metrics(store, TODAY)).weeks(8):
        days |= {d: [p.session for p in plans] for d, plans in week.days.items()}
        assert sum(s.kind == "strength" for s in week.sessions) <= 2
        strong = [d for d in week.days if any(s.kind == "strength" for s in days[d])]
        for day in strong:
            after = (
                days.get(day + timedelta(days=1), []) if day < week.monday + timedelta(6) else []
            )
            assert not any(s.kind == "long" or lib.LEVEL[s.kind] >= lib.MODERATE for s in after)
    assert sum(any(s.kind == "strength" for s in sessions) for sessions in days.values()) >= 6


def test_a_full_week_keeps_one_day_off(store):
    store.set_profile(
        on=ago(90), max_hr=190, safety=HEALTHY, sports=["run"], time=dict.fromkeys(WEEKDAYS, 60)
    )
    for days in range(1, 80):
        if ago(days).weekday() != 2:  # every day but Wednesday
            train(store, ago(days), "run", ((2400, 0.72),))
    # Today is a Wednesday with a lot of time, right after six days of training.
    store.set_profile(on=TODAY, time={**dict.fromkeys(WEEKDAYS, 60), "wed": 180})
    planner = Planner(Metrics(store, TODAY))
    trained = {d.day for d in planner.history}
    for week in planner.weeks(6):
        trained |= set(week.days)
    first = min(trained)
    for n in range((max(trained) - first).days - 5):
        assert not {first + timedelta(days=n + m) for m in range(7)} <= trained


def test_the_easier_option_is_really_easier(store):
    meet(store, "new, only running")
    advisor = Advisor(Metrics(store, TODAY))
    for minutes in (30, 35, 45, 75):
        for kind in ("easy", "long"):
            session = lib.steady("run", kind, minutes)
            assert advisor._easier(session, "run", None)["load"] < session.load


def test_football_is_not_a_day_to_train(store):
    meet(store, "rider with football and a holiday")
    store.set_profile(on=TODAY, time=dict.fromkeys(WEEKDAYS, 60))
    planner = Planner(Metrics(store, TODAY))
    week = planner.weeks(2)[1]
    assert planner.free(date(2026, 12, 10)) == 0 < planner.free(date(2026, 12, 11))
    assert date(2026, 12, 10) in week.events and date(2026, 12, 10) not in week.days


def test_the_two_days_before_a_race_are_easy(runner):
    runner.set_profile(on=TODAY, days_per_week=6, level="competitive")
    for weekday in range(7):  # whatever day the race is on
        day = date(2027, 1, 4) + timedelta(days=weekday)
        runner.set_profile(on=TODAY, races=[race(day=str(day), km=10, main=weekday % 2 == 0)])
        days = {}
        for week in Planner(Metrics(runner, TODAY)).weeks(6):
            days |= week.days
        for n in (1, 2):
            plans = days.get(day - timedelta(days=n), [])
            assert not any(p.session.kind == "long" for p in plans) and not (plans and _hard(plans))


def test_easier_weeks_come_after_three_full_ones(store):
    meet(store, "marathon")
    phases = [week.phase for week in Planner(Metrics(store, TODAY)).weeks(12)]
    assert phases.count("recovery") >= 2
    assert "build build build build" not in " ".join(phases)


def test_volume_does_not_jump(store):
    meet(store, "marathon")
    planner = Planner(Metrics(store, TODAY))
    usual = planner._usual([d for d in planner.history if d.day < MONDAY], MONDAY)
    weeks = [week.minutes for week in planner.weeks(6)]
    assert max(weeks[:4]) <= usual * 1.35


# --- when there should be no plan, or a careful one


def test_no_plan_when_ill_and_a_slow_start_after(runner):
    runner.set_profile(on=ago(8), feeling={"state": "ill", "fever": True})
    with pytest.raises(NotReady, match="You are ill"):
        Planner(Metrics(runner, TODAY))
    runner.set_profile(on=ago(1), feeling={"state": "well", "fever": False})
    weeks = Planner(Metrics(runner, TODAY)).weeks(2)
    days = [(d, p[0].session.kind) for w in weeks for d, p in w.days.items()]
    early = {kind for d, kind in days if (d - ago(1)).days < 7}
    assert early and early <= {"easy", "recovery"}


def test_no_plan_with_symptoms_and_only_easy_with_a_disease(runner):
    runner.set_profile(on=ago(1), safety={"symptoms": False, "disease": True, "cleared": False})
    weeks = Planner(Metrics(runner, TODAY)).weeks()
    assert {k for w in weeks for k in kinds(w)} <= {"easy", "recovery"}
    runner.set_profile(on=ago(1), safety={"symptoms": True, "disease": False, "cleared": False})
    with pytest.raises(NotReady, match="doctor"):
        Planner(Metrics(runner, TODAY))


def test_easy_after_a_long_holiday(store):
    meet(store, "rider with football and a holiday")
    store.set_profile(on=TODAY, fixed={})
    weeks = Planner(Metrics(store, TODAY)).weeks(6)
    after = {d: p for w in weeks for d, p in w.days.items() if d > date(2027, 1, 2)}
    first = min(after)
    assert all(not _hard(p) for d, p in after.items() if (d - first).days < 7)


def test_a_plan_needs_sports_and_time(store):
    with pytest.raises(NotReady, match="vo2ss setup"):
        Planner(Metrics(store, TODAY))
    store.set_profile(sports=["run"], on=TODAY)
    with pytest.raises(NotReady, match="vo2ss setup"):
        Planner(Metrics(store, TODAY))


# --- today's advice with a plan


def test_bad_recovery_beats_the_plan(runner):
    monday = date(2026, 12, 7)
    runner.set_profile(on=TODAY, safety={"symptoms": False, "disease": False, "cleared": False})
    metrics = Metrics(runner, monday)
    planned = Planner(metrics).for_today()
    assert _hard(planned)
    train(runner, monday - timedelta(days=1), "run", ((900, 0.65), (1500, 1.03)))
    advice = advise(Metrics(runner, monday), planned=planned)
    assert advice["session"]["kind"] == "easy"
    assert "Your plan says" in advice["reasons"][0].text


def test_less_time_than_planned(runner):
    metrics = Metrics(runner, date(2026, 12, 7))
    planned = Planner(metrics).for_today()
    advice = advise(metrics, planned=planned, minutes=30)
    assert 20 <= advice["session"]["minutes"] <= 30


def test_a_rest_day_says_why(store):
    meet(store, "rider with football and a holiday")
    thursday = Metrics(store, date(2026, 12, 3))
    advice = advise(thursday, planned=Planner(thursday).for_today())
    assert advice["session"]["kind"] == "rest"
    assert "Football" in advice["reasons"][0].text


# --- the commands


def test_setup_and_plan(private_folder, capsys, monkeypatch):
    assert main(["plan"]) == 1
    assert "vo2ss setup" in capsys.readouterr().err
    answers = iter(
        ["skiing", "swim, run", "monday 45, sat 90", "", "fitness", "beginner", "no", "no"]
    )
    monkeypatch.setattr("builtins.input", lambda _: next(answers))
    assert main(["setup"]) == 0
    assert "'skiing' is not one of" in capsys.readouterr().out
    assert main(["plan"]) == 0
    out = capsys.readouterr().out
    assert "ride" not in out and "Easy" in out
    assert main(["plan", "--json", "--weeks", "3"]) == 0
    data = json.loads(capsys.readouterr().out)
    assert len(data["weeks"]) == 3 and data["weeks"][1]["sessions"][0]["steps"]
    assert main(["today"]) == 0


def test_races_days_away_and_fixed_activities(private_folder, capsys):
    soon = date.today() + timedelta(days=50)
    main(["profile", "--sports", "run", "--time", "mon 45, wed 45, sat 60"])
    assert main(["race", "City run", str(soon), "--km", "10"]) == 0
    assert main(["race", "Other", str(soon), "--km", "5"]) == 1  # the same day
    assert main(["race", "Other", str(soon)]) == 1  # no distance
    assert main(["fixed", "thu", "padel", "90"]) == 0
    later = date.today() + timedelta(days=9)
    assert main(["away", str(later), str(later - timedelta(days=1))]) == 1
    assert main(["away", str(later), str(later + timedelta(days=4))]) == 0
    capsys.readouterr()
    main(["plan"])
    out = capsys.readouterr().out
    assert "until City run" in out and "Padel, 90 min" in out and "away 5 days" in out
    main(["race", "city run", "--remove"])
    main(["fixed", "thu", "--remove"])
    main(["away", str(later), "--remove"])
    out = capsys.readouterr().out
    assert "No races" in out and "Nothing fixed" in out and "No days away" in out


@pytest.mark.parametrize(
    "wrong",
    [["--sports", "strength"], ["--time", "mon"], ["--time", "mon 10"], ["--time", "xyz 60"]],
)
def test_wrong_answers_are_refused(wrong):
    with pytest.raises(SystemExit):
        main(["profile", *wrong])


def test_text(store):
    meet(store, "half marathon")
    planner = Planner(Metrics(store, TODAY))
    text = as_text(planner, planner.weeks())
    assert "done: run 45 min" in text and "Race: Race, 21.1 km run" in text


def test_a_profile_from_before_the_plan_still_works(store):
    store.set_profile(on=TODAY, sports="both", time={"sat": 60}, safety=HEALTHY)
    with Store(":memory:"):
        assert Planner(Metrics(store, TODAY)).sports == ["run", "ride"]


def test_a_short_session_is_not_called_long():
    assert lib.build("run", "long", 30).title == "Easy run, 30 min"
    assert lib.build("run", "long", 60).title == "Long run, 60 min"
    assert lib.build("run", "long", 30).kind == "long"
