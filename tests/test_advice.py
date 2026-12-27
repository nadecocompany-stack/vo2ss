"""Each rule by itself, and then whole weeks in which somebody follows the advice."""

import json
from datetime import date, timedelta

import make
import pytest

from vo2ss import library as lib
from vo2ss.advice import Advisor, advise, as_text
from vo2ss.cli import main
from vo2ss.metrics import Metrics
from vo2ss.store import Store

TODAY = date(2026, 11, 29)
HEALTHY = {"symptoms": False, "disease": False, "cleared": False}
HARD_RIDE = ((900, 0.5), (1500, 1.1), (600, 0.5))
SPEED = 4.0  # threshold, 4:10 per km


def ago(days):
    return TODAY - timedelta(days=days)


@pytest.fixture
def rider(store):
    """Four months of easy riding, every second day, last time the day before yesterday."""
    store.set_profile(
        ftp_w=250, max_hr=190, resting_hr=50, safety=HEALTHY, sports="ride", on=ago(120)
    )
    for days in range(2, 100, 2):
        make.workout(store, ago(days))
    return store


@pytest.fixture
def runner(store):
    store.set_profile(threshold_pace=250, max_hr=190, safety=HEALTHY, sports="run", on=ago(120))
    for days in range(2, 100, 2):
        make.workout(store, ago(days), sport="run", parts=((2700, 0.75),), top=SPEED)
    return store


def nights(store, days=80, last_week=60, last_night=7.5, pulse=50):
    dates = [ago(n).isoformat() for n in range(days)]
    answers = {
        "hrv": {
            "hrvSummaries": [
                {"calendarDate": d, "lastNightAvg": last_week if n < 7 else 58 + n % 5}
                for n, d in enumerate(dates)
            ]
        },
        "summary": {
            "data": [
                {"calendarDate": d, "heartRate": {"restingValue": pulse if n < 7 else 49 + n % 3}}
                for n, d in enumerate(dates)
            ]
        },
        "sleep": [
            {"calendarDate": d, "sleepTimeSeconds": 3600 * (7.5 if n else last_night)}
            for n, d in enumerate(dates)
        ],
    }
    for kind, answer in answers.items():
        store.save_health(kind, "2026-11", answer, TODAY)


def today(store, day=TODAY, **options):
    return advise(Metrics(store, day), **options)


def kind(store, **options):
    return today(store, **options)["session"]["kind"]


def why(store, **options):
    return " | ".join(r.text for r in today(store, **options)["reasons"])


# --- normal days


def test_a_rested_rider_gets_a_hard_session_with_watts(rider):
    advice = today(rider)
    assert advice["session"]["kind"] == "tempo"  # first of the goal "fitness"
    work = [s for s in advice["session"]["steps"] if s["name"] == "work"]
    assert work[0]["target"] == "200 to 225 W"
    assert advice["harder"]["kind"] == "threshold"
    assert advice["easier"]["kind"] == "easy"


def test_a_rested_runner_gets_a_pace(runner):
    session = today(runner)["session"]
    work = next(s for s in session["steps"] if s["name"] == "work")
    assert (session["kind"], work["target"]) == ("tempo", "4:44 to 4:29 per km")


@pytest.mark.parametrize(
    ("goal", "first"), [("short", "vo2max"), ("long", "threshold"), ("ftp", "threshold")]
)
def test_the_goal_decides(rider, goal, first):
    rider.set_profile(goal=goal, on=ago(1))
    assert kind(rider) == first


def test_what_was_missing_longest_comes_first(rider):
    for days, part in ((11, 0.85), (5, 0.98)):
        make.workout(rider, ago(days), sport="ride", parts=((900, 0.5), (1800, part)))
    assert kind(rider) == "vo2max"


def test_a_competitive_athlete_gets_no_tempo(rider):
    rider.set_profile(level="competitive", on=ago(1))
    assert kind(rider) == "threshold"


# --- safety


def test_no_hard_session_before_the_questions(rider):
    rider.db.execute("DELETE FROM profile WHERE key = 'safety'")
    advice = today(rider)
    assert lib.LEVEL[advice["session"]["kind"]] == lib.EASY
    assert advice["harder"] is None and "health questions" in advice["no_harder"]


@pytest.mark.parametrize(
    ("answers", "level"),
    [
        ({"symptoms": True, "disease": False, "cleared": False}, lib.REST),
        ({"symptoms": False, "disease": True, "cleared": False}, lib.EASY),
        ({"symptoms": True, "disease": True, "cleared": True}, lib.MODERATE),
    ],
)
def test_health_answers(rider, answers, level):
    rider.set_profile(safety=answers, on=TODAY)
    assert lib.LEVEL[kind(rider)] == level


