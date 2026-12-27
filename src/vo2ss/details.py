"""What a person tells about themselves: checked here, for the command line and the web app."""

from __future__ import annotations

from argparse import ArgumentTypeError
from collections.abc import Callable
from datetime import date, timedelta

from .advice import GOALS, HARD_PER_WEEK, MOST_DAYS_PER_WEEK
from .library import SPORTS
from .physiology import vo2max_from_race
from .plan import SHORTEST, WEEKDAYS
from .store import Store
from .target import FEWEST_WEEKS, LONGEST_KM, MOST_TARGET_WEEKS, SHORTEST_KM

# Lowest and highest value that can be right. Outside it, it is a typing error.
PROFILE = {
    "age": (18, 100),
    "height_cm": (120, 230),
    "weight_kg": (35, 250),
    "ftp_w": (50, 600),
    "max_hr": (120, 230),
    "threshold_hr": (90, 220),
    "resting_hr": (30, 100),
}


# What a target may ask. The men's world records come out at 85 to 87.
SLOWEST_KM_S, FASTEST_VO2MAX = 720, 88


def between(low: int, high: int):
    def check(text: str) -> float | int:
        try:
            value = float(text.replace(",", "."))
        except ValueError:
            raise ArgumentTypeError(f"{text!r} is not a number") from None
        if not low <= value <= high:
            raise ArgumentTypeError(f"must be between {low} and {high}")
        return int(value) if value.is_integer() else value

    return check


def pace(text: str) -> int:
    """Minutes and seconds per kilometre, as seconds."""
    minutes, _, seconds = text.partition(":")
    if not (minutes.isdecimal() and seconds.isdecimal() and int(seconds) < 60):
        raise ArgumentTypeError("write it as minutes:seconds, such as 4:45")
    total = int(minutes) * 60 + int(seconds)
    if not 150 <= total <= 720:
        raise ArgumentTypeError("must be between 2:30 and 12:00")
    return total


def duration(text: str) -> int:
    """A time such as 20:00 or 1:45:00, as seconds."""
    parts = text.strip().split(":")
    whole = len(parts) in (2, 3) and all(p.isdecimal() for p in parts)
    if not whole or any(int(p) >= 60 for p in parts[1:]):
        raise ArgumentTypeError("write it as 20:00, or 1:45:00 with hours")
    return sum(int(p) * 60**n for n, p in enumerate(reversed(parts)))


def sports(text: str) -> list[str]:
    text = "run,ride" if text == "both" else text
    known = (*SPORTS, "strength")
    chosen = [word.strip().lower() for word in text.replace(" ", ",").split(",") if word.strip()]
    if wrong := [word for word in chosen if word not in known]:
        raise ArgumentTypeError(f"{wrong[0]!r} is not one of {', '.join(known)}")
    if not set(chosen) & set(SPORTS):
        raise ArgumentTypeError(f"needs at least one of {', '.join(SPORTS)}")
    return [sport for sport in known if sport in chosen]


def week(text: str) -> dict[str, int]:
    """Minutes for each weekday, from words such as "mon 45, sat 90"."""
    result = {}
    for part in filter(None, (p.strip().lower() for p in text.split(","))):
        day, _, minutes = part.replace("=", " ").replace(":", " ").partition(" ")
        if day[:3] not in WEEKDAYS or not minutes.strip().isdecimal():
            raise ArgumentTypeError(f'{part!r}: write it like "mon 45, sat 90"')
        result[day[:3]] = int(minutes)
        if not 0 <= result[day[:3]] <= 600:
            raise ArgumentTypeError("use 0 to 600 minutes on a day")
    result = {day: result[day] for day in WEEKDAYS if result.get(day)}
    if not any(minutes >= SHORTEST for minutes in result.values()):
        raise ArgumentTypeError(f"needs at least one day with {SHORTEST} minutes")
    return result


def coming_day(text: str) -> date:
    try:
        day = date.fromisoformat(text)
    except ValueError:
        raise ArgumentTypeError("write it as year-month-day, such as 2027-04-18") from None
    if not timedelta(0) <= day - date.today() <= timedelta(days=730):
        raise ArgumentTypeError("must be in the next two years")
    return day


def past_day(text: str) -> date:
    try:
        day = date.fromisoformat(text)
    except ValueError:
        raise ArgumentTypeError("write it as year-month-day, such as 2026-12-24") from None
    if not timedelta(0) <= date.today() - day <= timedelta(days=365):
        raise ArgumentTypeError("must be in the past year")
    return day


def one_of(options) -> Callable[[str], str]:
    def check(text: str) -> str:
        if text.lower() not in options:
            raise ArgumentTypeError(f"choose one of {', '.join(options)}")
        return text.lower()

    return check


CHECKS: dict[str, Callable] = {
    **{name: between(*limits) for name, limits in PROFILE.items()},
    "threshold_pace": pace,
    "sex": one_of(("female", "male")),
    "sports": sports,
    "time": week,
    "days_per_week": between(1, MOST_DAYS_PER_WEEK),
    "goal": one_of(sorted(GOALS)),
    "level": one_of(HARD_PER_WEEK),
}


# --- lists in the profile. An empty answer removes something.


def set_race(store: Store, name: str, day: date, km: float, sport="run", main=True) -> None:
    """Add a race, or change the one with the same name."""
    known = [r for r in store.profile().get("races", []) if r["name"].lower() != name.lower()]
    if any(r["day"] == str(day) for r in known):
        raise ArgumentTypeError("There already is a race on that day")
    known.append({"name": name, "day": str(day), "sport": sport, "km": km, "main": main})
    store.set_profile(races=known)


def remove_race(store: Store, name: str) -> None:
    known = store.profile().get("races", [])
    store.set_profile(races=[r for r in known if r["name"].lower() != name.lower()])


def set_target(store: Store, km: str, time: str, weeks: str, *, today: date) -> None:
    """A time to run within some weeks from today. It takes the place of an older one."""
    distance, seconds = between(SHORTEST_KM, LONGEST_KM)(km), duration(time)
    length = between(FEWEST_WEEKS, MOST_TARGET_WEEKS)(weeks)
    if seconds / distance > SLOWEST_KM_S:
        raise ArgumentTypeError("That is slower than 12:00 per km. Is the time right?")
    if vo2max_from_race(distance * 1000, seconds) > FASTEST_VO2MAX:
        raise ArgumentTypeError("That is faster than the world record. Is the time right?")
    if "run" not in store.profile().get("sports", ["run"]):
        raise ArgumentTypeError("Running is not one of your sports. Add it first: vo2ss setup")
    by = today + timedelta(days=round(length * 7))
    told = {"km": distance, "seconds": seconds, "start": str(today), "by": str(by)}
    store.set_profile(on=today, target=told)


def remove_target(store: Store, *, today: date) -> None:
    store.set_profile(on=today, target=None)


def set_away(store: Store, start: date, end: date | None) -> None:
    if end and end < start:
        raise ArgumentTypeError("The last day comes before the first")
    known = [a for a in store.profile().get("away", []) if a[0] != str(start)]
    store.set_profile(away=known + ([[str(start), str(end)]] if end else []))


def set_fixed(store: Store, weekday: str, name: str = "", minutes: int = 0) -> None:
    known = {d: v for d, v in store.profile().get("fixed", {}).items() if d != weekday}
    if name:
        known[weekday] = {"name": name[:1].upper() + name[1:], "minutes": minutes}
    store.set_profile(fixed=known)
