"""What was planned, what was done, and what that changed."""

from datetime import date, timedelta

import pytest
from test_plan import HEALTHY, follow, train

from vo2ss.followed import followed, remember, sentence
from vo2ss.metrics import Metrics
from vo2ss.plan import WEEKDAYS, Planner, as_text, is_hard

MONDAY = date(2026, 11, 30)
EASY = ((2400, 0.75),)
HARD = ((900, 0.75), (1440, 0.98), (600, 0.75))


@pytest.fixture
def person(store):
    """Runs five days a week. The plan: easy, hard, easy, rest, hard, rest, long."""
    store.set_profile(
        on=MONDAY - timedelta(days=90),
        threshold_pace=280,
        max_hr=190,
        safety=HEALTHY,
        sports=["run"],
        time=dict.fromkeys(WEEKDAYS, 60),
        days_per_week=5,
    )
    normal = {0: EASY, 1: HARD, 3: EASY, 4: HARD, 6: ((4200, 0.75),)}
    for week in range(1, 11):
        for day, parts in normal.items():
            if week != 2 or day == 0:  # one light week, so this week is a normal one
                train(store, MONDAY - timedelta(weeks=week) + timedelta(days=day), "run", parts)
    return store


def plan(store, n):
    planner = Planner(Metrics(store, MONDAY + timedelta(days=n)))
    return planner.week(planner.monday, planner.history)


def groups(week):
    return {d.weekday(): p[0].session.kind for d, p in week.days.items()}


def do(store, n, parts=None):
    """Follow the plan of that day, or do something else."""
    day = MONDAY + timedelta(days=n)
    if parts:
        train(store, day, "run", parts)
    else:
        for planned in plan(store, n).days.get(day, []):
            follow(store, planned.session, day)


def told(store, n):
    metrics = Metrics(store, MONDAY + timedelta(days=n))
    remember(metrics)
    return {d.day.weekday(): d for d in followed(metrics)}


def test_the_plan_of_this_person(person):
    kinds = groups(plan(person, 0))
    assert [n for n, kind in kinds.items() if is_hard(kind)] == [1, 4]
    assert kinds[6] == "long" and set(kinds) == {0, 1, 2, 4, 6}


def test_somebody_who_follows_it(person):
    first = plan(person, 0)
    for n in range(6):
        do(person, n)
    days = told(person, 5)
    assert {n: (d.how, d.change) for n, d in days.items()} == dict.fromkeys(
        (0, 1, 2, 4), ("As planned", None)
    )
    assert groups(plan(person, 5))[6] == "long"
    assert days[1].planned.endswith(
        f"{round(first.days[MONDAY + timedelta(1)][0].session.seconds / 60)} min"
    )


def test_the_long_session_stays_where_it_is_after_a_hard_one(person):
    """It used to jump to the day after a hard session that was done."""
    before = groups(plan(person, 0))
    for n in range(2):
        do(person, n)
    assert groups(plan(person, 2)) == {n: k for n, k in before.items() if n >= 2}


def test_a_missed_hard_session_moves_and_says_so(person):
    do(person, 0)
    days = told(person, 2)
    assert days[1].how == "Nothing came in"
    assert days[1].change.startswith("the hard session moves to ")
    # The words agree with the plan that is on the screen.
    now = groups(plan(person, 2))
    moved_to = days[1].change.split(" moves to ")[1].split(" ")[0][:3].lower()
    assert is_hard(now[[*WEEKDAYS].index(moved_to)])
    assert 2 not in days, "the day is not over"


def test_easy_instead_of_hard(person):
    do(person, 0)
    do(person, 1, EASY)
    found = told(person, 1)[1]
    assert found.how == "Easier than planned" and "the hard session moves to" in found.change
    assert sentence(found).startswith("Easier than planned, so the hard session moves to ")


def test_three_changes_make_one_short_sentence(person):
    do(person, 0)
    do(person, 2, EASY)
    assert sentence(told(person, 2)[2]) == (
        "Easier than planned, so the hard session moves to Thursday, the other hard one from Friday"
        " to Sunday and the long session from Sunday to Friday."
    )


def test_hard_instead_of_easy(person):
    do(person, 0, HARD)
    found = told(person, 0)[0]
    assert found.how == "Harder than planned" and "hard session of Tuesday" in found.change
    assert 1 not in {n for n, kind in groups(plan(person, 1)).items() if is_hard(kind)}


def test_on_a_rest_day_and_another_sport(person):
    for n in range(3):
        do(person, n)
    do(person, 3, EASY)
    assert (told(person, 3)[3].planned, told(person, 3)[3].how) == (None, "Extra, on a rest day")


