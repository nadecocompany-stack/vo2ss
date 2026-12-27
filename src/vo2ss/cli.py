"""Your training data, on your own computer. Start with: vo2ss app"""

from __future__ import annotations

import argparse
import getpass
import json
import sys
from dataclasses import asdict
from datetime import date, datetime, timedelta
from pathlib import Path

from . import app, report, shortcut
from .advice import GOALS, HARD_PER_WEEK, MOST_DAYS_PER_WEEK
from .advice import as_text as advice_text
from .details import (
    PROFILE,
    between,
    coming_day,
    one_of,
    pace,
    past_day,
    remove_race,
    remove_target,
    set_away,
    set_fixed,
    set_race,
    set_target,
    sports,
    week,
)
from .duplicates import refresh_duplicates
from .followed import as_json as followed_json
from .followed import as_text as followed_text
from .followed import followed, remember
from .keys import WHERE, KeyMissing, load_key, save_key
from .library import SPORTS
from .metrics import Metrics
from .plan import MOST_WEEKS, WEEKDAYS, NotReady, Planner, advice_for_today
from .plan import as_json as plan_json
from .plan import as_text as plan_text
from .sources import garmin, mywhoosh
from .sources.common import Result, SourceProblem
from .sources.local import import_path
from .store import Store
from .target import MOST_TARGET_WEEKS
from .target import as_text as target_text


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        return args.run(args)
    except (KeyMissing, SourceProblem, app.NotStarted, argparse.ArgumentTypeError) as problem:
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
            f"--{name.replace('_', '-')}", type=between(low, high), metavar=f"{low}-{high}"
        )
    command.add_argument("--threshold-pace", type=pace, metavar="M:SS", help="per km, 1-hour pace")
    command.add_argument("--sex", choices=["female", "male"], help="only for load from heart rate")
    command.add_argument(
        "--sports", type=sports, metavar="run,ride,swim,strength", help="only what you can do"
    )
    command.add_argument(
        "--time", type=week, metavar='"mon 45, sat 90"', help="minutes on each day you can train"
    )
    command.add_argument("--goal", choices=sorted(GOALS), help="short and long are race distances")
    command.add_argument("--level", choices=list(HARD_PER_WEEK))
    command.add_argument("--days-per-week", type=between(1, MOST_DAYS_PER_WEEK), metavar="1-6")
    command.set_defaults(run=_profile)

    command = commands.add_parser("setup", help="answer a few questions to get a training plan")
    command.set_defaults(run=_setup)

    command = commands.add_parser("plan", help="your training plan, until your race")
    command.add_argument("--weeks", type=between(1, MOST_WEEKS), help="how many weeks")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_plan)

    command = commands.add_parser("goal", help="a time you want to run within some weeks")
    command.add_argument("km", nargs="?", help="such as 5, 10 or 21.1")
    command.add_argument("time", nargs="?", help="such as 25:00, or 1:45:00")
    command.add_argument("--weeks", default="10", help=f"up to {MOST_TARGET_WEEKS} (10)")
    command.add_argument("--remove", action="store_true")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_goal)

    command = commands.add_parser("race", help="add, remove or show races")
    command.add_argument("name", nargs="?")
    command.add_argument("day", nargs="?", type=coming_day, metavar="YYYY-MM-DD")
    command.add_argument("--sport", choices=SPORTS, default="run")
    command.add_argument("--km", type=between(0.1, 1000))
    command.add_argument("--training", action="store_true", help="a small race, no easing off")
    command.add_argument("--remove", action="store_true")
    command.set_defaults(run=_race)

    command = commands.add_parser("away", help="days without training, such as a holiday")
    command.add_argument("start", nargs="?", type=coming_day, metavar="YYYY-MM-DD")
    command.add_argument("end", nargs="?", type=coming_day, metavar="YYYY-MM-DD")
    command.add_argument("--remove", action="store_true")
    command.set_defaults(run=_away)

    command = commands.add_parser("fixed", help="something you do every week, such as football")
    command.add_argument("weekday", nargs="?", choices=WEEKDAYS)
    command.add_argument("name", nargs="?")
    command.add_argument("minutes", nargs="?", type=between(10, 600))
    command.add_argument("--remove", action="store_true")
    command.set_defaults(run=_fixed)

    command = commands.add_parser("safety", help="three health questions before hard training")
    command.set_defaults(run=_safety)

    command = commands.add_parser("feel", help="say that you are ill, injured or well again")
    command.add_argument("state", choices=["ill", "injured", "well"])
    command.add_argument("--fever", action="store_true", help="fever, chest symptoms or body aches")
    command.add_argument("--since", type=past_day, metavar="YYYY-MM-DD", help="if not today")
    command.set_defaults(run=_feel)

    command = commands.add_parser("today", help="what to train today, and why")
    command.add_argument("--sport", choices=SPORTS)
    command.add_argument("--minutes", type=between(15, 600), help="how much time you have")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_today)

    command = commands.add_parser("app", help="open the screens in your browser")
    command.add_argument("--port", type=between(1024, 65535), default=app.PORT)
    command.add_argument("--no-browser", action="store_true", help="only start it")
    command.add_argument("--background", action="store_true", help="start it and go on")
    command.set_defaults(run=_app)

    command = commands.add_parser("shortcut", help="make a VO-2SS app in your Applications (Mac)")
    command.set_defaults(run=_shortcut)

    command = commands.add_parser("key", help="save a personal key")
    command.add_argument("service", choices=sorted(WHERE))
    command.set_defaults(run=_key)

    command = commands.add_parser("import", help="import a file, a folder or your Strava archive")
    command.add_argument("path", type=Path)
    command.set_defaults(run=_import)

    command = commands.add_parser("sync", help="fetch new data")
    command.add_argument("source", choices=["garmin", "mywhoosh"])
    command.add_argument("--days", type=between(1, 3650), default=90, help="how far back (90)")
    command.set_defaults(run=_sync)

    command = commands.add_parser("metrics", help="show your progress")
    command.add_argument("--weeks", type=between(1, 520), default=8, help="how many weeks (8)")
    command.add_argument("--json", action="store_true", help="everything, for other programs")
    command.set_defaults(run=_metrics)

    command = commands.add_parser("list", help="show your latest activities")
    command.add_argument("--limit", type=between(1, 10000), default=20)
    command.set_defaults(run=_list)
    return parser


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


