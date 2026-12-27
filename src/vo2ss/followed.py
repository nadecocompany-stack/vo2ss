"""What was planned on each day of this week, what was done, and what that changed.

No plan is stored, but it can be made again: with only the data from before a day, the rules give
the plan of that morning. The plan with and without what happened that day shows what it changed.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import date, timedelta

from . import library as lib
from .metrics import Metrics
from .plan import Done, NotReady, Planner, Week, is_hard

# Judgement: how much shorter or longer still counts as the planned session.
SHORTER, LONGER, LONGER_MINUTES = 0.8, 1.2, 10
SAY_MINUTES = 15  # a smaller change in the rest of the week is not worth a sentence


@dataclass(frozen=True)
class Day:
    day: date
    planned: str | None  # None on a rest day
    how: str
    change: str | None = None


def _group(kind: str) -> str:
    return "hard" if is_hard(kind) else "long" if kind == "long" else "easy"


def _weekday(day: date) -> str:
    return f"{day:%A}"


def remember(metrics: Metrics) -> None:
    """Note what the plan was on days that somebody trained this week without opening the app.

    A planned long session, or a swim without heart rate, is only known by what it was meant to be.
    """
    monday = metrics.today - timedelta(days=metrics.today.weekday())
    known = {day for day, _ in metrics.profile.get("advised", [])}
    for day in sorted({w.day for w in metrics.workouts if w.day >= monday} - known):
        if planner := _morning(metrics, day):
            noted = noted_as(planner.for_today()[0].session)
            metrics.store.set_profile(on=day, advised=noted)
            metrics.profile["advised"] = sorted(
                [*metrics.profile.get("advised", []), (day, noted)], key=lambda item: item[0]
            )


def noted_as(session: lib.Session | dict) -> dict:
    """What to keep of a session that was advised."""
    if isinstance(session, lib.Session):
        session = asdict(session) | {"minutes": round(session.seconds / 60)}
    return {name: session[name] for name in ("kind", "sport", "title", "minutes")}


def _morning(metrics: Metrics, day: date, *, told: date | None = None) -> Planner | None:
    """The plan as it was on a morning. None if there was no plan yet."""
    told = told or day
    if not metrics.profile.get("sports") or not metrics.profile.get("time"):
        return None
    first = max(metrics.profile[name][0][0] for name in ("sports", "time"))
    # On the first day there only was a plan if somebody looked at it.
    opened = any(d == told for d, _ in metrics.profile.get("advised", []))
    if first > told or (first == told and not opened):
        return None
    try:
        return Planner(metrics.as_of(day, morning=True, told=told))
    except NotReady:
        return None


def followed(metrics: Metrics) -> list[Day]:
    """The days of this week up to today, as far as there is something to say about them."""
    monday = metrics.today - timedelta(days=metrics.today.weekday())
    days = [monday + timedelta(days=n) for n in range(metrics.today.weekday() + 1)]
    return [found for day in days if (found := _compare(metrics, day))]


def _compare(metrics: Metrics, day: date) -> Day | None:
    before = _morning(metrics, day)
    if before is None:
        return None
    old = before.week(before.monday, before.history)
    try:
        after = Planner(metrics.as_of(day, told=day))
        done = [d for d in after.history if d.day == day]
        if not done:
            if day == metrics.today:
                return None  # the day is not over
            after = _morning(metrics, day + timedelta(days=1), told=day)
    except NotReady:
        return None
    if day in old.events or after is None:
        return None
    new = after.week(before.monday, after.history)

    plans = [p.session for p in old.days.get(day, [])]
    planned = noted_as(plans[0]) if plans else None
    # On the day itself the advice can be easier than the plan, for example after a bad night.
    noted = dict(metrics.profile.get("advised", [])).get(day, {})
    other = "title" in noted and noted != (planned or {}) and noted["kind"] != "rest"
    if "title" in noted:
        planned = noted if noted["kind"] != "rest" else None
    if not planned and not done:
        return None

    how = _how(planned, done)
    if how == "As planned" and other:
        how = "As advised that day"
    change = _change(day, old, new, done) if day.weekday() < 6 else None
    return Day(day, _name(planned) if planned else None, how, change)


def _name(noted: dict) -> str:
    title, minutes = noted["title"], f"{noted['minutes']} min"
    if noted["sport"] in lib.SPORTS and noted["sport"] not in title.lower():
        title = f"{title}, {noted['sport']}"
    return title if title.endswith(minutes) else f"{title}, {minutes}"


def _how(planned: dict | None, done: list[Done]) -> str:
    if not done:
        # It may also be a watch that was not synced, so this does not say "missed".
        return "Nothing came in"
    if not planned:
        return "Extra, on a rest day"
    same = [d for d in done if d.sport == planned["sport"]]
    if not same:
        return "Another sport than planned"
    if planned["sport"] not in lib.SPORTS:
        return "As planned"
    hard = any(is_hard(d.kind) for d in same)
    if hard != is_hard(planned["kind"]):
        return "Harder than planned" if hard else "Easier than planned"
    minutes = sum(d.minutes for d in same)
    if minutes < SHORTER * planned["minutes"]:
        return "Shorter than planned"
    if minutes > max(LONGER * planned["minutes"], planned["minutes"] + LONGER_MINUTES):
        return "Longer than planned"
    return "As planned"


def _change(day: date, old: Week, new: Week, done: list[Done]) -> str | None:
    """What is different in the rest of the week, in words. None if nothing worth telling."""

    def days_with(week: Week, group: str) -> set[date]:
        return {
            d
            for d, plans in week.days.items()
            if d >= day and _group(plans[0].session.kind) == group
        }

    parts = []
    for group in ("hard", "long"):
        was, now = days_with(old, group), days_with(new, group)
        did = any(_group(d.kind) == group for d in done if d.sport in lib.SPORTS)
        if did:
            was.discard(day)
        gone, came = sorted(was - now), sorted(now - was)
        for n, (a, b) in enumerate(zip(gone, came, strict=False)):
            start = "" if a == day else f" from {_weekday(a)}"
            which = f"the other {group} one" if n else f"the {group} session"
            # "moves" is said once, or three changes make a very long sentence.
            verb = "" if any(" moves" in p for p in parts) else " moves"
            parts.append(f"{which}{verb}{start} to {_weekday(b)}")
        for d in gone[len(came) :]:
            if did:
                parts.append(f"this counts as the {group} session of {_weekday(d)}")
            else:
                of = "" if d == day else f" of {_weekday(d)}"
                parts.append(f"the {group} session{of} drops out this week")
        parts += [f"{_weekday(d)} becomes a {group} session" for d in came[len(gone) :]]
    if parts:
        return " and ".join(filter(None, (", ".join(parts[:-1]), parts[-1])))

    def left(week: Week) -> float:
        plans = [p.session for d, ps in week.days.items() if d > day for p in ps]
        return sum(s.seconds / 60 for s in plans if s.sport in lib.SPORTS)

    minutes = 5 * round((left(new) - left(old)) / 5)
    if abs(minutes) < SAY_MINUTES:
        return None
    return (
        f"the rest of the week is {abs(minutes)} minutes {'longer' if minutes > 0 else 'shorter'}"
    )


def sentence(found: Day) -> str:
    """How it went and what that changes."""
    if not found.change:
        return f"{found.how}."
    if found.how.startswith("As "):
        return f"{found.how}. {found.change[0].upper()}{found.change[1:]}."
    return f"{found.how}, so {found.change}."


def as_json(days: list[Day]) -> list[dict]:
    return [
        {"day": d.day, "planned": d.planned, "how": d.how, "change": d.change, "text": sentence(d)}
        for d in days
    ]


def as_text(days: list[Day]) -> str:
    if not days:
        return ""
    lines = ["", "This week so far"]
    for d in days:
        lines.append(f"  {d.day:%a %d}  Planned: {d.planned or 'rest'}. {sentence(d)}")
    return "\n".join(lines)