def test_another_sport(person):
    train(person, MONDAY, "ride", ((3600, 0.6),))
    assert told(person, 0)[0].how == "Another sport than planned"


def test_shorter(person):
    do(person, 0, ((1200, 0.75),))
    assert told(person, 0)[0].how == "Shorter than planned"


def test_longer(person):
    do(person, 0)
    do(person, 1)
    do(person, 2, ((5400, 0.72),))
    assert told(person, 2)[2].how == "Longer than planned"


@pytest.mark.parametrize("done", [(), (0, 1, 2)])
def test_missed_minutes_are_not_made_up_for(person, done):
    """Sessions used to get longer when others were missed or cut short."""
    whole = plan(person, 0)
    longest = {}
    for plans in whole.days.values():
        s = plans[0].session
        group = "hard" if is_hard(s.kind) else s.kind
        longest[group] = max(longest.get(group, 0), s.seconds / 60)
    for n in done:
        do(person, n, ((1200, 0.75),))
    late = plan(person, 3)
    for plans in late.days.values():
        s = plans[0].session
        assert s.seconds / 60 <= longest["hard" if is_hard(s.kind) else s.kind] + 1
    assert late.minutes < whole.minutes - 30


@pytest.mark.parametrize("minutes, counts", [(20, False), (55, True)])
def test_a_long_session_has_to_be_long(person, minutes, counts):
    day = MONDAY
    person.set_profile(
        on=day, advised={"kind": "long", "sport": "run", "title": "Long run", "minutes": 60}
    )
    do(person, 0, ((minutes * 60, 0.75),))
    assert (Planner(Metrics(person, day)).history[-1].kind == "long") is counts


def test_a_long_run_counts_without_opening_the_app(person):
    for n in range(5):
        do(person, n)
    # Not longer than usual, so only the plan of that day tells that it was the long one.
    do(person, 6, ((3000, 0.75),))
    metrics = Metrics(person, MONDAY + timedelta(days=6))
    assert Planner(metrics).history[-1].kind == "easy"
    remember(metrics)
    assert Planner(metrics).history[-1].kind == "long"
    assert followed(metrics)[-1].how == "As planned"
    assert Planner(Metrics(person, metrics.today)).history[-1].kind == "long", "it is kept"


def test_nothing_about_days_before_the_first_plan(store):
    today = MONDAY + timedelta(days=3)
    for n in range(-30, 4):
        train(store, MONDAY + timedelta(days=n), "run", EASY)
    details = {"sports": ["run"], "time": dict.fromkeys(WEEKDAYS, 60)}
    store.set_profile(on=today, threshold_pace=280, safety=HEALTHY, **details)
    metrics = Metrics(store, today)
    remember(metrics)
    assert followed(metrics) == [] and "advised" not in metrics.profile


def test_easier_by_the_advice_of_that_day(person):
    do(person, 0)
    easier = {"kind": "easy", "sport": "run", "title": "Easy run", "minutes": 40}
    person.set_profile(on=MONDAY + timedelta(days=1), advised=easier)
    do(person, 1, EASY)
    found = told(person, 1)[1]
    assert found.planned == "Easy run, 40 min" and found.how == "As advised that day"
    assert sentence(found).startswith("As advised that day. The hard session moves to ")


def test_a_race_added_later_does_not_change_what_was_planned(person):
    for n in range(2):
        do(person, n)
    before = told(person, 2)
    race = {"name": "Run", "day": "2026-12-06", "sport": "run", "km": 10, "main": True}
    person.set_profile(on=MONDAY + timedelta(days=2), races=[race])
    assert told(person, 2) == before


def test_a_light_last_week_is_mentioned(person):
    for n in range(7, 14):
        day = MONDAY + timedelta(days=n)
    planner = Planner(Metrics(person, day - timedelta(days=6)))
    week = planner.week(planner.monday, planner.history)
    assert week.why.startswith("Last week was a light one")
    assert "Last week was a light one" in as_text(planner, [week])


def test_the_first_day_counts_if_the_plan_was_seen(store):
    details = {"sports": ["run"], "time": dict.fromkeys(WEEKDAYS, 60)}
    store.set_profile(on=MONDAY, threshold_pace=280, safety=HEALTHY, **details)
    first = plan(store, 0).days[MONDAY][0].session
    noted = {"kind": first.kind, "sport": "run", "title": first.title, "minutes": 30}
    store.set_profile(on=MONDAY, advised=noted)
    assert told(store, 1)[0].how == "Nothing came in"