@pytest.mark.parametrize("state", ["ill", "injured"])
def test_ill_or_injured_means_rest_whatever_is_asked(rider, state):
    rider.set_profile(feeling={"state": state, "fever": False}, on=TODAY)
    advice = today(rider, sport="run", minutes=90)
    assert advice["session"]["kind"] == "rest"
    assert advice["harder"] is None and advice["easier"] is None


def test_building_up_after_illness(rider):
    rider.set_profile(feeling={"state": "ill", "fever": True}, on=ago(9))
    rider.set_profile(feeling={"state": "well", "fever": False}, on=ago(5))
    # 4 days ill, but with fever, so 7 days back. Workouts in between do not matter.
    results = {}
    for day in range(5, -3, -1):
        advice = today(rider, ago(day))
        results[5 - day] = (advice["session"]["kind"], advice["session"]["minutes"])
        comeback = any("back after being ill" in r.text for r in advice["reasons"])
        assert comeback == (5 - day < 7)
        if comeback:
            assert lib.LEVEL[results[5 - day][0]] <= lib.EASY
            assert advice["harder"] is None or lib.LEVEL[advice["harder"]["kind"]] <= lib.EASY
    assert results[0][1] <= 30 and results[4][1] == 60
    assert lib.LEVEL[results[7][0]] >= lib.MODERATE


# --- history


def test_a_new_user_starts_easy(store):
    store.set_profile(safety=HEALTHY, sports="run", on=TODAY)
    advice = today(store)
    assert (advice["session"]["kind"], advice["session"]["minutes"]) == ("easy", 25)
    assert any("first run in 30 days" in n for n in advice["notes"])


def test_first_weeks_allow_one_moderate_session_a_week(store):
    store.set_profile(ftp_w=250, safety=HEALTHY, sports="ride", days_per_week=5, on=ago(20))
    for days in (2, 5, 8, 11, 14, 17):
        make.workout(store, ago(days))
    advice = today(store)
    assert advice["session"]["kind"] == "tempo" and advice["harder"] is None
    make.workout(store, ago(3), parts=((600, 0.5), (1500, 0.85)))
    assert lib.LEVEL[kind(store)] == lib.EASY


def test_no_days_per_week_claim_without_history(store):
    store.set_profile(ftp_w=250, safety=HEALTHY, sports="ride", on=ago(20))
    for days in (2, 4, 6):
        make.workout(store, ago(days))
    assert "until the app knows you better" in why(store) and kind(store) == "rest"


def test_six_days_a_week_is_fine_but_seven_is_not(rider):
    for days in range(3, 60, 2):
        make.workout(rider, ago(days))  # with the rides of the fixture: every day but yesterday
    assert kind(rider) != "rest"
    make.workout(rider, ago(1))
    assert "6 a week is what you are used to" in why(rider)
    assert kind(rider) == "rest"


@pytest.mark.parametrize("sport", ["run", "ride"])
def test_nothing_hard_without_any_data(store, sport):
    store.set_profile(safety=HEALTHY, on=TODAY)
    advice = today(store, sport=sport)
    assert advice["session"]["kind"] == "easy" and advice["harder"] is None


def test_the_options_are_really_different(rider):
    for goal in ("fitness", "short", "long", "ftp"):
        for level in ("beginner", "recreational", "competitive"):
            rider.set_profile(goal=goal, level=level, on=TODAY)
            advice = today(rider)
            options = [advice[k] for k in ("session", "easier", "same", "harder") if advice[k]]
            assert len({o["title"] for o in options}) == len(options)


def test_easy_after_a_break(rider):
    rider.db.execute("DELETE FROM activity WHERE start > ?", (ago(14).isoformat(),))
    assert "16 days without training" in why(rider)
    assert kind(rider) == "easy"


def test_no_hard_running_without_running_habit(rider):
    make.workout(rider, ago(9), sport="run", parts=((1800, 0.75),), top=3.5)
    rider.set_profile(sports="both", threshold_pace=285, on=ago(9))
    assert lib.LEVEL[kind(rider, sport="run")] == lib.EASY
    assert kind(rider, sport="ride") == "tempo"


# --- recovery


def test_low_hrv_means_easy_and_with_a_high_pulse_recovery(rider):
    nights(rider, last_week=60)
    assert kind(rider) == "tempo"
    nights(rider, last_week=48)
    assert kind(rider) == "easy"
    nights(rider, last_week=48, pulse=58)
    assert kind(rider) == "recovery"


