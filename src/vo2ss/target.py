"""A time to run within a number of weeks: is it possible, and what does it take?

The training is always at the pace of today. The target decides which sessions come, how long
the plan is, and when to test.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import date, timedelta
from statistics import median

from . import physiology as phys
from .advice import JUDGEMENT, MIX, RUN_SPIKE, Evidence, Reason
from .library import LEVEL, MODERATE, TEST_M
from .metrics import Metrics

FEWEST_WEEKS, MOST_TARGET_WEEKS = 4, 52
SHORTEST_KM, LONGEST_KM = 3, 42.2
# How much faster somebody gets in six weeks. Judgement, from studies with 0 to 7% in 4 to 6 weeks.
BLOCK_WEEKS, REALISTIC, AMBITIOUS = 6, 0.03, 0.05
# After this it goes half as fast. Judgement: the studies are not longer, and gains get smaller.
FULL_SPEED_WEEKS = 12
# And here it stops. Judgement: we found no study that followed runners towards a time for longer.
MOST_FASTER = {REALISTIC: 0.10, AMBITIOUS: 0.15}
TEST_EVERY_DAYS = 35
RUNS_PER_WEEK = 3  # fewer is little for a faster time. Judgement
# The parts of VO2max that belong to each kind of running, as in the tables of Daniels.
EASY_SHARE, THRESHOLD_SHARE, INTERVAL_SHARE = (0.65, 0.74), 0.88, 0.975

GAIN = Evidence(
    "judgement",
    "Short studies of recreational runners found gains from nothing to over 10% on 5 or 10 km. In"
    " one, 12 weeks gave 3 to 6% on 10 km. The limits are ours",
    "https://doi.org/10.1249/MSS.0000000000002968",
)
RACE_TIMES = Evidence(
    "moderate",
    "2,303 runners: one race predicts another well on average, up to a half marathon. Half ran a"
    " marathon at least 10 minutes slower than predicted",
    "https://doi.org/10.1186/s13102-016-0052-y",
)
MORE_RUNNING = Evidence(
    "moderate",
    "2,303 runners: weekly distance, tempo runs and intervals all went with faster times. A link,"
    " not proof",
    "https://doi.org/10.1186/s13102-016-0052-y",
)
KINDS = {
    "easy": ("Easy run", "Builds your base, and keeps you fresh for the hard days"),
    "long": ("Long run", "Makes you last longer. It grows in small steps"),
    "threshold": ("Threshold", "Lets you hold a hard pace for longer"),
    "vo2max": ("Long intervals", "Raises the most oxygen you can use"),
    "short": ("Short intervals", "The same as long intervals, in smaller bits"),
    "tempo": ("Tempo", "Makes a firm pace feel normal"),
    "recovery": ("Recovery run", "Very easy, so you recover"),
    "test": ("5 km test", "Shows how far you are, and sets new paces"),
    "ride": ("Ride", "Extra training without the impact of running"),
    "swim": ("Swim", "Extra training without the impact of running"),
    "strength": ("Strength", "Helps you run with less effort"),
}


@dataclass(frozen=True)
class Target:
    km: float
    seconds: int
    start: date
    by: date
    sport: str = "run"

    @property
    def name(self) -> str:
        return f"{self.km:g} km in {clock(self.seconds)}"

    @property
    def vo2max(self) -> float:
        return phys.vo2max_from_race(self.km * 1000, self.seconds)


@dataclass(frozen=True)
class Level:
    """How fit somebody is as a runner, from what they really ran."""

    vo2max: float
    basis: str
    day: date | None
    sure: bool  # from a hard effort, or told. If not, it shows only what they can do at least

    def seconds(self, km: float) -> float:
        return phys.race_time(self.vo2max, km * 1000)


def target(metrics: Metrics) -> Target | None:
    told = metrics.told("target", metrics.today)
    if not told:
        return None
    days = {name: date.fromisoformat(told[name]) for name in ("start", "by")}
    return Target(**{**told, **days})


# --- where somebody is now


def tested(metrics: Metrics) -> set[date]:
    """Days with a test in the plan. Then a run counts as all-out, whatever the heart did."""
    return {day for day, v in metrics.profile.get("advised", []) if v.get("kind") == "test"}


def _efforts(metrics: Metrics, metres: int) -> list[tuple[float, date, bool]]:
    """The best times of the last 90 days, and if they were hard."""
    found, tests = [], tested(metrics)
    for seconds, day, hard in metrics.run_efforts(metres):
        found.append((seconds, day, hard is True or day in tests))
    return found


def last_proof(metrics: Metrics) -> date | None:
    """The last day somebody ran 5 km or more really hard."""
    efforts = [e for metres in (5000, 10000, 21097) for e in _efforts(metrics, metres)]
    return max((day for _, day, hard in efforts if hard), default=None)


def level(metrics: Metrics) -> Level | None:
    found = []
    for metres in (1000, 5000, 10000, 21097):
        for seconds, day, hard in _efforts(metrics, metres):
            name = "half marathon" if metres == 21097 else f"{metres // 1000} km"
            basis = f"your best {name} ({clock(seconds)} on {day:%-d %b})"
            sure = hard and metres >= 5000  # one kilometre says little about five
            found.append(Level(phys.vo2max_from_race(metres, seconds), basis, day, sure))
    if any(x.sure for x in found):
        # A longer run that was faster counts too, even if it looked easy.
        found = [x for x in found if "1 km" not in x.basis]
        best = max(found, key=lambda x: x.vo2max)
        return Level(best.vo2max, best.basis, best.day, True)
    if told := metrics.told("threshold_pace", metrics.today):
        value = phys.vo2max_from_race(3600 / told * 1000, 3600)
        return Level(value, f"your threshold pace ({clock(told)} per km)", None, True)
    return max(found, key=lambda x: x.vo2max, default=None)


# --- what is possible


def _blocks(weeks: float) -> float:
    weeks = max(0, weeks)
    return (min(weeks, FULL_SPEED_WEEKS) + max(0, weeks - FULL_SPEED_WEEKS) / 2) / BLOCK_WEEKS


def possible(seconds: float, weeks: float, rate: float = REALISTIC) -> float:
    """The time after so many weeks of training."""
    return seconds * max((1 - rate) ** _blocks(weeks), 1 - MOST_FASTER[rate])


def weeks_needed(seconds: float, wanted: float, rate: float = REALISTIC) -> float | None:
    """None if it is further away than anybody can say something about."""
    if wanted >= seconds:
        return 0
    if wanted < seconds * (1 - MOST_FASTER[rate]):
        return None
    weeks = math.log(wanted / seconds) / math.log(1 - rate) * BLOCK_WEEKS
    return weeks if weeks <= FULL_SPEED_WEEKS else 2 * weeks - FULL_SPEED_WEEKS


@dataclass(frozen=True)
class Outlook:
    verdict: str  # "there", "realistic", "ambitious", "too soon" or "unknown"
    aim: int  # the time to train for, in seconds
    now: float | None = None
    when: date | None = None  # when the target becomes realistic, if it is too soon and we can say


def outlook(goal: Target, now: Level | None, day: date) -> Outlook:
    """Can it be done by that day? Training counts from the day the level was shown."""
    if now is None:
        return Outlook("unknown", goal.seconds)
    since = max(goal.start, now.day or goal.start)
    weeks, time = (day - since).days / 7, now.seconds(goal.km)
    if goal.seconds >= time:
        return Outlook("there", goal.seconds, time)
    if goal.seconds >= math.floor(possible(time, weeks)):
        return Outlook("realistic", goal.seconds, time)
    if goal.seconds >= math.floor(possible(time, weeks, AMBITIOUS)):
        return Outlook("ambitious", goal.seconds, time)
    needed = weeks_needed(time, goal.seconds)
    when = None if needed is None else since + timedelta(weeks=math.ceil(needed))
    return Outlook("too soon", _round(possible(time, weeks)), time, when)


def _round(seconds: float) -> int:
    """A time that is easy to remember, never faster than it was."""
    step = 5 if seconds < 3600 else 60
    return math.ceil(seconds / step) * step


# --- the answer


def answer(planner, weeks: list) -> dict | None:
    """Everything to show about the target, from the plan that was made for it."""
    goal: Target | None = planner.target
    if goal is None:
        return None
    m, now = planner.m, planner.running
    day, view = planner.target_day, planner.outlook
    left = (day - m.today).days
    runs = _runs(planner, weeks)
    return {
        "name": goal.name,
        "km": goal.km,
        "time": clock(goal.seconds),
        "per_km": clock(goal.seconds / goal.km),
        "start": goal.start,
        "weeks": round((goal.by - goal.start).days / 7),
        "day": day,
        "days_left": left,
        "over": left < 0,
        "verdict": view.verdict,
        "words": _words(goal, view, now, day),
        "aim": clock(view.aim),
        "when": view.when,
        "now": {"time": clock(view.now), "basis": now.basis, "sure": now.sure} if now else None,
        "compare": _compare(goal, view, now),
        "often": _often(planner, weeks, runs) if left >= 0 else [],
        "how": _how(planner, weeks, day) if left >= 0 else [],
        "steps": _steps(planner, weeks, view, now, day) if left >= 0 else [],
        "reasons": [asdict(r) for r in _reasons(goal, runs)],
        "notes": _notes(planner, weeks, goal, now, runs) if left >= 0 else [],
    }


def _words(goal: Target, view: Outlook, now: Level | None, day: date) -> str:
    if now is None:
        return (
            f"The app does not know yet how fast you are. Run a 5 km test first, and it can say"
            f" if {goal.name} is possible by {day:%-d %b}."
        )
    text = f"You can run {goal.km:g} km in about {clock(view.now)} now"
    text += f", going by {now.basis}."
    if not now.sure:
        text += " That is a guess, so a 5 km test comes first."
    if view.verdict == "there":
        return f"{text} That is fast enough already, so you can pick a faster time."
    text += f" {clock(goal.seconds)} is {1 - goal.seconds / view.now:.0%} faster."
    if view.verdict == "realistic":
        return f"{text} That fits in the time you have, if you train every week."
    if view.verdict == "ambitious":
        return f"{text} Some people do that in this time, but most need longer."
    text += (
        f" That is too much for this period. By {day:%-d %b}, about {clock(view.aim)} is realistic."
    )
    if view.when:
        return (
            f"{text} {clock(goal.seconds)} could come around {view.when:%B %Y}, if you keep"
            " training."
        )
    return f"{text} When {clock(goal.seconds)} could come, nobody can say. Go there in steps."


def _compare(goal: Target, view: Outlook, now: Level | None) -> list[dict]:
    """What the target asks, next to now and to what is realistic on the day."""
    wanted = {"goal": goal.vo2max}
    if now:
        wanted = {"now": now.vo2max} | wanted
        if view.verdict == "too soon":
            wanted["aim"] = phys.vo2max_from_race(goal.km * 1000, view.aim)

    def pace(share: float):
        return lambda v: clock(1000 / phys.speed_at(v, share))

    slow, fast = EASY_SHARE
    other = 10 if goal.km <= 5 else 5
    rows = {
        f"{goal.km:g} km": lambda v: clock(phys.race_time(v, goal.km * 1000)),
        "Race pace per km": lambda v: clock(phys.race_time(v, goal.km * 1000) / goal.km),
        "Easy runs per km": lambda v: f"{pace(fast)(v)}–{pace(slow)(v)}",
        "Threshold per km": pace(THRESHOLD_SHARE),
        "Long intervals per km": pace(INTERVAL_SHARE),
        f"Same level on {other} km": lambda v: clock(phys.race_time(v, other * 1000)),
        "VO2max": lambda v: f"{v:.0f}",
    }
    return [{"name": n, **{k: show(v) for k, v in wanted.items()}} for n, show in rows.items()]


def _runs(planner, weeks: list) -> list[float]:
    """Runs in each full week of normal training."""
    return [sum(s.sport == "run" for s in week.sessions) for week in _full(planner, weeks)]


def _full(planner, weeks: list) -> list:
    """Weeks of normal training that lie ahead completely, or what there is."""
    ahead = [w for w in weeks if w.monday > planner.monday] or weeks
    return [w for w in ahead if w.phase == "build"] or ahead


def _often(planner, weeks: list, runs: list[float]) -> list[dict]:
    full = _full(planner, weeks)

    def usual(values) -> str:
        low, high = min(values), max(values)
        return f"{low:g}" if low == high else f"{median(values):g} (from {low:g} to {high:g})"

    def path(values, unit: str) -> str:
        first, most = values[0], max(values)
        return f"{first:g} {unit}" if most <= first else f"{first:g}, growing to {most:g} {unit}"

    runs_only = [[s for s in w.sessions if s.sport == "run"] for w in full]
    km = [round(sum(s.metres(planner.speed) for s in ss) / 1000) for ss in runs_only]
    long = [max((s.seconds // 60 for s in ss), default=0) for ss in runs_only]
    hours = [round(w.minutes / 60, 1) for w in full]
    rows = [
        ("Training days a week", usual([len(w.days) for w in full])),
        ("Of which runs", usual(runs)),
        ("Hard days a week", usual([_hard_days(w) for w in full])),
        ("Hours a week", path(hours, "h")),
        ("Running a week", path(km, "km")),
        ("Longest run", path(long, "min")),
    ]
    return [{"name": name, "value": value} for name, value in rows]


def _hard_days(week) -> int:
    return sum(any(LEVEL[p.session.kind] >= MODERATE for p in ps) for ps in week.days.values())


def _how(planner, weeks: list, day: date) -> list[dict]:
    """Each kind of session until the day: what it is, how many, and why."""
    found = defaultdict(list)
    for week in weeks:
        for on, plans in week.days.items():
            for session in (p.session for p in plans if on < day):
                # What is not running is extra here, whatever kind it is.
                own = session.sport in ("run", "strength")
                found[session.kind if own else session.sport].append(session)
    result = []
    for key in (k for k in KINDS if k in found):
        name, why = KINDS[key]
        shown = [planner.advisor.describe(s) for s in found[key]]
        work = next((s for s in shown[0]["steps"] if s["name"] == "work"), shown[0]["steps"][0])
        low, high = min(s["minutes"] for s in shown), max(s["minutes"] for s in shown)
        length = f"{low} min" if low == high else f"{low} to {high} min"
        if len(shown[0]["steps"]) > 3:  # the repeats say more than the minutes
            length = shown[0]["title"].split(", ", 1)[1]
        result.append(
            {
                "name": name,
                "length": length,
                "times": len(shown),
                "target": work["target"],
                "effort": work["effort"],
                "why": why,
            }
        )
    return result


def _steps(planner, weeks: list, view: Outlook, now: Level | None, day: date) -> list[dict]:
    """The tests on the way, with the time that would be on schedule."""
    goal, steps = planner.target, []
    tests = [d for w in weeks for d, ps in w.days.items() if ps[0].session.kind == "test"]
    if now:
        since = max(goal.start, now.day or goal.start)
        whole = _blocks((day - since).days / 7)
    for n, test in enumerate(sorted(tests)):
        time = None
        if now and (now.sure or n):
            part = _blocks((test - since).days / 7) / whole if whole else 1
            on_day = view.now * (min(view.aim, view.now) / view.now) ** part
            fitness = phys.vo2max_from_race(goal.km * 1000, on_day)
            time = clock(_round(phys.race_time(fitness, TEST_M)))
        what = "5 km test" if time else "5 km test, to see where you are"
        steps.append({"day": test, "what": what, "time": time})
    return [*steps, {"day": day, "what": f"Goal day, {goal.km:g} km", "time": clock(view.aim)}]


def _reasons(goal: Target, runs: list[float]) -> list[Reason]:
    pace = "You train at the pace of today, not at the pace of your goal. A test sets new paces"
    return [
        Reason("How much faster you can get in a period", GAIN),
        Reason("Your time now and on other distances comes from a formula", RACE_TIMES),
        Reason("More easy running and one or two hard days a week", MORE_RUNNING),
        Reason("Most of it stays easy", MIX),
        Reason("No run is over 10% longer than your longest in 30 days", RUN_SPIKE),
        Reason(pace, JUDGEMENT),
    ]


def _notes(planner, weeks: list, goal: Target, now: Level | None, runs: list[float]) -> list[str]:
    notes = []
    if runs and median(runs) < RUNS_PER_WEEK:
        notes.append(
            f"Your plan has about {median(runs):g} runs a week. With {RUNS_PER_WEEK} or more you"
            " have a better chance, so give more days if you can: vo2ss setup"
        )
    has_test = any(s.kind == "test" for w in weeks for s in w.sessions)
    if not has_test and not (now and now.sure):
        notes.append(
            "There is no room for a 5 km test yet. It needs enough time on one day, 4 weeks of"
            " training in the app, and runs that are long enough"
        )
    if goal.km > 25:
        notes.append("In a study, half ran a marathon at least 10 minutes slower than predicted")
    return notes


def as_text(a: dict | None) -> str:
    if a is None:
        return "No goal with a time yet. Write it like: vo2ss goal 5 25:00 --weeks 10"
    if a["over"]:
        return f"{a['name']}: this goal was for {a['day']:%d %b %Y}. {a['words']}"
    lines = [f"{a['name']}, by {a['day']:%a %d %b %Y}: {a['verdict']}", f"  {a['words']}"]
    names = {"now": "Now", "aim": "By then", "goal": "Goal"}
    columns = [(key, name) for key, name in names.items() if key in a["compare"][0]]
    lines += ["", f"{'What it asks':<24}" + "".join(f"{name:<15}" for _, name in columns).rstrip()]
    for row in a["compare"]:
        lines.append(f"  {row['name']:<22}" + "".join(f"{row[k]:<15}" for k, _ in columns).rstrip())
    lines += ["", "How often", *(f"  {r['name']:<22}{r['value']}" for r in a["often"])]
    lines += ["", "How"]
    for r in a["how"]:
        lines.append(f"  {r['times']} × {r['name']}, {r['length']}: {r['target'] or r['effort']}")
        lines.append(f"    {r['why']}")
    lines += ["", "On the way"]
    for s in a["steps"]:
        lines.append(f"  {s['day']:%d %b}  {s['what']}" + (f": {s['time']}" if s["time"] else ""))
    if a["notes"]:
        lines += ["", "Good to know", *(f"  {n}" for n in a["notes"])]
    lines += ["", "Why"]
    for r in a["reasons"]:
        lines += [f"  {r['text']}", f"    {r['evidence']['grade']}: {r['evidence']['text']}"]
    return "\n".join(lines)


def clock(seconds: float) -> str:
    whole = round(seconds)
    hours, minutes = divmod(whole // 60, 60)
    return f"{hours}:{minutes:02d}:{whole % 60:02d}" if hours else f"{minutes}:{whole % 60:02d}"
