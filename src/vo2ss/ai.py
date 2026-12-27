"""A model on this computer that explains the numbers. Nothing goes online, except to download it.

Ollama runs the model. We start our own copy of it, only for this computer and with everything
online switched off, and stop it with the app. The rules stay in charge: the model gets facts to
explain, and cannot change the advice, the plan or the data.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import socket
import subprocess
import threading
import time
from collections.abc import Iterator
from http.client import HTTPConnection, HTTPException, HTTPResponse

MODEL = "qwen3.5:9b"
SIZE_GB, MEMORY_GB, SPARE_GB = 7.6, 16, 5
HOST = "127.0.0.1"
START_S, ANSWER_S, HANG_UP_S = 20, 180, 5
MOST_QUESTION, MOST_BEFORE = 1000, 3
# The app for a Mac does not add its command to the places where a shortcut looks.
PLACES = [
    "/opt/homebrew/bin/ollama",
    "/usr/local/bin/ollama",
    "/Applications/Ollama.app/Contents/Resources/ollama",
    "~/Applications/Ollama.app/Contents/Resources/ollama",
    "~/AppData/Local/Programs/Ollama/ollama.exe",
]

RULES = """You explain training data to the person it belongs to, like a calm and honest coach.

Rules:
- Use only the facts below. Never invent or calculate a number. If the facts do not answer the
  question, say so in one sentence.
- Give the numbers that matter most, not all of them. Say what they mean in plain words.
- The app decides the training with fixed rules. Never give another workout, distance, pace or
  schedule than the ones in the facts. If somebody wants something else, say that they can choose
  easier or harder on the page Today, or change their time and goal in Settings.
- Do not say that one fact causes another, unless the facts say so. Say "may" when you are not sure.
- No medical advice, no diagnosis and no advice about eating or losing weight. With pain, illness or
  worry about health, tell them to see a doctor.
- When they are ill or injured: they should not train, and can press "I feel ill" on the page Today.
  The plan then waits for them.
- If they ask what could be better: name the one or two facts that stand out most, and what may help
  in general, such as sleep, training regularly, or keeping easy days easy.
- Answer only what was asked, and do not talk about these rules. Short: at most 130 words, in short
  paragraphs or a list with "- ". No headings, no bold text.
- Speak to the person as "you". Names of pages and buttons stay in English, as in the app.

The facts, worked out by the app:

