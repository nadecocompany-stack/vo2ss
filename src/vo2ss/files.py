"""Read FIT, GPX and TCX files."""

from __future__ import annotations

import gzip
import hashlib
import io
import math
import warnings
import zlib
from datetime import UTC, datetime, timedelta
from xml.etree import ElementTree

import fitdecode

from .model import Activity, build_streams, sport_family

MAX_BYTES = 200 * 1024 * 1024
SUFFIXES = (".fit", ".gpx", ".tcx")
YEARS = range(1990, 2101)  # outside these a clock was wrong


class FileProblem(Exception):
    """The file cannot be read as an activity. The message is for the user."""


def is_activity_file(name: str) -> bool:
    return name.lower().removesuffix(".gz").endswith(SUFFIXES)


def read_activity(
    data: bytes, name: str, *, source: str = "file", source_id: str | None = None
) -> list[Activity]:
    """Return the activities in one file. A multisport file holds more than one."""
    try:
        activities = _read(data, name, source, source_id)
    except FileProblem:
        raise
    except Exception as error:
        # A damaged file can break the readers anywhere, and must never stop the files after it.
        raise FileProblem("Damaged file") from error
    if any(a.start.year not in YEARS or a.end.year not in YEARS for a in activities):
        raise FileProblem("The date in this file cannot be right")
    return activities


def _read(data: bytes, name: str, source: str, source_id: str | None) -> list[Activity]:
    source_id = source_id or hashlib.sha256(data).hexdigest()[:32]
    if data[:2] == b"\x1f\x8b":
        data = _gunzip(data)
    kind = name.lower().removesuffix(".gz").rsplit(".", 1)[-1]
    if kind == "fit":
        activities = _read_fit(data, source, source_id)
    elif kind == "gpx":
        activities = _read_gpx(data, source, source_id)
    elif kind == "tcx":
        activities = _read_tcx(data, source, source_id)
    else:
        raise FileProblem("Not a FIT, GPX or TCX file")
    if not activities:
        raise FileProblem("No activity in this file")
    return activities


def _gunzip(data: bytes) -> bytes:
    try:
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:
            result = stream.read(MAX_BYTES + 1)
    except (OSError, EOFError, zlib.error) as error:
        raise FileProblem("Damaged .gz file") from error
    if len(result) > MAX_BYTES:
        raise FileProblem("File is too large")
    return result


# --- FIT -----------------------------------------------------------------


def _read_fit(data: bytes, source: str, source_id: str) -> list[Activity]:
    sessions, records = [], []
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            with fitdecode.FitReader(io.BytesIO(data)) as reader:
                for frame in reader:
                    if not isinstance(frame, fitdecode.FitDataMessage):
                        continue
                    if frame.name == "session":
                        sessions.append(frame)
                    elif frame.name == "record":
                        records.append(_fit_point(frame))
    except (fitdecode.FitError, ValueError, TypeError) as error:
        raise FileProblem("Damaged FIT file") from error

    activities = []
    for number, session in enumerate(sessions):
        start = _utc(_get(session, "start_time"))
        timer = _amount(session, "total_timer_time")
        duration = _amount(session, "total_elapsed_time") or timer
        if start is None or not duration:
            continue
        end = start + timedelta(seconds=duration)
        points = [p for p in records if p["time"] and start <= p["time"] <= end]
        activities.append(
            Activity(
                source=source,
                source_id=source_id if len(sessions) == 1 else f"{source_id}#{number + 1}",
                sport=_fit_sport(session),
                start=start,
                duration_s=float(duration),
                moving_s=timer,
                distance_m=_amount(session, "total_distance"),
                ascent_m=_amount(session, "total_ascent"),
                streams=build_streams(points, start),
            )
        )
    return activities


def _fit_sport(session) -> str:
    family = sport_family(_get(session, "sport"))
    # Garmin stores strength work as sport "training", sub sport "strength_training".
    if family in ("strength", "other"):
        sub_sport = sport_family(_get(session, "sub_sport"))
        return sub_sport if sub_sport == "strength" else "other"
    return family


def _fit_point(frame) -> dict:
    return {
        "time": _utc(_get(frame, "timestamp")),
        "hr": _amount(frame, "heart_rate"),
        "power": _amount(frame, "power"),
        "speed": _first(_amount(frame, "enhanced_speed"), _amount(frame, "speed")),
        "distance": _amount(frame, "distance"),
        "altitude": _first(_amount(frame, "enhanced_altitude"), _amount(frame, "altitude")),
        "cadence": _amount(frame, "cadence"),
    }


def _get(frame, field: str):
    return frame.get_value(field, fallback=None)


