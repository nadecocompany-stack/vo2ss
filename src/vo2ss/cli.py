"""The command line. There are no screens yet."""

from __future__ import annotations

import argparse
import getpass
import json
import sys
from dataclasses import asdict
from datetime import date, datetime, timedelta
from pathlib import Path

from . import report
from .advice import GOALS, HARD_PER_WEEK, MOST_DAYS_PER_WEEK, advise
from .advice import as_text as advice_text
from .duplicates import refresh_duplicates
from .keys import WHERE, KeyMissing, load_key, save_key
from .library import SPORTS
from .metrics import Metrics
from .plan import MOST_WEEKS, SHORTEST, WEEKDAYS, NotReady, Planner
from .plan import as_json as plan_json
from .plan import as_text as plan_text
from .sources import garmin, mywhoosh
from .sources.common import Result, SourceProblem
from .sources.local import import_path
from .store import Store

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


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        return args.run(args)
    except (KeyMissing, SourceProblem) as problem:
        print(problem, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        return 130


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="vo2ss", description=__doc__)
    commands = parser.add_subparsers(required=True, metavar="command")

    command = commands.add_parser("profile", help="show or change your details")
    for name, (low, high) in PROFILE.items():
        command.add_argument(
            f"--{name.replace('_', '-')}", type=_between(low, high), metavar=f"{low}-{high}"
        )
    command.add_argument("--threshold-pace", type=_pace, metavar="M:SS", help="per km, 1-hour pace")
    command.add_argument("--sex", choices=["female", "male"], help="only for load from heart rate")
    command.add_argument(
        "--sports", type=_sports, metavar="run,ride,swim,strength", help="only what you can do"
    )
    command.add_argument(
        "--time", type=_week, metavar='"mon 45, sat 90"', help="minutes on each day you can train"
    )
    command.add_argument("--goal", choices=sorted(GOALS), help="short and long are race distances")
    command.add_argument("--level", choices=list(HARD_PER_WEEK))
    command.add_argument("--days-per-week", type=_between(1, MOST_DAYS_PER_WEEK), metavar="1-6")
    command.set_defaults(run=_profile)

    command = commands.add_parser("setup", help="answer a few questions to get a training plan")
    command.set_defaults(run=_setup)

    command = commands.add_parser("plan", help="your training plan, until your race")
    command.add_argument("--weeks", type=_between(1, MOST_WEEKS), help="how many weeks")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_plan)

    command = commands.add_parser("race", help="add, remove or show races")
    command.add_argument("name", nargs="?")
    command.add_argument("day", nargs="?", type=_coming_day, metavar="YYYY-MM-DD")
    command.add_argument("--sport", choices=SPORTS, default="run")
    command.add_argument("--km", type=_between(0.1, 1000))
    command.add_argument("--training", action="store_true", help="a small race, no easing off")
    command.add_argument("--remove", action="store_true")
    command.set_defaults(run=_race)

    command = commands.add_parser("away", help="days without training, such as a holiday")
    command.add_argument("start", nargs="?", type=_coming_day, metavar="YYYY-MM-DD")
    command.add_argument("end", nargs="?", type=_coming_day, metavar="YYYY-MM-DD")
    command.add_argument("--remove", action="store_true")
    command.set_defaults(run=_away)

    command = commands.add_parser("fixed", help="something you do every week, such as football")
    command.add_argument("weekday", nargs="?", choices=WEEKDAYS)
    command.add_argument("name", nargs="?")
    command.add_argument("minutes", nargs="?", type=_between(10, 600))
    command.add_argument("--remove", action="store_true")
    command.set_defaults(run=_fixed)

    command = commands.add_parser("safety", help="three health questions before hard training")
    command.set_defaults(run=_safety)

    command = commands.add_parser("feel", help="say that you are ill, injured or well again")
    command.add_argument("state", choices=["ill", "injured", "well"])
    command.add_argument("--fever", action="store_true", help="fever, chest symptoms or body aches")
    command.add_argument("--since", type=_past_day, metavar="YYYY-MM-DD", help="if not today")
    command.set_defaults(run=_feel)

    command = commands.add_parser("today", help="what to train today, and why")
    command.add_argument("--sport", choices=SPORTS)
    command.add_argument("--minutes", type=_between(15, 600), help="how much time you have")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_today)

    command = commands.add_parser("key", help="save a personal key")
    command.add_argument("service", choices=sorted(WHERE))
    command.set_defaults(run=_key)

    command = commands.add_parser("import", help="import a file, a folder or your Strava archive")
    command.add_argument("path", type=Path)
    command.set_defaults(run=_import)

    command = commands.add_parser("sync", help="fetch new data")
    command.add_argument("source", choices=["garmin", "mywhoosh"])
    command.add_argument("--days", type=_between(1, 3650), default=90, help="how far back (90)")
    command.set_defaults(run=_sync)

    command = commands.add_parser("metrics", help="show your progress")
    command.add_argument("--weeks", type=_between(1, 520), default=8, help="how many weeks (8)")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_metrics)

    command = commands.add_parser("list", help="show your latest activities")
    command.add_argument("--limit", type=_between(1, 10000), default=20)
    command.set_defaults(run=_list)
    return parser


