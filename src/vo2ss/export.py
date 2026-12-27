"""The person's data as one text, made to give to an AI or to read back later."""

from __future__ import annotations

from datetime import date, timedelta

from .metrics import Metrics, pace
from .progress import facts, finished
from .report import DISTANCES

HEAD = """# My training data, {start} to {end}

Made by VO-2SS, an app for training advice, on {today}. My name, routes and keys are not in it.

What I would like: look at this as an experienced coach. Tell me what stands out, what goes well,
what could be better, and what you are unsure about. Point at the numbers you use. This is about
training. For anything medical, tell me to see a doctor.

How to read it:
- load: how much a workout asked. One hour at the pace, power or heart rate I could hold for one
  hour is 100. "based_on" says what it was worked out from. "time" is only a guess from the length.
- fitness and fatigue: averages of the load over 42 and 7 days. form is fitness minus fatigue.
- easy, moderate, hard: minutes below, near and above the thresholds.
- power_w counts hard parts for more. cadence is steps or turns of the pedals per minute.
- intensity_min: active minutes from the watch, in which a vigorous minute counts double.
- Sleep stages, stress and Body Battery are guesses of the watch. Trust long trends more than days.
- The numbers of today are left out where the day still counts on, such as steps.
- An empty place means that it was not measured."""

NAMES = {
    "sleep_h": "sleep_h",
    "sleep_score": "sleep_score",
    "hrv": "night_hrv_ms",
    "resting_hr": "resting_hr",
    "average_hr": "average_hr",
    "highest_hr": "highest_hr",
    "weight_kg": "weight_kg",
    "deep_h": "deep_sleep_h",
    "rem_h": "rem_sleep_h",
    "bedtime": "asleep_at",
    "breathing": "breaths_per_min_at_night",
    "stress": "stress_0_to_100",
    "body_battery": "highest_body_battery",
    "steps": "steps",
    "floors": "floors",
    "active_kcal": "active_kcal",
    "intensity_min": "intensity_min",
}


def as_markdown(m: Metrics, start: date, end: date) -> str:
    end = min(end, m.today)
    parts = [HEAD.format(start=start, end=end, today=m.today)]
    parts += [_about(m), _thresholds(m), _fitness(m, start, end), _workouts(m, start, end)]
    parts += [_health(m, start, end), _vo2max(m, start, end), _bests(m)]
    return "\n\n".join(part for part in parts if part) + "\n"


def _about(m: Metrics) -> str:
    def told(key):
        return m.told(key, m.today)

    lines = [
        f"- {words}: {told(key)}"
        for key, words in (
            ("age", "Age"),
            ("sex", "Sex"),
            ("height_cm", "Height in cm"),
            ("goal", "Goal"),
            ("level", "Level"),
            ("days_per_week", "Training days a week I want"),
        )
        if told(key)
    ]
    if weight := m.weight(m.today):
        lines.append(f"- Weight: {weight:.1f} kg")
    if sports := told("sports"):
        lines.append(f"- Sports: {', '.join(sports)}")
    if time := told("time"):
        lines.append("- Time: " + ", ".join(f"{day} {mins} min" for day, mins in time.items()))
    lines += [
        f"- Race: {race['name']}, {race['day']}, {race['km']:g} km {race['sport']}"
        for race in told("races") or []
        if race["day"] >= str(m.today)
    ]
    return "\n".join(["## About me", "", *lines]) if lines else ""


def _thresholds(m: Metrics) -> str:
    known = (
        ("FTP", m.ftp(m.today), lambda v: f"{v:.0f} W"),
        ("Run threshold", m.threshold_speed(m.today), lambda v: f"{pace(v)} per km"),
        ("Threshold heart rate", m.threshold_hr(m.today), lambda v: f"{v:.0f} bpm"),
        ("Highest heart rate", m.max_hr(m.today), lambda v: f"{v:.0f} bpm"),
        ("Resting heart rate", m.resting_hr(m.today), lambda v: f"{v:.0f} bpm"),
    )
    lines = []
    for name, e, show in known:
        if e:
            source = "I entered this" if e.origin == "you" else e.basis or e.origin
            unsure = "" if e.usable else ", probably too low"
            lines.append(f"- {name}: {show(e.value)} ({source}{unsure})")
    return "\n".join(["## Now", "", *lines]) if lines else ""