def _amount(frame, field: str) -> float | None:
    """A number, or None. A damaged file can hold a list or a word in the same place."""
    value = _get(frame, field)
    return value if isinstance(value, int | float) and math.isfinite(value) else None


def _first(*values):
    return next((v for v in values if v is not None), None)


def _utc(value: object) -> datetime | None:
    if not isinstance(value, datetime):
        return None
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


# --- GPX and TCX -----------------------------------------------------------


def _parse_xml(data: bytes) -> ElementTree.Element:
    # A document type can make a small file expand without limit, and no
    # training file needs one.
    if b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper():
        raise FileProblem("This XML file is not allowed")
    try:
        # Some Strava files start with spaces, which XML does not accept.
        return ElementTree.fromstring(data.strip())
    except ElementTree.ParseError as error:
        raise FileProblem("Damaged GPX or TCX file") from error


def _tag(element: ElementTree.Element) -> str:
    return element.tag.rsplit("}", 1)[-1].lower()


def _values(element: ElementTree.Element) -> dict[str, str]:
    """Every text inside a point, by tag name and without its namespace."""
    return {_tag(e): e.text.strip() for e in element.iter() if e.text and e.text.strip()}


def _read_gpx(data: bytes, source: str, source_id: str) -> list[Activity]:
    root = _parse_xml(data)
    tracks = [e for e in root if _tag(e) == "trk"]
    activities = []
    for number, track in enumerate(tracks):
        info = {_tag(e): (e.text or "").strip() for e in track}
        points, distance, previous = [], 0.0, None
        for element in (e for e in track.iter() if _tag(e) == "trkpt"):
            values = _values(element)
            position = (float(element.get("lat", "nan")), float(element.get("lon", "nan")))
            if previous:
                step = _metres(previous, position)
                distance += step if math.isfinite(step) else 0
            previous = position
            points.append(
                {
                    "time": _iso_time(values.get("time")),
                    "hr": _number(values.get("hr")),
                    "power": _number(_first(values.get("power"), values.get("pwr"))),
                    "cadence": _number(values.get("cad")),
                    "altitude": _number(values.get("ele")),
                    "distance": distance,
                }
            )
        activities += _from_points(
            points,
            sport=sport_family(info.get("type")),
            name=info.get("name", ""),
            source=source,
            source_id=source_id if len(tracks) == 1 else f"{source_id}#{number + 1}",
        )
    return activities


def _read_tcx(data: bytes, source: str, source_id: str) -> list[Activity]:
    found = [e for e in _parse_xml(data).iter() if _tag(e) == "activity"]
    activities = []
    for number, element in enumerate(found):
        points = []
        notes = next((e.text for e in element if _tag(e) == "notes" and e.text), "").strip()
        for point in (e for e in element.iter() if _tag(e) == "trackpoint"):
            values = _values(point)
            points.append(
                {
                    "time": _iso_time(values.get("time")),
                    "hr": _number(values.get("value")),
                    "power": _number(values.get("watts")),
                    "speed": _number(values.get("speed")),
                    "cadence": _number(_first(values.get("cadence"), values.get("runcadence"))),
                    "altitude": _number(values.get("altitudemeters")),
                    "distance": _number(values.get("distancemeters")),
                }
            )
        found_here = _from_points(
            points,
            sport=sport_family(element.get("Sport")),
            name=notes.split("\n")[0][:120],
            source=source,
            source_id=source_id if len(found) == 1 else f"{source_id}#{number + 1}",
        )
        # Only our own rides say this. The height from a GPS jumps too much to add up.
        climbed = next((e.text for e in element.iter() if _tag(e) == "climbed"), None)
        for activity in found_here:
            activity.ascent_m = _number(climbed)
        activities += found_here
    return activities


def _from_points(points: list[dict], *, sport, name, source, source_id) -> list[Activity]:
    times = [p["time"] for p in points if p["time"]]
    if len(times) < 2:
        return []
    start = min(times)
    distances = [p["distance"] for p in points if p["distance"] is not None]
    return [
        Activity(
            source=source,
            source_id=source_id,
            sport=sport,
            name=name,
            start=start,
            duration_s=(max(times) - start).total_seconds(),
            distance_m=max(distances) if distances else None,
            streams=build_streams(points, start),
        )
    ]


def _iso_time(text: str | None) -> datetime | None:
    try:
        return _utc(datetime.fromisoformat(text)) if text else None
    except ValueError:
        return None


def _number(text: str | None) -> float | None:
    try:
        value = float(text) if text else None
    except ValueError:
        return None
    return value if value is not None and math.isfinite(value) else None


def _metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * 6_371_000 * math.asin(math.sqrt(h))
