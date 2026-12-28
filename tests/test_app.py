"""The program behind the screens: what it answers, and above all what it refuses."""

import http.client
import json
import plistlib
import stat
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import make
import pytest

from vo2ss import app as program
from vo2ss import shortcut


@pytest.fixture
def server(private_folder):
    server = program.Server(port=0)
    thread = threading.Thread(target=server.run)
    thread.start()
    yield server
    server.shutdown()
    thread.join()


def ask(server, path, body=b"{}", method="POST", **changed):
    headers = {"Host": server.address, "Authorization": f"Bearer {server.key}"}
    headers |= {name.replace("_", "-"): value for name, value in changed.items()}
    line = http.client.HTTPConnection(*server.server_address, timeout=10)
    line.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
    headers.setdefault("Content-Length", str(len(body)))
    for name, value in headers.items():
        if value is not None:
            line.putheader(name, value)
    line.endheaders(body)
    answer = line.getresponse()
    data = answer.read()
    line.close()
    return answer.status, data, answer.headers


def test_only_this_computer_can_reach_it(server):
    assert server.server_address[0] == "127.0.0.1"


@pytest.mark.parametrize(
    "changed, status",
    [
        ({}, 200),
        ({"Origin": "own"}, 200),
        ({"Authorization": None}, 401),
        ({"Authorization": "Bearer "}, 401),
        ({"Authorization": "Bearer wrong"}, 401),
        ({"Authorization": "Bearer \xe9"}, 401),
        ({"Origin": "https://evil.example"}, 403),
        ({"Origin": "null"}, 403),
        ({"Host": "evil.example"}, 403),
        ({"Host": "evil.example:8255"}, 403),
        ({"Host": None}, 403),
        ({"Content_Length": None}, 411),
        ({"Content_Length": "-1"}, 411),
        ({"Content_Length": "99999999"}, 413),
    ],
)
def test_who_may_ask(server, changed, status):
    if changed.get("Origin") == "own":
        changed = {"Origin": f"http://{server.address}"}
    got, data, headers = ask(server, "/api/settings", **changed)
    assert got == status and (status == 200) == (b"profile" in data)
    assert headers["Access-Control-Allow-Origin"] is None


def test_other_ways_of_asking_are_refused(server):
    for method in ("GET", "PUT", "OPTIONS", "DELETE"):
        status, data, headers = ask(server, "/api/settings", method=method)
        assert status in (404, 501) and b"profile" not in data
        assert headers["Access-Control-Allow-Origin"] is None


def test_pages_are_served_and_nothing_else(server, private_folder):
    for path, kind in (
        ("/", "text/html"),
        ("/app.js", "text/javascript"),
        ("/app.css", "text/css"),
    ):
        status, data, headers = ask(server, path, method="GET", Authorization=None)
        assert status == 200 and data and headers["Content-Type"].startswith(kind)
        assert "default-src 'none'" in headers["Content-Security-Policy"]
        assert server.key.encode() not in data
    outside = ["/../app.py", "/../../vo2ss/app.py", "/%2e%2e/app.py", "/brand", "/nothing.js"]
    outside += [
        f"/{private_folder}/app-key",
        f"//{private_folder}/vo2ss.db",
        "/a\0b",
        "/../web/../cli.py",
    ]
    outside += ["/brand/README.md"]
    for path in outside:
        assert ask(server, path.replace("\0", "%00"), method="GET")[0] == 404, path


def test_the_key_stays_the_same_and_private(private_folder):
    key = program.app_key()
    assert len(key) > 40 and program.app_key() == key
    assert stat.S_IMODE((private_folder / "app-key").stat().st_mode) == 0o600


def test_a_question_that_breaks_something_gets_an_answer(server):
    status, data, _ = ask(server, "/api/save", b"[1]")
    assert status == 500 and "failed" in json.loads(data)
    assert "Unknown question" in json.loads(ask(server, "/api/../quit")[1])["error"]
    assert ask(server, "/api/settings")[0] == 200


