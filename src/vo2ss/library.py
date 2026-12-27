"""The workouts, built to fit the time there is.

The sessions are normal coaching practice. No interval format is clearly better than
another (network meta-analysis of 19 publications, doi 10.1186/s13102-026-01891-7), so long
and short intervals are offered as equals.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .physiology import load_from_ratio

# From rest to hardest. The level is what the rules allow or forbid.
REST, RECOVERY, EASY, MODERATE, HARD = range(5)
LEVEL = {
    "rest": REST,
    "recovery": RECOVERY,
    "easy": EASY,
    "long": EASY,
    "tempo": MODERATE,
    "threshold": HARD,
    "vo2max": HARD,
    "short": HARD,
    "test": HARD,
    "strength": EASY,
}
SPORTS = ("run", "ride", "swim")
TEST_M = 5000
LONG_FROM = {"run": 45, "ride": 60, "swim": 40}  # minutes, only for the name


@dataclass(frozen=True)
class Step:
    name: str
    seconds: int
    low: float  # parts of the threshold power or speed
    high: float
    effort: str


@dataclass(frozen=True)
class Session:
    kind: str
    sport: str | None
    title: str
    steps: tuple[Step, ...] = field(default=())

    @property
    def seconds(self) -> int:
        return sum(s.seconds for s in self.steps)

    @property
    def load(self) -> float:
        return sum(load_from_ratio(s.seconds, (s.low + s.high) / 2) for s in self.steps)

    def metres(self, threshold_speed: float) -> float:
        return sum(s.seconds * (s.low + s.high) / 2 for s in self.steps) * threshold_speed


@dataclass(frozen=True)
class _Steady:
    title: str
    low: float
    high: float
    effort: str
    shortest: int  # minutes
    longest: int


@dataclass(frozen=True)
class _Intervals:
    title: str
    work_s: int
    rest_s: int
    low: float
    high: float
    effort: str
    fewest: int
    most: int
    # Short intervals come in sets: this many, with longer rest in between.
    per_set: int = 1
    set_rest_s: int = 0


_TALK = "you can talk in full sentences"
_LIBRARY: dict[tuple[str, str], _Steady | _Intervals] = {
    ("ride", "recovery"): _Steady("Recovery ride", 0.40, 0.55, "very easy", 20, 45),
    ("ride", "easy"): _Steady("Easy ride", 0.56, 0.75, _TALK, 30, 150),
    ("ride", "long"): _Steady("Long ride", 0.56, 0.75, _TALK, 45, 240),
    ("ride", "tempo"): _Intervals(
        "Tempo", 720, 300, 0.80, 0.90, "comfortably hard, a few words at a time", 2, 4
    ),
    ("ride", "threshold"): _Intervals(
        "Threshold", 480, 240, 0.95, 1.00, "hard, but you could hold it for an hour", 2, 5
    ),
    ("ride", "vo2max"): _Intervals(
        "Long intervals", 240, 180, 1.06, 1.15, "very hard, the last minute is a fight", 3, 6
    ),
    ("ride", "short"): _Intervals(
        "Short intervals",
        30,
        15,
        1.10,
        1.20,
        "very hard, but the same power to the end",
        2,
        4,
        12,
        240,
    ),
    ("run", "recovery"): _Steady("Recovery run", 0.60, 0.72, "very easy", 15, 30),
    ("run", "easy"): _Steady("Easy run", 0.70, 0.84, _TALK, 20, 75),
    ("run", "long"): _Steady("Long run", 0.70, 0.84, _TALK, 25, 150),
    ("run", "tempo"): _Intervals(
        "Tempo", 600, 120, 0.88, 0.93, "comfortably hard, a few words at a time", 2, 3
    ),
    ("run", "threshold"): _Intervals(
        "Threshold", 360, 90, 0.96, 1.00, "hard, but you could hold it for an hour", 3, 5
    ),
    ("run", "vo2max"): _Intervals(
        "Long intervals", 180, 150, 1.02, 1.07, "your 5 km race effort", 3, 6
    ),
    ("run", "short"): _Intervals(
        "Short intervals", 30, 30, 1.05, 1.12, "fast and relaxed, never a sprint", 2, 3, 10, 180
    ),
    ("swim", "recovery"): _Steady(
        "Recovery swim", 0.65, 0.75, "very easy, think about your technique", 15, 30
    ),
    ("swim", "easy"): _Steady("Easy swim", 0.75, 0.86, "easy, rest at the wall if needed", 20, 60),
    ("swim", "long"): _Steady("Long swim", 0.75, 0.86, "easy, rest at the wall if needed", 30, 90),
    ("swim", "tempo"): _Intervals(
        "Tempo", 300, 30, 0.90, 0.95, "comfortably hard, your stroke stays long", 3, 6
    ),
    ("swim", "threshold"): _Intervals(
        "Threshold", 120, 20, 0.97, 1.00, "hard, but the last one is as fast as the first", 6, 14
    ),
    ("swim", "vo2max"): _Intervals("Long intervals", 60, 40, 1.03, 1.08, "very hard", 8, 14),
    ("swim", "short"): _Intervals(
        "Short intervals", 30, 30, 1.08, 1.15, "fast, with a clean stroke", 2, 3, 8, 120
    ),
}
_EASY_PART = {"ride": (0.45, 0.65), "run": (0.65, 0.78), "swim": (0.65, 0.80)}
_REST_PART = {"ride": (0.40, 0.55), "run": (0.45, 0.65), "swim": (0.30, 0.50)}

REST_DAY = Session("rest", None, "Rest day")


def build(sport: str, kind: str, minutes: float) -> Session | None:
    """The session that fits in this time. None if there is too little time for it."""
    recipe = _LIBRARY[sport, kind]
    if isinstance(recipe, _Steady):
        if minutes < recipe.shortest:
            return None
        return steady(sport, kind, min(minutes, recipe.longest) // 5 * 5)
    return _intervals(sport, kind, recipe, minutes)


def steady(sport: str, kind: str, minutes: float) -> Session:
    """An easy session of exactly this length."""
    recipe, length = _LIBRARY[sport, kind], int(minutes)
    step = Step("steady", length * 60, recipe.low, recipe.high, recipe.effort)
    # The longest session of a week can be short. Then "long" is a strange name for it.
    short = kind == "long" and length < LONG_FROM[sport]
    title = _LIBRARY[sport, "easy"].title if short else recipe.title
    return Session(kind, sport, f"{title}, {length} min", (step,))


def middle(sport: str, kind: str) -> float:
    recipe = _LIBRARY[sport, kind]
    return (recipe.low + recipe.high) / 2


def strength(minutes: float) -> Session:
    length = int(minutes)
    effort = (
        "squat, hinge, lunge, calf raise, push, pull and core: 2 or 3 sets of 5 to 10, and stop"
        " when you could do 2 more"
    )
    return Session(
        "strength",
        "strength",
        f"Strength, {length} min",
        (Step("strength", length * 60, 0.60, 0.66, effort),),
    )


def test(seconds: float, speed: float, minutes: float, limit_m: float) -> Session | None:
    """An all-out 5 km that should take so many seconds. "speed" is the threshold speed.

    The warm-up is as long as the time and the distance limit for a run allow.
    """
    work = 30 * round(seconds / 30)
    part, easy = TEST_M / work / speed, _EASY_PART["run"]
    effort = "5 km as fast as you can. Start calmly and keep one even pace"
    for warm, cool in ((900, 600), (600, 300)):
        steps = (
            Step("warm-up", warm, *easy, "easy, with a few short faster bits at the end"),
            Step("work", work, 0.98 * part, 1.02 * part, effort),
            Step("cool-down", cool, *easy, "easy"),
        )
        session = Session("test", "run", "5 km test", steps)
        if session.seconds <= minutes * 60 and session.metres(speed) <= limit_m:
            return session
    return None


def build_within(
    sport: str,
    kind: str,
    minutes: float,
    *,
    limit_m: float | None,
    speed: float | None,
    usual: float,
) -> Session | None:
    """The session, made shorter until a run stays under the distance limit."""
    session = build(sport, kind, minutes)
    if sport != "run":
        return session
    if limit_m is None or speed is None:
        # Nothing to compare with, so the first run is a short one.
        return build(sport, kind, min(minutes, 25)) if LEVEL[kind] <= EASY else None
    if session is None or session.metres(speed) <= limit_m:
        return session
    if LEVEL[kind] <= EASY:
        # To the minute, so somebody with short runs can still grow by 10%.
        allowed = int(limit_m / speed / middle(sport, kind) / 60)
        if kind == "long" and allowed <= usual:
            return None
        return steady(sport, kind, allowed) if allowed >= 5 else None
    while session and session.metres(speed) > limit_m:
        minutes = min(minutes, session.seconds / 60) - 5
        session = build(sport, kind, minutes)
    return session


def _intervals(sport: str, kind: str, r: _Intervals, minutes: float) -> Session | None:
    # A set of one is just a repeat with its rest.
    set_s = r.per_set * r.work_s + (r.per_set - 1) * r.rest_s
    between = r.set_rest_s or r.rest_s
    warm, cool = (900, 600) if minutes >= 60 else (600, 300)
    count = int((minutes * 60 - warm - cool + between) // (set_s + between))
    if count < r.fewest:
        return None
    count = min(count, r.most)

    easy = _EASY_PART[sport]
    work = Step("work", r.work_s, r.low, r.high, r.effort)
    steps = [Step("warm-up", warm, *easy, "easy, a little faster at the end")]
    for n in range(count):
        if n:
            steps.append(Step("recover", between, *_REST_PART[sport], "very easy"))
        for repeat in range(r.per_set):
            if repeat:
                steps.append(Step("recover", r.rest_s, *_REST_PART[sport], "very easy"))
            steps.append(work)
    steps.append(Step("cool-down", cool, *easy, "easy"))

    length = f"{r.work_s // 60} min" if r.work_s >= 60 else f"{r.work_s} s"
    repeats = f"{count} × {length}"
    if r.per_set > 1:
        repeats = f"{count} × ({r.per_set} × {length})"
    return Session(kind, sport, f"{r.title}, {repeats}", tuple(steps))
