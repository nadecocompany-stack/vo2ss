"""One SQLite file in the user's own folder. Nothing here goes online."""

from __future__ import annotations

import json
import os
import sqlite3
import zlib
from datetime import date
from pathlib import Path

from .model import Activity
from .summary import VERSION as SUMMARY_VERSION
from .summary import summarize

SCHEMA = """
CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    sport TEXT NOT NULL,
    name TEXT NOT NULL,
    start TEXT NOT NULL,
    duration_s REAL NOT NULL,
    moving_s REAL,
    distance_m REAL,
    ascent_m REAL,
    avg_hr REAL,
    avg_power REAL,
    has_hr INTEGER NOT NULL,
    has_power INTEGER NOT NULL,
    streams BLOB NOT NULL,
    duplicate_of INTEGER REFERENCES activity(id),
    UNIQUE (source, source_id)
);
CREATE INDEX IF NOT EXISTS activity_start ON activity(start);

-- Remembers what a source already gave us, also when it held no activity.
CREATE TABLE IF NOT EXISTS seen (
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    note TEXT NOT NULL,
    PRIMARY KEY (source, source_id)
);

-- Garmin health data exactly as received, one row per kind and month.
CREATE TABLE IF NOT EXISTS health_raw (
    kind TEXT NOT NULL,
    month TEXT NOT NULL,
    fetched_on TEXT NOT NULL,
    json TEXT NOT NULL,
    PRIMARY KEY (kind, month)
);

-- Every change is kept with its day, so an old ride keeps the FTP of that time.
CREATE TABLE IF NOT EXISTS profile (
    key TEXT NOT NULL,
    set_on TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (key, set_on)
);

-- Calculated from the activity, so it can always be made again.
CREATE TABLE IF NOT EXISTS activity_summary (
    activity_id INTEGER PRIMARY KEY REFERENCES activity(id),
    version INTEGER NOT NULL,
    json TEXT NOT NULL
);
"""


def data_dir() -> Path:
    """The private folder for data and keys, outside the code on purpose."""
    path = Path(os.environ.get("VO2SS_HOME", "~/.vo2ss")).expanduser()
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    return path