def _table(title: str, names: list[str], rows: list[list]) -> str:
    if not rows:
        return ""
    text = "\n".join(",".join("" if v is None else str(v) for v in row) for row in rows)
    return f"## {title}\n\n```csv\n{','.join(names)}\n{text}\n```"


def _fitness(m: Metrics, start: date, end: date) -> str:
    rows = [
        [d["day"], *(round(d[name]) for name in ("fitness", "fatigue", "form"))]
        for d in m.fitness()
        if start <= d["day"] <= end and (d["day"].weekday() == 6 or d["day"] == end)
    ]
    return _table("Fitness, at the end of each week", ["day", "fitness", "fatigue", "form"], rows)


def _workouts(m: Metrics, start: date, end: date) -> str:
    names = ["day", "sport", "minutes", "km", "climb_m", "pace_per_km", "km_per_h", "power_w"]
    names += ["average_hr", "cadence", "load", "based_on", "easy_min", "moderate_min", "hard_min"]
    rows = []
    for w in m.workouts:
        if not start <= w.day <= end:
            continue
        load, basis = m.load(w)
        zones, known = m.zones(w), facts(w)
        speed = known.get("speed", 0)
        rows.append(
            [
                w.day,
                w.sport,
                round(w.seconds / 60),
                round(w.distance_m / 1000, 1) or None,
                round(w.ascent_m) or None,
                pace(speed) if w.sport == "run" and speed > 0.5 else None,
                round(speed * 3.6, 1) if w.sport == "ride" and speed else None,
                *(round(known[k]) if k in known else None for k in ("power", "hr", "cadence")),
                round(load),
                basis,
                *(round(zones[k] / 60) if zones else None for k in ("easy", "moderate", "hard")),
            ]
        )
    return _table("Workouts", names, rows)


def _health(m: Metrics, start: date, end: date) -> str:
    series = {name: finished(m, name, start, end) for name in NAMES}
    used = [name for name in NAMES if series[name]]
    rows, day = [], start
    while day <= end:
        values = [series[name].get(day) for name in used]
        if any(v is not None for v in values):
            rows.append([day, *(_show(name, v) for name, v in zip(used, values, strict=True))])
        day += timedelta(days=1)
    return _table("Sleep, heart and movement, per day", ["day", *(NAMES[n] for n in used)], rows)


def _show(name: str, value: float | None):
    if value is None:
        return None
    if name == "bedtime":
        minutes = round(value * 60) % 1440
        return f"{minutes // 60:02d}:{minutes % 60:02d}"
    return round(value, 1) if name.endswith("_h") or name == "weight_kg" else round(value)


def _vo2max(m: Metrics, start: date, end: date) -> str:
    rows = [[d, round(v, 1)] for d, v in sorted(m.health["vo2max_garmin"].items())]
    return _table(
        "VO2max from my watch", ["day", "vo2max"], [r for r in rows if start <= r[0] <= end]
    )


def _bests(m: Metrics) -> str:
    rows = []
    for kind, table in m.bests().items():
        for size, best in table.items():
            for name in ("recent", "ever"):
                if name in best:
                    power = kind == "power_w"
                    what = f"power over {size} s" if power else DISTANCES.get(size, f"{size} m run")
                    value = f"{best[name]['value']:.0f} {'W' if power else 's'}"
                    when = "last 90 days" if name == "recent" else "ever"
                    rows.append([what, when, value, best[name]["day"]])
    return _table("Best efforts", ["what", "period", "value", "day"], rows)
