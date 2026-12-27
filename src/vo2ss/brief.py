"""What the model on this computer gets to read: facts in words, all worked out by the rules.

A small model makes mistakes when it calculates or reads long tables, so every total, average and
change is in here already.
"""

from __future__ import annotations

from datetime import date

from .advice import advise
from .followed import followed, sentence
from .metrics import Metrics, pace
from .plan import NotReady, Planner
from .progress import compare, facts
from .recovery import recovery
from .report import DISTANCES, found

DAYS, RECENT_DAYS, WEEKS = 28, 14, 12
BODY = {
    "sleep_h": ("Sleep per night", "{:.1f} hours"),
    "sleep_score": ("Sleep score", "{:.0f} of 100"),
    "hrv": ("HRV at night", "{:.0f} ms"),
    "resting_hr": ("Resting heart rate", "{:.0f} bpm"),
    "stress": ("Stress according to the watch", "{:.0f} of 100"),
    "steps": ("Steps per day", "{:.0f}"),
    "weight_kg": ("Weight", "{:.1f} kg"),
    "vo2max_garmin": ("VO2max from the watch", "{:.1f}"),
}
RECOVERY = {"hrv_ms": "HRV", "resting_hr": "Resting heart rate", "sleep_h": "Sleep"}


def _day(day: date | str) -> str:
    day = date.fromisoformat(day) if isinstance(day, str) else day
    return f"{day:%A} {day.day} {day:%B}"


def _change(now: float, before: float | None, low: float = 0.03) -> str:
    """The size of a change in words, so that nobody has to work it out."""
    if not before:
        return ""
    share = now / before - 1
    if abs(share) < low:
        return ", about the same"
    return f", {'up' if share > 0 else 'down'} {abs(share):.0%}"


def _section(title: str, lines: list[str]) -> str:
    return "\n".join([f"## {title}", *(f"- {line}" for line in lines)]) if lines else ""


def brief(everything: Metrics, m: Metrics | None = None) -> str:
    """The advice and the plan are those of the app. The rest can leave some activities out: m."""
    m = m or everything
    parts = [f"Today is {_day(m.today)} {m.today.year}."]
    if left_out := len(everything.workouts) - len(m.workouts):
        parts[0] += f" {left_out} activities from Strava are left out of the numbers here."
    parts += [_section("The person", _person(m)), _section("Today", _today(everything))]
    parts += [_section("The plan", _plan(everything))]
    parts += [_section("Planned and done this week", _went(everything))]
    parts += [_section("Recovery, the last 7 days against what is normal for you", _recovery(m))]
    period = compare(m, DAYS)
    parts += [_section("Training, the last 4 weeks and the 4 weeks before", _training(m, period))]
    parts += [_section("Body, average of the last 4 weeks and the 4 before", _body(period))]
    parts += [
        _section("Fitness", _fitness(m)),
        _section("Every week, from Monday to Sunday", _weeks(m)),
    ]
    parts += [_section("Workouts of the last 2 weeks", _workouts(m))]
    parts += [_section("Best efforts of the last 90 days", _bests(m))]
    return "\n\n".join(part for part in parts if part)


def _person(m: Metrics) -> list[str]:
    def told(key):
        return m.told(key, m.today)

    lines = [
        f"{words}: {told(key)}"
        for key, words in (("age", "Age"), ("goal", "Goal"), ("level", "Level"))
        if told(key)
    ]
    if sports := told("sports"):
        lines.append(f"Sports: {', '.join(sports)}")
    if time := told("time"):
        lines.append("Time: " + ", ".join(f"{day} {mins} min" for day, mins in time.items()))
    names = {"ftp_w": "FTP", "threshold_pace": "Run threshold", "max_hr": "Highest heart rate"}
    names |= {"threshold_hr": "Threshold heart rate", "resting_hr": "Resting heart rate"}
    known = found(m)
    lines += [f"{words}: {known[name]}" for name, words in names.items() if name in known]
    if "threshold_pace" in known:
        lines.append("The run threshold is the pace to hold for about an hour. It is not a goal")
    lines += [
        f"Race: {race['name']}, {_day(race['day'])}, {race['km']:g} km {race['sport']}"
        for race in told("races") or []
        if race["day"] >= str(m.today)
    ]
    return lines


