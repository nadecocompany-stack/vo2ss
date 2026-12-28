"""The screens ask everything in JSON, so these tests do that too."""

import json
import re
import sqlite3
from datetime import date, timedelta

import make
import pytest
import test_plan as T
from garmin_personal_api import HttpError

from vo2ss.keys import load_key, save_key
from vo2ss.webapp import ACTIONS, WebApp

TODAY = T.TODAY


@pytest.fixture
def app(tmp_path):
    app = WebApp(tmp_path / "web.db", today=TODAY)
    yield app
    app.store.db.close()


def ask(app, question, /, **args):
    return json.loads(app.call(question, json.dumps(args)))


def ready(app):
    T.meet(app.store, "half marathon")
    return app


def test_every_page_works_without_any_data(app):
    today = ask(app, "today")
    assert not today["ready"] and today["workouts"] == 0 and today["body"] == {}
    assert ask(app, "plan")["error"].endswith("when you have time in Settings")
    assert ask(app, "progress")["activities"] == 0
    assert ask(app, "settings")["profile"] == {}
    assert "error" not in ask(app, "export", start="2026-11-01", end="2026-11-30")


def test_pages_with_data(app):
    ready(app)
    today, plan = ask(app, "today"), ask(app, "plan", weeks=3)
    assert today["ready"] and today["advice"]["reasons"][0]["evidence"]["grade"]
    assert len(plan["weeks"]) == 3 and plan["today"] == str(TODAY)
    progress = ask(app, "progress", days=30)
    assert len(progress["fitness"]) == 30 and progress["fitness"][-1]["day"] == str(TODAY)
    assert all(w["day"] >= progress["from"] for w in progress["workouts"])


def test_no_answer_names_a_command(app):
    for friend in (None, *T.FRIENDS):
        if friend and app.store.activities():
            break
        if friend:
            T.meet(app.store, friend)
        for name in ("today", "plan", "progress", "settings"):
            assert "vo2ss " not in app.call(name)
    app.call("feel", '{"state": "ill"}')
    assert "vo2ss " not in app.call("plan") + app.call("today")


def test_details_are_checked_and_can_be_cleared(app):
    answer = ask(app, "save", ftp_w="9000", threshold_pace="4:75", age="30")
    assert set(answer["wrong"]) == {"ftp_w", "threshold_pace"}
    assert ask(app, "settings")["profile"] == {}  # all or nothing
    week = {"mon": 45, "sat": 90}
    answer = ask(app, "save", ftp_w="250", sports=["run", "strength"], time=week, days_per_week=2)
    profile = {"ftp_w": 250, "sports": ["run", "strength"], "time": week, "days_per_week": 2}
    assert answer["profile"] == profile
    assert "ftp_w" not in ask(app, "save", ftp_w="")["profile"]
    assert "error" in ask(app, "save", advised="x")


def test_races_holidays_and_weekly_sports(app):
    ready(app)
    day = str(date.today() + timedelta(days=60))
    assert "error" in ask(app, "race", name="", day=day, km=10)
    assert "error" in ask(app, "race", name="X", day="soon", km=10)
    assert "error" in ask(app, "race", name="X", day=day, km="far")
    assert ask(app, "race", name="City run", day=day, km="10") == {}
    assert "City run" in [r["name"] for r in ask(app, "settings")["profile"]["races"]]
    ask(app, "race", name="city RUN", remove=True)
    assert "City run" not in [r["name"] for r in ask(app, "settings")["profile"]["races"]]
    assert "error" in ask(app, "away", start=day, end=str(date.today()))
    ask(app, "away", start=day)
    assert [day, day] in ask(app, "settings")["profile"]["away"]
    ask(app, "away", start=day, remove=True)
    assert ask(app, "settings")["profile"]["away"] == []
    ask(app, "weekly", weekday="thu", name="football", minutes="90")
    fixed = {"thu": {"name": "Football", "minutes": 90}}
    assert ask(app, "settings")["profile"]["fixed"] == fixed
    ask(app, "weekly", weekday="thu", remove=True)
    assert ask(app, "settings")["profile"]["fixed"] == {}