def _between(low: int, high: int):
    def check(text: str) -> float | int:
        try:
            value = float(text.replace(",", "."))
        except ValueError:
            raise argparse.ArgumentTypeError(f"{text!r} is not a number") from None
        if not low <= value <= high:
            raise argparse.ArgumentTypeError(f"must be between {low} and {high}")
        return int(value) if value.is_integer() else value

    return check


def _pace(text: str) -> int:
    """Minutes and seconds per kilometre, as seconds."""
    minutes, _, seconds = text.partition(":")
    if not (minutes.isdecimal() and seconds.isdecimal() and int(seconds) < 60):
        raise argparse.ArgumentTypeError("write it as minutes:seconds, such as 4:45")
    total = int(minutes) * 60 + int(seconds)
    if not 150 <= total <= 720:
        raise argparse.ArgumentTypeError("must be between 2:30 and 12:00")
    return total


def _profile(args) -> int:
    names = [*PROFILE, "threshold_pace", "sex", "sports", "time", "goal", "level", "days_per_week"]
    changes = {k: getattr(args, k) for k in names if getattr(args, k) is not None}
    with Store() as store:
        store.set_profile(**changes)
        profile = store.profile()
        found = report.found(Metrics(store))
    if pace := profile.get("threshold_pace"):
        profile["threshold_pace"] = f"{pace // 60}:{pace % 60:02d}"
    if "sports" in profile and not isinstance(profile["sports"], str):
        profile["sports"] = ", ".join(profile["sports"])
    if "time" in profile:
        profile["time"] = ", ".join(f"{day} {time}" for day, time in profile["time"].items())
    for name in names:
        if name in profile:
            print(f"{name:<15} {profile[name]}")
        else:
            print(f"{name:<15} -" + (f"  (from your data: {found[name]})" if name in found else ""))
    return 0


def _sports(text: str) -> list[str]:
    text = "run,ride" if text == "both" else text
    known = (*SPORTS, "strength")
    chosen = [word.strip().lower() for word in text.replace(" ", ",").split(",") if word.strip()]
    if wrong := [word for word in chosen if word not in known]:
        raise argparse.ArgumentTypeError(f"{wrong[0]!r} is not one of {', '.join(known)}")
    if not set(chosen) & set(SPORTS):
        raise argparse.ArgumentTypeError(f"needs at least one of {', '.join(SPORTS)}")
    return [sport for sport in known if sport in chosen]


def _week(text: str) -> dict[str, int]:
    """Minutes for each weekday, from words such as "mon 45, sat 90"."""
    result = {}
    for part in filter(None, (p.strip().lower() for p in text.split(","))):
        day, _, minutes = part.replace("=", " ").replace(":", " ").partition(" ")
        if day[:3] not in WEEKDAYS or not minutes.strip().isdecimal():
            raise argparse.ArgumentTypeError(f'{part!r}: write it like "mon 45, sat 90"')
        result[day[:3]] = int(minutes)
        if not 0 <= result[day[:3]] <= 600:
            raise argparse.ArgumentTypeError("use 0 to 600 minutes on a day")
    result = {day: result[day] for day in WEEKDAYS if result.get(day)}
    if not any(minutes >= SHORTEST for minutes in result.values()):
        raise argparse.ArgumentTypeError(f"needs at least one day with {SHORTEST} minutes")
    return result


def _coming_day(text: str) -> date:
    try:
        day = date.fromisoformat(text)
    except ValueError:
        raise argparse.ArgumentTypeError("write it as year-month-day, such as 2027-04-18") from None
    if not timedelta(0) <= day - date.today() <= timedelta(days=730):
        raise argparse.ArgumentTypeError("must be in the next two years")
    return day


def _past_day(text: str) -> date:
    try:
        day = date.fromisoformat(text)
    except ValueError:
        raise argparse.ArgumentTypeError("write it as year-month-day, such as 2026-12-24") from None
    if not timedelta(0) <= date.today() - day <= timedelta(days=365):
        raise argparse.ArgumentTypeError("must be in the past year")
    return day


