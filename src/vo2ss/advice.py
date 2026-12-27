"""What to do today, and why.

Fixed rules, no AI. Every rule can lower the ceiling: how hard today may be. Then the
goal decides which session fits under it. The numbers marked "judgement" are normal
coaching practice, not proven limits.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from statistics import median

from . import library as lib
from .library import EASY, HARD, LEVEL, MODERATE, RECOVERY, REST, Session
from .metrics import Metrics, Workout, pace
from .physiology import EASY_BELOW
from .recovery import recovery

LEARNING_DAYS = 28
LEARNING_WORKOUTS = 6
HARD_PER_WEEK = {"beginner": 1, "recreational": 2, "competitive": 3}
MOST_DAYS_PER_WEEK = 6  # so there always is a day off
NEW_DAYS_PER_WEEK = 3  # while the app does not know what somebody is used to
GROW_TO_DAYS = 5  # more days a week only if somebody asks for it or already does it
BREAK_DAYS = 10
MIN_EASY_SHARE = 0.70
MIN_FOR_HARD = 4  # workouts of one sport in 28 days, so the body is used to it
RUN_LIMIT, RUN_LIMIT_DAYS = 1.10, 30
OTHER_LIMIT = 1.25  # rides and swims are softer on the legs
# Normal lengths in minutes, from short to long.
MINUTES = {
    "run": {"recovery": (20, 40), "easy": (25, 75), "long": (30, 150), "hard": (50, 75)},
    "ride": {"recovery": (20, 40), "easy": (45, 120), "long": (45, 240), "hard": (60, 90)},
    "swim": {"recovery": (15, 30), "easy": (20, 60), "long": (30, 90), "hard": (40, 60)},
}
# Between tempo and threshold. Heart rate and pace lie closer together than power does.
NEAR_THRESHOLD = {"power": 0.93, "hr": 0.95, "speed": 0.95}
SHORT_NIGHT_H, NIGHT_BELOW_NORMAL_H = 5, 1.5

# The hard sessions per goal. The one that was missing longest comes first.
GOALS = {
    "fitness": ("tempo", "threshold", "vo2max"),
    "short": ("vo2max", "threshold"),
    "long": ("threshold", "tempo"),
    "ftp": ("threshold", "vo2max", "tempo"),
}
GOAL_WORDS = {
    "fitness": "all-round fitness",
    "short": "short races",
    "long": "long races",
    "ftp": "a higher FTP",
}
NAMES = {
    "tempo": "tempo",
    "threshold": "threshold",
    "vo2max": "VO2max intervals",
}

ILL = (
    "You are ill. Rest until the symptoms are gone. See a doctor if you have chest pain, a racing"
    " or skipping heart, trouble breathing or a fever that stays"
)
STOP_IF = (
    "Stop if you get chest pain, feel faint, get unusually out of breath or your heart races or"
    " skips, and see a doctor before you train again."
)


# Sessions that count as another kind when we look back.
AS_KIND = {"short": "vo2max", "test": "vo2max"}


@dataclass(frozen=True)
class Evidence:
    grade: str  # strong, moderate, weak or judgement
    text: str
    link: str = ""


JUDGEMENT = Evidence("judgement", "Normal coaching practice, not a proven limit")
HRV = Evidence(
    "moderate",
    "8 small studies: training by HRV did at least as well as a fixed plan. They mostly measured"
    " in the morning, and your watch at night",
    "https://doi.org/10.3390/ijerph181910299",
)
RUN_SPIKE = Evidence(
    "weak",
    "5,205 runners: a run over 10% longer than the longest of 30 days came with more injuries."
    " One study, and a link is not proof",
    "https://doi.org/10.1136/bjsports-2024-109380",
)
MIX = Evidence(
    "moderate",
    "13 studies: no mix of easy and hard was clearly best. Most athletes train mostly easy. The"
    " limit of 70% is ours",
    "https://doi.org/10.1007/s40279-024-02149-3",
)
ILLNESS = Evidence(
    "judgement",
    "The number of days is ours. In a study of 114 infections, half needed over a week for"
    " full training, and amateurs longer",
    "https://doi.org/10.1136/bjsports-2025-111446",
)
SLEEP = Evidence(
    "moderate",
    "69 studies: after one short night, endurance was about 3% worse. A quarter less is our choice",
    "https://doi.org/10.1007/s40279-022-01706-y",
)
SAFETY = Evidence("judgement", "Based on the idea of the ACSM screening model")


def endurance_sports(told) -> list[str]:
    """The chosen sports without strength. Older profiles have one word, such as "both"."""
    if isinstance(told, str):
        told = ["run", "ride"] if told == "both" else [told]
    return [sport for sport in lib.SPORTS if sport in (told or [])]


@dataclass(frozen=True)
class Reason:
    text: str
    evidence: Evidence


@dataclass(frozen=True)
class Planned:
    """A session in the training plan."""

    session: Session
    why: str


class Advisor:
    def __init__(self, metrics: Metrics, planned: list[Planned] | None = None) -> None:
        self.m = metrics
        self.planned = planned
        self.today = metrics.today
        self.recovery = recovery(metrics.health, metrics.today)
        self.level = metrics.told("level", self.today) or "recreational"
        self.goal = metrics.told("goal", self.today) or "fitness"

        self.ceiling = HARD
        self.reasons: list[Reason] = []
        self.binding: Reason | None = None  # why it may not be harder
        self.shorter = 1.0
        self.may_be_long = True

        self._check_safety()
        self._check_history()
        self._check_recovery()
        self._check_spacing()

    # --- facts

    def _days_ago(self, day: date) -> int:
        return (self.today - day).days

    def _recent(self, days: int, *sports: str) -> list[Workout]:
        """Workouts of the last days, today included."""
        return [
            w
            for w in self.m.workouts
            if self._days_ago(w.day) < days and (not sports or w.sport in sports)
        ]

    def _limit(self, ceiling: int, text: str, evidence: Evidence) -> None:
        reason = Reason(text, evidence)
        self.reasons.append(reason)
        if ceiling < self.ceiling:
            self.ceiling, self.binding = ceiling, reason

    # --- the rules, from most to least important

    def _check_safety(self) -> None:
        self._check_feeling()
        answers = self.m.told("safety", self.today)
        if not answers:
            self._limit(EASY, "Answer three health questions first: vo2ss safety", SAFETY)
        elif answers["symptoms"] and not answers["cleared"]:
            self._limit(REST, "You reported symptoms during exercise. See a doctor first", SAFETY)
        elif answers["disease"] and not answers["cleared"]:
            self._limit(EASY, "Ask your doctor before you train hard with your condition", SAFETY)

    def feeling(self) -> tuple[str, bool, date | None, int]:
        """How somebody is: "ill", "injured" or "well", and if they are well again after
        "ill" or "injured": since when, and how many days the way back takes."""
        history = [(d, v) for d, v in self.m.profile.get("feeling", []) if d <= self.today]
        if not history:
            return "well", False, None, 0
        since, now = history[-1]
        if now["state"] != "well":
            return now["state"], False, None, 0
        # How long it lasted decides how slowly to build up.
        before = []
        for day, value in reversed(history[:-1]):
            if value["state"] == "well":
                break
            before.append((day, value))
        if not before:
            return "well", False, None, 0
        length = (since - before[-1][0]).days
        serious = any(v.get("fever") or v["state"] == "injured" for _, v in before)
        return before[0][1]["state"], True, since, min(14, max(length, 7 if serious else 3))

    def _check_feeling(self) -> None:
        state, over, since, comeback = self.feeling()
        if state == "ill" and not over:
            self._limit(REST, ILL, ILLNESS)
        elif state == "injured" and not over:
            text = "You are injured. Rest, and see a doctor or physiotherapist if it stays"
            self._limit(REST, text, JUDGEMENT)
        elif over and (done := self._days_ago(since)) < comeback:
            self.may_be_long = False
            if done < comeback / 2:
                self.shorter = 0.5
            text = f"Day {done + 1} of {comeback} back after being {state}. Build up slowly"
            self._limit(EASY, text, ILLNESS if state == "ill" else JUDGEMENT)

    def _check_history(self) -> None:
        training = [w for w in self.m.workouts if w.sport != "walk"]
        first = min((w.day for w in training), default=self.today)
        month = [w for w in training if self._days_ago(w.day) < LEARNING_DAYS]
        if self._days_ago(first) < LEARNING_DAYS or len(month) < LEARNING_WORKOUTS:
            text = (
                f"The app knows {len(month)} workouts of the last 4 weeks. It needs 4 weeks"
                f" with at least {LEARNING_WORKOUTS} before hard sessions"
            )
            calm = not any(self.is_hard(w) for w in self._recent(7))
            self._limit(MODERATE if calm else EASY, text, JUDGEMENT)

        # A break: the longest gap that ended in the last week, or is still going on.
        days = sorted({w.day for w in training})
        for start, end in zip(days, [*days[1:], self.today], strict=False):
            gap = (end - start).days
            if gap >= BREAK_DAYS and self._days_ago(end) < 7:
                self.may_be_long = False
                self._limit(EASY, f"You had {gap} days without training. Start easy", JUDGEMENT)
                break

    def _check_recovery(self) -> None:
        hrv, pulse = self.recovery["hrv_ms"], self.recovery["resting_hr"]
        if hrv["status"] == "low":
            self.may_be_long = False
            text = (
                f"Your HRV is low: {hrv['average']:.0f} ms this week, and"
                f" {hrv['normal_from']:.0f} to {hrv['normal_to']:.0f} is normal for you"
            )
            if pulse["status"] == "high":
                text += ". Your resting heart rate is high too"
                self._limit(RECOVERY, text, HRV)
            else:
                self._limit(EASY, text, HRV)
        elif hrv["status"] == "too little data" and pulse["status"] == "high":
            self.may_be_long = False
            text = f"Your resting heart rate is high this week: {pulse['average']:.0f} bpm"
            self._limit(EASY, text, JUDGEMENT)

        night = self.m.health["sleep_h"].get(self.today)
        usual = self.recovery["sleep_h"].get("average")
        if night is not None and (
            night < SHORT_NIGHT_H or (usual and night < usual - NIGHT_BELOW_NORMAL_H)
        ):
            self.shorter = min(self.shorter, 0.75)
            text = f"You slept {night:.1f} hours. One short night is no reason to skip, so do less"
            self.reasons.append(Reason(text, SLEEP))

    def _check_spacing(self) -> None:
        done = [w for w in self._recent(1) if w.sport != "walk"]
        if done:
            load = sum(self.m.load(w)[0] for w in done)
            self._limit(REST, f"You already trained today (load {load:.0f})", JUDGEMENT)

        days = {self._days_ago(w.day) for w in self.m.workouts if w.sport != "walk"}
        this_week = len(days & set(range(1, 7)))
        most_days, basis = self._days_per_week(days)
        if this_week >= most_days:
            text = f"You trained {this_week} of the last 6 days. {most_days} a week {basis}"
            self._limit(REST, text, JUDGEMENT)

        hard_days = sorted({self._days_ago(w.day) for w in self._recent(7) if self.is_hard(w)})
        hard_days = [n for n in hard_days if n > 0]
        if 1 in hard_days:
            text = "Yesterday was hard. Leave a day between hard sessions"
            self._limit(EASY, text, JUDGEMENT)
        most = HARD_PER_WEEK[self.level]
        if len(hard_days) >= most:
            count = f"{len(hard_days)} hard {'day' if len(hard_days) == 1 else 'days'}"
            text = f"You had {count} in the last week, and {most} is enough for your level"
            self._limit(EASY, text, JUDGEMENT)

        mix = self.m.intensity()
        if mix["hours"] >= 4 and mix["shares"]["easy"] < MIN_EASY_SHARE:
            text = (
                f"Only {mix['shares']['easy']:.0%} of the last 4 weeks was easy. Aim for 75 to 80%"
            )
            self._limit(EASY, text, MIX)

    def _days_per_week(self, days: set[int]) -> tuple[int, str]:
        """How many training days a week may have, and what that is based on."""
        if self.planned is not None:
            return MOST_DAYS_PER_WEEK, "is the most, so you always have a day off"
        if told := self.m.told("days_per_week", self.today):
            return told, "is what you chose"
        # The weeks before this one, as far as the data goes back.
        weeks = [
            len(days & set(range(n, n + 7)))
            for n in (7, 14, 21, 28)
            if max(days, default=0) >= n + 6
        ]
        if len(weeks) < 2:
            return NEW_DAYS_PER_WEEK, "is enough until the app knows you better"
        used_to = min(MOST_DAYS_PER_WEEK, max(2, round(median(weeks))))
        if used_to >= GROW_TO_DAYS:
            return used_to, "is what you are used to"
        return used_to + 1, "is one more than you are used to"

    # --- what earlier workouts were

    def is_hard(self, w: Workout) -> bool:
        return self.kind_of(w) is not None

    def kind_of(self, w: Workout) -> str | None:
        """Which hard session a workout was closest to. None if it was easy."""
        kind, values, threshold = self.m.intensity_basis(w)
        if not values:
            # No heart rate, such as in the pool. Then trust that it was what we advised.
            advised = dict(self.m.profile.get("advised", [])).get(w.day, {})
            same = advised.get("sport") == w.sport and LEVEL[advised["kind"]] >= MODERATE
            return AS_KIND.get(advised["kind"], advised["kind"]) if same else None
        parts = [(float(value) / threshold, seconds) for value, seconds in values.items()]
        above = sum(s for part, s in parts if part > 1)
        near = sum(s for part, s in parts if NEAR_THRESHOLD[kind] <= part <= 1)
        middle = sum(s for part, s in parts if EASY_BELOW[kind] <= part <= 1)
        if above >= 300:
            return "vo2max"
        # A quarter of an hour is hard work, unless it disappears in a long easy day.
        work, total = above + middle, sum(s for _, s in parts)
        if work < 840 or (work < 2400 and work / total < 0.2):
            return None
        return "threshold" if near + above >= middle / 2 else "tempo"

    def work_minutes(self, w: Workout, minutes: float) -> float:
        """The part of a hard workout that was not easy. Without data, a usual part."""
        kind, values, threshold = self.m.intensity_basis(w)
        if not values:
            return minutes * 0.45
        return sum(s for v, s in values.items() if float(v) / threshold >= EASY_BELOW[kind]) / 60

    # --- choosing

    def sport(self) -> str:
        """The sport that is due: the one waited for longest, against how often it is done."""
        chosen = endurance_sports(self.m.told("sports", self.today))
        waiting = {}
        for sport in chosen or lib.SPORTS:
            recent = self._recent(LEARNING_DAYS, sport)
            if recent or chosen:
                last = min((self._days_ago(w.day) for w in recent), default=LEARNING_DAYS)
                # Every chosen sport comes back about once a week, also after a long time
                # without. That is enough to be ready for hard sessions in a month.
                often = max(len(recent), MIN_FOR_HARD) if chosen else len(recent)
                waiting[sport] = (0, (last + 1) * often)
                if self.hard_ceiling(sport)[0] >= MODERATE:
                    # Spread the hard days over the sports, so the legs get a change.
                    hard = [self._days_ago(w.day) for w in recent if self.is_hard(w)]
                    waiting[sport] = (min(hard, default=LEARNING_DAYS), waiting[sport][1])
        return max(waiting, key=waiting.get, default="ride")

    def _usual_minutes(self, sport: str) -> float:
        lengths = [w.seconds / 60 for w in self._recent(LEARNING_DAYS, sport)]
        return median(lengths) if lengths else {"run": 30, "ride": 60, "swim": 30}[sport]

    def hard_ceiling(self, sport: str) -> tuple[int, Reason | None]:
        """Each sport needs some habit before it may be hard, whatever the heart can do."""
        done = len(self._recent(LEARNING_DAYS, sport))
        if self.ceiling > EASY and done < MIN_FOR_HARD:
            many = "" if done == 1 else "s"
            text = f"{done} {sport}{many} in the last 4 weeks. Hard ones start after {MIN_FOR_HARD}"
            return EASY, Reason(text, JUDGEMENT)
        return self.ceiling, self.binding

    def _wish(self, sport: str, ceiling: int) -> tuple[str, Reason]:
        """The best kind of session under the ceiling."""
        if ceiling == REST:
            return "rest", self.binding
        if ceiling == RECOVERY:
            return "recovery", self.binding
        if ceiling >= MODERATE:
            allowed = [k for k in GOALS[self.goal] if LEVEL[k] <= ceiling] or ["tempo"]
            if self.level == "competitive" and "tempo" in allowed and len(allowed) > 1:
                allowed.remove("tempo")  # polarized: easy or really hard
            last = {k: 1000 for k in allowed}
            for w in self._recent(60, sport):
                if (kind := self.kind_of(w)) in last:
                    last[kind] = min(last[kind], self._days_ago(w.day))
            kind = max(allowed, key=lambda k: last[k])
            when = f"{last[kind]} days ago" if last[kind] < 1000 else "over 2 months ago, or never"
            text = f"For {GOAL_WORDS[self.goal]} it is time for {NAMES[kind]} (last time: {when})"
            return kind, Reason(text, MIX if self.level == "competitive" else JUDGEMENT)
        if self.may_be_long and self._long_is_due(sport):
            return "long", Reason("You had no long session in the last week", JUDGEMENT)
        return "easy", self.binding

    def _long_is_due(self, sport: str) -> bool:
        yesterday_hard = any(self.is_hard(w) for w in self._recent(2))
        if len(self._recent(LEARNING_DAYS, sport)) < 4:
            return False  # longer than what?
        usual = self._usual_minutes(sport)
        long = [
            w
            for w in self._recent(7, sport)
            if w.seconds / 60 >= usual * 1.08 and not self.is_hard(w)
        ]
        return not long and not yesterday_hard

    def _minutes(self, sport: str, kind: str, asked: float | None) -> float:
        usual = self._usual_minutes(sport)
        shortest, longest = MINUTES[sport].get(kind, MINUTES[sport]["hard"])
        wanted = usual * 1.5 if kind == "long" else usual
        minutes = asked or max(shortest, min(longest, 5 * round(wanted / 5)))
        if kind == "long":
            # Rides and swims may grow by a quarter. Runs have their own, stricter limit.
            before = [w.seconds / 60 for w in self._recent(RUN_LIMIT_DAYS, sport)]
            if sport != "run" and before:
                minutes = min(minutes, max(before) * OTHER_LIMIT)
        # Even a short easy session has to be worth putting on your shoes for.
        least = min(minutes, 30 if sport == "ride" else 20) if LEVEL[kind] <= EASY else 0
        return max(minutes * self.shorter, least)

    def run_limit_km(self) -> float | None:
        runs = [w.distance_m for w in self._recent(RUN_LIMIT_DAYS, "run") if w.distance_m]
        return max(runs) * RUN_LIMIT / 1000 if runs else None

    def run_speed(self) -> float | None:
        """The speed that counts as threshold, or a guess from normal runs."""
        speed = self.m.threshold_speed(self.today)
        if speed and speed.usable:
            return speed.value
        usual = [w.distance_m / w.seconds for w in self._recent(60, "run") if w.distance_m]
        return median(usual) / 0.75 if usual else None  # normal runs are easy runs

    def _build(self, sport: str, kind: str, minutes: float) -> Session | None:
        """The session, made shorter until it stays under the running limit."""
        limit = self.run_limit_km()
        return lib.build_within(
            sport,
            kind,
            minutes,
            limit_m=limit * 1000 if limit else None,
            speed=self.run_speed(),
            usual=self._usual_minutes(sport),
        )

    def _first_that_fits(self, sport: str, kinds: list[str], asked: float | None) -> Session:
        for kind in kinds:
            if kind == "rest":
                break
            if session := self._build(sport, kind, self._minutes(sport, kind, asked)):
                return session
        return lib.REST_DAY

    def _from_plan(self, minutes: float | None) -> tuple[Session, str, Reason | None, str]:
        """What the plan says, or something easier if today is not the day for it."""
        first = (
            self.planned[0] if self.planned else Planned(lib.REST_DAY, "A rest day in your plan")
        )
        session, why = first.session, Reason(first.why, JUDGEMENT)
        sport = session.sport if session.sport in lib.SPORTS else None
        if sport is None:  # strength or rest
            if LEVEL[session.kind] > self.ceiling:
                return lib.REST_DAY, "rest", self.binding, self.sport()
            return session, session.kind, why, self.sport()
        ceiling, binding = self.hard_ceiling(sport)
        if LEVEL[session.kind] <= ceiling and (session.kind != "long" or self.may_be_long):
            if session.kind == "test":
                # Half a test tells nothing, so without the time or a good night it waits.
                if self.shorter == 1 and (minutes or 600) >= session.seconds / 60:
                    return session, session.kind, why, sport
                fits = (self._build(sport, k, minutes or 40) for k in ("easy", "recovery"))
                easier = next((s for s in fits if s), lib.REST_DAY)
                text = "Your plan has a 5 km test. Today is not the day for it, so it moves"
                return easier, easier.kind, Reason(text, JUDGEMENT), sport
            if minutes or self.shorter < 1:
                time = minutes or session.seconds / 60
                kinds = [session.kind, "easy", "recovery", "rest"]
                shorter = max(time * self.shorter, 15)
                fits = (self._build(sport, k, shorter) for k in kinds if k != "rest")
                session = next((s for s in fits if s), lib.REST_DAY)
            return session, session.kind, why, sport
        time = minutes or session.seconds / 60
        kinds = {REST: [], RECOVERY: ["recovery"], EASY: ["easy", "recovery"]}
        kinds = kinds.get(ceiling, ["tempo", "easy", "recovery"])
        fits = (self._build(sport, k, max(time * self.shorter, 15)) for k in kinds)
        easier = next((s for s in fits if s), lib.REST_DAY)
        text = f"Your plan says: {session.title}. Today something easier is better"
        return easier, easier.kind, Reason(text, JUDGEMENT), sport

    def _choose(self, sport: str, minutes: float | None) -> tuple[Session, str, Reason | None]:
        """The session, what we wanted it to be, and why."""
        ceiling, _ = self.hard_ceiling(sport)
        kind, why = self._wish(sport, ceiling)
        ladder = {
            "rest": ["rest"],
            "recovery": ["recovery", "rest"],
            "easy": ["easy", "recovery", "rest"],
            "long": ["long", "easy", "recovery", "rest"],
        }.get(kind)
        if ladder is None:
            short = ["short"] if ceiling == HARD else []
            ladder = [kind, *short, "easy", "recovery", "rest"]
        return self._first_that_fits(sport, ladder, minutes), kind, why

    def advise(self, *, sport: str | None = None, minutes: float | None = None) -> dict:
        if self.planned is not None and sport is None:
            session, kind, why, sport = self._from_plan(minutes)
        else:
            sport = sport or self.sport()
            session, kind, why = self._choose(sport, minutes)
        ceiling, binding = self.hard_ceiling(sport)
        also = [p.session for p in (self.planned or [])[1:]]
        if session.kind == "rest" or self.shorter < 1 or ceiling < EASY:
            also = []

        reasons = [r for r in (why, *self.reasons, binding) if r]
        limit = self.run_limit_km()
        if session.sport == "run" and limit:
            text = f"Run {limit:.1f} km at most: 10% more than your longest run in 30 days"
            reasons.append(Reason(text, RUN_SPIKE))
        reasons = list(dict.fromkeys(reasons))
        if session.kind != kind and kind != "rest":
            short = Reason(f"There is not enough room for a {kind} session today", JUDGEMENT)
            reasons.insert(1, short)
        return {
            "day": self.today,
            "session": self.describe(session),
            "also": [self.describe(s) for s in also],
            "reasons": reasons,
            "easier": self._easier(session, sport, minutes),
            "same": self._same(session, sport, ceiling, minutes),
            "harder": self._harder(session, sport, ceiling, minutes),
            "no_harder": binding.text if binding and LEVEL[session.kind] >= ceiling else None,
            "notes": self._notes(session),
        }

    def _easier(self, session: Session, sport: str, minutes: float | None) -> dict | None:
        steps = {
            "strength": ["rest"],
            "recovery": ["rest"],
            "easy": ["recovery", "rest"],
            "long": ["easy", "recovery"],
        }
        if session.kind == "rest":
            return None
        kinds = steps.get(session.kind, ["easy", "recovery", "rest"])
        for kind in kinds:
            other = self._first_that_fits(sport, [kind], minutes)
            # A short long run is no harder than a normal easy one.
            if other and other.load < session.load:
                return self.describe(other)
        return self.describe(lib.REST_DAY)

    def _same(self, session, sport: str, ceiling: int, minutes: float | None) -> dict | None:
        """Another session that asks about as much."""
        swap = {"vo2max": "short", "short": "vo2max"}.get(session.kind)
        if not swap or LEVEL[swap] > ceiling:
            return None
        other = self._build(sport, swap, self._minutes(sport, swap, minutes))
        return self.describe(other) if other else None

    def _harder(self, session, sport: str, ceiling: int, minutes: float | None) -> dict | None:
        ladder = ["recovery", "easy", "tempo", "threshold", "vo2max"]
        if session.kind == "strength":
            return None
        place = {"rest": -1, "long": 1, "short": 4, "test": 4}.get(session.kind)
        place = ladder.index(session.kind) if place is None else place
        for kind in ladder[place + 1 :]:
            if LEVEL[kind] <= ceiling:
                other = self._build(sport, kind, self._minutes(sport, kind, minutes))
                if other:
                    return self.describe(other)
        return None

    # --- words

    def _notes(self, session: Session) -> list[str]:
        notes = []
        if session.sport == "run" and not self._recent(RUN_LIMIT_DAYS, "run"):
            notes.append("This is your first run in 30 days. Walk when you need to")
        last = max((w.day for w in self.m.workouts), default=None)
        if last and self._days_ago(last) >= 3:
            notes.append(
                f"Your last workout here is from {self._days_ago(last)} days ago. If you trained"
                " since then, sync first"
            )
        if session.kind != "rest":
            notes.append(STOP_IF)
        return notes

    def describe(self, session: Session) -> dict:
        return {
            "kind": session.kind,
            "sport": session.sport,
            "title": session.title,
            "minutes": round(session.seconds / 60),
            "load": round(session.load),
            "steps": [
                {
                    "name": s.name,
                    "seconds": s.seconds,
                    "effort": s.effort,
                    "target": self._target(session, s),
                    "level": round((s.low + s.high) / 2, 2),
                }
                for s in session.steps
            ],
        }

    def _target(self, session: Session, step) -> str | None:
        """In watts or pace if we know the threshold, else a heart rate for easy parts."""
        if session.sport == "strength":
            return None
        if session.sport == "ride":
            ftp = self.m.ftp(self.today)
            has_meter = any("power" in w.summary for w in self._recent(90, "ride"))
            if ftp and ftp.usable and has_meter:
                return f"{step.low * ftp.value:.0f} to {step.high * ftp.value:.0f} W"
        elif session.sport != "run" or step.name == "recover":
            return None  # in the water a feeling works better, and walking is fine too
        else:
            speed = self.m.threshold_speed(self.today)
            if speed and speed.usable:
                slow, fast = pace(step.low * speed.value), pace(step.high * speed.value)
                return f"{slow} to {fast} per km"
        hr = self.m.threshold_hr(self.today)
        # Heart rate is too slow to steer an interval.
        if hr and step.high <= EASY_BELOW["speed"] and step.name != "recover":
            return f"under {hr.value * EASY_BELOW['hr']:.0f} bpm"
        return None


def advise(
    metrics: Metrics,
    *,
    sport: str | None = None,
    minutes: float | None = None,
    planned: list[Planned] | None = None,
) -> dict:
    """The advice for today. With a plan, it follows the plan unless a rule says no."""
    return Advisor(metrics, planned).advise(sport=sport, minutes=minutes)


def as_text(a: dict) -> str:
    def line(name: str, s: dict | None) -> list[str]:
        if not s:
            return []
        if not s["minutes"]:
            extra = ""
        elif s["title"].endswith(" min") and "×" not in s["title"]:
            extra = f" (load {s['load']})"
        else:
            extra = f" ({s['minutes']} min in total, load {s['load']})"
        return [f"  {name:<8} {s['title']}{extra}"]

    s = a["session"]
    lines = [f"Today: {s['title']}"]
    if s["minutes"]:
        total = "" if len(s["steps"]) == 1 else f"{s['minutes']} min in total, "
        lines[0] += f" ({s['sport']}, {total}load {s['load']})"
    lines += [f"  {x}" for x in _steps(s["steps"])]
    for extra in a["also"]:
        lines += [f"Also: {extra['title']}", *(f"  {x}" for x in _steps(extra["steps"]))]
    lines += ["", "Why"]
    for r in a["reasons"]:
        lines.append(f"  {r.text}")
        lines.append(f"    {r.evidence.grade}: {r.evidence.text}")
    swaps = [*line("Easier", a["easier"]), *line("Same", a["same"]), *line("Harder", a["harder"])]
    if a["no_harder"]:
        swaps.append("  Harder   Not today, for the reason above")
    if swaps:
        lines += ["", "Or instead", *swaps]
    if a["notes"]:
        lines += ["", "Good to know", *(f"  {n}" for n in a["notes"])]
    return "\n".join(lines)


def _steps(steps: list[dict]) -> list[str]:
    """Equal repeats on one line, so 5 intervals do not take 10 lines."""
    result, seen = [], set()
    for step in steps:
        key = (step["name"], step["seconds"])
        if key in seen:
            continue
        seen.add(key)
        count = sum((x["name"], x["seconds"]) == key for x in steps)
        minutes, seconds = divmod(step["seconds"], 60)
        length = f"{minutes} min" if not seconds else f"{minutes}:{seconds:02d} min"
        if not minutes:
            length = f"{seconds} s"
        text = f"{count} × {length}" if count > 1 else length
        target = f"{step['target']}, " if step["target"] else ""
        result.append(f"{step['name']:<10} {text:<12} {target}{step['effort']}")
    return result