class Store:
    def __init__(self, path: Path | str | None = None) -> None:
        path = path or data_dir() / "vo2ss.db"
        self.db = sqlite3.connect(path)
        if str(path) != ":memory:":
            os.chmod(path, 0o600)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(SCHEMA)

    def __enter__(self) -> Store:
        return self

    def __exit__(self, *_: object) -> None:
        self.db.close()

    # --- activities

    def add(self, activity: Activity) -> bool:
        """Save an activity. Returns False if this source already gave it."""
        a = activity
        with self.db:
            cursor = self.db.execute(
                "INSERT OR IGNORE INTO activity (source, source_id, sport, name, start, duration_s,"
                " moving_s, distance_m, ascent_m, avg_hr, avg_power, has_hr, has_power, streams)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    a.source,
                    a.source_id,
                    a.sport,
                    a.name,
                    a.start.isoformat(),
                    a.duration_s,
                    a.moving_s,
                    a.distance_m,
                    a.ascent_m,
                    a.average("hr"),
                    a.average("power"),
                    a.has_hr,
                    a.has_power,
                    zlib.compress(json.dumps(a.streams).encode()),
                ),
            )
        return cursor.rowcount == 1

    def activities(self, *, duplicates: bool = False) -> list[sqlite3.Row]:
        where = "" if duplicates else "WHERE duplicate_of IS NULL"
        return self.db.execute(
            "SELECT id, source, source_id, sport, name, start, duration_s, moving_s, distance_m,"
            " ascent_m, avg_hr, avg_power, has_hr, has_power, duplicate_of"
            f" FROM activity {where} ORDER BY start, id"
        ).fetchall()

    def streams(self, activity_id: int) -> dict[str, list]:
        row = self.db.execute(
            "SELECT streams FROM activity WHERE id = ?", (activity_id,)
        ).fetchone()
        if row is None:
            raise KeyError(activity_id)
        return json.loads(zlib.decompress(row["streams"]))

    def set_duplicates(self, duplicate_of: dict[int, int]) -> None:
        with self.db:
            self.db.execute("UPDATE activity SET duplicate_of = NULL")
            self.db.executemany(
                "UPDATE activity SET duplicate_of = ? WHERE id = ?",
                [(main, copy) for copy, main in duplicate_of.items()],
            )

    def summaries(self) -> dict[int, dict]:
        """The summary of every activity we use. Missing or outdated ones are made now."""
        wanted = {
            row["id"]: row["sport"]
            for row in self.db.execute(
                "SELECT a.id, a.sport FROM activity a LEFT JOIN activity_summary s"
                " ON s.activity_id = a.id AND s.version = ?"
                " WHERE a.duplicate_of IS NULL AND s.activity_id IS NULL",
                (SUMMARY_VERSION,),
            )
        }
        for activity_id, sport in wanted.items():
            summary = summarize(sport, self.streams(activity_id))
            with self.db:
                self.db.execute(
                    "INSERT OR REPLACE INTO activity_summary VALUES (?, ?, ?)",
                    (activity_id, SUMMARY_VERSION, json.dumps(summary)),
                )
        rows = self.db.execute("SELECT activity_id, json FROM activity_summary")
        return {row["activity_id"]: json.loads(row["json"]) for row in rows}

    # --- what was fetched before

    def was_seen(self, source: str, source_id: str) -> bool:
        return (
            self.db.execute(
                "SELECT 1 FROM seen WHERE source = ? AND source_id = ?", (source, source_id)
            ).fetchone()
            is not None
        )

    def mark_seen(self, source: str, source_id: str, note: str = "") -> None:
        with self.db:
            self.db.execute(
                "INSERT OR REPLACE INTO seen VALUES (?, ?, ?)", (source, source_id, note)
            )

    # --- health data

    def save_health(self, kind: str, month: str, data: object, fetched_on: date) -> None:
        with self.db:
            self.db.execute(
                "INSERT OR REPLACE INTO health_raw VALUES (?, ?, ?, ?)",
                (kind, month, fetched_on.isoformat(), json.dumps(data)),
            )

    def health_months(self, kind: str) -> dict[str, date]:
        """The saved months, each with the day it was fetched."""
        rows = self.db.execute("SELECT month, fetched_on FROM health_raw WHERE kind = ?", (kind,))
        return {row["month"]: date.fromisoformat(row["fetched_on"]) for row in rows}

    def health(self, kind: str) -> list:
        """Everything Garmin sent of one kind, oldest month first."""
        rows = self.db.execute("SELECT json FROM health_raw WHERE kind = ? ORDER BY month", (kind,))
        return [json.loads(row["json"]) for row in rows]

    # --- profile

    def profile(self) -> dict:
        return {key: history[-1][1] for key, history in self.profile_history().items()}

    def profile_history(self) -> dict[str, list[tuple[date, object]]]:
        """Every value with the day it was set, oldest first."""
        history: dict[str, list] = {}
        for row in self.db.execute("SELECT key, set_on, value FROM profile ORDER BY set_on"):
            value = (date.fromisoformat(row["set_on"]), json.loads(row["value"]))
            history.setdefault(row["key"], []).append(value)
        return history

    def set_profile(self, *, on: date | None = None, **values: object) -> None:
        day = (on or date.today()).isoformat()
        with self.db:
            self.db.executemany(
                "INSERT OR REPLACE INTO profile VALUES (?, ?, ?)",
                [(key, day, json.dumps(value)) for key, value in values.items()],
            )

    def forget(self, key: str) -> None:
        """Remove a detail with its history, so the app works it out from the data again."""
        with self.db:
            self.db.execute("DELETE FROM profile WHERE key = ?", (key,))
