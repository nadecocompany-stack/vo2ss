"""Sleep, HRV, resting heart rate and weight, against the person's own normal."""

from __future__ import annotations

import math
from collections.abc import Iterator
from datetime import date, timedelta
from statistics import mean, stdev

from .store import Store

RECENT_DAYS = 7
MIN_RECENT = 4  # Fewer nights than this say nothing about a week.
BASELINE_DAYS = 60
MIN_BASELINE = 21

Series = dict[date, float]


def load_health(store: Store) -> dict[str, Series]:
    """One number per day. Field names follow Garmin's Personal API description."""
    series: dict[str, Series] = {
        name: {} for name in ("hrv", "resting_hr", "sleep_h", "weight_kg", "vo2max_garmin")
    }

    def put(name: str, day: object, value: object, low: float, high: float) -> None:
        # A day without a measurement arrives as null, and a sensor error as a strange number.
        if isinstance(value, int | float) and low <= value <= high:
            try:
                series[name][date.fromisoformat(str(day)[:10])] = float(value)
            except ValueError:
                pass

    for item in _items(store, "hrv", "hrvSummaries"):
        put("hrv", item.get("calendarDate"), item.get("lastNightAvg"), 5, 300)
    for item in _items(store, "summary", "data"):
        resting = (item.get("heartRate") or {}).get("restingValue")
        put("resting_hr", item.get("calendarDate"), resting, 25, 120)
    for item in _items(store, "sleep"):
        seconds = item.get("sleepTimeSeconds")
        put("sleep_h", item.get("calendarDate"), seconds and seconds / 3600, 1, 20)
    for item in _items(store, "weight", "dailyWeightSummaries"):
        grams = (item.get("latestWeight") or {}).get("weight")
        put("weight_kg", item.get("summaryDate"), grams and grams / 1000, 30, 300)
    for item in _items(store, "vo2max"):
        for part in (item.get("generic"), item.get("cycling")):
            if isinstance(part, dict):
                value = part.get("vo2MaxPreciseValue") or part.get("vo2MaxValue")
                put("vo2max_garmin", part.get("calendarDate"), value, 15, 100)
    return series


def _items(store: Store, kind: str, key: str | None = None) -> Iterator[dict]:
    for answer in store.health(kind):
        items = answer.get(key) if key and isinstance(answer, dict) else answer
        if isinstance(items, list):
            yield from (item for item in items if isinstance(item, dict))


def unread_health(store: Store, series: dict[str, Series]) -> list[str]:
    """Kinds where Garmin sent something but we found no value: maybe it changed its format."""
    kinds = {"hrv": "hrv", "summary": "resting_hr", "sleep": "sleep_h", "weight": "weight_kg"}
    return [
        kind
        for kind, name in kinds.items()
        if not series[name] and any(answer for answer in store.health(kind))
    ]


def compare(series: Series, today: date, *, log: bool = False) -> dict:
    """The last 7 days against the 60 days before them.

    Low or high means more than half a standard deviation from normal, the range used
    in trials of HRV-guided training (review: doi 10.3390/ijerph181910299).
    """
    split = today - timedelta(days=RECENT_DAYS)
    recent = [v for day, v in series.items() if split < day <= today]
    before = [
        v for day, v in series.items() if split - timedelta(days=BASELINE_DAYS) < day <= split
    ]
    result: dict = {"status": "too little data", "days": len(recent), "baseline_days": len(before)}
    if len(recent) >= MIN_RECENT:
        result["average"] = _back(mean(map(_scale(log), recent)), log)
    if len(recent) < MIN_RECENT or len(before) < MIN_BASELINE:
        return result
    normal = [_scale(log)(v) for v in before]
    # The small extra keeps rounding from giving a verdict when every night is the same.
    middle, half = mean(normal), 0.5 * stdev(normal) + 1e-6
    now = mean(map(_scale(log), recent))
    status = "low" if now < middle - half else "high" if now > middle + half else "normal"
    return result | {
        "status": status,
        "normal_from": _back(middle - half, log),
        "normal_to": _back(middle + half, log),
    }


def _scale(log: bool):
    # HRV is compared on a logarithmic scale, because its spread grows with its size.
    return math.log if log else float


def _back(value: float, log: bool) -> float:
    return math.exp(value) if log else value


def recovery(health: dict[str, Series], today: date) -> dict:
    return {
        "hrv_ms": compare(health["hrv"], today, log=True),
        "resting_hr": compare(health["resting_hr"], today),
        "sleep_h": compare(health["sleep_h"], today),
    }
