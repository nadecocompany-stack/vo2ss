"""Files the user has: single activities, a folder, or their Strava archive."""

from __future__ import annotations

import csv
import io
import zipfile
from collections.abc import Iterator
from pathlib import Path

from ..files import MAX_BYTES, FileProblem, is_activity_file
from ..store import Store
from .common import Result, SourceProblem, open_zip, zip_activities


def import_path(store: Store, path: Path) -> Result:
    result = Result()
    for _ in steps(store, path, result):
        pass
    return result


def steps(store: Store, path: Path, result: Result) -> Iterator[None]:
    """One activity file at a time, so that a screen can show how far it is."""
    path = path.expanduser()
    if path.is_dir():
        files = sorted(p for p in path.rglob("*") if p.is_file() and is_activity_file(p.name))
        for file in files:
            result.add_file(store, file.read_bytes(), file.name, source="file")
            yield
        return
    if not path.is_file():
        raise SourceProblem(f"Not found: {path}")
    if path.suffix.lower() == ".zip":
        yield from _import_zip(store, path, result)
        return
    result.add_file(store, path.read_bytes(), path.name, source="file")


def _import_zip(store: Store, path: Path, result: Result) -> Iterator[None]:
    try:
        archive = open_zip(path)
    except FileProblem as problem:
        raise SourceProblem(f"{path.name}: {problem}") from problem
    with archive:
        # A Strava archive is the only ZIP with this list in it.
        is_strava = "activities.csv" in archive.namelist()
        listed = _strava_list(archive) if is_strava else {}
        for name, data in zip_activities(archive, result):
            source_id, sport = listed.get(name, (None, ""))
            result.add_file(
                store,
                data,
                name,
                source="strava" if is_strava else "file",
                source_id=source_id,
                sport=sport,
            )
            yield


def _strava_list(archive: zipfile.ZipFile) -> dict[str, tuple[str, str]]:
    """File name to activity number and sport. Empty if the headers are not in English."""
    if archive.getinfo("activities.csv").file_size > MAX_BYTES:
        return {}
    try:
        text = archive.read("activities.csv").decode("utf-8-sig", errors="replace")
        return {
            row["Filename"]: (row["Activity ID"], row.get("Activity Type") or "")
            for row in csv.DictReader(io.StringIO(text))
            if row.get("Filename") and row.get("Activity ID")
        }
    except Exception:  # the workouts can still be read without this list
        return {}