def _setup(args) -> int:
    print("A few questions for your training plan. Press Enter to skip one or keep what you had.\n")
    questions = {
        "sports": (
            "Which sports can you do? Only name what you have the time, place and gear for.",
            sports,
            "run, ride, swim, strength",
        ),
        "time": (
            "On which days can you train, and how many minutes at most?",
            week,
            "such as mon 45, wed 60, sat 120",
        ),
        "days_per_week": (
            "How many of those days do you want to train?",
            between(1, MOST_DAYS_PER_WEEK),
            f"1 to {MOST_DAYS_PER_WEEK}",
        ),
        "goal": (
            "What is your goal? Short and long are race distances.",
            one_of(sorted(GOALS)),
            ", ".join(sorted(GOALS)),
        ),
        "level": (
            "How would you describe yourself?",
            one_of(HARD_PER_WEEK),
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
    print("A time you want to run? vo2ss goal 5 25:00 --weeks 10")
    print("Football every Thursday? vo2ss fixed thu football 90")
    print("A holiday? vo2ss away 2027-02-01 2027-02-08")
    print("Your plan: vo2ss plan")
    return 0


def _plan(args) -> int:
    with Store() as store:
        metrics = Metrics(store)
        remember(metrics)
        try:
            planner = Planner(metrics)
        except NotReady as problem:
            print(problem, file=sys.stderr)
            return 1
        weeks, days = planner.weeks(args.weeks), followed(metrics)
        if args.json:
            answer = plan_json(planner, weeks) | {"followed": followed_json(days)}
            print(json.dumps(answer, default=str, indent=2))
        else:
            print(plan_text(planner, weeks))
            print(followed_text(days), end="\n" if days else "")
    return 0


def _goal(args) -> int:
    with Store() as store:
        if args.remove:
            remove_target(store, today=date.today())
        elif args.km:
            if not args.time:
                print("Write it like: vo2ss goal 5 25:00 --weeks 10", file=sys.stderr)
                return 1
            set_target(store, args.km, args.time, args.weeks, today=date.today())
        try:
            planner = Planner(Metrics(store))
        except NotReady as problem:
            print(problem, file=sys.stderr)
            return 1
        answer = plan_json(planner, planner.weeks())["target"]
    print(json.dumps(answer, default=str, indent=2) if args.json else target_text(answer))
    return 0


def _race(args) -> int:
    with Store() as store:
        if args.name and args.remove:
            remove_race(store, args.name)
        elif args.name:
            if not args.day or not args.km:
                print('Write it like: vo2ss race "City run" 2027-04-18 --km 10', file=sys.stderr)
                return 1
            set_race(store, args.name, args.day, args.km, args.sport, not args.training)
        known = store.profile().get("races", [])
    for race in sorted(known, key=lambda r: r["day"]):
        small = "" if race["main"] else ", as training"
        print(f"{race['day']}  {race['name']}, {race['km']:g} km {race['sport']}{small}")
    if not known:
        print("No races")
    return 0


def _away(args) -> int:
    with Store() as store:
        if args.start:
            set_away(store, args.start, None if args.remove else args.end or args.start)
        known = store.profile().get("away", [])
    for start, end in sorted(known):
        print(f"Away from {start} to {end}")
    if not known:
        print("No days away")
    return 0


def _fixed(args) -> int:
    with Store() as store:
        if args.weekday and args.remove:
            set_fixed(store, args.weekday)
        elif args.weekday:
            if not args.name or not args.minutes:
                print("Write it like: vo2ss fixed thu football 90", file=sys.stderr)
                return 1
            set_fixed(store, args.weekday, args.name, args.minutes)
        known = store.profile().get("fixed", {})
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
        remember(metrics)
        advice = advice_for_today(store, metrics, sport=args.sport, minutes=args.minutes)
    if args.json:
        advice["reasons"] = [asdict(reason) for reason in advice["reasons"]]
        print(json.dumps(advice, default=str, indent=2))
    else:
        print(advice_text(advice))
    return 0


def _metrics(args) -> int:
    with Store() as store:
        data = report.build(Metrics(store), weeks=args.weeks)
    print(json.dumps(data, default=str, indent=2) if args.json else report.as_text(data))
    return 0


def _app(args) -> int:
    if args.background:
        app.run_in_background(int(args.port))
    else:
        app.run(int(args.port), browser=not args.no_browser)
    return 0


def _shortcut(args) -> int:
    if sys.platform != "darwin":
        print("This only works on a Mac. Everywhere else: vo2ss app", file=sys.stderr)
        return 1
    try:
        print(f"Made {shortcut.make()}. Open it from Launchpad or Spotlight.")
    except OSError as problem:
        print(problem, file=sys.stderr)
        return 1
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