def test_a_high_pulse_counts_when_there_is_no_hrv(rider):
    nights(rider, pulse=58)
    rider.save_health("hrv", "2026-11", {}, TODAY)
    assert "resting heart rate is high" in why(rider)
    assert kind(rider) == "easy"


def test_high_hrv_is_no_reason_to_hold_back(rider):
    nights(rider, last_week=75)
    assert kind(rider) == "tempo"


def test_one_short_night_makes_it_shorter_but_not_easier(rider):
    rider.set_profile(goal="long", on=ago(1))
    nights(rider)
    normal = today(rider)["session"]
    nights(rider, last_night=4.5)
    short = today(rider)["session"]
    assert short["kind"] == normal["kind"] == "threshold"
    assert short["minutes"] < normal["minutes"]


# --- spacing and balance


def test_no_two_hard_days_in_a_row(rider):
    make.workout(rider, ago(1), parts=HARD_RIDE)
    assert "Yesterday was hard" in why(rider)
    assert kind(rider) == "easy"


def test_two_hard_sessions_a_week_is_the_limit(rider):
    rider.set_profile(days_per_week=6, on=ago(1))
    make.workout(rider, ago(3), parts=HARD_RIDE)
    assert kind(rider) == "tempo"
    make.workout(rider, ago(5), parts=HARD_RIDE)
    assert "2 hard days" in why(rider)
    assert kind(rider) == "long"  # room for the long ride instead
    rider.set_profile(level="competitive", on=TODAY)
    assert lib.LEVEL[kind(rider)] == lib.HARD


def test_one_workout_a_day(rider):
    make.workout(rider, TODAY)
    advice = today(rider)
    assert advice["session"]["kind"] == "rest" and advice["harder"] is None
    assert "already trained today" in advice["reasons"][0].text


def test_never_seven_days_in_a_row(rider):
    rider.set_profile(days_per_week=6, on=ago(60))
    for days in (1, 3):
        make.workout(rider, ago(days))
    assert kind(rider) != "rest"
    make.workout(rider, ago(5))
    assert kind(rider) == "rest"


def test_no_more_days_than_you_are_used_to(store):
    store.set_profile(ftp_w=250, safety=HEALTHY, sports="ride", on=ago(60))
    for days in (2, 4, 6, 8, 11, 15, 18, 22, 25, 29, 32):  # twice a week until last week
        make.workout(store, ago(days))
    assert "3 a week is one more than you are used to" in why(store)
    assert kind(store) == "rest"
    store.set_profile(days_per_week=5, on=TODAY)
    assert kind(store) != "rest"
    store.set_profile(days_per_week=3, on=TODAY)
    assert "3 a week is what you chose" in why(store)


def test_hard_days_are_spread_over_both_sports(rider):
    rider.set_profile(sports="both", threshold_pace=250, on=ago(60))
    for days in (3, 9, 15, 21, 27):
        make.workout(rider, ago(days), sport="run", parts=((2400, 0.75),), top=SPEED)
    make.workout(rider, ago(5), parts=HARD_RIDE)
    rider.set_profile(days_per_week=6, on=TODAY)
    assert today(rider)["session"]["sport"] == "run"
    make.workout(rider, ago(4), sport="run", parts=((900, 0.6), (1500, 0.98)), top=SPEED)
    rider.set_profile(level="competitive", on=TODAY)
    assert today(rider)["session"]["sport"] == "ride"


def test_who_wants_both_gets_the_forgotten_sport_back(runner):
    runner.set_profile(ftp_w=250, sports="both", days_per_week=6, on=ago(1))
    advice = today(runner)
    assert advice["session"]["sport"] == "run"  # hard, so not in a sport without habit
    make.workout(runner, ago(1), sport="run", parts=((900, 0.6), (1500, 1.03)), top=SPEED)
    assert today(runner)["session"]["title"] == "Easy ride, 60 min"
    runner.set_profile(sports="run", on=TODAY)
    assert today(runner)["session"]["sport"] == "run"


def test_a_sport_you_never_chose_does_not_appear(runner):
    runner.db.execute("DELETE FROM profile WHERE key = 'sports'")
    make.workout(runner, ago(1), sport="run", parts=((900, 0.6), (1500, 1.03)), top=SPEED)
    assert today(runner)["session"]["sport"] == "run"


