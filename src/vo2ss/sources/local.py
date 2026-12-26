"""Files the user has: single activities, a folder, or their Strava archive."""

from __future__ import annotations

import csv
import io
import zipfile
from pathlib import Path

from ..files import FileProblem, is_activity_file
from ..store import Store
from .common import Result, SourceProblem, open_zip, zip_activities


def import_path(store: Store, path: Path) -> Result:
    path = path.expanduser()
    if path.is_dir():
        files = sorted(p for p in path.rglob("*") if p.is_file() and is_activity_file(p.name))
        result = Result()
        for file in files:
            result.add_file(store, file.read_bytes(), file.name, source="file")
        return result
    if not path.is_file():
        raise SourceProblem(f"Not found: {path}")
    if path.suffix.lower() == ".zip":
        return _import_zip(store, path)
    result = Result()
    result.add_file(store, path.read_bytes(), path.name, source="file")
    return result


def _import_zip(store: Store, path: Path) -> Result:
    result = Result()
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
    return result


def _strava_list(archive: zipfile.ZipFile) -> dict[str, tuple[str, str]]:
    """File name to activity number and sport. Empty if the headers are not in English."""
    text = archive.read("activities.csv").decode("utf-8-sig", errors="replace")
    return {
        row["Filename"]: (row["Activity ID"], row.get("Activity Type") or "")
        for row in csv.DictReader(io.StringIO(text))
        if row.get("Filename") and row.get("Activity ID")
    }
