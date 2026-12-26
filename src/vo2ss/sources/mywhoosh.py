"""MyWhoosh rides, through the user's own intervals.icu account.

MyWhoosh has no public API. It can send rides to intervals.icu, which gives
the original FIT file back.
"""

from __future__ import annotations

import time
from datetime import date

import requests

from ..store import Store
from .common import Result, SourceProblem

BASE = "https://intervals.icu/api/v1"
ME = "0"  # intervals.icu reads this as "the owner of the key"


def connect(key: str) -> requests.Session:
    session = requests.Session()
    session.auth = ("API_KEY", key)
    session.headers["User-Agent"] = "vo2ss"
    return session


def sync(
    store: Store,
    session: requests.Session,
    *,
    since: date,
    today: date | None = None,
    pause_s: float = 0.5,
) -> Result:
    result = Result()
    response = _get(
        session,
        f"{BASE}/athlete/{ME}/activities",
        params={"oldest": since.isoformat(), "newest": (today or date.today()).isoformat()},
    )
    try:
        rides = response.json()
    except ValueError as error:
        raise SourceProblem("intervals.icu sent an answer that cannot be read.") from error
    for ride in rides:
        if not _is_mywhoosh(ride):
            continue
        ride_id = str(ride["id"])
        if store.was_seen("mywhoosh", ride_id):
            result.known += 1
            continue
        try:
            data = _get(session, f"{BASE}/activity/{ride_id}/file").content
        except SourceProblem as problem:
            result.notes.append(str(problem))
            break
        if result.add_file(store, data, f"{ride_id}.fit", source="mywhoosh", source_id=ride_id):
            store.mark_seen("mywhoosh", ride_id)
        time.sleep(pause_s)
    return result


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
    if not response.ok:
        raise SourceProblem(f"intervals.icu answered with error {response.status_code}.")
    return response