def test_too_little_easy_time_means_easy(rider):
    for days in range(9, 28, 2):
        make.workout(rider, ago(days), parts=((3600, 0.9),))
    assert "was easy" in why(rider)
    assert lib.LEVEL[kind(rider)] == lib.EASY


# --- limits


def test_no_run_goes_over_the_limit(runner):
    longest = 2700 * 0.75 * SPEED
    for minutes in (30, 60, 90, 180):
        advice = today(runner, minutes=minutes)
        for option in ("session", "easier", "same", "harder"):
            if advice[option] and advice[option]["steps"]:
                assert metres(advice[option]) <= longest * 1.1
    assert "Run 8.9 km at most" in why(runner)


def metres(session):
    """The distance somebody covers in the middle of each range."""
    total = 0
    for step in session["steps"]:
        if step["name"] == "recover":  # no target, so count a quick jog
            total += step["seconds"] * 0.65 * SPEED
            continue
        slow, fast = step["target"].removesuffix(" per km").split(" to ")
        speeds = [1000 / (int(p.split(":")[0]) * 60 + int(p.split(":")[1])) for p in (slow, fast)]
        total += step["seconds"] * sum(speeds) / 2
    return total * 0.995  # the paces are rounded to a second


def test_somebody_who_runs_very_little_still_runs(store):
    store.set_profile(threshold_pace=400, safety=HEALTHY, sports="run", on=ago(60))
    for days in range(2, 60, 3):
        make.workout(store, ago(days), sport="run", parts=((600, 0.77),), top=2.5)
    session = today(store)["session"]
    assert session["kind"] == "easy" and 10 <= session["minutes"] <= 11


def test_little_time_gives_a_short_session(rider):
    advice = today(rider, minutes=30)
    assert (advice["session"]["kind"], advice["session"]["minutes"]) == ("easy", 30)
    assert "not enough room for a tempo" in " ".join(r.text for r in advice["reasons"])


def test_without_power_or_pace_the_target_is_a_heart_rate(store):
    store.set_profile(max_hr=190, safety=HEALTHY, sports="ride", on=ago(60))
    for days in range(2, 60, 2):
        make.workout(store, ago(days), parts=((3600, 0),), hr=120)
    steps = today(store)["session"]["steps"]
    assert steps[0]["target"] == "under 149 bpm"
    assert next(s for s in steps if s["name"] == "work")["target"] is None


# --- the library


@pytest.mark.parametrize("sport", lib.SPORTS)
@pytest.mark.parametrize("name", [k for k in lib.LEVEL if k not in ("rest", "strength", "test")])
def test_every_session_fits_in_the_time(sport, name):
    built = [lib.build(sport, name, minutes) for minutes in range(5, 300)]
    assert built[0] is None and built[-1] is not None
    for minutes, session in zip(range(5, 300), built, strict=True):
        if session:
            assert 0 < session.seconds <= minutes * 60
            assert all(s.low < s.high for s in session.steps)


@pytest.mark.parametrize("sport", ["run", "ride"])
@pytest.mark.parametrize("name", ["tempo", "threshold", "vo2max", "short"])
def test_the_app_recognizes_its_own_hard_sessions(store, sport, name):
    """Also the shortest version, or the next day would be hard again."""
    top = SPEED if sport == "run" else 250
    store.set_profile(ftp_w=250, threshold_pace=250, on=TODAY)
    session = next(s for m in range(20, 90) if (s := lib.build(sport, name, m)))
    parts = [(s.seconds, (s.low + s.high) / 2) for s in session.steps]
    make.workout(store, ago(1), sport=sport, parts=parts, top=top)
    metrics = Metrics(store, TODAY)
    found = Advisor(metrics).kind_of(metrics.workouts[0])
    assert found == {"short": "vo2max"}.get(name, name)


@pytest.mark.parametrize("sport", ["run", "ride"])
@pytest.mark.parametrize("name", ["easy", "tempo", "threshold", "vo2max"])
def test_the_app_recognizes_its_sessions_by_heart_rate(store, sport, name):
    """Without this, somebody without power or pace gets the same session forever."""
    store.set_profile(max_hr=200, threshold_hr=175, on=TODAY)
    session = lib.build(sport, name, 60)
    parts = [(s.seconds, (s.low + s.high) / 2) for s in session.steps]
    easy, slope = (0.77, 0.72) if sport == "run" else (0.655, 0.53)

    def beats(part):  # from 83% of the threshold heart rate when easy to 100% at threshold
        return 175 * (0.83 + (part - easy) * slope)

    make.workout(store, ago(1), sport=sport, parts=parts, top=0, hr=beats)
    metrics = Metrics(store, TODAY)
    assert metrics.intensity_basis(metrics.workouts[0])[0] == "hr"
    assert Advisor(metrics).kind_of(metrics.workouts[0]) == (None if name == "easy" else name)