def test_a_goal_with_a_time(app):
    ready(app)
    assert ask(app, "plan")["target"] is None
    assert "20:00" in ask(app, "target", km=5, time="soon", weeks=10)["error"]
    assert ask(app, "target", km="10", time="45:00", weeks="12") == {}
    goal = ask(app, "plan")["target"]
    assert goal["name"] == "10 km in 45:00" and goal["weeks"] == 12
    assert goal["often"] and goal["how"] and goal["steps"][-1]["day"] == goal["day"]
    assert all(r["evidence"]["grade"] for r in goal["reasons"])
    assert "vo2ss " not in app.call("plan")
    ask(app, "target", remove=True)
    assert ask(app, "plan")["target"] is None


def test_ill_and_well_again(app):
    ready(app)
    ask(app, "feel", state="ill", fever=True)
    today = ask(app, "today")
    assert today["state"] == "ill" and today["advice"]["session"]["kind"] == "rest"
    ask(app, "feel", state="well")
    assert ask(app, "today")["state"] == "well"


def test_doctor_only_counts_with_a_yes(app):
    ask(app, "safety", symptoms=False, disease=False, cleared=True)
    assert app.store.profile()["safety"]["cleared"] is False


def test_a_strange_question_gives_words_and_no_crash(app):
    assert "Unknown" in ask(app, "no_such_question")["error"]
    assert "error" in ask(app, "today", minutes=5)
    assert "error" in ask(app, "today", sport="golf")
    assert "error" in ask(app, "progress", days=0)
    assert not any(name.startswith("_") for name in ACTIONS)


# --- files


def test_import_goes_in_steps(app, tmp_path, monkeypatch):
    app.fixed_today = date(2026, 12, 1)
    path = tmp_path / "many.zip"
    days = [make.START + timedelta(days=n) for n in range(3)]
    path.write_bytes(make.zipped({f"{n}.fit": make.fit(start=d) for n, d in enumerate(days)}))
    monkeypatch.setattr("vo2ss.webapp.STEP_S", 60)
    data = path.read_bytes()
    answer = json.loads(app.take_in(path))
    assert (answer["busy"], answer["added"]) == (False, 3) and not path.exists()
    assert ask(app, "today")["workouts"] == 3
    path.write_bytes(data)
    assert json.loads(app.take_in(path))["known"] == 3


def test_a_job_can_be_stopped_and_keeps_what_it_has(app, monkeypatch):
    def steps(store, session, result, **_):
        for n in range(9):
            data = make.fit(start=make.START + timedelta(days=n))
            result.add_file(store, data, "a.fit", source="x", source_id=str(n))
            yield

    monkeypatch.setattr("vo2ss.webapp.mywhoosh.steps", steps)
    ticks = iter(range(1000))
    monkeypatch.setattr("vo2ss.webapp.clock.monotonic", lambda: next(ticks))
    save_key("intervals", "made-up-key")
    first = app.sync("intervals")
    assert first["busy"] and 0 < first["added"] < 9
    app.stop()
    assert not ask(app, "step")["busy"]
    assert len(app.store.activities()) == first["added"]


def test_a_wrong_file_is_said_in_words(app, tmp_path):
    bad = tmp_path / "a.zip"
    bad.write_bytes(b"no zip")
    assert "Damaged" in json.loads(app.take_in(bad))["error"] and not bad.exists()
    assert ask(app, "step")["busy"] is False


# --- the export


def test_export_has_the_numbers_and_nothing_private(app):
    ready(app)
    ask(app, "safety", symptoms=False, disease=True, cleared=True)
    first = TODAY - timedelta(days=20)
    answer = ask(app, "export", start=str(first), end=str(TODAY + timedelta(days=9)))
    text = answer["text"]
    assert answer["name"] == f"vo2ss-{first}-to-{TODAY + timedelta(days=9)}.md"
    rows = text.split("## Workouts")[1].split("```")[1].strip().splitlines()[2:]
    done = [w for w in app.metrics().workouts if w.day >= first]
    assert len(rows) == len(done) > 0 and len({r.count(",") for r in rows}) == 1
    assert rows[0].startswith(str(done[0].day))
    assert not re.search("disease|symptom|safety|source_id", text)
    assert "error" in ask(app, "export", start="2026-12-02", end="2026-12-01")
    assert "error" in ask(app, "export", start="", end="")


