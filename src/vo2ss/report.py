"""All metrics in one place: as data for later screens, and as text for now."""

from __future__ import annotations

from dataclasses import asdict

from .metrics import FITNESS_DAYS, Estimate, Metrics, pace
from .progress import compare
from .recovery import recovery, unread_health

DISTANCES = {21097: "half marathon", 42195: "marathon"}


def build(m: Metrics, *, weeks: int = 8, days: int = 90) -> dict:
    fitness = m.fitness()
    return {
        "today": m.today,
        "activities": len(m.workouts),
        "weight_kg": m.weight(m.today),
        "thresholds": {
            "ftp_w": _estimate(m.ftp(m.today)),
            "threshold_speed_ms": _estimate(m.threshold_speed(m.today)),
            "threshold_hr": _estimate(m.threshold_hr(m.today)),
            "max_hr": _estimate(m.max_hr(m.today)),
            "resting_hr": _estimate(m.resting_hr(m.today)),
        },
        "vo2max": [_estimate(e) for e in m.vo2max(m.today)],
        "news": m.news(),
        "fitness": fitness,
        "fitness_ready": len(fitness) >= FITNESS_DAYS,
        "weeks": m.weeks(weeks),
        "intensity": m.intensity(),
        "bests": m.bests(),
        "same_heart_rate": m.same_heart_rate(),
        "recovery": recovery(m.health, m.today),
        "load_based_on": _load_basis(m),
        "unread_health": unread_health(m.store, m.health),
        "period": compare(m, days),
    }


def _estimate(e: Estimate | None) -> dict | None:
    return asdict(e) | {"usable": e.usable} if e else None


def _load_basis(m: Metrics) -> dict[str, int]:
    counts: dict[str, int] = {}
    for w in m.workouts:
        basis = m.load(w)[1]
        counts[basis] = counts.get(basis, 0) + 1
    return counts


# --- text -----------------------------------------------------------------


def as_text(r: dict) -> str:
    if not r["activities"]:
        return "No activities yet. Try: vo2ss import <file>"
    parts = [
        ("Thresholds", _thresholds(r)),
        ("Fitness", _fitness(r)),
        ("Weeks", _weeks(r)),
        (f"Last {r['period']['days']} days (the {r['period']['days']} before)", _period(r)),
        ("Easy, moderate, hard (4 weeks)", _intensity(r)),
        ("Best efforts (90 days / ever)", _bests(r)),
        ("At the same heart rate", _same_hr(r)),
        ("Recovery (7 days against your normal)", _recovery(r)),
        ("Good to know", _notes(r)),
    ]
    return "\n\n".join("\n".join([title, *(f"  {x}" for x in x)]) for title, x in parts if x)


def found(m: Metrics) -> dict[str, str]:
    """What the app uses for profile values that the person did not enter."""
    weight = m.weight(m.today)
    result = {"weight_kg": f"{weight:.1f} kg, from Garmin"} if weight else {}
    known = {
        "ftp_w": (m.ftp(m.today), lambda v: f"{v:.0f} W"),
        "max_hr": (m.max_hr(m.today), lambda v: f"{v:.0f} bpm"),
        "threshold_hr": (m.threshold_hr(m.today), lambda v: f"{v:.0f} bpm"),
        "resting_hr": (m.resting_hr(m.today), lambda v: f"{v:.0f} bpm"),
        "threshold_pace": (m.threshold_speed(m.today), lambda v: f"{pace(v)} per km"),
    }
    for name, (e, show) in known.items():
        if e:
            result[name] = f"{show(e.value)}, {_source(asdict(e))}"
    return result


def _source(e: dict) -> str:
    if e["origin"] == "you":
        return "you entered this"
    text = e["basis"] or "from Garmin"
    if e["day"]:
        text += f", {e['day']:%d %b %Y}"
    if e["hard"] is False:
        text += ". Not a full effort, so the real value is probably higher"
    elif e["origin"] == "estimate" and e["day"] and e["hard"] is None:
        text += ". No heart rate, so we cannot tell if it was a full effort"
    return text


def _thresholds(r: dict) -> list[str]:
    t, weight, lines = r["thresholds"], r["weight_kg"], []
    if e := t["ftp_w"]:
        per_kg = f" ({e['value'] / weight:.1f} W/kg)" if weight else ""
        lines.append(f"FTP            {e['value']:.0f} W{per_kg}: {_source(e)}")
    if e := t["threshold_speed_ms"]:
        lines.append(f"Run threshold  {pace(e['value'])} per km: {_source(e)}")
    for key, name in (("threshold_hr", "Threshold HR"), ("max_hr", "Maximum HR")):
        if e := t[key]:
            lines.append(f"{name:<14} {e['value']:.0f} bpm: {_source(e)}")
    lines += [f"VO2max         {e['value']:.0f}: {_source(e)}" for e in r["vo2max"]]
    return lines


