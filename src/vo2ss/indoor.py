"""Training to choose on the Ride page: roads, endurance, intervals and FTP tests.

Powers are parts of the FTP. These are common formats, and none is proven better than another
(see docs/research/plan.md). The health rules of the advice count here too.
"""

from __future__ import annotations

from dataclasses import dataclass

from .advice import Advisor
from .library import EASY, HARD, MODERATE, RECOVERY, Step
from .metrics import Metrics

RAMP_STEPS = 25


@dataclass(frozen=True)
class Module:
    id: str
    group: str
    title: str
    text: str
    level: int  # how hard it is, as in the library
    road: str
    steps: tuple[Step, ...] = ()  # none: just the road
    free: tuple[str, ...] = ()  # names of steps where you choose the power yourself
    test: str | None = None


def _step(name: str, seconds: int, level: float, effort: str) -> Step:
    return Step(name, seconds, level, level, effort)


def _warm(seconds: int = 600) -> Step:
    return _step("warm-up", seconds, 0.55, "easy")


def _cool(seconds: int = 600) -> Step:
    return _step("cool-down", seconds, 0.50, "easy")


def _repeat(times: int, work: tuple[Step, ...], rest: int) -> tuple[Step, ...]:
    """Warm up, the work so many times with easy riding in between, and cool down."""
    easy = _step("recover", rest, 0.50, "very easy")
    steps = [_warm()]
    for n in range(times):
        steps += [easy, *work] if n else work
    return (*steps, _cool())


def _work(seconds: int, level: float, effort: str) -> Step:
    return _step("work", seconds, level, effort)


_OVER_UNDER = (_work(120, 0.95, "hard"), _work(60, 1.05, "very hard")) * 3
_THIRTY = (_work(30, 1.20, "very hard"), _step("recover", 15, 0.50, "very easy")) * 10

MODULES = (
    Module(
        "flat", "Roads", "Flat ride", "Long and level. Good for a steady rhythm.", EASY, "flats"
    ),
    Module("hills", "Roads", "Rolling hills", "Up and down, up to 7%.", MODERATE, "valley"),
    Module(
        "mountain", "Roads", "Mountain climb", "Long and steep, to the snow.", MODERATE, "summit"
    ),
    Module(
        "recovery",
        "Endurance",
        "Recovery spin, 30 min",
        "Easy legs after a hard day.",
        RECOVERY,
        "flats",
        (_step("steady", 1800, 0.50, "very easy"),),
    ),
    Module(
        "endurance",
        "Endurance",
        "Endurance, 60 min",
        "The base of everything. You can talk in full sentences.",
        EASY,
        "flats",
        (_warm(), _step("steady", 2700, 0.67, "you can talk"), _cool(300)),
    ),
    Module(
        "sweetspot",
        "Intervals",
        "Sweet spot, 3 × 10 min",
        "Just under your limit. A lot of work without emptying yourself.",
        MODERATE,
        "island",
        _repeat(3, (_work(600, 0.90, "comfortably hard"),), 300),
    ),
    Module(
        "threshold",
        "Intervals",
        "Threshold, 2 × 20 min",
        "Around your FTP. Long and hard.",
        HARD,
        "island",
        _repeat(2, (_work(1200, 0.97, "hard"),), 600),
    ),
    Module(
        "overunder",
        "Intervals",
        "Over and under, 3 × 9 min",
        "Just under and just over your FTP, in turns.",
        HARD,
        "valley",
        _repeat(3, _OVER_UNDER, 300),
    ),
    Module(
        "vo2max",
        "Intervals",
        "VO2max, 5 × 3 min",
        "Very hard. The last minute is a fight.",
        HARD,
        "island",
        _repeat(5, (_work(180, 1.14, "very hard"),), 180),
    ),
    Module(
        "thirty",
        "Intervals",
        "30/15, 2 sets of 10",
        "Half a minute very hard, a quarter of a minute off.",
        HARD,
        "flats",
        _repeat(2, _THIRTY, 240),
    ),
    Module(
        "sprints",
        "Intervals",
        "Sprints, 8 × 15 s",
        "All out. The trainer follows the road, so you choose the power.",
        HARD,
        "flats",
        _repeat(8, (_work(15, 1.60, "all out"),), 225),
        free=("work",),
    ),
    Module(
        "ramp",
        "FTP test",
        "Ramp test",
        "A little harder every minute, until you cannot. About 20 minutes, and soon over.",
        HARD,
        "flats",
        test="ramp",
    ),
    Module(
        "twenty",
        "FTP test",
        "20 minute test",
        "As hard as you can hold for 20 minutes. Heavier, and closer to real riding.",
        HARD,
        "flats",
        (
            _warm(900),
            _step("recover", 300, 0.50, "very easy"),
            _step("test", 1200, 1.00, "the most you can hold to the end"),
            _cool(),
        ),
        free=("test",),
        test="20min",
    ),
)


def _ramp(ftp: float | None) -> list[dict]:
    """In watts, so it also works for somebody who does not know the FTP yet."""
    first, more = (60, 15) if ftp and ftp < 180 else (100, 20)

    def step(name: str, seconds: int, watts: int, effort: str) -> dict:
        level = watts / (ftp or 220)
        return {"name": name, "seconds": seconds, "level": level, "effort": effort, "watts": watts}

    return [
        step("warm-up", 300, first, "easy"),
        *(step("ramp", 60, first + more * n, "hold on") for n in range(RAMP_STEPS)),
        step("cool-down", 300, first, "easy"),
    ]


def _steps(module: Module, ftp: float | None) -> list[dict]:
    if module.test == "ramp":
        return _ramp(ftp)
    return [
        {
            "name": s.name,
            "seconds": s.seconds,
            "level": s.low,
            "effort": s.effort,
            "watts": round(s.low * ftp) if ftp and s.name not in module.free else None,
        }
        for s in module.steps
    ]


def offer(m: Metrics, ftp: float | None) -> dict:
    """What fits somebody today. Health decides what is offered, the advice only warns."""
    advisor = Advisor(m)
    state, over, since, comeback = advisor.feeling()
    answers = m.told("safety", m.today)
    if state != "well" and not over:
        return {"blocked": f"You are {state}. Rest until you are well", "modules": []}
    if answers and answers["symptoms"] and not answers["cleared"]:
        return {
            "blocked": "You reported symptoms during exercise. See a doctor first",
            "modules": [],
        }

    ceiling, caution = HARD, None
    if not answers:
        ceiling, caution = EASY, "Answer the three health questions in Settings for hard training"
    elif answers["disease"] and not answers["cleared"]:
        ceiling, caution = EASY, "Ask your doctor before you train hard with your condition"
    elif over and (m.today - since).days < comeback:
        ceiling, caution = EASY, f"You are building up again after being {state}. Keep it easy"
    elif advisor.ceiling < HARD and advisor.binding:
        caution = f"The advice for today is to go easier. {advisor.binding.text}"

    modules = [
        {
            "id": x.id,
            "group": x.group,
            "title": x.title,
            "text": x.text,
            "road": x.road,
            "test": x.test,
            "steps": _steps(x, ftp),
        }
        for x in MODULES
        if x.level <= ceiling
    ]
    return {"blocked": None, "caution": caution, "modules": modules}
