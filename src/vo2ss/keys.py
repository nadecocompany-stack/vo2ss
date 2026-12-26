"""Personal keys, each in a file only the user can read."""

from __future__ import annotations

import os
from pathlib import Path

from .store import data_dir

WHERE = {
    "garmin": "https://connect.garmin.com/app/settings/personalApiToken",
    "intervals": "https://intervals.icu/settings (Developer Settings)",
}


class KeyMissing(Exception):
    pass


def _path(service: str) -> Path:
    if service not in WHERE:
        raise ValueError(f"Unknown service: {service}")
    return data_dir() / f"{service}-key"


def save_key(service: str, key: str) -> Path:
    key = key.strip()
    if not key:
        raise ValueError("Nothing was pasted, so no key was saved")
    if len(key.split()) > 1 or len(key) < 10:
        # Never repeat what was pasted: it may be another secret.
        raise ValueError("That does not look like a key. Copy only the key and try again")
    path = _path(service)
    # Created as private, so the key is never readable by others, not even briefly.
    path.unlink(missing_ok=True)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
        file.write(key)
    return path


def load_key(service: str) -> str:
    try:
        return _path(service).read_text().strip()
    except FileNotFoundError:
        raise KeyMissing(
            f"No {service} key yet. Make one at {WHERE[service]}, then run: vo2ss key {service}"
        ) from None