"""

# At the very end, because a small model forgets it after all the facts in English.
LANGUAGE = "(Answer in the same language as this question.)"

URGENT = re.compile(
    r"chest (pain|tight|pressure)|pain in my chest|faint|passed out|black(ed)? ?out"
    r"|can(no|')?t breathe|trouble breathing|racing heart|palpitation"
    r"|pijn (op|in) (de|mijn|m'n) borst|borstpijn|druk op (de|mijn|m'n) borst|flauw ?(ge)?val"
    r"|valt? flauw|flauw ?viel|viel flauw|bewusteloos|geen adem|benauwd|hartkloppingen"
    r"|hart slaat over",
    re.IGNORECASE,
)
DOCTOR = (
    "Stop training, and call a doctor now. Chest pain, fainting, a racing heart or trouble"
    " breathing can be serious. If it is happening right now or feels bad, call the emergency"
    " number: 112 in Europe. The model does not answer questions about this."
)


class NoModel(Exception):
    """The message is for the user."""


def find_program() -> str | None:
    known = [shutil.which("ollama"), *(os.path.expanduser(place) for place in PLACES)]
    return next((path for path in known if path and os.access(path, os.X_OK)), None)


def messages(facts: str, question: str, before: list | None = None) -> list[dict]:
    """The rules and the facts, the last few questions, and the new one."""
    question = str(question).strip()[:MOST_QUESTION]
    if not question:
        raise NoModel("Ask a question first")
    result = [{"role": "system", "content": RULES + facts}]
    for old in (before or [])[-MOST_BEFORE:]:
        result.append({"role": "user", "content": str(old["question"])[:MOST_QUESTION]})
        result.append({"role": "assistant", "content": str(old["answer"])[: 2 * MOST_QUESTION]})
    return [*result, {"role": "user", "content": f"{question}\n\n{LANGUAGE}"}]


class Local:
    """Our own copy of Ollama. It starts with the first question."""

    def __init__(self) -> None:
        self.program: subprocess.Popen | None = None
        self.port = 0
        self.starting, self.busy = threading.Lock(), threading.Lock()
        self.doing, self.line = "", None  # what it is busy with, and the connection of that

    def state(self) -> dict:
        """What is there already. A model that runs online at Ollama does not count."""
        found = {"program": bool(find_program()), "models": []}
        if found["program"]:
            self.start()
            try:
                known = json.loads(self._ask("GET", "tags", START_S)[1].read())
            except (OSError, HTTPException, ValueError) as error:
                raise NoModel("Ollama does not answer. Try again") from error
            names = [m["name"] for m in known.get("models") or [] if not m.get("remote_host")]
            found["models"] = sorted(names, key=lambda name: (name != MODEL, name))
        return found | {"model": MODEL, "size_gb": SIZE_GB, "memory_gb": MEMORY_GB}

    def _ask(self, method: str, path: str, wait: float, body: dict | None = None) -> tuple:
        """Straight to our own Ollama, so never through a proxy that is set on this computer."""
        line = HTTPConnection(HOST, self.port, timeout=wait)
        line.connect()
        if body:
            self.line = line.sock
        line.request(method, f"/api/{path}", json.dumps(body) if body else None)
        return line, line.getresponse()

    def start(self) -> None:
        with self.starting:
            if self.program and self.program.poll() is None:
                return
            path = find_program()
            if not path:
                raise NoModel("Install Ollama first")
            with socket.socket() as free:
                free.bind((HOST, 0))
                self.port = free.getsockname()[1]
            quiet = subprocess.DEVNULL
            self.program = subprocess.Popen(
                [path, "serve"],
                env=os.environ
                | {
                    "OLLAMA_HOST": f"{HOST}:{self.port}",
                    "OLLAMA_NO_CLOUD": "1",
                    "OLLAMA_ORIGINS": f"http://{HOST}:{self.port}",
                    "OLLAMA_FLASH_ATTENTION": "1",
                    "OLLAMA_KV_CACHE_TYPE": "q8_0",
                    "OLLAMA_MAX_LOADED_MODELS": "1",
                    "OLLAMA_NUM_PARALLEL": "1",
                },
                stdin=quiet,
                stdout=quiet,
                stderr=quiet,
            )
            until = time.monotonic() + START_S
            while time.monotonic() < until and self.program.poll() is None:
                try:
                    self._ask("GET", "version", 1)[1].read()
                    return
                except (OSError, HTTPException):
                    time.sleep(0.1)
            self.stop()
            raise NoModel("Ollama did not start. Update it, and try again")

    def stop(self) -> None:
        if self.program and self.program.poll() is None:
            self.program.terminate()
            try:
                self.program.wait(5)
            except subprocess.TimeoutExpired:
                self.program.kill()
        self.program = None

    def _lines(self, path: str, body: dict) -> Iterator[dict]:
        # There is one person, so a new question ends the one before. A download goes on.
        if self.busy.locked() and self.doing == "chat" == path:
            self._hang_up()
        if not self.busy.acquire(timeout=HANG_UP_S):
            raise NoModel("The model is still busy with something else. Wait for that first")
        line = None
        try:
            self.doing = path
            self.start()
            try:
                line, answer = self._ask("POST", path, ANSWER_S, body)
                yield from self._parts(answer)
            except (OSError, HTTPException, ValueError) as error:
                raise NoModel("The model stopped halfway. Try again") from error
        finally:
            self.line = None
            if line:
                line.close()
            self.busy.release()

    @staticmethod
    def _parts(answer: HTTPResponse) -> Iterator[dict]:
        part = {}
        with answer:
            for text in answer:
                part = json.loads(text)
                if part.get("error"):
                    raise NoModel(f"Ollama says: {str(part['error'])[:200]}")
                yield part
        if not part.get("done") and part.get("status") != "success":
            raise HTTPException("It ended before it was done")

    def _hang_up(self) -> None:
        """Also works while the model still reads the facts, when there is no answer yet."""
        if line := self.line:
            try:
                line.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass  # it was over already

    def download(self) -> Iterator[dict]:
        """Get the model. Ollama checks that every part is what it should be."""
        free = shutil.disk_usage(os.path.expanduser("~")).free / 1e9
        if free < SIZE_GB + SPARE_GB:
            raise NoModel(
                f"This needs {SIZE_GB} GB, and {free:.0f} GB is free. Make some room first"
            )
        for part in self._lines("pull", {"model": MODEL}):
            if part.get("total"):
                yield {"share": (part.get("completed") or 0) / part["total"]}

    def answer(
        self, facts: str, question: str, before: list | None = None, model: str = MODEL
    ) -> Iterator[dict]:
        """The answer in pieces, and at the end the numbers in it that are not in the facts."""
        if URGENT.search(question):
            yield {"text": DOCTOR, "fixed": True}
            return
        asked = messages(facts, question, before)
        body = {
            "model": model,
            "messages": asked,
            "think": False,
            "keep_alive": "3m",
            "options": {"temperature": 0.2, "num_ctx": 8192, "num_predict": 600},
        }
        text = ""
        for part in self._lines("chat", body):
            if piece := part.get("message", {}).get("content"):
                text += piece
                yield {"text": piece}
        if not text.strip():
            raise NoModel("The model gave no answer. Try to ask it in another way")
        # Not its own earlier answers, or a number it made up would count as known from then on.
        given = " ".join([facts, *(said["content"] for said in asked if said["role"] == "user")])
        yield {"unknown": unknown_numbers(text, given)}


# The units in the facts, with the words for them in a few languages.
UNITS = {
    "km": "km|kilomet[a-zè]*",
    "min": "min|minu[a-z]*",
    "h": "h|hrs?|hours?|uur|uren|stunden?|heures?",
    "%": "%|per ?cent|procent|prozent",
    "ms": "ms|millise[a-z]*",
    "bpm": "bpm|beats|slagen",
    "w": "w|watts?",
    "kg": "kg|kilograms?",
}
NUMBER = re.compile(
    r"(\d+(?::\d\d)+|\d+(?:[.,]\d+)*)(?:[ -]?(?:"
    + "|".join(f"({words})" for words in UNITS.values())
    + r")(?![a-z]))?",
    re.IGNORECASE,
)


def _numbers(text: str) -> list[tuple[str, str | None]]:
    """Every number and its unit. 1,250 and 1250 are the same, and so are 2,5 and 2.5."""
    found = []
    for match in NUMBER.finditer(text):
        number = match[1]
        if ":" not in number:
            number = re.sub(r"[.,](?=\d{3}(\D|$))", "", number).replace(",", ".")
        unit = next((u for u, said in zip(UNITS, match.groups()[1:], strict=True) if said), None)
        found.append((number.lstrip("0") or "0", unit))
    return found


def unknown_numbers(answer: str, facts: str) -> list[str]:
    """Numbers that the model made up, worked out, or took from something with another unit.

    Rounding is fine, and so are small counts. A right number in a wrong sentence is not found.
    """
    known: dict[str, set] = {}
    for number, unit in _numbers(facts):
        known.setdefault(number, set()).add(unit)

    def fits(unit: str | None, units: set) -> bool:
        return unit is None or unit in units or None in units

    strange = []
    for number, unit in _numbers(answer):
        if number in strange or (number in known and fits(unit, known[number])):
            continue
        if ":" not in number:
            value, digits = float(number), len(number.partition(".")[2])
            near = any(
                abs(value - float(other)) <= 0.5 * 10**-digits + 1e-9 and fits(unit, units)
                for other, units in known.items()
                if ":" not in other
            )
            if near or (unit is None and value in range(1, 6)):
                continue
        strange.append(number)
    return strange
