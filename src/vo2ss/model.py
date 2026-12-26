"""The one shape every activity takes, wherever it came from."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

# Garmin, Strava, GPX and TCX each have their own words for the same sport.
_SPORTS = {
    "run": ("run", "jog"),
    "ride": ("cycl", "ride", "bik"),
    "swim": ("swim",),
    "strength": ("strength", "weight"),  # not "training": Garmin also has cardio_training
    "walk": ("walk", "hik"),
}

# Per-second values kept for the metrics. Missing values are None.
STREAMS = ("hr", "power", "speed", "distance", "altitude", "cadence")


def sport_family(name: object) -> str:
    """Return run, ride, swim, strength, walk or other."""
    text = str(name or "").lower()
    for family, words in _SPORTS.items():
        if any(word in text for word in words):
            return family
    return "other"


@dataclass
class Activity:
    source: str  # garmin, mywhoosh, strava or file
    source_id: str
    sport: str
    start: datetime
    duration_s: float  # from start to end, pauses included
    name: str = ""
    moving_s: float | None = None
    distance_m: float | None = None
    ascent_m: float | None = None
    # "t" holds seconds since the start; the other lists have the same length.
    streams: dict[str, list] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.start.tzinfo is None:
            raise ValueError("An activity start needs a time zone")
        self.start = self.start.astimezone(UTC)

    @property
    def end(self) -> datetime:
        return self.start + timedelta(seconds=self.duration_s)

    def values(self, stream: str) -> list[float]:
        return [v for v in self.streams.get(stream, []) if v is not None]

    def average(self, stream: str) -> float | None:
        values = self.values(stream)
        return sum(values) / len(values) if values else None

    @property
    def has_power(self) -> bool:
        return any(v > 0 for v in self.values("power"))

    @property
    def has_hr(self) -> bool:
        return any(v > 0 for v in self.values("hr"))


def build_streams(points: list[dict], start: datetime) -> dict[str, list]:
    """Turn points with a "time" into parallel lists, leaving out empty streams."""
    points = sorted((p for p in points if p.get("time")), key=lambda p: p["time"])
    if not points:
        return {}
    streams = {"t": [(p["time"] - start).total_seconds() for p in points]}
    for key in STREAMS:
        values = [p.get(key) for p in points]
        if any(v is not None for v in values):
            streams[key] = values
    return streams
