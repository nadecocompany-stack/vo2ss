"""The plan as a calendar file (iCalendar, RFC 5545)."""

from __future__ import annotations

from datetime import UTC, datetime, time, timedelta

from .plan import BIG_DAYS, Planner


def calendar(planner: Planner, *, weeks: int, at: time, remind: int | None, now=None) -> str:
    """Every session from today, at one time of day, with a reminder some minutes before."""
    stamp = (now or datetime.now(UTC)).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VO-2SS//Training plan//EN"]
    lines += ["CALSCALE:GREGORIAN", "X-WR-CALNAME:VO-2SS"]
    for week in planner.weeks(weeks):
        for day, plans in sorted(week.days.items()):
            start = datetime.combine(day, at)
            for n, plan in enumerate(plans):
                s = planner.advisor.describe(plan.session)
                if s["kind"] == "rest" or day < planner.today:
                    continue
                end = start + timedelta(minutes=s["minutes"])
                lines += ["BEGIN:VEVENT", f"UID:{day}-{n}@vo2ss", f"DTSTAMP:{stamp}"]
                # Without a time zone, so it stays at this hour also when travelling.
                lines += [f"DTSTART:{start:%Y%m%dT%H%M%S}", f"DTEND:{end:%Y%m%dT%H%M%S}"]
                lines += [
                    f"SUMMARY:{_text(_title(s))}",
                    f"DESCRIPTION:{_text(_steps(s, plan.why))}",
                ]
                if remind is not None:
                    lines += ["BEGIN:VALARM", "ACTION:DISPLAY", f"TRIGGER:-PT{remind}M"]
                    lines += [f"DESCRIPTION:{_text(_title(s))}", "END:VALARM"]
                lines.append("END:VEVENT")
                start = end
        for day, what in week.events.items():
            if what.startswith(BIG_DAYS) and day >= planner.today:
                lines += ["BEGIN:VEVENT", f"UID:{day}-race@vo2ss", f"DTSTAMP:{stamp}"]
                lines += [f"DTSTART;VALUE=DATE:{day:%Y%m%d}", f"SUMMARY:{_text(what)}"]
                lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return "".join(_fold(line) + "\r\n" for line in lines)


def _title(s: dict) -> str:
    sport = s["sport"] or ""
    return s["title"] if sport in s["title"].lower() else f"{s['title']} ({sport})"


def _steps(s: dict, why: str) -> str:
    lines, steps = [], s["steps"]
    for n, step in enumerate(steps):
        minutes = f"{step['seconds'] / 60:g} min"
        target = step["target"] or step["effort"]
        lines.append(f"{n + 1}. {step['name']}, {minutes}: {target}")
    return "\n".join([*lines, "", why, "", "The plan changes with what you really do."])


def _text(text: str) -> str:
    for char in "\\;,":
        text = text.replace(char, "\\" + char)
    # Other control characters, such as a carriage return, could start a line of their own.
    text = "".join(char for char in text if char == "\n" or char.isprintable())
    return text.replace("\n", "\\n")


def _fold(line: str) -> str:
    """At most 75 bytes on a line, and never in the middle of a letter."""
    rows, row = [], ""
    for char in line:
        if len((row + char).encode()) > (75 if not rows else 74):
            rows.append(row)
            row = ""
        row += char
    return "\r\n ".join([*rows, row])