# --- the calendar


def events(text):
    lines = text.replace("\r\n ", "").split("\r\n")
    found, event = [], None
    for line in lines:
        if line == "BEGIN:VEVENT":
            event = {}
        elif line == "END:VEVENT":
            found.append(event)
            event = None
        elif event is not None and ":" in line:
            name, _, value = line.partition(":")
            event.setdefault(name, value)
    return found


def test_calendar_has_every_session_with_a_reminder(app):
    ready(app)
    text = ask(app, "calendar", weeks=4, at="07:30", remind=30)["text"]
    assert text.startswith("BEGIN:VCALENDAR\r\nVERSION:2.0") and text.endswith("END:VCALENDAR\r\n")
    assert all(len(line.encode()) <= 75 for line in text.split("\r\n"))
    planned = [s for w in ask(app, "plan", weeks=4)["weeks"] for s in w["sessions"]]
    planned = [s for s in planned if s["kind"] != "rest" and s["day"] >= str(TODAY)]
    sessions = [e for e in events(text) if "DTSTART" in e]
    assert len(sessions) == len(planned) > 5
    assert {e["DTSTART"][:8] for e in sessions} == {s["day"].replace("-", "") for s in planned}
    assert sessions[0]["DTSTART"].endswith("T073000") and sessions[0]["TRIGGER"] == "-PT30M"
    assert len({e["UID"] for e in events(text)}) == len(events(text))
    assert "TRIGGER" not in ask(app, "calendar", remind=None)["text"]
    assert "error" in ask(app, "calendar", at="late")


def test_calendar_two_sessions_on_a_day_do_not_overlap(app):
    T.meet(app.store, "all sports, much time")
    days = {}
    for e in events(ask(app, "calendar", weeks=4)["text"]):
        days.setdefault(e["DTSTART"][:8], []).append((e["DTSTART"], e["DTEND"]))
    double = [d for d in days.values() if len(d) > 1]
    assert double and all(a[1] <= b[0] for a, b in double)


def test_calendar_escapes_the_name_of_a_race(app):
    ready(app)
    race = {"name": "A; b, c\\d", "day": str(TODAY + timedelta(days=9)), "sport": "run", "km": 5}
    app.store.set_profile(on=TODAY, races=[race | {"main": False}])
    assert "SUMMARY:Race: A\\; b\\, c\\\\d\\, 5 km run" in ask(app, "calendar")["text"]


def test_calendar_starts_with_the_session_of_today(app):
    everyday = dict.fromkeys(T.WEEKDAYS, 60)
    app.store.set_profile(on=TODAY, sports=["run"], time=everyday, safety=T.HEALTHY)
    app.store.set_profile(on=TODAY, days_per_week=6)
    sessions = [s for w in ask(app, "plan", weeks=1)["weeks"] for s in w["sessions"]]
    assert sessions[0]["day"] == str(TODAY)
    assert events(ask(app, "calendar", weeks=1)["text"])[0]["DTSTART"][:8] == f"{TODAY:%Y%m%d}"


def test_a_week_that_went_differently(app):
    ready(app)
    app.fixed_today = date(2026, 12, 7)
    planned = {s["day"]: s for s in ask(app, "plan")["weeks"][0]["sessions"]}
    first = min(planned)
    app.fixed_today = date.fromisoformat(first) + timedelta(days=1)
    plan, today = ask(app, "plan"), ask(app, "today")
    missed = next(d for d in plan["followed"] if d["day"] == first)
    assert missed["planned"] and missed["text"].startswith("Nothing came in")
    # Today only tells about yesterday, and only if it changed something.
    assert today["changed"] == [d for d in plan["followed"] if d["change"] and d["day"] == first]
    ask(app, "feel", state="ill")
    assert ask(app, "today")["changed"] == []


