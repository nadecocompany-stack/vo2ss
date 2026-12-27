"""The model on this computer: what it gets, what it may not do, and what happens without it."""

import http.client
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.request import Request, urlopen

import make
import pytest

from vo2ss import ai
from vo2ss import app as program
from vo2ss.brief import brief
from vo2ss.metrics import Metrics
from vo2ss.store import data_dir
from vo2ss.webapp import WebApp

TODAY = date(2026, 11, 29)
FAKE = Path(__file__).parent / "fake_ollama.py"


@pytest.fixture
def fake(tmp_path, monkeypatch):
    """A made-up Ollama. It gives the file with the names of its models."""
    folder = tmp_path / "bin"
    folder.mkdir()
    (folder / "ollama").write_text(f'#!/bin/sh\nexec "{sys.executable}" "{FAKE}" "$@"\n')
    (folder / "ollama").chmod(0o755)
    models = tmp_path / "models"
    models.write_text(ai.MODEL)
    monkeypatch.setenv("PATH", f"{folder}{os.pathsep}/usr/bin:/bin")
    monkeypatch.setenv("FAKE_MODELS", str(models))
    return models


@pytest.fixture
def local(fake):
    local = ai.Local()
    yield local
    local.stop()


def asked(models: Path) -> list[dict]:
    path = Path(f"{models}-asked")
    return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []


# --- the facts


def a_runner(store, source="garmin"):
    for week in range(6):
        for day in (0, 2, 5):
            when = TODAY - timedelta(days=week * 7 + day)
            make.workout(
                store, when, sport="run", parts=((2400, 0.7),), top=4, hr=140, source=source
            )


def test_the_facts_hold_the_advice_of_the_app():
    app = WebApp(data_dir() / "vo2ss.db", TODAY)
    a_runner(app.store)
    app.save(sports=["run"], time={"mon": 60, "wed": 60, "sat": 90}, goal="fitness")
    advice = json.loads(app.call("today"))["advice"]
    text = json.loads(app.call("facts"))["text"]
    assert f"Advice of the app: {advice['session']['title']}" in text
    assert all(reason["text"] in text for reason in advice["reasons"])
    assert "Everything: 12 workouts" in text and "Next week" in text
    app.close()


def test_the_facts_work_without_any_data():
    app = WebApp(data_dir() / "vo2ss.db", TODAY)
    text = json.loads(app.call("facts"))["text"]
    assert "No workouts" in text and "There is no plan yet" in text
    app.close()


def test_reading_the_facts_changes_nothing():
    app = WebApp(data_dir() / "vo2ss.db", TODAY)
    a_runner(app.store)
    before = app.store.profile_history()
    app.call("facts")
    assert app.store.profile_history() == before
    app.close()


def test_strava_stays_out_until_the_person_wants_it():
    app = WebApp(data_dir() / "vo2ss.db", TODAY)
    a_runner(app.store, source="strava")
    text = json.loads(app.call("facts"))["text"]
    assert "18 activities from Strava are left out" in text
    assert "No workouts in the last 4 weeks" in text and "Workouts of the last 2 weeks" not in text
    app.remember(ai_strava=True)
    text = json.loads(app.call("facts"))["text"]
    assert "left out" not in text and "Everything: 12 workouts" in text
    app.remember(ai_strava=False)
    assert "left out" in json.loads(app.call("facts"))["text"]
    app.close()


# --- the question


def test_the_model_gets_the_rules_the_facts_and_the_last_questions():
    old = [{"question": f"q{n}", "answer": f"a{n}"} for n in range(5)]
    parts = ai.messages("THE FACTS", " why? ", old)
    assert parts[0]["role"] == "system" and parts[0]["content"].endswith("THE FACTS")
    assert [p["content"] for p in parts[1:-1]] == ["q2", "a2", "q3", "a3", "q4", "a4"]
    assert parts[-1] == {"role": "user", "content": f"why?\n\n{ai.LANGUAGE}"}
    with pytest.raises(ai.NoModel):
        ai.messages("", "  ")


