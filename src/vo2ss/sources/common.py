"""Shared by all sources."""

from __future__ import annotations

import io
import zipfile
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import date, timedelta

from ..files import MAX_BYTES, FileProblem, is_activity_file, read_activity
from ..model import sport_family
from ..store import Store


class SourceProblem(Exception):
    """The source cannot continue. The message is for the user."""


@dataclass
class Result:
    added: int = 0
    known: int = 0
    skipped: list[str] = field(default_factory=list)  # "what: why"
    notes: list[str] = field(default_factory=list)

    def add_file(
        self,
        store: Store,
        data: bytes,
        name: str,
        *,
        source: str,
        source_id: str | None = None,
        sport: str = "",
    ) -> bool:
        """Read one file and save what is in it. Returns False if it could not be read."""
        try:
            activities = read_activity(data, name, source=source, source_id=source_id)
        except FileProblem as problem:
            self.skipped.append(f"{name}: {problem}")
            return False
        for activity in activities:
            if activity.sport == "other" and sport:
                activity.sport = sport_family(sport)
            if store.add(activity):
                self.added += 1
            else:
                self.known += 1
        return True


def open_zip(data) -> zipfile.ZipFile:
    try:
        return zipfile.ZipFile(io.BytesIO(data) if isinstance(data, bytes) else data)
    except Exception as error:  # a damaged ZIP can fail in many ways
        raise FileProblem("Damaged ZIP file") from error


def zip_activities(archive: zipfile.ZipFile, result: Result) -> Iterator[tuple[str, bytes]]:
    """Yield the activity files in a ZIP. Nothing is unpacked to disk."""
    for info in archive.infolist():
        if info.is_dir() or not is_activity_file(info.filename):
            continue
        if info.file_size > MAX_BYTES:
            result.skipped.append(f"{info.filename}: File is too large")
            continue
        try:
            yield info.filename, archive.read(info)
        except Exception:  # damaged, locked, or packed in a way we cannot read
            result.skipped.append(f"{info.filename}: Damaged or locked in the ZIP")


def months(since: date, today: date) -> Iterator[tuple[date, date]]:
    """Whole months, so a saved month is always complete. The last one ends today."""
    first = since.replace(day=1)
    while first <= today:
        following = (first + timedelta(days=32)).replace(day=1)
        yield first, min(following - timedelta(days=1), today)
        first = following
