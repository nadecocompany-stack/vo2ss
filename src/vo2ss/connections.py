"""What is connected and how far back to look. A place is connected when its key is there."""

from __future__ import annotations

import json
from datetime import date

import requests

from . import keys
from .keys import write_private
from .sources import garmin, mywhoosh
from .sources.common import SourceProblem
from .store import data_dir

DAYS = 180
PLACES = ("garmin", "intervals")


def _path():
    return data_dir() / "app.json"


def _saved() -> dict:
    try:
        saved = json.loads(_path().read_text())
    except (FileNotFoundError, ValueError):
        saved = {}
    return saved if isinstance(saved, dict) else {}


def change(**values) -> None:
    """Remember these. None forgets."""
    saved = _saved() | values
    write_private(_path(), json.dumps({k: v for k, v in saved.items() if v is not None}))


def state() -> dict:
    """For the screens, so never with a key in it."""
    saved = _saved()
    places = {
        place: {"days": DAYS, "everything": True} | (saved.get(place) or {})
        if keys.has_key(place)
        else None
        for place in PLACES
    }
    known, strava = (bool(saved.get(name)) for name in ("known", "ai_strava"))
    return {"known": known, "synced": saved.get("synced"), "ai_strava": strava} | places


def connect(place: str, key: str, days: int, everything: bool, today: date) -> None:
    """Try the key first, and keep it only if it works."""
    key = keys.checked(key) if key.strip() else keys.load_key(place)
    if place == "garmin":
        with garmin.connect(key) as client:
            try:
                client.search_activities(start=0, limit=1, start_date=today, end_date=today)
            except (garmin.GarminPersonalApiError, requests.RequestException) as error:
                raise SourceProblem(garmin.explain(error)) from error
    else:
        with mywhoosh.connect(key) as session:
            mywhoosh.check(session, today)
    keys.save_key(place, key)
    change(**{place: {"days": days, "everything": everything}})


def disconnect(place: str) -> None:
    keys.forget_key(place)
    change(**{place: None})


def forget_everything() -> None:
    for place in PLACES:
        keys.forget_key(place)
    _path().unlink(missing_ok=True)