def _fitness(r: dict) -> list[str]:
    now = r["fitness"][-1]
    line = f"Fitness {now['fitness']:.0f}   Fatigue {now['fatigue']:.0f}   Form {now['form']:+.0f}"
    if r["fitness_ready"]:
        return [line]
    days = len(r["fitness"])
    return [line, f"Still building up: this needs {FITNESS_DAYS} days, you have {days}"]


def _weeks(r: dict) -> list[str]:
    lines = []
    for week in r["weeks"]:
        parts = [
            f"{sport} {s['hours']:.1f} h" + (f", {s['km']:.0f} km" if s["km"] else "")
            for sport, s in sorted(week["sports"].items())
        ]
        load = sum(s["load"] for s in week["sports"].values())
        lines.append(f"{week['week']:%d %b}  load {load:4.0f}   {'   '.join(parts) or '-'}")
    return lines


def _period(r: dict) -> list[str]:
    now, before = r["period"]["now"], r["period"]["before"]
    rows = []

    def put(name: str, value, old, show) -> None:
        if value is not None:
            rows.append(f"{name:<18} {show(value)}" + (f" ({show(old)})" if old else ""))

    old = before["training"] or {}
    put("Workouts", now["training"]["count"], old.get("count"), str)
    for sport, total in sorted(now["training"]["sports"].items()):
        was = old.get("sports", {}).get(sport, {})
        put(f"{sport.capitalize()}, times", total["count"], was.get("count"), str)
        if total["km"]:
            put(f"{sport.capitalize()}, distance", total["km"], was.get("km"), "{:.0f} km".format)
        if sport == "run":
            put("Run, pace", total.get("speed"), was.get("speed"), lambda v: f"{pace(v)} per km")
        put(f"{sport.capitalize()}, power", total.get("power"), was.get("power"), "{:.0f} W".format)
    for key, name in (("steps", "Steps a day"), ("floors", "Floors a day")):
        put(name, now["body"].get(key), before["body"].get(key), "{:.0f}".format)
    return rows


def _intensity(r: dict) -> list[str]:
    i = r["intensity"]
    lines = []
    if i["shares"]:
        shares = "   ".join(f"{name} {share:.0%}" for name, share in i["shares"].items())
        lines.append(f"{shares}   ({i['hours']:.1f} h)")
    if i["unknown_hours"] >= 0.1:
        lines.append(f"{i['unknown_hours']:.1f} h without usable heart rate, power or pace")
    return lines


def _bests(r: dict) -> list[str]:
    def pair(row: dict, show) -> str:
        return " / ".join(show(row[k]) if k in row else "-" for k in ("recent", "ever"))

    def watts(best: dict) -> str:
        per_kg = f" ({best['per_kg']:.1f} W/kg)" if "per_kg" in best else ""
        return f"{best['value']:.0f} W{per_kg}"

    lines = []
    for seconds, row in r["bests"]["power_w"].items():
        name = f"{seconds} s" if seconds < 60 else f"{seconds // 60} min"
        lines.append(f"Ride {name:<14} {pair(row, watts)}")
    for metres, row in r["bests"]["run_s"].items():
        name = DISTANCES.get(metres) or (f"{metres} m" if metres < 1000 else f"{metres // 1000} km")
        lines.append(f"Run  {name:<14} {pair(row, lambda b: _clock(b['value']))}")
    return lines


def _clock(seconds: float) -> str:
    minutes, rest = divmod(round(seconds), 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours}:{minutes:02d}:{rest:02d}" if hours else f"{minutes}:{rest:02d}"


def _same_hr(r: dict) -> list[str]:
    s, lines = r["same_heart_rate"], []
    for key, name, show in (
        ("power_w", "Ride", lambda v: f"{v:.0f} W"),
        ("speed_ms", "Run", lambda v: f"{pace(v)} per km"),
    ):
        if months := s.get(key):
            shown = "   ".join(f"{month} {show(v)}" for month, v in list(months.items())[-6:])
            lines.append(f"{name:<5} {shown}")
    if lines:
        lines.append(
            f"Between {s['from_bpm']:.0f} and {s['to_bpm']:.0f} bpm. Pace is corrected for hills"
        )
    return lines


def _recovery(r: dict) -> list[str]:
    lines = []
    for key, name, form in (
        ("hrv_ms", "HRV", "{:.0f} ms"),
        ("resting_hr", "Resting HR", "{:.1f} bpm"),
        ("sleep_h", "Sleep", "{:.1f} h"),
    ):
        v = r["recovery"][key]
        if "average" not in v:
            continue
        line = f"{name:<11} {form.format(v['average'])}: {v['status']}"
        if "normal_from" in v:
            normal = form.format(v["normal_to"])
            line += f" (your normal is {form.format(v['normal_from']).split()[0]} to {normal})"
        lines.append(line)
    return lines


def _notes(r: dict) -> list[str]:
    lines = list(r["news"])
    if rough := r["load_based_on"].get("time"):
        lines.append(f"{rough} of {r['activities']} workouts have a rough load, from time only")
    if kinds := r["unread_health"]:
        lines.append(
            f"Garmin sent {', '.join(kinds)} data without values we could read."
            " Either your watch did not measure it, or Garmin changed its format"
        )
    return lines