def test_an_easy_hour_with_a_few_hills_stays_easy(rider):
    make.workout(rider, ago(1), parts=((3000, 0.65), (600, 0.95), (3000, 0.65)))
    assert "Yesterday was hard" not in why(rider)


def test_an_hour_at_threshold_would_be_100():
    assert lib.build("ride", "threshold", 90).load < 100
    assert lib.build("ride", "easy", 60).load == pytest.approx(43, abs=1)


# --- whole weeks


@pytest.mark.parametrize("level", ["beginner", "recreational", "competitive"])
@pytest.mark.parametrize("sports", ["run", "ride", "both"])
def test_ten_weeks_of_following_the_advice(store, sports, level):
    """Whatever happens, the main promises hold on every day."""
    start = TODAY
    store.set_profile(
        ftp_w=250, threshold_pace=250, safety=HEALTHY, sports=sports, level=level, on=ago(40)
    )
    for days in range(1, 40, 3):
        sport = {"both": ("run", "ride")[days % 2]}.get(sports, sports)
        top = SPEED if sport == "run" else 250
        make.workout(store, ago(days), sport=sport, parts=((2400, 0.7),), top=top)

    most = {"beginner": 1, "recreational": 2, "competitive": 3}[level]
    kinds, runs = [], {}
    for n in range(70):
        day = start + timedelta(days=n)
        metrics = Metrics(store, day)
        advisor = Advisor(metrics)
        session, _, _ = advisor._choose(advisor.sport(), None)
        kinds.append(session.kind)
        if session.kind == "rest":
            continue
        top = SPEED if session.sport == "run" else 250
        parts = [(s.seconds, (s.low + s.high) / 2) for s in session.steps]
        if session.sport == "run":
            longest = max(
                (
                    w.distance_m
                    for w in metrics.workouts
                    if 0 < (day - w.day).days <= 30 and w.sport == "run"
                ),
                default=None,
            )
            runs[day] = session.metres(SPEED)
            assert longest is None or runs[day] <= longest * 1.1 + 1
        make.workout(store, day, sport=session.sport, parts=parts, top=top)

    levels = [lib.LEVEL[k] for k in kinds]
    for n in range(70):
        week = levels[n : n + 7]
        assert not (week[0] >= lib.MODERATE and week[1:2] and week[1] >= lib.MODERATE)
        assert sum(x >= lib.MODERATE for x in week) <= most
        assert len(week) < 7 or lib.REST in week
    trained = [sum(x > lib.REST for x in levels[n : n + 7]) for n in (0, 7)]
    assert max(trained) <= 4  # from 2 or 3 days a week, never straight to 6
    assert sum(x >= lib.MODERATE for x in levels) >= 7 * most  # it does train you
    assert "long" in kinds
    mix = Metrics(store, start + timedelta(days=69)).intensity()["shares"]
    assert mix["easy"] >= 0.70


# --- the commands


def test_commands(private_folder, capsys, monkeypatch):
    answers = iter(["perhaps", "no", "no"])
    monkeypatch.setattr("builtins.input", lambda _: next(answers))
    assert main(["safety"]) == 0
    assert main(["today"]) == 0
    out = capsys.readouterr().out
    assert "Today: Easy ride" in out and "judgement:" in out
    assert main(["feel", "ill", "--fever"]) == 0
    assert main(["today", "--json"]) == 0
    out = capsys.readouterr().out
    data = json.loads(out[out.index("{") :])
    assert data["session"]["kind"] == "rest" and data["reasons"][0]["evidence"]["link"]


def test_a_doctor_question_follows_a_yes(private_folder, capsys, monkeypatch):
    answers = iter(["yes", "no", "no"])
    monkeypatch.setattr("builtins.input", lambda _: next(answers))
    main(["safety"])
    assert "see a doctor" in capsys.readouterr().out
    with Store() as store:
        assert advise(Metrics(store))["session"]["kind"] == "rest"


@pytest.mark.parametrize("day", ["tomorrow", "2999-01-01", "1999-01-01"])
def test_feel_refuses_a_strange_day(day):
    with pytest.raises(SystemExit):
        main(["feel", "ill", "--since", day])


def test_text_puts_equal_intervals_on_one_line(rider):
    text = as_text(today(rider))
    assert text.count("work  ") == 1 and "2 × 12 min" in text
