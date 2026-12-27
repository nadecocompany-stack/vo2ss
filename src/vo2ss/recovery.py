"""Sleep, HRV, resting heart rate and weight, against the person's own normal."""

from __future__ import annotations

import math
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from statistics import mean, stdev

from .store import Store

RECENT_DAYS = 7
MIN_RECENT = 4  # Fewer nights than this say nothing about a week.
BASELINE_DAYS = 60
MIN_BASELINE = 21
MIN_STEPS = 200  # Fewer in a whole day means that the watch was not worn.

Series = dict[date, float]


def load_health(store: Store) -> dict[str, Series]:
    """One number per day. Field names follow Garmin's Personal API description."""
    series: dict[str, Series] = {
        name: {}
        for name in (
            "hrv",
            "resting_hr",
            "highest_hr",
            "average_hr",
            "sleep_h",
            "sleep_score",
            "weight_kg",
            "vo2max_garmin",
            "steps",
            "steps_goal",
            "floors",
            "active_kcal",
            "intensity_min",
            "stress",
            "body_battery",
            "breathing",
            "deep_h",
            "rem_h",
            "bedtime",
        )
    }

    def put(name: str, day: object, value: object, low: float, high: float) -> None:
        # A day without a measurement arrives as null, and a sensor error as a strange number.
        if isinstance(value, int | float) and low <= value <= high:
            try:
                series[name][date.fromisoformat(str(day)[:10])] = float(value)
            except ValueError:
                pass

    # From intervals.icu first, so that Garmin itself wins on the same day.
    for item in _items(store, "wellness"):
        day, seconds = item.get("id"), item.get("sleepSecs")
        put("hrv", day, item.get("hrv"), 5, 300)
        put("resting_hr", day, item.get("restingHR"), 25, 120)
        put("sleep_h", day, _divided(seconds, 3600), 1, 20)
        put("sleep_score", day, item.get("sleepScore"), 1, 100)
        put("weight_kg", day, item.get("weight"), 30, 300)
        put("steps", day, item.get("steps"), MIN_STEPS, 200_000)
        put("breathing", day, item.get("respiration"), 5, 40)
        put("vo2max_garmin", day, item.get("vo2max"), 15, 100)
    for item in _items(store, "hrv", "hrvSummaries"):
        put("hrv", item.get("calendarDate"), item.get("lastNightAvg"), 5, 300)
    for item in _items(store, "summary", "data"):
        beats = _part(item, "heartRate")
        put("resting_hr", item.get("calendarDate"), beats.get("restingValue"), 25, 120)
        put("highest_hr", item.get("calendarDate"), beats.get("maxValue"), 40, 230)
        _put_day(put, item)
    for answer in store.health("heart_avg"):
        for day, value in answer.items() if isinstance(answer, dict) else ():
            put("average_hr", day, value, 30, 200)
    for item in _items(store, "sleep"):
        put(
            "sleep_h", item.get("calendarDate"), _divided(item.get("sleepTimeSeconds"), 3600), 1, 20
        )
        score = _part(item, "sleepScores", "overall").get("value")
        put("sleep_score", item.get("calendarDate"), score, 1, 100)
        deep, rem = (_divided(item.get(f"{name}SleepSeconds"), 3600) for name in ("deep", "rem"))
        # Without any deep or REM sleep, the watch did not measure the stages.
        put("deep_h", item.get("calendarDate"), deep, 0.01, 12)
        put("rem_h", item.get("calendarDate"), rem, 0.01, 12)
        put("breathing", item.get("calendarDate"), item.get("averageRespirationValue"), 5, 40)
        put("bedtime", item.get("calendarDate"), _bedtime(item), -12, 12)
    for item in _items(store, "weight", "dailyWeightSummaries"):
        kilos = _divided(_part(item, "latestWeight").get("weight"), 1000)
        put("weight_kg", item.get("summaryDate"), kilos, 30, 300)
    for item in _items(store, "vo2max"):
        for part in (item.get("generic"), item.get("cycling")):
            if isinstance(part, dict):
                value = part.get("vo2MaxPreciseValue") or part.get("vo2MaxValue")
                put("vo2max_garmin", part.get("calendarDate"), value, 15, 100)
    return series


def _put_day(put, item: dict) -> None:
    """What the watch counted over a whole day."""
    day, movement = item.get("calendarDate"), _part(item, "movement")
    steps, minutes = _part(movement, "steps"), _part(item, "intensityMinutes")
    if not isinstance(steps.get("value"), int | float) or steps["value"] < MIN_STEPS:
        return  # Not worn. The zeros of such a day would pull every average down.
    put("steps", day, steps.get("value"), MIN_STEPS, 200_000)
    put("steps_goal", day, steps.get("goal"), 1, 200_000)
    put("floors", day, _part(movement, "floorsAscended").get("value"), 0, 2000)
    put("active_kcal", day, _part(item, "calories").get("burnedActive"), 0, 20_000)
    put("stress", day, _part(item, "stress").get("avgLevel"), 0, 100)
    put("body_battery", day, _part(item, "bodyBattery").get("maxValue"), 1, 100)
    if all(isinstance(minutes.get(kind), int | float) for kind in ("moderate", "vigorous")):
        # Garmin and the health guidelines count a vigorous minute double.
        put("intensity_min", day, minutes["moderate"] + 2 * minutes["vigorous"], 0, 2880)


def _bedtime(item: dict) -> float | None:
    """Falling asleep, in hours after midnight. Before midnight it is below zero."""
    try:
        # Garmin writes the time on the clock as if it were UTC.
        asleep = datetime.fromtimestamp(item["sleepStartTimestampLocal"] / 1000, UTC)
        midnight = datetime.fromisoformat(str(item["calendarDate"])[:10]).replace(tzinfo=UTC)
    except (KeyError, TypeError, ValueError, OverflowError, OSError):
        return None
    return (asleep - midnight).total_seconds() / 3600


def _part(item: dict, *names: str) -> dict:
    """A part inside an answer. Empty if Garmin sent something else there."""
    for name in names:
        item = item.get(name) if isinstance(item, dict) else None
    return item if isinstance(item, dict) else {}


def _divided(value: object, by: int) -> float | None:
    return value / by if isinstance(value, int | float) else None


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


def latest(series: Series, today: date) -> dict | None:
    """The newest value of the last 3 days, next to what is usual: two thirds of the days."""
    day = max((d for d in series if 0 <= (today - d).days <= 3), default=None)
    if day is None:
        return None
    result: dict = {"day": day, "value": series[day]}
    before = [v for d, v in series.items() if 0 < (day - d).days <= BASELINE_DAYS]
    if len(before) >= MIN_BASELINE:
        middle, spread = mean(before), stdev(before)
        result |= {"usual_from": middle - spread, "usual_to": middle + spread}
    return result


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
