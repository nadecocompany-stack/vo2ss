"""The screens, served by a small program that only this computer can reach.

A browser lets every web page send questions to this computer, so each question must
carry a secret that only our own page knows, and must be asked at our own address.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

from .ai import Local, NoModel
from .keys import write_private
from .store import data_dir
from .webapp import WebApp

HOST, PORT = "127.0.0.1", 8255
PAGES = Path(__file__).parent / "web"
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
}
SAFETY = {
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self';"
    " font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none';"
    " form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
}
MOST_JSON = 1_000_000
STOP_AFTER_S = 8 * 3600  # without any question
START_S = 15
ENDINGS = re.compile(r"\.(fit|gpx|tcx)(\.gz)?|\.zip")


class NotStarted(Exception):
    """The message is for the user."""


def version() -> str:
    """Changes with every change in the program, so an old one that still runs is replaced."""
    here, total = Path(__file__).parent, hashlib.sha256()
    for path in sorted(here.rglob("*")):
        if path.suffix in {".py", *TYPES}:
            total.update(path.relative_to(here).as_posix().encode() + path.read_bytes())
    return total.hexdigest()[:8]


def app_key() -> str:
    """The secret between the page and the program. It stays the same, so a bookmark works."""
    path = data_dir() / "app-key"
    try:
        key = path.read_text().strip()
    except FileNotFoundError:
        key = ""
    if len(key) < 32:
        key = secrets.token_urlsafe(32)
        write_private(path, key)
    return key


class Server(ThreadingHTTPServer):
    daemon_threads = True
    # On Windows this would let two programs share one address.
    allow_reuse_address = os.name != "nt"

    def __init__(self, port: int = PORT, make=None) -> None:
        super().__init__((HOST, port), Handler)
        self.address = f"{HOST}:{self.server_address[1]}"
        self.key, self.version, self.used = app_key(), version(), time.monotonic()
        # One at a time and always in the same thread: there is one database.
        self.python = ThreadPoolExecutor(max_workers=1)
        self.ai = Local()  # takes long, so it stays out of that thread
        try:
            self.app = self.do(make or (lambda: WebApp(data_dir() / "vo2ss.db")))
        except BaseException:
            self.server_close()
            raise

    def do(self, work, *args):
        return self.python.submit(work, *args).result()

    def run(self) -> None:
        for left in data_dir().glob("incoming-*"):
            left.unlink(missing_ok=True)  # from a program that was cut off
        threading.Thread(target=self._stop_when_unused, daemon=True).start()
        try:
            self.serve_forever()
        finally:
            self.server_close()
            self.ai.stop()
            self.do(self.app.close)
            self.python.shutdown()

    def _stop_when_unused(self) -> None:
        while time.monotonic() - self.used < STOP_AFTER_S:
            time.sleep(60)
        self.shutdown()

    def handle_error(self, request, client_address) -> None:
        if not isinstance(sys.exception(), ConnectionError | TimeoutError):
            super().handle_error(request, client_address)


class Handler(BaseHTTPRequestHandler):
    server: Server
    protocol_version = "HTTP/1.1"
    timeout = 120

    def version_string(self) -> str:
        return "VO-2SS"

    def log_message(self, *_) -> None:
        """Nothing is written down."""

    # --- the pages, which hold nothing personal

    def do_GET(self) -> None:
        if not self._at_home():
            return
        path = PAGES / (urlsplit(self.path).path.lstrip("/") or "index.html")
        try:
            path = path.resolve(strict=True)
            known = path.is_relative_to(PAGES.resolve()) and path.suffix in TYPES
            data = path.read_bytes() if known else None
        except (OSError, ValueError):
            data = None
        if data is None:
            return self._send(404, b"Not found", TYPES[".txt"])
        self._send(200, data, TYPES[path.suffix])

    # --- the questions, which do

    def do_POST(self) -> None:
        if not self._at_home():
            return
        origin = self.headers.get("Origin")
        key = self.headers.get("Authorization", "").removeprefix("Bearer ").encode()
        if origin not in (None, f"http://{self.server.address}"):
            return self._refuse(403, "Another web page may not ask this")
        if not hmac.compare_digest(key, self.server.key.encode()):
            return self._refuse(401, "Open VO-2SS with its own shortcut")
        length = self.headers.get("Content-Length", "")
        if not length.isdecimal():
            return self._refuse(411, "The length is missing")
        self.server.used = time.monotonic()
        url = urlsplit(self.path)
        name = url.path.removeprefix("/api/")
        try:
            if name in ("import_file", "restore"):
                self._take_file(name, parse_qs(url.query), int(length))
            elif int(length) > MOST_JSON:
                self._refuse(413, "That is too much at once")
            else:
                self._answer(name, self.rfile.read(int(length)))
        except (ConnectionError, TimeoutError):
            raise
        except Exception as problem:  # a mistake of ours, for the page that shows these
            print(f"{name}: {type(problem).__name__}: {problem}", file=sys.stderr)
            self._json({"failed": f"{type(problem).__name__}: {problem}"[:600]}, 500)

    def _answer(self, name: str, args: bytes) -> None:
        app, do = self.server.app, self.server.do
        if name == "version":
            self._json({"version": self.server.version})
        elif name == "quit":
            self._json({})
            threading.Thread(target=self.server.shutdown).start()
        elif name == "open_chrome":
            self._json(open_in_chrome(self.server.server_address[1]))
        elif name in ("ai", "ai_model", "ai_ask"):
            self._ai(name, json.loads(args or b"{}"))
        elif name == "backup":
            self._send(200, do(app.backup), "application/octet-stream")
        else:
            text = do(app.call, name, args.decode() or "{}")
            self._send(200, text.encode(), "application/json")

    def _ai(self, name: str, args: dict) -> None:
        """The model on this computer. An answer comes word by word, each part on its own line."""
        ai = self.server.ai
        try:
            if name == "ai":
                return self._json(ai.state())
            if name == "ai_model":
                return self._lines(ai.download())
            facts = json.loads(self.server.do(self.server.app.call, "facts"))
            if "error" in facts:
                raise NoModel(facts["error"])
            self._lines(ai.answer(facts["text"], **args))
        except NoModel as problem:
            self._json({"error": str(problem)})

    def _lines(self, parts: Iterator[dict]) -> None:
        # When the page goes away, writing fails, and closing the parts makes the model stop too.
        with closing(parts):
            first = next(parts, {})  # until here a problem can still be the whole answer
            self.close_connection = True  # the end of the answer is the end of the connection
            self._start(200, "application/x-ndjson")
            self.end_headers()
            try:
                self._line(first)
                for part in parts:
                    self._line(part)
            except NoModel as problem:
                self._line({"error": str(problem)})
        self.server.used = time.monotonic()

    def _line(self, part: dict) -> None:
        self.wfile.write(json.dumps(part).encode() + b"\n")

    def _take_file(self, name: str, query: dict, length: int) -> None:
        """A file goes to the private folder first, as a Strava archive can be very large."""
        ending = query.get("end", [""])[0]
        if name == "import_file" and not ENDINGS.fullmatch(ending):
            return self._refuse(400, "Choose a FIT, GPX or TCX file, or a ZIP")
        folder = data_dir()
        if length > shutil.disk_usage(folder).free - 500_000_000:
            return self._refuse(413, "This computer has too little room left for that file")
        handle, path = tempfile.mkstemp(prefix="incoming-", suffix=ending or ".db", dir=folder)
        path = Path(path)
        try:
            with os.fdopen(handle, "wb") as file:
                while length and (part := self.rfile.read(min(length, 1 << 20))):
                    file.write(part)
                    length -= len(part)
            if length:
                raise ConnectionError("The file did not arrive whole")
            app = self.server.app
            if name == "restore":
                self._json(self.server.do(app.restore, path))
            else:  # the job reads it bit by bit, and throws it away at the end
                text = self.server.do(app.take_in, path)
                self._send(200, text.encode(), "application/json")
        except BaseException:
            path.unlink(missing_ok=True)
            raise

    # --- small things

    def _at_home(self) -> bool:
        """Another name for this computer is a trick to read along from a web page."""
        if self.headers.get("Host") == self.server.address:
            return True
        self._refuse(403, f"Open http://{self.server.address}")
        return False

    def _refuse(self, status: int, words: str) -> None:
        self.close_connection = True  # what was sent along stays unread
        self._json({"error": words}, status)

    def _json(self, answer: dict, status: int = 200) -> None:
        self._send(status, json.dumps(answer).encode(), "application/json")

    def _send(self, status: int, data: bytes, kind: str) -> None:
        self._start(status, kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _start(self, status: int, kind: str) -> None:
        self.send_response(status)
        for name, value in SAFETY.items():
            self.send_header(name, value)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", kind)
        if self.close_connection:
            self.send_header("Connection", "close")


# --- starting


def ask_running(port: int, name: str) -> dict | None:
    """Ask the VO-2SS that already runs. None: nothing runs there, or something else does."""
    headers = {"Authorization": f"Bearer {app_key()}"}
    request = Request(f"http://{HOST}:{port}/api/{name}", b"{}", headers, method="POST")
    try:
        with urlopen(request, timeout=5) as answer:
            return json.loads(answer.read(10_000))
    except (HTTPError, URLError, OSError, ValueError):
        return None


def _in_use(port: int) -> bool:
    with socket.socket() as probe:
        probe.settimeout(1)
        return probe.connect_ex((HOST, port)) == 0


def prepare(port: int) -> bool:
    """True if this version runs already. An older one makes room."""
    running = ask_running(port, "version") if _in_use(port) else None
    if running and running.get("version") == version():
        return True
    if running:
        ask_running(port, "quit")
        until = time.monotonic() + START_S
        while _in_use(port) and time.monotonic() < until:
            time.sleep(0.1)
    if _in_use(port):
        raise NotStarted(
            f"Another program uses port {port}. Try another one: vo2ss app --port {port + 1}"
        )
    return False


def show(port: int) -> None:
    # Behind the # it is not sent anywhere. The page keeps it and takes it out of the address.
    webbrowser.open(f"http://{HOST}:{port}/#key={app_key()}")


def open_in_chrome(port: int) -> dict:
    """For the Ride page: Safari and Firefox cannot talk to a trainer."""
    if sys.platform != "darwin":
        return {"error": "Make Chrome or Edge your usual browser, then open VO-2SS again"}
    address = f"http://{HOST}:{port}/#key={app_key()}"
    script = (
        f'tell application id "com.google.Chrome"\nopen location "{address}"\nactivate\nend tell'
    )
    try:
        # Given as input, so the secret does not show in the list of running programs.
        done = subprocess.run(
            ["osascript", "-"], input=script, text=True, capture_output=True, timeout=60
        )
    except (OSError, subprocess.TimeoutExpired):
        done = None
    if done and not done.returncode:
        return {}
    return {"error": "Chrome did not open. Is it installed, and may VO-2SS control it?"}


def run(port: int = PORT, browser: bool = True) -> None:
    """Start, and stay until Ctrl+C or until nobody used it for a long time."""
    if not prepare(port):
        server = Server(port)
        if browser:
            threading.Thread(target=show, args=(port,)).start()
        print(f"VO-2SS runs on http://{server.address}  (stop with Ctrl+C)", flush=True)
        # Being told to stop is a normal end, which also stops the model.
        signal.signal(signal.SIGTERM, lambda *_: sys.exit())
        server.run()
    elif browser:
        show(port)


def run_in_background(port: int = PORT) -> None:
    """For the shortcut: start if needed, open the browser, and be done."""
    if not prepare(port):
        command = [sys.executable, "-m", "vo2ss", "app", "--port", str(port), "--no-browser"]
        with open(data_dir() / "app.log", "w") as log:
            program = subprocess.Popen(
                command, stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True
            )
        until = time.monotonic() + START_S
        while not ask_running(port, "version"):
            if program.poll() is not None or time.monotonic() > until:
                raise NotStarted(f"VO-2SS did not start. See {data_dir() / 'app.log'}")
            time.sleep(0.1)
    show(port)