def _today(m: Metrics) -> list[str]:
    try:
        planned = Planner(m).for_today()
    except NotReady:
        planned = None
    advice = advise(m, planned=planned)
    lines = [f"Advice of the app: {advice['session']['title']}"]
    lines += [f"Why: {reason.text}" for reason in advice["reasons"]]
    for other in ("easier", "harder"):
        if advice[other]:
            lines.append(f"Also possible, {other}: {advice[other]['title']}")
    if advice["no_harder"]:
        lines.append(f"Why not harder: {advice['no_harder']}")
    lines += [f"Good to know: {note}" for note in advice["notes"]]
    feeling = (m.told("feeling", m.today) or {}).get("state", "well")
    if feeling != "well":
        lines.append(f"The person said: I am {feeling}")
    return lines


def _plan(m: Metrics) -> list[str]:
    try:
        planner = Planner(m)
        weeks = planner.weeks(2)[:2]
    except NotReady:
        return ["There is no plan yet, because the app does not know the sports and free time"]
    lines = []
    for name, week in zip(("This week", "Next week"), weeks, strict=False):
        # Those numbers are of last Monday, and the model takes them for the ones of today.
        tired = "fatigue" in week.why
        why = "It is easier, because the weeks before it asked a lot" if tired else week.why
        lines.append(f"{name}: a {week.phase} week. {why}")
        lines += [
            f"{_day(day)}: {plan.session.title}"
            for day, plans in week.days.items()
            for plan in plans
            if day >= m.today
        ]
    return lines + planner.warnings(weeks)


def _went(m: Metrics) -> list[str]:
    return [f"{_day(d.day)}: {d.planned or 'no plan'}. {sentence(d)}" for d in followed(m)]


def _recovery(m: Metrics) -> list[str]:
    lines = []
    for name, words in RECOVERY.items():
        r = recovery(m.health, m.today).get(name) or {}
        if "average" not in r:
            lines.append(f"{words}: too few days measured to say anything")
            continue
        digits = 1 if name == "sleep_h" else 0
        low, high = (f"{r[key]:.{digits}f}" for key in ("normal_from", "normal_to"))
        lines.append(f"{words}: {r['average']:.{digits}f}, {r['status']} (normal {low} to {high})")
    return lines


def _training(m: Metrics, period: dict) -> list[str]:
    now, before = (period[when]["training"] for when in ("now", "before"))
    if not now["count"]:
        return ["No workouts in the last 4 weeks"]

    def line(name: str, now: dict, before: dict | None) -> str:
        text = f"{name}: {now['count']} workouts, {now['hours']:.1f} hours"
        text += f", {now['km']:.0f} km" if now["km"] >= 1 else ""
        if name == "run" and "speed" in now:
            text += f", average pace {pace(now['speed'])} per km"
        text += f", average heart rate {now['hr']:.0f}" if "hr" in now else ""
        if not before:
            return text
        then = f"{before['count']} workouts, {before['hours']:.1f} hours"
        then += f", {before['km']:.0f} km" if before["km"] >= 1 else ""
        if name == "run" and "speed" in before:
            then += f", {pace(before['speed'])} per km"
        return f"{text}. Before: {then}. Hours{_change(now['hours'], before['hours'])[1:]}"

    old = before["sports"] if before else {}
    lines = [line("Everything", now, before)]
    lines += [line(sport, values, old.get(sport)) for sport, values in now["sports"].items()]
    lines += [
        f"{sport}: nothing now, {v['count']} before"
        for sport, v in old.items()
        if sport not in now["sports"]
    ]
    shares = (m.intensity() or {}).get("shares") or {}
    if shares:
        lines.append("Time per effort: " + ", ".join(f"{v:.0%} {k}" for k, v in shares.items()))
    return lines