@pytest.mark.parametrize(
    "question",
    [
        "I have chest pain when I run, can I go on?",
        "Ik heb pijn op de borst tijdens het lopen",
        "I almost fainted yesterday",
        "I blacked out on the bike",
        "Ik viel flauw na de training",
        "Ik krijg geen adem en heb hartkloppingen",
    ],
)
def test_a_dangerous_sign_never_goes_to_the_model(local, fake, question):
    assert list(local.answer("facts", question)) == [{"text": ai.DOCTOR, "fixed": True}]
    assert local.program is None and not asked(fake)


def test_ordinary_questions_do_go_to_the_model():
    for question in ("Why is my chest strap reading high?", "How is my heart rate?", "Ben ik moe?"):
        assert not ai.URGENT.search(question)


@pytest.mark.parametrize(
    "answer, strange",
    [
        ("You ran 53.8 km at 6:14 per km", []),
        ("You ran 54 km, 53,8 to be exact", []),
        ("You took 8,302 steps, or 8302", []),
        ("In 2 of 3 weeks", []),
        ("You ran 61 km at 5:10", ["61", "5:10"]),
        ("That is 12% more", ["12"]),
        ("About 8300 steps", ["8300"]),
        ("Je liep 88 kilometer", ["88"]),
        ("Dat duurde 88 minuten, dus 88 min", []),
        ("Je hartslag was 163 slagen per minuut, 77 procent rustig", []),
        ("You slept 77 hours", ["77"]),
    ],
)
def test_numbers_that_are_not_in_the_facts_are_found(answer, strange):
    facts = "run 53.8 km, 6:14 per km, 8302 steps. other, 88 min, heart rate 163. 77% easy"
    assert ai.unknown_numbers(answer, facts) == strange


# --- the program that runs the model


def test_an_answer_comes_in_parts(local, fake):
    parts = list(local.answer("You ran 5 km", "How am I?"))
    assert "".join(p.get("text", "") for p in parts).startswith("You are **well**")
    assert parts[-1] == {"unknown": ["9876"]}
    [sent] = asked(fake)
    assert sent["model"] == ai.MODEL and sent["think"] is False


def test_a_number_it_made_up_before_stays_unknown(local):
    old = [{"question": "Hi", "answer": "You ran 9876 km"}]
    assert list(local.answer("facts", "Again", old))[-1] == {"unknown": ["9876"]}
    asked = "Did I run 9876 km?"
    assert list(local.answer("facts", asked))[-1] == {"unknown": []}


def test_a_proxy_on_this_computer_gets_nothing(local, monkeypatch):
    monkeypatch.setenv("HTTP_PROXY", "http://127.0.0.1:9")
    monkeypatch.setenv("NO_PROXY", "")
    assert len(list(local.answer("facts", "How am I?"))) == 5


def test_models_that_run_online_are_left_out(local, fake):
    fake.write_text(f"another:1b {ai.MODEL}")
    assert local.state()["models"] == [ai.MODEL, "another:1b"]


def test_getting_the_model(local, fake):
    fake.unlink()
    assert local.state()["models"] == []
    assert [p["share"] for p in local.download()] == [0.4, 1]
    assert local.state()["models"] == [ai.MODEL]


def test_no_download_without_room(local, fake, monkeypatch):
    monkeypatch.setattr(shutil, "disk_usage", lambda _: shutil._ntuple_diskusage(0, 0, 9e9))
    with pytest.raises(ai.NoModel, match="9 GB is free"):
        next(local.download())
    assert not asked(fake)


def test_without_ollama(local, monkeypatch):
    monkeypatch.setattr(ai, "find_program", lambda: None)
    assert local.state()["program"] is False
    with pytest.raises(ai.NoModel, match="Install Ollama"):
        next(local.answer("facts", "How am I?"))


def test_ollama_that_does_not_start(local, monkeypatch):
    monkeypatch.setattr(ai, "find_program", lambda: "/usr/bin/false")
    with pytest.raises(ai.NoModel, match="did not start"):
        local.state()


@pytest.mark.parametrize("question", ["a long story", "a slow start"])
def test_a_new_question_ends_the_one_before(local, question):
    local.start()
    with ThreadPoolExecutor() as pool:
        first = pool.submit(lambda: list(local.answer("facts", question)))
        until = time.monotonic() + 5
        while not local.line and time.monotonic() < until:
            time.sleep(0.01)
        time.sleep(0.2)
        begin = time.monotonic()
        assert next(local.answer("facts", "How am I?"))["text"]
        assert time.monotonic() - begin < 2
        with pytest.raises(ai.NoModel, match="halfway"):
            first.result()


