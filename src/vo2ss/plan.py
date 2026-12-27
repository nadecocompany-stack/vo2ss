"""The training plan: which session on which day, from today until the race.

Each week is made from what was really done before it, so the plan follows the person and
not the other way round. For one week we try every way to spread the sessions over the free
days, and keep the best one that breaks no rule. Days that have passed count as they went,
so after a missed or extra session the rest of the week changes by itself.

The limits are the same as those of today's advice (advice.py). The other numbers here are
coaching judgement, except for easing off before a race (review of 14 studies,
doi 10.1371/journal.pone.0282838).
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from itertools import combinations
from math import ceil
from statistics import mean, median

from . import library as lib
from .advice import (
    BREAK_DAYS,
    GOALS,
    HARD_PER_WEEK,
    LEARNING_DAYS,
    LEARNING_WORKOUTS,
    MIN_EASY_SHARE,
    MIN_FOR_HARD,
    MINUTES,
    MOST_DAYS_PER_WEEK,
    NEW_DAYS_PER_WEEK,
    OTHER_LIMIT,
    RUN_LIMIT,
    RUN_LIMIT_DAYS,
    Advisor,
    Planned,
    advise,
    endurance_sports,
)
from .library import EASY, HARD, LEVEL, MODERATE, Session
from .metrics import FATIGUE_DAYS, FITNESS_DAYS, Metrics
from .recovery import recovery
from .store import Store
from .target import (
    RUNS_PER_WEEK,
    TEST_EVERY_DAYS,
    clock,
    last_proof,
    level,
    outlook,
    target,
    tested,
)
from .target import answer as target_answer

BIG_DAYS = ("Race", "Goal day")  # how the words for these events start
WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
DEFAULT_WEEKS, MOST_WEEKS = 4, 30
SHORTEST = 20  # minutes. With less time there is no session on a day
HARD_NEEDS = 40
EASY_NEEDS = 30
LONG_ENOUGH = 0.8  # of the planned minutes, before it counts as the long session of the week
START_MINUTES = 75  # a first week: three times 25 minutes
GROWTH = 1.10
RECOVERY_WEEK, RECOVERY_FROM = 0.65, 180  # below 3 hours a week there is little to recover from
BUILD_WEEKS = 3
LIGHT_WEEK = 0.8  # a week below this part of the others was a rest already
TIRED = 1.3  # fatigue against fitness
MOST_HARD_TIME = 0.25
MOST_IN_ONE = 0.5  # of the week in the long session
WEIGHT = {"long": 1.6, "easy": 1.0}  # hard sessions count as 1.1
# What the longest session grows to, in minutes, and the part of the race it should reach.
LONG_FOR = {"run": 90, "ride": 180, "swim": 60}
RACE_GOAL_DAYS = 112
FULL_WARM_UP_S = 900
TEST_BEFORE_RACE = 14  # no test in the last two weeks: it takes more than it tells
STRENGTH_PER_WEEK, STRENGTH_MINUTES = 2, (20, 40)


def is_hard(kind: str) -> bool:
    return kind == "race" or LEVEL.get(kind, EASY) >= MODERATE


TEST_WHY = "A test, to see how far you are. Your next paces follow from it"
REST_WHY = "A rest day in your plan. Your body gets stronger while it rests"


def _is_test(plans: list[Planned]) -> bool:
    return plans[0].session.kind == "test"


def _work(session: Session) -> float:
    """Minutes of hard work in a session."""
    return sum(s.seconds for s in session.steps if s.name == "work") / 60


class NotReady(Exception):
    """The person has not told enough for a plan, or should not train now."""


@dataclass(frozen=True)
class Race:
    name: str
    day: date
    sport: str
    km: float
    main: bool = True
    goal: bool = False  # the day somebody wants to run a time of their own

    @property
    def is_long(self) -> bool:
        return self.km > {"run": 12, "ride": 60, "swim": 1.5}[self.sport]

    @property
    def taper_days(self) -> int:
        """Easing off takes longer for a longer race. At most 21 days helped in studies."""
        middle, long = {"run": (12, 25), "ride": (100, 160), "swim": (3, 6)}[self.sport]
        return 7 if self.km <= middle else 10 if self.km <= long else 14

    @property
    def rest_days(self) -> int:
        """Easy days after it."""
        return 14 if self.taper_days == 14 else 7 if self.main else 2


@dataclass(frozen=True)
class Done:
    """A session that was done, or that we count on in later weeks."""

    day: date
    sport: str
    kind: str
    minutes: float
    metres: float = 0
    work: float = 0  # minutes that were not easy, in a hard session


@dataclass
class Week:
    monday: date
    phase: str
    days: dict[date, list[Planned]] = field(default_factory=dict)
    done: list[Done] = field(default_factory=list)
    # Races, fixed activities and days away, with the words to show.
    events: dict[date, str] = field(default_factory=dict)
    why: str = ""
    # Minutes for the longest hard, long and easy session, also per sport.
    longest: dict = field(default_factory=dict)

    @property
    def sessions(self) -> list[Session]:
        return [p.session for plans in self.days.values() for p in plans]

    @property
    def minutes(self) -> float:
        """Of running, riding and swimming, done and planned."""
        done = sum(d.minutes for d in self.done if d.sport in lib.SPORTS)
        return done + sum(s.seconds / 60 for s in self.sessions if s.sport in lib.SPORTS)


def races(metrics: Metrics) -> list[Race]:
    told = metrics.told("races", metrics.today) or []
    found = [Race(**{**r, "day": date.fromisoformat(r["day"])}) for r in told]
    return sorted((r for r in found), key=lambda r: r.day)


class Planner:
    def __init__(self, metrics: Metrics) -> None:
        self.m, self.today = metrics, metrics.today
        self.sports = endurance_sports(metrics.told("sports", self.today))
        self.time = metrics.told("time", self.today)
        if not self.sports or not self.time:
            raise NotReady("Tell first which sports you can do and when you have time: vo2ss setup")
        self.strength = "strength" in metrics.told("sports", self.today)
        self.advisor = Advisor(metrics)
        self.level, self.goal = self.advisor.level, self.advisor.goal
        self.races = races(metrics)
        self.away = [
            (date.fromisoformat(a), date.fromisoformat(b))
            for a, b in metrics.told("away", self.today) or []
        ]
        self.fixed = metrics.told("fixed", self.today) or {}

        safety = metrics.told("safety", self.today)
        state, over, since, comeback = self.advisor.feeling()
        if state != "well" and not over:
            raise NotReady(
                f"You are {state}, so the plan waits. Say when it is over: vo2ss feel well"
            )
        if safety and safety["symptoms"] and not safety["cleared"]:
            raise NotReady("You reported symptoms during exercise. See a doctor before you train")
        self.easy_only = not safety or (safety["disease"] and not safety["cleared"])
        self.easy_until = since + timedelta(days=comeback) if over else self.today

        self.speed = self.advisor.run_speed() or 3.0  # only to compare one run with another
        self._read_target()
        self.history = self._read_history()
        self.monday = self.today - timedelta(days=self.today.weekday())
        self._phases: dict[date, str] = {}

    def _read_target(self) -> None:
        """A time to run gets a day of its own, that works like a race."""
        self.target, self.running = target(self.m), level(self.m)
        self.target_day = self.outlook = None
        if not self.target:
            return
        goal = self.target
        same = [
            r
            for r in self.races
            if r.sport == goal.sport
            and abs(r.km / goal.km - 1) <= 0.03
            and -7 <= (goal.by - r.day).days <= 21
        ]
        if same:
            self.target_day = same[-1].day
        else:
            # The day with the most time in the last week of the period.
            last = [goal.by - timedelta(days=n) for n in range(7)]
            free = [d for d in last if self.free(d)]
            self.target_day = max(free, key=self.free, default=goal.by)
        self.outlook = outlook(goal, self.running, self.target_day)
        day = Race(goal.name, self.target_day, goal.sport, goal.km, goal=True)
        kept = [r for r in self.races if r not in same]
        self.races = sorted([*kept, day], key=lambda r: r.day)

    def _read_history(self) -> list[Done]:
        """What was really done. An easy session that is clearly longer than usual is a long one."""
        advised = dict(self.m.profile.get("advised", []))
        history, tests = [], tested(self.m)
        for w in sorted(self.m.workouts, key=lambda w: w.day):
            if w.sport == "walk":
                continue
            kind, minutes = self.advisor.kind_of(w) or "easy", w.seconds / 60
            before = [d.minutes for d in self._recent(history, w.day, LEARNING_DAYS, w.sport)]
            if kind == "easy" and w.sport in lib.SPORTS:
                plan = advised.get(w.day, {})
                followed = plan.get("kind") == "long" and plan.get("sport") == w.sport
                followed = followed and minutes >= LONG_ENOUGH * plan.get("minutes", 0)
                if followed or (len(before) >= 3 and minutes >= 1.25 * median(before)):
                    kind = "long"
            if w.day in tests and w.sport == "run":
                kind = "test"
            work = self.advisor.work_minutes(w, minutes) if is_hard(kind) else 0
            history.append(Done(w.day, w.sport, kind, minutes, w.distance_m, work))
        return history

    # --- what the calendar allows

    @property
    def next_race(self) -> Race | None:
        return next((r for r in self.races if r.main and r.day >= self.today), None)

    def _is_away(self, day: date) -> bool:
        return any(start <= day <= end for start, end in self.away)

    def _race_on(self, day: date) -> Race | None:
        return next((r for r in self.races if r.day == day), None)

    def free(self, day: date) -> float:
        """Minutes to train on a day."""
        weekday = WEEKDAYS[day.weekday()]
        if self._is_away(day) or self._race_on(day) or weekday in self.fixed:
            return 0
        time = self.time.get(weekday, 0)
        return time if time >= SHORTEST else 0

    def easing(self, day: date) -> float:
        """The part of normal training that is left before a race: from 65% down to 35%."""
        for race in self.races:
            left = (race.day - day).days
            if race.main and 0 < left <= race.taper_days:
                return 0.35 + 0.30 * (left - 1) / max(1, race.taper_days - 1)
        return 1

    def _events(self, day: date) -> list[Done]:
        """A race or a fixed activity, which is training too."""
        if race := self._race_on(day):
            return [Done(day, race.sport, "race", 0, race.km * 1000)]
        fixed = self.fixed.get(WEEKDAYS[day.weekday()])
        if fixed and not self._is_away(day):
            return [Done(day, "other", "easy", fixed["minutes"])]
        return []

    def _easy_day(self, day: date, history: list[Done]) -> bool:
        """Nothing hard and nothing long: after illness, a break or a race, or just before one."""
        if self.easy_only or day < self.easy_until:
            return True
        for race in self.races:
            left = (race.day - day).days
            if 0 < left <= 2 or -race.rest_days <= left <= 0:
                return True
        days = sorted({d.day for d in history if d.day < day})
        gaps = zip(days, [*days[1:], day], strict=False)
        return any((b - a).days >= BREAK_DAYS and (day - b).days < 7 for a, b in gaps)

    def _test(
        self, monday: date, start: date, phase: str, ceiling: int, history: list[Done]
    ) -> tuple[date, Session] | None:
        """A 5 km test for somebody with a target: soon after the start, and every five weeks."""
        if not self.target or phase not in ("build", "recovery") or ceiling < HARD:
            return None
        if monday == self.monday and phase == "recovery" and self._tired():
            return None
        before = [d.day for d in history if d.kind == "test"]
        before += [d.day for d in history if d.kind == "race" and d.metres >= lib.TEST_M]
        proof = last_proof(self.m)
        last = max([*before, *([proof] if proof else [])], default=None)
        due = self.target.start + timedelta(days=2)
        if last:
            due = max(due, last + timedelta(days=TEST_EVERY_DAYS))
        seconds = self.running.seconds(lib.TEST_M / 1000) if self.running else None
        seconds = seconds or lib.TEST_M / self.speed
        hard = {d.day for d in history if is_hard(d.kind)}
        big = hard | {d.day for d in history if d.kind == "long"}
        busy = {d.day for d in history}
        options = []
        for n in range(7):
            day = monday + timedelta(days=n)
            near = any(-7 < (r.day - day).days < TEST_BEFORE_RACE for r in self.races if r.main)
            if day < max(start, due) or day in busy or near or self._easy_day(day, history):
                continue
            if day - timedelta(days=1) in big or day + timedelta(days=1) in hard:
                continue
            week = sum(day - timedelta(days=n) in hard for n in range(1, 7))
            if week >= HARD_PER_WEEK[self.level] or not self._ready("run", day, history):
                continue
            # Only runs from before this week, or a test could still turn up halfway.
            runs = self._recent(history, day, RUN_LIMIT_DAYS - 1, "run")
            limit = RUN_LIMIT * max((d.metres for d in runs if d.day < monday), default=0)
            if session := lib.test(seconds, self.speed, self.free(day), limit):
                # Time for a full warm-up, but not more, so the long run keeps the long day.
                rushed = session.steps[0].seconds < FULL_WARM_UP_S
                options.append((rushed, self.free(day), day, session))
        return min(options, key=lambda o: o[:3])[2:] if options else None

    # --- what the history says

    @staticmethod
    def _recent(history: list[Done], day: date, days: int, sport: str | None = None) -> list[Done]:
        """Sessions in the days before this one."""
        return [
            d
            for d in history
            if 0 < (day - d.day).days <= days and (sport is None or d.sport == sport)
        ]

    def _weeks_before(self, history: list[Done], monday: date, count: int) -> list[list[Done]]:
        """The last weeks, newest first, as far as the data goes back."""
        first = min((d.day for d in history), default=monday)
        weeks = []
        for n in range(1, count + 1):
            start = monday - timedelta(weeks=n)
            if start + timedelta(days=6) < first:
                break
            weeks.append([d for d in history if start <= d.day < start + timedelta(days=7)])
        return weeks

    @staticmethod
    def _minutes(sessions: list[Done]) -> float:
        return sum(d.minutes for d in sessions if d.sport in lib.SPORTS)

    def _usual(self, history: list[Done], monday: date) -> float:
        """Minutes in a normal week: the best three of the last four, so a light one is no brake."""
        weeks = sorted(
            (self._minutes(w) for w in self._weeks_before(history, monday, 4)), reverse=True
        )
        return max(START_MINUTES, mean(weeks[:3]) if weeks else 0)

    def _phase(self, history: list[Done], monday: date) -> tuple[str, float, str]:
        """What kind of week it is, how much of a normal week it asks, and why."""
        days = [monday + timedelta(days=n) for n in range(7)]
        # A race early next week needs this week to ease off.
        if any(self._race_on(d) and self._race_on(d).main for d in days):
            return "race", 1, "Race week: less training, but a little fast work stays"
        if sum(self.easing(d) < 1 for d in days) >= 4:
            return "taper", 1, "Easing off for the race: less volume, same intensity"
        if any(r.main and 0 <= (days[0] - r.day).days < r.rest_days for r in self.races):
            return "recovery", 0.5, "Recovering from the race"
        if not any(self.free(d) for d in days):
            return "away", 0, "No time to train this week"

        usual = self._usual(history, monday)
        if monday == self.monday:
            if tired := self._tired():
                return "recovery", RECOVERY_WEEK, tired
        weeks = [self._minutes(w) for w in self._weeks_before(history, monday, 8)]
        if usual >= RECOVERY_FROM and len(weeks) > BUILD_WEEKS:
            recent = weeks[:BUILD_WEEKS]
            planned = [self._phases.get(monday - timedelta(weeks=n)) for n in (1, 2, 3)]
            light = any(p in ("recovery", "race", "taper", "away") for p in planned)
            if not light and min(recent) >= LIGHT_WEEK * mean(recent):
                text = f"An easier week after {BUILD_WEEKS} full ones"
                return "recovery", RECOVERY_WEEK, text
        text = "Building up by about 10%" if weeks else "A small start, to see what suits you"
        if monday == self.monday and weeks and weeks[0] < usual / 2:
            text = "Last week was a light one. This week goes on from the weeks before it"
        return "build", GROWTH, text

    def _tired(self) -> str | None:
        """Signs in the data of the days before this week."""
        before = self.monday - timedelta(days=1)
        if recovery(self.m.health, before)["hrv_ms"]["status"] == "low":
            return "Your HRV was low last week, so this is an easier week"
        curve = [f for f in self.m.fitness() if f["day"] <= before]
        # Fitness needs six weeks before it means something.
        if len(curve) < 42:
            return None
        last, days = curve[-1], len(curve)
        # Both averages start at zero and fitness fills up slower. Without this correction, the same
        # week over and over looks like too much for the first months.
        fitness = last["fitness"] / (1 - (1 - 1 / FITNESS_DAYS) ** days)
        fatigue = last["fatigue"] / (1 - (1 - 1 / FATIGUE_DAYS) ** days)
        if fatigue > TIRED * fitness:
            return (
                f"Your fatigue ({fatigue:.0f}) is high against your fitness"
                f" ({fitness:.0f}), so this is an easier week"
            )
        return None

    def _most_days(self, history: list[Done], monday: date) -> int:
        """Training days this week: what was chosen, but never a big jump."""
        weeks = self._weeks_before(history, monday, 4)
        ours = [{d.day for d in w if d.sport in (*lib.SPORTS, "strength")} for w in weeks]
        used_to = round(median(map(len, ours))) if weeks else 0
        told = self.m.told("days_per_week", self.today) or MOST_DAYS_PER_WEEK
        return min(told, MOST_DAYS_PER_WEEK, max(NEW_DAYS_PER_WEEK, used_to + 1))

    def _days_this_week(self, history: list[Done], monday: date, phase: str) -> int:
        """The same on every day of the week, whatever is already done."""
        free = sum(self.free(monday + timedelta(days=n)) > 0 for n in range(7))
        most = min(free, self._most_days(history, monday))
        return most - 1 if phase == "recovery" and most >= 4 else most

    def _hard_level(self, history: list[Done], monday: date, phase: str) -> tuple[int, int]:
        """How many hard sessions this week, and how hard they may be."""
        month = self._recent(history, monday, LEARNING_DAYS)
        first = min((d.day for d in history), default=monday)
        if (monday - first).days < LEARNING_DAYS or len(month) < LEARNING_WORKOUTS:
            return 1, MODERATE
        most = 1 if phase in ("recovery", "race") else HARD_PER_WEEK[self.level]
        if monday == self.monday:
            mix = self.m.intensity(self.monday - timedelta(days=1))
            if mix["hours"] >= 4 and mix["shares"]["easy"] < MIN_EASY_SHARE:
                most = 1
        return most, HARD

    def _race_words(self, race: Race) -> str:
        if race.goal:
            return f"Goal day: run {race.km:g} km, aim for {clock(self.outlook.aim)}"
        return f"Race: {race.name}, {race.km:g} km {race.sport}"

    # --- one week

    def _spread(
        self,
        days: list[date],
        count: int,
        hard_most: int,
        wants_long: bool,
        history: list[Done],
        test: date | None = None,
    ) -> tuple[list[date], date | None, list[date]]:
        """The best training days, with a day for the long and for the hard sessions."""
        trained = {d.day for d in history}
        hard_before = {d.day for d in history if is_hard(d.kind)}
        monday = min(days) - timedelta(days=min(days).weekday())
        hard_now = {d for d in hard_before if d >= monday}
        most = HARD_PER_WEEK[self.level]
        may_be_hard = [
            d for d in days if self.free(d) >= HARD_NEEDS and not self._easy_day(d, history)
        ]
        no_long = {
            d
            for d in days
            if self._easy_day(d, history)
            or any(r.main and 0 < (r.day - d).days <= 6 for r in self.races)
            or (test and (test - d).days == 1)
        }

        def allowed(hard: tuple[date, ...]) -> bool:
            every = hard_before | set(hard)
            for d in (*hard, test) if test else hard:
                if d - timedelta(days=1) in every or d + timedelta(days=1) in every:
                    return False
                if sum(d - timedelta(days=n) in every for n in range(1, 7)) >= most:
                    return False
            return True

        hard_options = [
            h for n in range(hard_most, -1, -1) for h in combinations(may_be_hard, n) if allowed(h)
        ]
        time = {d: self.free(d) for d in days}
        best, best_score = ([], None, []), float("-inf")
        for size in range(count, 0, -1):
            for chosen in combinations(days, size):
                if self._too_many_in_a_row(trained | set(chosen), chosen):
                    continue
                fixed = sorted({*chosen, *([test] if test else [])})
                pairs = sum(
                    b - a == timedelta(days=1) for a, b in zip(fixed, fixed[1:], strict=False)
                )
                pairs += fixed[0] - timedelta(days=1) in trained
                base = sum(time[d] for d in chosen) * 0.05 - 3 * pairs
                for hard in hard_options:
                    if not set(hard) <= set(chosen):
                        continue
                    can = [d for d in chosen if d not in hard and d not in no_long]
                    for long in can if wants_long and can else [None]:
                        score = base + 100 * len(hard)
                        if long:
                            score += 60 + time[long] * 0.3
                            # Also next to one that is done, or the long one moves for no reason.
                            score -= 15 * sum(
                                abs((long - h).days) == 1 for h in hard_now | set(hard)
                            )
                        if score > best_score:
                            best, best_score = (list(chosen), long, list(hard)), score
            if best[0]:
                return best
        return best

    @staticmethod
    def _too_many_in_a_row(trained: set[date], chosen: tuple[date, ...]) -> bool:
        for day in chosen:
            row, before, after = 1, day - timedelta(days=1), day + timedelta(days=1)
            while before in trained:
                row, before = row + 1, before - timedelta(days=1)
            while after in trained:
                row, after = row + 1, after + timedelta(days=1)
            if row > MOST_DAYS_PER_WEEK:
                return True
        return False

    def _primary(self, day: date) -> str | None:
        """The sport that comes first, because of a race or the goal."""
        race = next((r for r in self.races if r.main and r.day >= day), None)
        if race and race.sport in self.sports:
            return race.sport
        return "ride" if self.goal == "ftp" and "ride" in self.sports else None

    def _target_ahead(self, day: date) -> bool:
        return self.target is not None and day <= self.target_day

    def _goal_on(self, day: date) -> str:
        race = next((r for r in self.races if r.main and r.day >= day), None)
        if race and (race.goal or (race.day - day).days <= RACE_GOAL_DAYS):
            return "long" if race.is_long else "short"
        return self.goal

    def _ready(self, sport: str, day: date, history: list[Done]) -> bool:
        return len(self._recent(history, day, LEARNING_DAYS - 1, sport)) >= MIN_FOR_HARD

    def _pick_sport(self, kind: str, day: date, history: list[Done], week: list[str]) -> str:
        """The sport for a session. "week" holds the sports already given out this week."""
        primary = self._primary(day)
        if LEVEL[kind] >= MODERATE or kind == "long":
            ready = [s for s in self.sports if self._ready(s, day, history)] or self.sports
            if primary in ready:
                return primary

            def waited(sport: str) -> tuple[int, int]:
                same = [
                    (day - d.day).days
                    for d in self._recent(history, day, 60, sport)
                    if (d.kind == "long" if kind == "long" else is_hard(d.kind))
                ]
                return min(same, default=61), len(self._recent(history, day, LEARNING_DAYS, sport))

            return max(ready, key=waited)
        habit = {s: len(self._recent(history, day, LEARNING_DAYS, s)) / 4 for s in self.sports}
        # A new sport starts once a week and grows from there.
        room = [s for s in self.sports if week.count(s) < round(habit[s]) + 1]
        # A time to run asks for enough runs first. Another sport fills the days after that.
        if primary in room and self._target_ahead(day) and week.count(primary) < RUNS_PER_WEEK:
            return primary
        if not room:
            return max(self.sports, key=lambda s: (habit[s], s == primary))
        return min(room, key=lambda s: (week.count(s) / (2 if s == primary else 1), habit[s]))

    def _kind_of_hard(
        self, sport: str, day: date, history: list[Done], ceiling: int
    ) -> tuple[str, str]:
        goal = self._goal_on(day)
        kinds = [k for k in GOALS[goal] if LEVEL[k] <= ceiling] or ["tempo"]
        if self.level == "competitive" and "tempo" in kinds and len(kinds) > 1:
            kinds.remove("tempo")
        last = {
            k: min(
                ((day - d.day).days for d in self._recent(history, day, 60, sport) if d.kind == k),
                default=61,
            )
            for k in kinds
        }
        kind = max(kinds, key=lambda k: last[k])
        ago = f"{last[kind]} days before" if last[kind] < 61 else "not in the 2 months before"
        return kind, f"Hard session, the kind you did longest ago ({ago})"

    def _long_minutes(self, sport: str, day: date, history: list[Done]) -> float:
        """How long the long session may be: a step above the longest one, up to what is useful."""
        most = LONG_FOR[sport] * (1.5 if self._goal_on(day) == "long" else 1)
        most = min(most, MINUTES[sport]["long"][1])
        before = self._recent(history, day, RUN_LIMIT_DAYS - 1, sport)
        if sport != "run":  # runs have their own limit, in kilometres
            longest = max((d.minutes for d in before), default=0)
            most = min(most, max(longest * OTHER_LIMIT, MINUTES[sport]["easy"][0]))
        return most

    def _build(
        self, sport: str, kind: str, minutes: float, day: date, history: list[Done]
    ) -> Session | None:
        runs = [d.metres for d in self._recent(history, day, RUN_LIMIT_DAYS - 1, "run") if d.metres]
        return lib.build_within(
            sport,
            kind,
            minutes,
            limit_m=max(runs) * RUN_LIMIT if runs else None,
            speed=self.speed,
            usual=0,
        )

    def _longest(self, monday: date, history: list[Done]) -> dict:
        """How long each kind of session would be this week, had nothing been missed."""
        return self.week(monday, [d for d in history if d.day < monday], whole=True).longest

    def week(self, monday: date, history: list[Done], whole: bool = False) -> Week:
        """The plan for one week. Days before today, and today if it is done, are as they went.

        "whole" gives the week as it would be from Monday on, with nothing done yet.
        """
        phase, factor, why = self._phase([d for d in history if d.day < monday], monday)
        week = Week(monday, phase, why=why)
        self._phases[monday] = phase
        sunday = monday + timedelta(days=6)
        week.done = [d for d in history if monday <= d.day <= sunday]
        start = monday if whole else max(monday, self.today)
        if any(d.day == start for d in week.done):
            start += timedelta(days=1)

        # Fixed activities and races are training too.
        history = list(history)
        for n in range((sunday - start).days + 1):
            day = start + timedelta(days=n)
            history += self._events(day)
            if race := self._race_on(day):
                week.events[day] = self._race_words(race)
            elif self._is_away(day):
                week.events[day] = "Away"
            elif fixed := self.fixed.get(WEEKDAYS[day.weekday()]):
                week.events[day] = f"{fixed['name']}, {fixed['minutes']} min"
        before = [d for d in history if d.day < monday]
        hard_most, ceiling = self._hard_level(before, monday, phase)
        test = self._test(monday, start, phase, ceiling, history) if self.target else None
        if test:
            history.append(self._as_done(*test))
        busy = {d.day for d in history if monday <= d.day <= sunday}
        # Football or a race takes a day, but not one of the days somebody trains with us.
        trained = {d.day for d in week.done if d.sport in (*lib.SPORTS, "strength")}
        days = [start + timedelta(days=n) for n in range((sunday - start).days + 1)]
        days = [d for d in days if self.free(d) and d not in busy]
        count = min(
            len(days),
            self._days_this_week(before, monday, phase) - len(trained) - bool(test),
            MOST_DAYS_PER_WEEK - len(busy),
        )
        extra = {test[0]: [Planned(test[1], TEST_WHY)]} if test else {}
        week.days = dict(extra)
        if count <= 0 or phase == "away":
            return week

        hard_done = sum(is_hard(d.kind) for d in week.done) + bool(test)
        hard_most -= hard_done
        if not any(self._ready(s, sunday, before) for s in self.sports):
            hard_most = 0
        long_done = any(d.kind == "long" for d in week.done)
        target = self._usual(before, monday) * factor
        left = max(0, target - week.minutes)
        # What was missed is not made up for by longer sessions later in the week.
        most = self._longest(monday, before) if start > monday and not whole else {}
        for hard_count in range(max(0, hard_most), -1, -1):
            spread = self._spread(
                days, count, hard_count, not long_done, history, test[0] if test else None
            )
            filled, week.longest = self._fill(spread, left, target, ceiling, phase, history, most)
            filled |= extra
            week.days = dict(sorted(filled.items()))
            # Before a race the easy part shrinks and the hard part stays, so the share may rise.
            if (
                hard_done + len(spread[2]) <= 1
                or self._hard_share(week) <= MOST_HARD_TIME
                or phase == "taper"
            ):
                break
        if self.strength and phase not in ("race", "taper"):
            self._add_strength(week, days, history, 1 if phase == "recovery" else STRENGTH_PER_WEEK)
        return week

    def _fill(
        self,
        spread,
        left: float,
        target: float,
        ceiling: int,
        phase: str,
        history: list[Done],
        most: dict,
    ) -> tuple[dict, dict]:
        """Give every chosen day a sport, a kind and a length."""
        chosen, long, hard = spread
        kinds = {d: "hard" if d in hard else "long" if d == long else "easy" for d in chosen}
        monday = min(chosen, default=self.monday)
        monday -= timedelta(days=monday.weekday())
        # With a target it matters which runs were done this week, or are fixed by a test.
        already = [d.sport for d in history if 0 <= (d.day - monday).days < 7]
        week, sports = already if self.target else [], {}
        given = list(history)  # so the second hard session sees the sport of the first
        for day in sorted(chosen, key=lambda d: (kinds[d] == "easy", d)):
            kind = {"hard": "tempo"}.get(kinds[day], kinds[day])
            sports[day] = self._pick_sport(kind, day, given, week)
            week.append(sports[day])
            if kind != "easy":
                given.append(Done(day, sports[day], kind, 0))

        share = {d: WEIGHT.get(kinds[d], 1.1) for d in chosen}
        limits = {}
        for day in chosen:
            low, high = MINUTES[sports[day]].get(kinds[day], MINUTES[sports[day]]["hard"])
            if kinds[day] == "long":
                high = self._long_minutes(sports[day], day, history)
                if phase == "build":
                    # The long session never shrinks for no reason, and grows towards a long race.
                    before = self._recent(history, day, RUN_LIMIT_DAYS - 1, sports[day])
                    longest = max((d.minutes for d in before), default=0)
                    grow = RUN_LIMIT if self._goal_on(day) == "long" else 1
                    low = max(low, min(longest * grow, target * MOST_IN_ONE))
            high = min(high, self.free(day))
            high = min(high, most.get((sports[day], kinds[day]), most.get(kinds[day], high)))
            limits[day] = (min(low, high), high)
        minutes = _divide(left, share, limits)
        longest: dict = {}
        for day in chosen:
            for key in (kinds[day], (sports[day], kinds[day])):
                longest[key] = max(longest.get(key, 0), minutes[day])

        result, history = {}, list(history)
        for day in sorted(chosen):
            sport, kind, time = sports[day], kinds[day], minutes[day] * self.easing(day)
            if day < self.easy_until - timedelta(days=(self.easy_until - self.today).days // 2):
                time *= 0.5
            why = {"long": "The long session of the week", "easy": "Easy, to build your base"}.get(
                kind
            )
            if self._recent(history, day, 1) and kind == "easy":
                last = self._recent(history, day, 1)[-1]
                if is_hard(last.kind):
                    why = "Easy, to recover from the day before"
            options = [kind, "easy", "recovery"]
            if kind == "long":
                # Sessions come in steps of 5 minutes, and rounding down would stop the growth.
                time = min(5 * ceil(time / 5), self.free(day))
            if kind == "hard":
                time = max(time, min(HARD_NEEDS, self.free(day)))
                hard_kind, why = self._kind_of_hard(sport, day, history, ceiling)
                options = [hard_kind, *(["short"] if ceiling == HARD else []), "easy", "recovery"]
                if not self._ready(sport, day, history):
                    options = ["easy", "recovery"]
            fits = (self._build(sport, k, max(time, 15), day, history) for k in options)
            session = next((s for s in fits if s), None)
            if session is None:
                continue
            if LEVEL[session.kind] < MODERATE and kind == "hard":
                why = "Easy, because there is no room for a hard session yet"
            result[day] = [Planned(session, why)]
            history.append(self._as_done(day, session))
        return result, longest

    def _as_done(self, day: date, session: Session) -> Done:
        kind = {"short": "vo2max", "recovery": "easy"}.get(session.kind, session.kind)
        metres = session.metres(self.speed) if session.sport == "run" else 0
        return Done(day, session.sport, kind, session.seconds / 60, metres, _work(session))

    @staticmethod
    def _hard_share(week: Week) -> float:
        work = sum(d.work for d in week.done) + sum(map(_work, week.sessions))
        return work / week.minutes if week.minutes else 0

    def _add_strength(self, week: Week, days: list[date], history: list[Done], count: int) -> None:
        """After an easy or hard session, or on a free day. Never the day before a big one."""
        short, long = STRENGTH_MINUTES
        done = sum(d.sport == "strength" for d in week.done)
        big = {
            d
            for d, plans in week.days.items()
            if plans[0].session.kind == "long" or LEVEL[plans[0].session.kind] >= MODERATE
        }
        trained = {d.day for d in history} | set(week.days)
        this_week = {d for d in trained if 0 <= (d - week.monday).days < 7}
        ours = {d.day for d in week.done if d.sport in (*lib.SPORTS, "strength")} | set(week.days)
        before = [d for d in history if d.day < week.monday]
        most = self._days_this_week(before, week.monday, week.phase)
        room = min(most - len(ours), MOST_DAYS_PER_WEEK - len(this_week))
        placed: list[date] = []
        for on_free_day in (False, True):
            for day in days:
                if done + len(placed) >= count:
                    break
                near = any(abs((day - p).days) < 2 for p in placed)
                if day in placed or near or day + timedelta(days=1) in big:
                    continue
                if self.easing(day) < 1 or self._easy_day(day, history):
                    continue
                plans = week.days.get(day)
                if on_free_day != (plans is None) or (plans and plans[0].session.kind == "long"):
                    continue
                if on_free_day and (room <= 0 or self._too_many_in_a_row(trained | {day}, (day,))):
                    continue
                left = self.free(day) - (plans[0].session.seconds / 60 if plans else 0)
                if left < short and plans and plans[0].session.kind == "easy":
                    # Trade a bit of an easy session for strength.
                    sport, rest = plans[0].session.sport, self.free(day) - short
                    if rest < EASY_NEEDS:
                        continue
                    plans[0] = Planned(lib.steady(sport, "easy", rest), plans[0].why)
                    left = short
                if left < short:
                    continue
                strong = Planned(
                    lib.strength(min(long, left // 5 * 5)),
                    "Strength helps you run and ride with less effort",
                )
                week.days.setdefault(day, []).append(strong)
                placed.append(day)
                if on_free_day:
                    trained.add(day)
                    room -= 1
        week.days = dict(sorted(week.days.items()))

    # --- the whole plan

    def weeks(self, count: int | None = None) -> list[Week]:
        """All weeks until the goal day or the next race, or a few weeks if there is none."""
        if count is None:
            races = [r for r in self.races if r.main and r.day >= self.today]
            race = next((r for r in races if r.goal), self.next_race)
            count = (race.day - self.monday).days // 7 + 1 if race else DEFAULT_WEEKS
            count = max(1, min(count, MOST_WEEKS))
        history, result = list(self.history), []
        for n in range(count):
            week = self.week(self.monday + timedelta(weeks=n), history)
            result.append(week)
            history += [e for day in week.events for e in self._events(day)]
            for day, plans in week.days.items():
                history += [self._as_done(day, p.session) for p in plans]
            history.sort(key=lambda d: d.day)
        return result

    def for_today(self) -> list[Planned]:
        """The sessions for today. On a rest day there is one, that says why."""
        week = self.week(self.monday, self.history)
        if plans := week.days.get(self.today):
            return plans
        event = week.events.get(self.today)
        return [Planned(lib.REST_DAY, f"{event}: that is all for today" if event else REST_WHY)]

    def basis(self) -> list[str]:
        """What the plan was built on, in words."""
        before = [d for d in self.history if d.day < self.monday]
        lines = []
        if self._weeks_before(before, self.monday, 4):
            hours = self._usual(before, self.monday) / 60
            lines.append(f"You usually train {hours:.1f} hours a week, so the plan starts there")
        else:
            lines.append("The app has no training from you yet, so the plan starts small")
        for sport in self.sports:
            recent = self._recent(before, self.monday, LEARNING_DAYS, sport)
            if not recent:
                often = ", once a week" if len(self.sports) > 1 and before else ""
                lines.append(f"No {sport} in the last 4 weeks, so that starts easy{often}")
                continue
            longest = max(recent, key=lambda d: d.metres if sport == "run" else d.minutes)
            size = (
                f"{longest.metres / 1000:.1f} km"
                if sport == "run"
                else f"{longest.minutes:.0f} min"
            )
            lines.append(f"{len(recent)} times {sport} in 4 weeks. The longest was {size}")
        curve = [f for f in self.m.fitness() if f["day"] < self.monday]
        if len(curve) >= 42:
            last = curve[-1]
            lines.append(f"Fitness {last['fitness']:.0f}, fatigue {last['fatigue']:.0f}")
        mix = self.m.intensity(self.monday - timedelta(days=1))
        if mix["hours"] >= 4:
            lines.append(f"{mix['shares']['easy']:.0%} of your time was easy")
        hrv = recovery(self.m.health, self.monday - timedelta(days=1))["hrv_ms"]["status"]
        if hrv != "too little data":
            lines.append(f"HRV before this week: {hrv}")
        return lines

    def warnings(self, weeks: list[Week]) -> list[str]:
        """What somebody should know about this plan."""
        notes = []
        if self.easy_only:
            notes.append("Everything is easy until you answered the health questions: vo2ss safety")
        if (race := self.next_race) and race.sport not in self.sports:
            notes.append(
                f"{race.name} is a {race.sport} race, but {race.sport} is not in your sports"
            )
        elif race and race.sport == "run":
            runs = [
                s.metres(self.speed)
                for week in weeks
                for day, plans in week.days.items()
                for s in (p.session for p in plans)
                if s.sport == "run" and day < race.day
            ]
            runs += [d.metres for d in self._recent(self.history, race.day, 60, "run")]
            longest = max(runs, default=0) / 1000
            if longest < race.km * (0.6 if race.km > 25 else 0.8):
                notes.append(
                    f"Your longest run before {race.name} would be {longest:.0f} km, for a race of"
                    f" {race.km:g} km. That is short. A later or shorter race is safer"
                )
        return notes


def _divide(total: float, share: dict, limits: dict) -> dict:
    """Divide minutes by share, within a shortest and longest time for each day."""
    result, open_days = {}, set(share)
    while open_days:
        left = total - sum(result.values())
        parts = sum(share[d] for d in open_days)
        fair = {d: left * share[d] / parts for d in open_days}
        # Settle the days that hit a limit first, then divide what is left again.
        over = {d for d in open_days if fair[d] > limits[d][1]}
        under = {d for d in open_days if fair[d] < limits[d][0]}
        settle = over or under
        if not settle:
            return result | fair
        for d in settle:
            result[d] = limits[d][1 if d in over else 0]
        open_days -= settle
    return result


def advice_for_today(
    store: Store, metrics: Metrics, *, sport: str | None = None, minutes: float | None = None
) -> dict:
    """The advice for today, from the plan if there is one. It remembers what was advised."""
    try:
        planned = Planner(metrics).for_today()
    except NotReady:
        planned = None
    advice = advise(metrics, sport=sport, minutes=minutes, planned=planned)
    # Later this tells what was planned, and in the pool, without heart rate, what it was.
    chosen = {name: advice["session"][name] for name in ("kind", "sport", "title", "minutes")}
    if not any(w.day == metrics.today for w in metrics.workouts):
        store.set_profile(on=metrics.today, advised=chosen)
    return advice


def as_text(planner: Planner, weeks: list[Week], detailed: int = 2) -> str:
    race = planner.next_race
    title = f"Your plan until {race.name}, {race.day:%d %b %Y}" if race else "Your plan"
    lines = [title, "", "Based on", *(f"  {x}" for x in planner.basis())]
    for week in weeks[:detailed]:
        last = week.monday + timedelta(days=6)
        lines += ["", f"{week.monday:%d %b} to {last:%d %b}: {_size(week)}", f"  {week.why}"]
        for n in range(7):
            day = week.monday + timedelta(days=n)
            lines += _day_lines(planner, week, day)
    if weeks[detailed:]:
        lines += ["", "After that"]
        for week in weeks[detailed:]:
            hard = sum(is_hard(s.kind) for s in week.sessions)
            long = next((s for s in week.sessions if s.kind == "long"), None)
            extra = [f"{hard} hard"] if hard else []
            extra += [long.title.lower()] if long else []
            extra += [f"5 km test on {d:%d %b}" for d, p in week.days.items() if _is_test(p)]
            extra += [e for e in week.events.values() if e.startswith(BIG_DAYS)]
            if away := sum(e == "Away" for e in week.events.values()):
                extra.append(f"away {away} {'day' if away == 1 else 'days'}")
            lines.append(f"  {week.monday:%d %b}  {_size(week):<22} {', '.join(extra)}".rstrip())
        lines.append("  These weeks change with what you really do")
    if notes := planner.warnings(weeks):
        lines += ["", "Good to know", *(f"  {n}" for n in notes)]
    return "\n".join(lines)


def _size(week: Week) -> str:
    return f"{week.phase}, {week.minutes / 60:.1f} hours"


def _day_lines(planner: Planner, week: Week, day: date) -> list[str]:
    name = f"  {day:%a %d}  "
    done = [d for d in week.done if d.day == day]
    if done:
        words = [
            f"done: {d.sport} {d.minutes:.0f} min" + (f" ({d.kind})" if d.kind != "easy" else "")
            for d in done
        ]
        return [name + ", ".join(words)]
    if plans := week.days.get(day):
        words = []
        for plan in plans:
            s = plan.session
            total = f" ({s.seconds // 60} min in total)" if len(s.steps) > 1 else ""
            sport = f"{s.sport}: " if s.sport in lib.SPORTS and s.sport not in s.title else ""
            words.append(f"{sport}{s.title}{total}")
        return [name + " + ".join(words)]
    if event := week.events.get(day):
        return [name + event]
    return [name + ("-" if day < planner.today else "rest")]


def as_json(planner: Planner, weeks: list[Week]) -> dict:
    return {
        "race": asdict(planner.next_race) if planner.next_race else None,
        "target": target_answer(planner, weeks),
        "basis": planner.basis(),
        "warnings": planner.warnings(weeks),
        "weeks": [
            {
                "monday": week.monday,
                "phase": week.phase,
                "why": week.why,
                "minutes": round(week.minutes),
                "done": [asdict(d) for d in week.done],
                "events": [{"day": day, "what": what} for day, what in week.events.items()],
                "sessions": [
                    {"day": day, "why": plan.why, **planner.advisor.describe(plan.session)}
                    for day, plans in week.days.items()
                    for plan in plans
                ],
            }
            for week in weeks
        ],
    }