def _body(period: dict) -> list[str]:
    now, before = (period[when]["body"] for when in ("now", "before"))
    lines = []
    for name, (words, form) in BODY.items():
        if name in now:
            old = before.get(name)
            text = f"{words}: {form.format(now[name])}"
            if old:
                text += f". Before: {form.format(old)}{_change(now[name], old)}"
            lines.append(text)
    return lines


def _fitness(m: Metrics) -> list[str]:
    days = m.fitness()
    if not days:
        return []
    now = days[-1]
    fitness, fatigue = now["fitness"], now["fatigue"]
    # Judgement: the plan calls it tired from a third more, and so does this.
    how = (
        "more tired than usual"
        if fatigue > fitness * 1.3
        else "fresher than usual"
        if fatigue < fitness * 0.7
        else "about in balance"
    )
    lines = [
        f"Now: {how}. Fitness is {fitness:.0f}, the average load per day over 42 days."
        f" Fatigue is {fatigue:.0f}, the average over the last 7 days"
    ]
    if len(days) > DAYS:
        then = days[-1 - DAYS]["fitness"]
        lines.append(f"Fitness 4 weeks ago: {then:.0f}{_change(now['fitness'], then, 0.05)}")
    if speeds := m.same_heart_rate().get("speed_ms"):
        months = ", ".join(f"{month} {pace(v)} per km" for month, v in sorted(speeds.items()))
        lines.append(f"Running pace at the same easy heart rate, per month: {months}")
    return lines


def _weeks(m: Metrics) -> list[str]:
    lines, loads = [], []
    for week in m.weeks(WEEKS):
        first, sports = week["week"], week["sports"].values()
        hours, load = (sum(sport[name] for sport in sports) for name in ("hours", "load"))
        if not sports and not lines:
            continue  # before the first workout
        text = f"Week of {first.day} {first:%B}: {hours:.1f} hours, load {load:.0f}"
        for sport, total in week["sports"].items():
            what = f"{total['km']:.0f} km" if total["km"] >= 1 else f"{total['hours']:.1f} hours"
            text += f"; {sport}: {what} in total, in {total['count']} workouts"
        lines.append(text)
        loads.append((load, f"{first.day} {first:%B}"))
    if loads:
        load, week = max(loads)
        lines.append(f"The heaviest of these weeks: the one of {week}, with load {load:.0f}")
    return lines


def _workouts(m: Metrics) -> list[str]:
    """A small model picks the wrong one out of a list, so the longest of each sport is told."""
    recent = [w for w in m.workouts if (m.today - w.day).days < RECENT_DAYS]
    lines = []
    for w in recent:
        text = f"{_day(w.day)}: {w.sport}, {w.seconds / 60:.0f} min"
        text += f", {w.distance_m / 1000:.1f} km" if w.distance_m >= 500 else ""
        known = facts(w)
        if w.sport == "run" and known.get("speed", 0) > 0.5:
            text += f", {pace(known['speed'])} per km"
        text += f", heart rate {known['hr']:.0f}" if "hr" in known else ""
        lines.append(f"{text}, load {m.load(w)[0]:.0f}")
    for sport in dict.fromkeys(w.sport for w in recent):
        w = max((w for w in recent if w.sport == sport), key=lambda w: w.seconds)
        km = f" and {w.distance_m / 1000:.1f} km" if w.distance_m >= 500 else ""
        lines.append(f"The longest {sport} of these: {_day(w.day)}, {w.seconds / 60:.0f} min{km}")
    return lines


def _bests(m: Metrics) -> list[str]:
    lines = []
    for kind, table in m.bests().items():
        for size, best in table.items():
            if "recent" not in best:
                continue
            value, day = best["recent"]["value"], best["recent"]["day"]
            if kind == "power_w":
                size = int(size)
                length = f"{size // 60} min" if size >= 60 else f"{size} s"
                lines.append(f"Power over {length}: {value:.0f} W, {_day(day)}")
            else:
                name = DISTANCES.get(int(size), f"{int(size) / 1000:g} km")
                clock = f"{value // 3600:.0f}:" if value >= 3600 else ""
                clock += f"{value % 3600 // 60:02.0f}:{value % 60:02.0f}"
                lines.append(f"Run of {name}: {clock}, {_day(day)}")
    return lines