def test_workouts_before_the_first_questions(app):
    """Somebody can connect a watch first, and tell the sports later."""
    T.train(app.store, TODAY - timedelta(days=1), "run", ((2400, 0.75),))
    assert ask(app, "today")["changed"] == []
    assert "error" in ask(app, "plan")


class Refuses:
    """A Garmin that says no to the first question."""

    status = 429

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def search_activities(self, **_):
        raise HttpError(status_code=self.status, method="GET", url="", response_text="private")


@pytest.mark.parametrize("status, words", [(429, "slow down"), (403, "refused"), (500, "500")])
def test_a_key_that_does_not_work_is_not_kept(app, monkeypatch, status, words):
    monkeypatch.setattr(Refuses, "status", status)
    monkeypatch.setattr("vo2ss.sources.garmin.connect", lambda key=None: Refuses())
    save_key("garmin", "the-key-from-before")
    answer = ask(app, "connect", place="garmin", key="a-new-made-up-key")
    assert words in answer["error"] and "private" not in answer["error"]
    assert load_key("garmin") == "the-key-from-before"


def test_connecting_and_disconnecting(app, monkeypatch, private_folder):
    monkeypatch.setattr("vo2ss.sources.mywhoosh.check", lambda session, today: None)
    assert ask(app, "state")["intervals"] is None
    assert "Paste your key" in ask(app, "connect", place="intervals")["error"]
    assert "look like a key" in ask(app, "connect", place="intervals", key="too short")["error"]
    assert "not connected" in ask(app, "sync", place="intervals")["error"]
    args = {"place": "intervals", "days": 90, "everything": False}
    assert ask(app, "connect", key="made-up-key-123", **args) == {}
    assert ask(app, "connect", **args) == {}  # the key is known now
    answer = app.call("state")
    assert json.loads(answer)["intervals"] == {"days": 90, "everything": False}
    assert "made-up-key" not in answer
    ask(app, "disconnect", place="intervals")
    assert (
        ask(app, "state")["intervals"] is None and not (private_folder / "intervals-key").exists()
    )


def test_a_copy_comes_back_whole(app, tmp_path):
    ready(app)
    before, copy = ask(app, "progress"), tmp_path / "copy.db"
    copy.write_bytes(app.backup())
    ask(app, "save", age="44")
    assert app.restore(copy) == {}
    assert "age" not in ask(app, "settings")["profile"]
    assert ask(app, "progress") == before


def _database(path, *lines):
    with sqlite3.connect(path) as db:
        for line in lines:
            db.execute(line)
    db.close()