def _yes(question: str) -> bool:
    while True:
        answer = input(f"{question} (yes/no) ").strip().lower()
        if answer in ("y", "yes", "n", "no"):
            return answer[0] == "y"


def _ask(question: str, check, example: str):
    """Ask until the answer is right. Nothing keeps what was there."""
    while True:
        answer = input(f"{question}\n  {example}: ").strip()
        if not answer:
            return None
        try:
            return check(answer)
        except argparse.ArgumentTypeError as problem:
            print(f"  {problem}")


def _one_of(options):
    def check(text: str) -> str:
        if text.lower() not in options:
            raise argparse.ArgumentTypeError(f"choose one of {', '.join(options)}")
        return text.lower()

    return check


def _setup(args) -> int:
    print("A few questions for your training plan. Press Enter to skip one or keep what you had.\n")
    questions = {
        "sports": (
            "Which sports can you do? Only name what you have the time, place and gear for.",
            _sports,
            "run, ride, swim, strength",
        ),
        "time": (
            "On which days can you train, and how many minutes at most?",
            _week,
            "such as mon 45, wed 60, sat 120",
        ),
        "days_per_week": (
            "How many of those days do you want to train?",
            _between(1, MOST_DAYS_PER_WEEK),
            f"1 to {MOST_DAYS_PER_WEEK}",
        ),
        "goal": (
            "What is your goal? Short and long are race distances.",
            _one_of(sorted(GOALS)),
            ", ".join(sorted(GOALS)),
        ),
        "level": (
            "How would you describe yourself?",
            _one_of(HARD_PER_WEEK),
            ", ".join(HARD_PER_WEEK),
        ),
    }
    answers = {key: _ask(*question) for key, question in questions.items()}
    with Store() as store:
        store.set_profile(**{key: value for key, value in answers.items() if value is not None})
        profile = store.profile()
    if "safety" not in profile:
        print("\nThree health questions, because the plan has hard sessions too.")
        _safety(args)
    print('\nDo you have a race? Add it with: vo2ss race "City run" 2027-04-18 --km 10')
    print("Football every Thursday? vo2ss fixed thu football 90")
    print("A holiday? vo2ss away 2027-02-01 2027-02-08")
    print("Your plan: vo2ss plan")
    return 0


def _plan(args) -> int:
    with Store() as store:
        try:
            planner = Planner(Metrics(store))
        except NotReady as problem:
            print(problem, file=sys.stderr)
            return 1
        weeks = planner.weeks(args.weeks)
        if args.json:
            print(json.dumps(plan_json(planner, weeks), default=str, indent=2))
        else:
            print(plan_text(planner, weeks))
    return 0


def _race(args) -> int:
    with Store() as store:
        known = store.profile().get("races", [])
        if args.name:
            known = [r for r in known if r["name"].lower() != args.name.lower()]
            if not args.remove:
                if not args.day or not args.km:
                    print(
                        'Write it like: vo2ss race "City run" 2027-04-18 --km 10', file=sys.stderr
                    )
                    return 1
                if any(r["day"] == str(args.day) for r in known):
                    print("There already is a race on that day", file=sys.stderr)
                    return 1
                known.append(
                    {
                        "name": args.name,
                        "day": str(args.day),
                        "sport": args.sport,
                        "km": args.km,
                        "main": not args.training,
                    }
                )
            store.set_profile(races=known)
    for race in sorted(known, key=lambda r: r["day"]):
        small = "" if race["main"] else ", as training"
        print(f"{race['day']}  {race['name']}, {race['km']:g} km {race['sport']}{small}")
    if not known:
        print("No races")
    return 0


def _away(args) -> int:
    with Store() as store:
        known = store.profile().get("away", [])
        if args.start:
            end = args.end or args.start
            if end < args.start:
                print("The last day comes before the first", file=sys.stderr)
                return 1
            known = [a for a in known if a[0] != str(args.start)]
            if not args.remove:
                known.append([str(args.start), str(end)])
            store.set_profile(away=known)
    for start, end in sorted(known):
        print(f"Away from {start} to {end}")
    if not known:
        print("No days away")
    return 0


def _fixed(args) -> int:
    with Store() as store:
        known = store.profile().get("fixed", {})
        if args.weekday:
            known.pop(args.weekday, None)
            if not args.remove:
                if not args.name or not args.minutes:
                    print("Write it like: vo2ss fixed thu football 90", file=sys.stderr)
                    return 1
                known[args.weekday] = {"name": args.name.capitalize(), "minutes": args.minutes}
            store.set_profile(fixed=known)
    for day in WEEKDAYS:
        if day in known:
            print(f"{day}  {known[day]['name']}, {known[day]['minutes']} min")
    if not known:
        print("Nothing fixed")
    return 0


