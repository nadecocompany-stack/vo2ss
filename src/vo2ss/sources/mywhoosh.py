"""MyWhoosh rides, through the user's own intervals.icu account.

MyWhoosh has no public API. It can send rides to intervals.icu, which gives
the original FIT file back. Somebody who connected a watch there can also take
all workouts, sleep, HRV and resting heart rate from it.
"""

from __future__ import annotations

import time
from collections.abc import Iterator
from datetime import date, timedelta

import requests

from ..store import Store
from .common import Result, SourceProblem, months

BASE = "https://intervals.icu/api/v1"
ME = "0"  # intervals.icu reads this as "the owner of the key"


def connect(key: str) -> requests.Session:
    session = requests.Session()
    session.auth = ("API_KEY", key)
    session.headers["User-Agent"] = "vo2ss"
    return session


def check(session: requests.Session, today: date) -> None:
    """Does this key work?"""
    day = today.isoformat()
    _get(session, f"{BASE}/athlete/{ME}/activities", params={"oldest": day, "newest": day})


def sync(
    store: Store,
    session: requests.Session,
    *,
    since: date,
    today: date | None = None,
    pause_s: float = 0.5,
) -> Result:
    result = Result()
    for _ in steps(store, session, result, since=since, today=today or date.today()):
        time.sleep(pause_s)
    return result


def steps(
    store: Store,
    session: requests.Session,
    result: Result,
    *,
    since: date,
    today: date,
    everything: bool = False,
) -> Iterator[None]:
    """Fetch new rides in small steps. With everything, also other workouts and health data."""
    response = _get(
        session,
        f"{BASE}/athlete/{ME}/activities",
        params={"oldest": since.isoformat(), "newest": today.isoformat()},
    )
    try:
        rides = response.json()
    except ValueError as error:
        raise SourceProblem("intervals.icu sent an answer that cannot be read.") from error
    closed = 0
    for ride in rides:
        source = "mywhoosh" if _is_mywhoosh(ride) else "intervals"
        if source == "intervals" and not everything:
            continue
        if ride.get("source") == "STRAVA":
            closed += 1  # Strava does not let intervals.icu pass its workouts on.
            continue
        ride_id = str(ride["id"])
        if store.was_seen(source, ride_id):
            result.known += 1
            continue
        try:
            data = _get(session, f"{BASE}/activity/{ride_id}/file").content
        except NoFile:
            store.mark_seen(source, ride_id, "no file")
            result.skipped.append(f"intervals.icu {ride_id}: no file")
            continue
        except SourceProblem as problem:
            result.notes.append(str(problem))
            return
        if result.add_file(store, data, _file_name(ride), source=source, source_id=ride_id):
            store.mark_seen(source, ride_id)
        yield
    if closed:
        result.notes.append(
            f"{closed} workouts came to intervals.icu from Strava, and Strava keeps those closed."
            " Connect your watch to intervals.icu, or import your Strava archive."
        )
    if everything:
        yield from _fetch_wellness(store, session, since, today)


def _file_name(ride: dict) -> str:
    kind = str(ride.get("file_type") or "fit").lower()
    return f"{ride['id']}.{kind if kind in ('fit', 'gpx', 'tcx') else 'fit'}"


def _fetch_wellness(store, session, since: date, today: date) -> Iterator[None]:
    saved = store.health_months("wellness")
    for first, last in months(since, today):
        month = first.strftime("%Y-%m")
        if month in saved and saved[month] >= last + timedelta(days=7):
            continue
        answer = _get(
            session,
            f"{BASE}/athlete/{ME}/wellness",
            params={"oldest": first.isoformat(), "newest": last.isoformat()},
        )
        store.save_health("wellness", month, [_only_used(day) for day in answer.json()], today)
        yield


def _only_used(day: dict) -> dict:
    """intervals.icu also holds mood and other notes. Those stay there."""
    names = ("id", "hrv", "restingHR", "sleepSecs", "sleepScore", "weight")
    names += ("steps", "respiration", "vo2max")
    return {name: day.get(name) for name in names}


class NoFile(SourceProblem):
    """An activity typed in by hand has no file."""


def _is_mywhoosh(ride: dict) -> bool:
    return any(
        "mywhoosh" in str(ride.get(field) or "").lower()
        for field in ("source", "device_name", "external_id")
    )


def _get(session: requests.Session, url: str, **options) -> requests.Response:
    try:
        response = session.get(url, timeout=30, **options)
    except requests.RequestException as error:
        raise SourceProblem("intervals.icu could not be reached. Check your connection.") from error
    if response.status_code in (401, 403):
        raise SourceProblem("intervals.icu refused the key. Check it and save it again.")
    if response.status_code == 429:
        raise SourceProblem("intervals.icu asks to slow down. Run the sync again later.")
    if response.status_code in (404, 422) and url.endswith("/file"):
        raise NoFile("intervals.icu has no file for this activity.")
    if not response.ok:
        raise SourceProblem(f"intervals.icu answered with error {response.status_code}.")
    return response