def test_an_answer_that_is_cut_off_is_not_shown_as_whole(local):
    with pytest.raises(ai.NoModel, match="halfway"):
        list(local.answer("facts", "cut"))


def test_a_question_does_not_end_a_download(local, monkeypatch):
    monkeypatch.setattr(ai, "HANG_UP_S", 0.05)
    download = local.download()
    next(download)
    with pytest.raises(ai.NoModel, match="busy"):
        next(local.answer("facts", "How am I?"))
    assert list(download) == [{"share": 1}]


def test_it_starts_again_when_it_was_stopped(local):
    local.start()
    local.program.kill()
    local.program.wait()
    assert next(local.answer("facts", "How am I?"))["text"]


# --- through the server


@pytest.fixture
def server(private_folder, fake):
    server = program.Server(port=0)
    thread = threading.Thread(target=server.run)
    thread.start()
    yield server
    server.shutdown()
    thread.join()
    assert server.ai.program is None  # it stops with the app


def ask(server, name, args, **changed):
    headers = {"Authorization": f"Bearer {server.key}"} | changed
    line = http.client.HTTPConnection(*server.server_address, timeout=20)
    line.request("POST", f"/api/{name}", json.dumps(args), headers)
    return line, line.getresponse()


def lines(server, name, args):
    line, answer = ask(server, name, args)
    data = answer.read().splitlines()
    line.close()
    return [json.loads(part) for part in data]


def test_a_question_through_the_server(server):
    parts = lines(server, "ai_ask", {"question": "How am I?"})
    assert parts[0] == {"text": "You are **well**.\n\n"} and parts[-1] == {"unknown": ["9876"]}
    assert lines(server, "ai", {})[0]["models"] == [ai.MODEL]


def test_problems_come_as_words(server):
    [problem] = lines(server, "ai_ask", {"question": " "})
    assert problem == {"error": "Ask a question first"}
    parts = lines(server, "ai_ask", {"question": "broken"})
    assert parts == [{"text": "Your "}, {"error": "Ollama says: out of memory"}]


def test_the_model_stops_when_the_app_is_told_to_stop(private_folder, fake):
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        port = free.getsockname()[1]
    command = [sys.executable, "-m", "vo2ss", "app", "--port", str(port), "--no-browser"]
    app = subprocess.Popen(command, stdout=subprocess.PIPE)
    app.stdout.readline()
    request = Request(f"http://127.0.0.1:{port}/api/ai", b"{}")
    request.add_header("Authorization", f"Bearer {program.app_key()}")
    assert json.loads(urlopen(request).read())["models"] == [ai.MODEL]
    child = int(Path(f"{fake}-pid").read_text())
    os.kill(child, 0)  # it runs
    app.terminate()
    app.wait(20)
    app.stdout.close()
    with pytest.raises(ProcessLookupError):
        os.kill(child, 0)


def test_the_model_needs_the_key_too(server, fake):
    for name in ("ai", "ai_ask", "ai_model"):
        line, answer = ask(server, name, {"question": "Hi"}, Authorization="Bearer wrong")
        assert answer.status == 401
        line.close()
        line, answer = ask(server, name, {"question": "Hi"}, Origin="https://evil.example")
        assert answer.status == 403
        line.close()
    assert not asked(fake) and server.ai.program is None


def test_the_pages_stay_usable_and_leaving_stops_the_model(server):
    line, answer = ask(server, "ai_ask", {"question": "a long story"})
    answer.readline()
    begin = time.monotonic()
    assert "profile" in lines(server, "settings", {})[0]
    assert time.monotonic() - begin < 2
    answer.close()
    line.close()
    until = time.monotonic() + 5
    while server.ai.busy.locked() and time.monotonic() < until:
        time.sleep(0.05)
    assert lines(server, "ai_ask", {"question": "How am I?"})[0]["text"]


def test_the_facts_of_a_ride_say_what_was_measured(store):
    make.workout(store, TODAY, parts=((3600, 1),), top=200)
    text = brief(Metrics(store, TODAY))
    assert "ride, 60 min" in text and "Power over 20 min: 200 W" in text