def _safety(args) -> int:
    print("Your answers stay on this computer.")
    answers = {
        "symptoms": _yes(
            "Do you get chest pain, fainting, a racing heart or unusual breathlessness in exercise?"
        ),
        "disease": _yes("Do you have a heart, kidney or metabolic disease, such as diabetes?"),
        "cleared": False,
    }
    if answers["symptoms"] or answers["disease"]:
        answers["cleared"] = _yes("Did a doctor say that you may train hard?")
    with Store() as store:
        store.set_profile(safety=answers)
    if answers["symptoms"] and not answers["cleared"]:
        print("Please see a doctor before you train. The app gives no workouts until then.")
    elif answers["disease"] and not answers["cleared"]:
        print("Ask your doctor about hard training. Until then you only get easy sessions.")
    else:
        print("Thank you. This is not a medical check, so see a doctor if something changes.")
    return 0


def _feel(args) -> int:
    with Store() as store:
        store.set_profile(feeling={"state": args.state, "fever": args.fever}, on=args.since)
    print("Good to have you back." if args.state == "well" else "Take care. Rest comes first.")
    print("See: vo2ss today")
    return 0


def _today(args) -> int:
    with Store() as store:
        metrics = Metrics(store)
        try:
            planned = Planner(metrics).for_today()
        except NotReady:
            planned = None
        advice = advise(metrics, sport=args.sport, minutes=args.minutes, planned=planned)
        # Without heart rate, such as in the pool, this tells later what the workout was.
        chosen = {name: advice["session"][name] for name in ("kind", "sport")}
        if not any(w.day == metrics.today for w in metrics.workouts):
            store.set_profile(advised=chosen)
    if args.json:
        advice["reasons"] = [asdict(reason) for reason in advice["reasons"]]
        print(json.dumps(advice, default=str, indent=2))
    else:
        print(advice_text(advice))
    return 0


def _metrics(args) -> int:
    with Store() as store:
        data = report.build(store, weeks=args.weeks)
    print(json.dumps(data, default=str, indent=2) if args.json else report.as_text(data))
    return 0


def _key(args) -> int:
    try:
        if sys.stdin.isatty():
            print(f"Make your key at {WHERE[args.service]}")
            print("Paste it below and press Enter. You will see nothing appear: that is normal.")
            key = getpass.getpass("Key: ")
        else:
            key = sys.stdin.read()  # pbpaste | vo2ss key garmin
        path = save_key(args.service, key)
    except ValueError as problem:
        print(problem, file=sys.stderr)
        return 1
    print(f"Saved a key of {len(key.strip())} characters in {path}. Only you can read it.")
    return 0


def _import(args) -> int:
    with Store() as store:
        return _report(store, import_path(store, args.path))


def _sync(args) -> int:
    since = date.today() - timedelta(days=args.days)
    with Store() as store:
        if args.source == "garmin":
            with garmin.connect() as client:
                result = garmin.sync(store, client, since=since)
        else:
            with mywhoosh.connect(load_key("intervals")) as session:
                result = mywhoosh.sync(store, session, since=since)
        return _report(store, result)


def _report(store: Store, result: Result) -> int:
    copies = refresh_duplicates(store)
    print(f"New: {result.added}   Already here: {result.known}   Skipped: {len(result.skipped)}")
    for line in result.skipped[:20]:
        print(f"  {line}")
    if len(result.skipped) > 20:
        print(f"  and {len(result.skipped) - 20} more")
    for note in result.notes:
        print(note)
    print(f"Total: {len(store.activities())} activities, {copies} copies left out")
    return 0


def _list(args) -> int:
    with Store() as store:
        rows = store.activities()[-args.limit :]
    if not rows:
        print("No activities yet. Try: vo2ss import <file>")
    for row in reversed(rows):
        start = datetime.fromisoformat(row["start"]).astimezone()
        parts = [f"{start:%Y-%m-%d %H:%M}", f"{row['sport']:<8}"]
        parts.append(f"{(row['moving_s'] or row['duration_s']) / 60:4.0f} min")  # no pauses
        parts.append(f"{row['distance_m'] / 1000:6.1f} km" if row["distance_m"] else " " * 9)
        parts.append(f"{row['avg_hr']:3.0f} bpm" if row["avg_hr"] else " " * 7)
        parts.append(f"{row['avg_power']:3.0f} W" if row["avg_power"] else " " * 5)
        parts.append(row["source"])
        print("  ".join(parts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