def test_a_strange_copy_changes_nothing(app, tmp_path):
    ready(app)
    before, copy = app.call("progress"), tmp_path / "copy.db"
    whole = app.backup()

    def trap():
        copy.write_bytes(whole)
        act = "BEGIN DELETE FROM profile; END"
        _database(copy, f"CREATE TRIGGER t AFTER INSERT ON seen {act}")

    strange = [
        lambda: copy.write_bytes(b""),
        lambda: copy.write_bytes(b"SQLite format 3\0 but nothing more"),
        lambda: copy.write_bytes(whole[: len(whole) // 2]),
        lambda: _database(copy, "CREATE TABLE activity (id INTEGER)"),
        trap,
    ]
    for make_it in strange:
        copy.unlink(missing_ok=True)
        make_it()
        assert "not a copy" in app.restore(copy)["error"]
        assert not copy.exists() and app.call("progress") == before


def test_delete_everything(app, private_folder):
    ready(app)
    save_key("garmin", "made-up-key-123")
    (private_folder / "garmin-token.json").write_text("{}")
    ask(app, "remember", known=True, synced=True)
    assert "error" in ask(app, "delete_everything") and ask(app, "settings")["profile"]
    ask(app, "delete_everything", sure=True)
    assert ask(app, "settings")["profile"] == {} and ask(app, "today")["workouts"] == 0
    assert list(private_folder.iterdir()) == []


@pytest.mark.parametrize("strange", ["x", -1, [None], {"a": None}, True, {"calendarDate": 3}])
def test_a_new_form_of_health_data_does_not_lock_anybody_out(app, strange):
    ready(app)
    day = {"calendarDate": str(TODAY), "summaryDate": str(TODAY), "id": str(TODAY)}
    parts = ("heartRate", "movement", "sleepScores", "latestWeight", "sleepTimeSeconds")
    parts += ("sleepSecs", "stress", "calories", "intensityMinutes")
    broken = day | dict.fromkeys(parts, strange)
    for kind in ("sleep", "hrv", "summary", "weight", "vo2max", "wellness", "heart_avg"):
        app.store.save_health(kind, "2026-11", strange, TODAY)
        app.store.save_health(kind, "2026-12", [broken], TODAY)
    for page in ("today", "plan", "progress", "settings"):
        assert "error" not in ask(app, page)


def test_a_strange_name_adds_no_lines_to_the_calendar(app):
    ready(app)
    app.fixed_today = date.today()
    day = date.today() + timedelta(days=10)
    ask(app, "race", name="Run\r\nATTENDEE:mailto:a@example.com\rX", day=str(day), km="10")
    lines = re.split(r"[\r\n]+", ask(app, "calendar")["text"])
    assert any("mailto" in line for line in lines)
    assert not any(line.startswith(("ATTENDEE", "X;", "X\\")) or line == "X" for line in lines)


def test_a_ride_for_the_trainer(app):
    empty = ask(app, "ride")
    assert empty["ftp"] is None and empty["weight"] is None and empty["state"] == "well"
    ready(app)
    week = {"mon": 60, "sat": 90}
    ask(app, "save", ftp_w="250", weight_kg="70", sports=["run", "ride"], time=week)
    answer = ask(app, "ride")
    assert answer["ftp"] == 250 and answer["weight"] == 70
    assert answer["rides"]
    for session in answer["rides"].values():
        assert session["sport"] == "ride"
        assert all(s["watts"] == round(s["level"] * 250) for s in session["steps"])


def test_no_workout_for_the_trainer_when_ill(app):
    ready(app)
    ask(app, "feel", state="ill", fever=True)
    answer = ask(app, "ride")
    assert answer["rides"] == {} and answer["state"] == "ill"


def test_training_to_choose(app):
    ready(app)
    ask(app, "safety", symptoms=False, disease=False)
    ask(app, "save", ftp_w="250", weight_kg="70")
    training = ask(app, "ride")["training"]
    modules = {m["id"]: m for m in training["modules"]}
    assert training["blocked"] is None
    assert {m["group"] for m in modules.values()} == {"Roads", "Endurance", "Intervals", "FTP test"}
    assert modules["mountain"]["road"] == "summit" and modules["mountain"]["steps"] == []
    work = [s for s in modules["vo2max"]["steps"] if s["name"] == "work"]
    assert len(work) == 5 and work[0]["watts"] == 285
    assert all(s["watts"] is None for s in modules["sprints"]["steps"] if s["name"] == "work")
    ramp = [s["watts"] for s in modules["ramp"]["steps"] if s["name"] == "ramp"]
    assert ramp[:3] == [100, 120, 140]


def test_a_ramp_test_without_knowing_the_ftp(app):
    ask(app, "safety", symptoms=False, disease=False)
    modules = {m["id"]: m for m in ask(app, "ride")["training"]["modules"]}
    assert all(s["watts"] for s in modules["ramp"]["steps"])
    assert all(s["watts"] is None for s in modules["vo2max"]["steps"])


def test_health_decides_which_training_is_offered(app):
    ready(app)
    ask(app, "safety", symptoms=False, disease=True)
    training = ask(app, "ride")["training"]
    assert "doctor" in training["caution"]
    assert {m["id"] for m in training["modules"]} == {"flat", "recovery", "endurance"}
    ask(app, "safety", symptoms=True, disease=False)
    assert ask(app, "ride")["training"]["modules"] == []
    ask(app, "safety", symptoms=False, disease=False)
    ask(app, "feel", state="ill")
    assert ask(app, "ride")["training"]["blocked"].startswith("You are ill")
