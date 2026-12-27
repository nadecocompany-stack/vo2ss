#!/usr/bin/env python3
"""Stands in for Ollama: the same questions and answers, without a model.

What it says depends on the question. "FAKE_MODELS" is the file with the models it has.
"""

import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

assert sys.argv[1:] == ["serve"]
host, port = os.environ["OLLAMA_HOST"].split(":")
models = Path(os.environ["FAKE_MODELS"])


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def answer(self, *parts, pause=0.0):
        self.send_response(200)
        self.end_headers()
        for part in parts:
            self.wfile.write(json.dumps(part).encode() + b"\n")
            self.wfile.flush()
            time.sleep(pause)

    def do_GET(self):
        names = models.read_text().split() if models.exists() else []
        online = [{"name": "big:cloud", "remote_host": "https://ollama.com"}] if names else []
        self.answer({"version": "1", "models": [{"name": name} for name in names] + online})

    def do_POST(self):
        asked = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        with open(f"{models}-asked", "a") as file:
            file.write(json.dumps(asked) + "\n")
        if self.path == "/api/pull":
            size = {"status": "pulling", "total": 100}
            shares = [size | {"completed": done} for done in (40, 100)]
            self.answer({"status": "start"}, *shares, {"status": "success"}, pause=0.2)
            models.write_text(asked["model"])
            return
        question = asked["messages"][-1]["content"]
        if "broken" in question:
            return self.answer({"message": {"content": "Your "}}, {"error": "out of memory"})
        if "slow" in question:
            time.sleep(8)
        if "cut" in question:
            return self.answer({"message": {"content": "Your "}})
        if "long" in question:
            return self.answer(*[{"message": {"content": "word "}}] * 200, pause=0.1)
        words = ["You are **well**.\n\n", "- Your heart ", "<b>is</b> calm\n", "- You ran 9876 km"]
        self.answer(*({"message": {"content": word}} for word in words), {"done": True})


Path(f"{models}-pid").write_text(str(os.getpid()))
ThreadingHTTPServer((host, int(port)), Handler).serve_forever()
