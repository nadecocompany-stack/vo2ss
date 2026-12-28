"""How it goes: a period next to the one before it, how each number moved, and the records."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from itertools import pairwise

from .metrics import ENDURANCE, Metrics, Workout

AVERAGE_DAYS = 28  # One run says little about pace, four weeks of runs do.
MIN_POINTS = 3
WALKING = 5 / 3.6  # metres per second
SLACK_DAYS = 7  # Nobody trains on exactly the first day of a period.
# These still grow during the day, so today does not count in an average.
STILL_COUNTING = ("steps", "floors", "active_kcal", "intensity_min", "stress", "highest_hr")
# These are measured now and then, not every day.
NOW_AND_THEN = ("weight_kg", "vo2max_garmin")


def facts(w: Workout) -> dict[str, float]:
    """The averages of one workout. What was not measured is not in it."""
    result = {}
    if w.sport in ENDURANCE and w.distance_m > 0 and w.seconds > 0:
        result["speed"] = w.distance_m / w.seconds
    beats = w.summary.get("hr_seconds") or {}
    if total := sum(beats.values()):
        result["hr"] = sum(float(beat) * seconds for beat, seconds in beats.items()) / total
    for name in ("power", "cadence"):
        if value := w.summary.get(name):
            result[name] = value
    # "power" counts hard parts for more. This is the plain average, as other apps show it.
    if "power" in result and w.average_power:
        result["average_power"] = w.average_power
    return result


def steady(w: Workout) -> bool:
    """Watches call football a run too. On average that is slower than walking, with a lot of
    standing still, so it would say nothing about how somebody runs."""
    return w.sport != "run" or facts(w).get("speed", WALKING) >= WALKING


def _averages(workouts: list[Workout]) -> dict[str, float]:
    """Averages over several workouts, in which a longer one counts for more."""
    sums: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0])
    for w in filter(steady, workouts):
        for name, value in facts(w).items():
            sums[name][0] += value * w.seconds
            sums[name][1] += w.seconds
    return {name: total / seconds for name, (total, seconds) in sums.items()}


def _training(m: Metrics, first: date, last: date) -> dict:
    chosen = [w for w in m.workouts if first <= w.day <= last]
    by_sport: dict[str, list[Workout]] = defaultdict(list)
    for w in chosen:
        by_sport[w.sport].append(w)

    def total(workouts: list[Workout]) -> dict:
        return {
            "count": len(workouts),
            "hours": sum(w.seconds for w in workouts) / 3600,
            "km": sum(w.distance_m for w in workouts) / 1000,
            "ascent_m": sum(w.ascent_m for w in workouts),
            "load": sum(m.load(w)[0] for w in workouts),
            "longest_km": max((w.distance_m for w in workouts), default=0) / 1000,
            "not_steady": sum(not steady(w) for w in workouts),
        }

    return total(chosen) | {
        "days": len({w.day for w in chosen}),
        "sports": {sport: total(all_) | _averages(all_) for sport, all_ in by_sport.items()},
    }


def finished(m: Metrics, name: str, first: date, last: date) -> dict[date, float]:
    """The values of a period, without a day that is still going on."""
    if name in STILL_COUNTING:
        last = min(last, m.today - timedelta(days=1))
    return {day: value for day, value in m.health[name].items() if first <= day <= last}


def _body(m: Metrics, first: date, last: date) -> dict[str, float]:
    """The average per day. Too few days would say something about those days only."""
    result, days = {}, (last - first).days + 1
    for name in m.health.keys() - {"steps_goal"}:
        values = finished(m, name, first, last).values()
        if len(values) >= (1 if name in NOW_AND_THEN else min(days, max(4, days / 3))):
            result[name] = sum(values) / len(values)
    return result


def compare(m: Metrics, days: int) -> dict:
    """The last days next to as many days before them. "training" is None without enough data."""
    first = m.today - timedelta(days=days - 1)
    before = first - timedelta(days=days), first - timedelta(days=1)
    begun = min((w.day for w in m.workouts), default=m.today)
    whole = begun <= before[0] + timedelta(days=SLACK_DAYS)
    steps = finished(m, "steps", first, m.today)
    goals = m.health["steps_goal"]
    aimed = [day for day in steps if day in goals]
    return {
        "days": days,
        "from": first,
        "before_from": before[0],
        "now": {"training": _training(m, first, m.today), "body": _body(m, first, m.today)},
        "before": {"training": _training(m, *before) if whole else None, "body": _body(m, *before)},
        "steps_goal": {"of": len(aimed), "reached": sum(steps[d] >= goals[d] for d in aimed)},
    }


def trends(m: Metrics, first: date, sports: tuple = ENDURANCE) -> dict:
    """Pace, power, heart rate and cadence of every workout, with the average of 4 weeks."""
    result: dict = {}
    for sport in sports:
        workouts = sorted(
            (w for w in m.workouts if w.sport == sport and steady(w)), key=lambda w: w.day
        )
        for name in ("speed", "average_power", "power", "hr", "cadence"):
            measured = [(w, facts(w)[name]) for w in workouts if name in facts(w)]
            points = [[w.day, value] for w, value in measured if w.day >= first]
            if len(points) < MIN_POINTS:
                continue
            average = []
            for day in sorted({day for day, _ in points}):
                near = [(w, v) for w, v in measured if 0 <= (day - w.day).days < AVERAGE_DAYS]
                seconds = sum(w.seconds for w, _ in near)
                average.append([day, sum(v * w.seconds for w, v in near) / seconds])
            result.setdefault(sport, {})[name] = {"points": points, "average": average}
    return result


def rides(m: Metrics) -> dict:
    """Every ride there is, the newest first, and what they add up to."""

    def best(w: Workout, seconds: int) -> float | None:
        return w.summary.get("best_power", {}).get(str(seconds), {}).get("value")

    def total(first: date) -> dict | None:
        return _training(m, first, m.today)["sports"].get("ride")

    return {
        "rides": [
            {
                "day": w.day,
                "name": w.name,
                "source": w.source,
                "seconds": w.seconds,
                "km": w.distance_m / 1000,
                "ascent_m": w.ascent_m,
                "load": m.load(w)[0],
                "best_20min": best(w, 1200),
                "best_5s": best(w, 5),
                **facts(w),
            }
            for w in reversed(m.workouts)
            if w.sport == "ride"
        ],
        "totals": {
            "month": total(m.today - timedelta(days=AVERAGE_DAYS - 1)),
            "year": total(m.today.replace(month=1, day=1)),
            "ever": total(date.min),
        },
        "from": m.today - timedelta(days=364),
        "today": m.today,
        "trends": trends(m, m.today - timedelta(days=364), ("ride",)).get("ride", {}),
    }


def records(m: Metrics) -> list[dict]:
    """The most of everything, in all the data there is."""
    found = []

    def put(what: str, options: list[tuple[float, date]]) -> None:
        # With two the same, the first one is the record.
        best = max(options, key=lambda o: (o[0], -o[1].toordinal()), default=None)
        if best and best[0] > 0:
            found.append({"what": what, "value": best[0], "day": best[1]})

    for sport in ENDURANCE:
        rows = [w for w in m.workouts if w.sport == sport]
        put(f"longest_{sport}_km", [(w.distance_m / 1000, w.day) for w in rows])
    put("longest_h", [(w.seconds / 3600, w.day) for w in m.workouts])
    put("most_climbing_m", [(w.ascent_m, w.day) for w in m.workouts])
    weeks: dict[date, float] = defaultdict(float)
    for w in m.workouts:
        weeks[w.day - timedelta(days=w.day.weekday())] += w.seconds / 3600
    put("biggest_week_h", [(hours, week) for week, hours in weeks.items()])
    put("weeks_in_a_row", _in_a_row(sorted(weeks)))
    put("most_steps", [(steps, day) for day, steps in m.health["steps"].items()])
    return found


def _in_a_row(weeks: list[date]) -> list[tuple[float, date]]:
    """How many weeks in a row had training, with the week in which each row began."""
    if not weeks:
        return []
    rows, start, length = [], weeks[0], 1
    for before, week in pairwise(weeks):
        if (week - before).days == 7:
            length += 1
        else:
            rows.append((length, start))
            start, length = week, 1
    return [*rows, (length, start)]
