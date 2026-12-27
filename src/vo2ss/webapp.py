"""The web app's way into the rules. Every question and every answer is plain JSON.

The pages in web/ only show what comes from here. They work nothing out themselves.
"""

from __future__ import annotations

import json
import sqlite3
import time as clock
from argparse import ArgumentTypeError
from collections.abc import Iterator
from dataclasses import asdict
from datetime import date, time, timedelta
from pathlib import Path

from . import report
from .details import (
    CHECKS,
    between,
    coming_day,
    one_of,
    past_day,
    remove_race,
    remove_target,
    set_away,
    set_fixed,
    set_race,
    set_target,
)
from .duplicates import refresh_duplicates
from .export import as_markdown
from .followed import as_json as followed_json
from .followed import followed, remember
from .ics import calendar
from .library import SPORTS
from .metrics import Metrics
from .plan import MOST_WEEKS, WEEKDAYS, NotReady, Planner, advice_for_today
from .plan import as_json as plan_json
from .progress import facts, finished, records, trends
from .recovery import latest
from .sources import garmin, local, mywhoosh
from .sources.common import Result, SourceProblem
from .sources.server import ServerClient
from .store import Store

STEP_S = 1.5  # after this the screen gets a turn
BODY = ("sleep_score", "sleep_h", "hrv", "resting_hr", "average_hr", "highest_hr")
BODY += ("body_battery", "steps")
# The rules name commands. In the web app these are places to go.
COMMANDS = {
    ": vo2ss setup": " in Settings",
    ": vo2ss safety": " in Settings",
    ": vo2ss feel well": " on Today",
}