def test_a_file_comes_in_and_is_not_left_behind(server, private_folder):
    days = [make.START + timedelta(days=n) for n in range(3)]
    data = make.zipped({f"{n}.fit": make.fit(start=d) for n, d in enumerate(days)})
    answer = json.loads(ask(server, "/api/import_file?end=.zip", data)[1])
    while answer["busy"]:
        answer = json.loads(ask(server, "/api/step")[1])
    assert answer["added"] == 3
    for end in ("", ".db", "/../../x.zip", ".zip/x"):
        assert ask(server, f"/api/import_file?end={end}", data)[0] == 400
    assert "Damaged" in json.loads(ask(server, "/api/import_file?end=.zip", b"no zip")[1])["error"]
    assert ask(server, "/api/import_file?end=.zip", b"", Content_Length=str(10**15))[0] == 413
    assert not list(private_folder.glob("incoming-*"))


def test_a_copy_goes_out_and_comes_back(server, private_folder):
    ask(server, "/api/save", b'{"age": "31"}')
    copy = ask(server, "/api/backup")[1]
    ask(server, "/api/save", b'{"age": "44"}')
    assert (
        "not a copy" in json.loads(ask(server, "/api/restore", b"SQLite format 3\0 x")[1])["error"]
    )
    assert json.loads(ask(server, "/api/settings")[1])["profile"]["age"] == 44
    assert json.loads(ask(server, "/api/restore", copy)[1]) == {}
    assert json.loads(ask(server, "/api/settings")[1])["profile"]["age"] == 31
    assert stat.S_IMODE((private_folder / "vo2ss.db").stat().st_mode) == 0o600
    assert not list(private_folder.glob("incoming-*"))


def test_many_questions_at_once(server):
    with ThreadPoolExecutor(12) as many:
        answers = many.map(lambda _: ask(server, "/api/progress")[0], range(12))
        assert list(answers) == [200] * 12


def test_starting_twice_and_after_a_change(server, monkeypatch):
    port = server.server_address[1]
    assert program.prepare(port) is True
    monkeypatch.setattr(program, "version", lambda: "newer")
    assert program.prepare(port) is False  # the old one is gone
    assert program.ask_running(port, "version") is None


def test_another_program_on_the_port_stays(server, monkeypatch):
    monkeypatch.setattr(program, "app_key", lambda: "of-somebody-else")
    with pytest.raises(program.NotStarted, match="Another program"):
        program.prepare(server.server_address[1])


def test_the_shortcut(tmp_path):
    app = shortcut.make(tmp_path)
    assert shortcut.make(tmp_path) == app  # again, after an update
    start = app / "Contents/MacOS/start"
    about = plistlib.loads((app / "Contents/Info.plist").read_bytes())
    assert about["LSArchitecturePriority"][0] == "arm64"  # or the Mac asks for Rosetta
    assert start.stat().st_mode & 0o111 and "vo2ss app --background" in start.read_text()
    (app / "Contents/Info.plist").write_text("something else")
    with pytest.raises(FileExistsError):
        shortcut.make(tmp_path)


def test_the_ride_page_can_open_chrome(server, monkeypatch):
    asked = []

    def run(command, **how):
        asked.append((command, how["input"]))
        return subprocess.CompletedProcess(command, len(asked) - 1)  # fails the second time

    monkeypatch.setattr(program.sys, "platform", "darwin")
    monkeypatch.setattr(program.subprocess, "run", run)
    assert json.loads(ask(server, "/api/open_chrome")[1]) == {}
    command, script = asked[0]
    assert "com.google.Chrome" in script and f"/#key={server.key}" in script
    assert server.key not in " ".join(command)  # others can list the running programs
    assert "Is it installed" in json.loads(ask(server, "/api/open_chrome")[1])["error"]
    assert ask(server, "/api/open_chrome", Authorization=None)[0] == 401
    assert len(asked) == 2