class WebApp:
    def __init__(self, path: Path | str, today: date | None = None) -> None:
        self.path, self.fixed_today = Path(path), today
        self.store = Store(path)
        self.job: Iterator[None] | None = None
        self.result = Result()

    @property
    def today(self) -> date:
        return self.fixed_today or date.today()

    def metrics(self) -> Metrics:
        return Metrics(self.store, self.today)

    def call(self, name: str, args: str = "{}") -> str:
        """One question. A problem that the person can solve comes back as words."""
        ask = ACTIONS.get(name)
        try:
            if ask is None:
                raise ArgumentTypeError(f"Unknown question: {name}")
            answer = ask(self, **json.loads(args)) or {}
        except (ArgumentTypeError, SourceProblem, NotReady) as problem:
            answer = {"error": _plain(str(problem))}
        return _plain(json.dumps(answer, default=str, ensure_ascii=False))

    # --- the pages

    def show_today(self, sport: str | None = None, minutes: float | None = None) -> dict:
        m = self.metrics()
        if sport:
            sport = one_of(SPORTS)(sport)
        if minutes is not None:
            minutes = between(15, 600)(str(minutes))
        remember(m)
        advice = advice_for_today(self.store, m, sport=sport, minutes=minutes)
        advice["reasons"] = [asdict(reason) for reason in advice["reasons"]]
        state = (m.told("feeling", m.today) or {}).get("state", "well")
        yesterday = m.today - timedelta(days=1)
        changed = (
            [d for d in followed(m) if d.change and d.day >= yesterday] if state == "well" else []
        )
        body = {name: latest(m.health[name], m.today) for name in BODY}
        if body["steps"]:
            body["steps"]["goal"] = m.health["steps_goal"].get(body["steps"]["day"])
        return {
            "advice": advice,
            "state": state,
            "recovery": report.recovery(m.health, m.today),
            "body": {name: value for name, value in body.items() if value},
            "done": [_workout(m, w) for w in m.workouts if w.day == m.today],
            "sports": [s for s in m.told("sports", m.today) or SPORTS if s in SPORTS],
            "changed": followed_json(changed),
            "workouts": len(m.workouts),
            "ready": bool(m.told("sports", m.today) and m.told("time", m.today)),
        }

    def show_plan(self, weeks: int = 6) -> dict:
        m = self.metrics()
        remember(m)
        planner = Planner(m)
        # The warnings look at every run before the race, so always work out the whole way there.
        whole = planner.weeks()
        asked = int(between(1, MOST_WEEKS)(str(weeks)))
        if len(whole) < asked:
            whole = planner.weeks(asked)
        answer = plan_json(planner, whole)
        more = len(answer["weeks"]) > asked or asked < MOST_WEEKS
        answer |= {"today": self.today, "weeks": answer["weeks"][:asked], "more": more}
        return answer | {"followed": followed_json(followed(m))}

    def show_progress(self, days: int = 90) -> dict:
        m = self.metrics()
        days = int(between(7, 3650)(str(days)))
        first = m.today - timedelta(days=days - 1)
        answer = report.build(m, weeks=max(4, -(-days // 7)), days=days)
        answer["fitness"] = [d for d in answer["fitness"] if d["day"] >= first]
        answer["health"] = {
            name: [[day, value] for day, value in sorted(finished(m, name, first, m.today).items())]
            for name in m.health
        }
        answer["trends"], answer["records"] = trends(m, first), records(m)
        recent = [w for w in m.workouts if w.day >= first]
        answer["workouts"] = [_workout(m, w) for w in reversed(recent)]
        answer["from"] = first
        return answer

    def show_settings(self) -> dict:
        profile = {k: v for k, v in self.store.profile().items() if k != "advised"}
        m = self.metrics()
        return {
            "profile": profile,
            "found": report.found(m),
            "workouts": len(m.workouts),
            "first": min((w.day for w in m.workouts), default=None),
            "last": max((w.day for w in m.workouts), default=None),
            "nights": len(m.health["sleep_h"]),
        }

    # --- what the person tells

    def save(self, **changes) -> dict:
        """Details from the profile. Nothing filled in means: work it out from my data."""
        checked, wrong = {}, {}
        for key, value in changes.items():
            if key not in CHECKS:
                raise ArgumentTypeError(f"Unknown detail: {key}")
            if value in (None, "", [], {}):
                continue
            if isinstance(value, dict):
                value = ", ".join(f"{day} {minutes}" for day, minutes in value.items())
            elif isinstance(value, list):
                value = ",".join(value)
            try:
                checked[key] = CHECKS[key](str(value))
            except ArgumentTypeError as problem:
                wrong[key] = str(problem)
        if wrong:
            return {"wrong": wrong}
        for key in changes:
            if key not in checked:
                self.store.forget(key)
        self.store.set_profile(on=self.today, **checked)
        return self.show_settings()

    def safety(self, symptoms: bool, disease: bool, cleared: bool = False) -> None:
        cleared = bool(cleared) and (symptoms or disease)
        answers = {"symptoms": bool(symptoms), "disease": bool(disease), "cleared": cleared}
        self.store.set_profile(on=self.today, safety=answers)

    def feel(self, state: str, fever: bool = False, since: str | None = None) -> None:
        state = one_of(("ill", "injured", "well"))(state)
        day = past_day(since) if since else self.today
        self.store.set_profile(on=day, feeling={"state": state, "fever": bool(fever)})

    def race(self, name: str, day=None, km=None, sport="run", main=True, remove=False) -> None:
        name = name.strip()[:80]
        if remove:
            return remove_race(self.store, name)
        if not name:
            raise ArgumentTypeError("Give the race a name")
        distance = between(0.1, 1000)(str(km or ""))
        set_race(
            self.store, name, coming_day(day or ""), distance, one_of(SPORTS)(sport), bool(main)
        )

    def target(self, km="", time="", weeks="", remove=False) -> None:
        if remove:
            return remove_target(self.store, today=self.today)
        set_target(self.store, str(km), str(time), str(weeks), today=self.today)

    def away(self, start: str, end: str | None = None, remove: bool = False) -> None:
        if remove:
            return set_away(self.store, date.fromisoformat(start), None)
        first = coming_day(start)
        set_away(self.store, first, coming_day(end) if end else first)

    def weekly(self, weekday: str, name: str = "", minutes=None, remove: bool = False) -> None:
        weekday = one_of(WEEKDAYS)(weekday)
        if remove:
            return set_fixed(self.store, weekday)
        if not name.strip():
            raise ArgumentTypeError("Say what you do on that day")
        length = between(10, 600)(str(minutes or ""))
        set_fixed(self.store, weekday, name.strip()[:40], length)

    # --- files to take along

    def export(self, start: str, end: str) -> dict:
        try:
            first, last = date.fromisoformat(start), date.fromisoformat(end)
        except ValueError:
            raise ArgumentTypeError("Choose a first and a last day") from None
        if first > last:
            raise ArgumentTypeError("The last day comes before the first")
        return {
            "name": f"vo2ss-{first}-to-{last}.md",
            "text": as_markdown(self.metrics(), first, last),
        }

    def calendar(self, weeks: int = 4, at: str = "18:00", remind: int | None = 60) -> dict:
        try:
            start = time.fromisoformat(at)
        except ValueError:
            raise ArgumentTypeError("Choose a time, such as 18:00") from None
        weeks = int(between(1, MOST_WEEKS)(str(weeks)))
        remind = None if remind is None else int(between(0, 1440)(str(remind)))
        m = self.metrics()
        remember(m)
        text = calendar(Planner(m), weeks=weeks, at=start, remind=remind)
        return {"name": "vo2ss-plan.ics", "text": text}

    # --- getting data. A job runs in small steps, so the app stays usable.

    def sync_garmin(self, address: str, password: str, days: int = 180, session=None) -> dict:
        client = ServerClient(session or _session(), address, password)
        try:
            client.check()
        except garmin.HttpError as error:
            raise SourceProblem(garmin.explain(error)) from error
        since = self.today - timedelta(days=int(between(1, 3650)(str(days))))
        return self._start(
            lambda r: garmin.steps(self.store, client, r, since=since, today=self.today)
        )

    def sync_intervals(self, key: str, everything=False, days: int = 180, session=None) -> dict:
        session = session or _session()
        session.auth = ("API_KEY", key.strip())
        since = self.today - timedelta(days=int(between(1, 3650)(str(days))))
        return self._start(
            lambda r: mywhoosh.steps(
                self.store, session, r, since=since, today=self.today, everything=bool(everything)
            )
        )

    def import_file(self, path: str) -> dict:
        return self._start(lambda r: local.steps(self.store, Path(path), r))

    def _start(self, steps) -> dict:
        self.stop()
        self.result = Result()
        self.job = steps(self.result)
        return self.step()

    def step(self) -> dict:
        """Go on for a moment with the job. It also reads the new workouts, bit by bit."""
        until, busy = clock.monotonic() + STEP_S, self.job is not None
        try:
            while busy and clock.monotonic() < until:
                busy = next(self.job, self) is not self
        except (SourceProblem, sqlite3.Error):
            self.stop()
            raise
        if not busy:
            self.stop()
            refresh_duplicates(self.store)
        self.store.summaries()
        r = self.result
        return {
            "busy": busy,
            "added": r.added,
            "known": r.known,
            "skipped": r.skipped[:20],
            "skipped_count": len(r.skipped),
            "notes": r.notes,
        }

    def stop(self) -> None:
        if self.job is not None:
            self.job.close()
        self.job = None


def _session():
    import requests

    return requests.Session()


def _workout(m: Metrics, w) -> dict:
    load, basis = m.load(w)
    return {
        "day": w.day,
        "sport": w.sport,
        "minutes": round(w.seconds / 60),
        "km": round(w.distance_m / 1000, 1),
        "load": round(load),
        "basis": basis,
        "zones": m.zones(w),
        "climb": round(w.ascent_m),
        **facts(w),
    }


def _plain(text: str) -> str:
    for command, place in COMMANDS.items():
        text = text.replace(command, place)
    return text


ACTIONS = {
    "today": WebApp.show_today,
    "plan": WebApp.show_plan,
    "progress": WebApp.show_progress,
    "settings": WebApp.show_settings,
    "save": WebApp.save,
    "safety": WebApp.safety,
    "feel": WebApp.feel,
    "race": WebApp.race,
    "target": WebApp.target,
    "away": WebApp.away,
    "weekly": WebApp.weekly,
    "export": WebApp.export,
    "calendar": WebApp.calendar,
    "sync_garmin": WebApp.sync_garmin,
    "sync_intervals": WebApp.sync_intervals,
    "import_file": WebApp.import_file,
    "step": WebApp.step,
    "stop": WebApp.stop,
}
