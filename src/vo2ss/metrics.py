"""Thresholds, training load and progress, from the saved activity summaries."""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections import defaultdict
from copy import copy
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import median

from . import physiology as phys
from .recovery import Series, load_health
from .store import Store

WINDOW_DAYS = 90  # An effort older than this says little about today.
FITNESS_DAYS, FATIGUE_DAYS = 42, 7
MIX_DAYS = 28
ENDURANCE = ("run", "ride", "swim")
# The heart rates used to compare months, as parts of the threshold heart rate. Judgement.
SAME_HR = (0.78, 0.88)
MIN_SAME_HR_S = 1200


@dataclass(frozen=True)
class Estimate:
    value: float
    origin: str  # "you", "garmin", "estimate" or "default"
    day: date | None = None
    basis: str = ""
    # Was the effort really hard? None if there was no heart rate to tell.
    hard: bool | None = None

    @property
    def usable(self) -> bool:
        """An easy effort proves a lower limit, not a threshold."""
        return self.origin != "estimate" or self.hard is not False


@dataclass(frozen=True)
class Workout:
    id: int
    day: date
    sport: str
    seconds: float
    distance_m: float
    ascent_m: float
    summary: dict
    name: str = ""
    source: str = ""
    average_power: float | None = None


# What the plan is made of. A change in these counts from the day it was told.
PLAN_DETAILS = {"sports", "time", "days_per_week", "goal", "level", "safety", "feeling"}
PLAN_DETAILS |= {"races", "away", "fixed", "target"}


class Metrics:
    def __init__(self, store: Store, today: date | None = None, without: tuple = ()) -> None:
        self.today, self.store = today or date.today(), store
        summaries = store.summaries()
        self.workouts = [
            workout
            for row in store.activities()
            if row["source"] not in without
            and (workout := _workout(row, summaries.get(row["id"], {}))).day <= self.today
        ]
        self.profile = store.profile_history()
        self.health: dict[str, Series] = load_health(store)
        self._index()

    def as_of(self, day: date, *, told: date, morning: bool = False) -> Metrics:
        """The same data as it was on a day, or on its morning, without reading it all again."""
        then = copy(self)
        then.today = day
        last = day - timedelta(days=1) if morning else day
        then.workouts = [w for w in self.workouts if w.day <= last]
        then.profile = {}
        for key, history in self.profile.items():
            kept = [v for v in history if v[0] <= told] if key in PLAN_DETAILS else history
            if kept:
                then.profile[key] = kept
        then._index()
        return then

    def _index(self) -> None:
        self.hr_peak = max((w.summary.get("hr_peak", 0) for w in self.workouts), default=0)
        # Efforts per kind and length, by day, so a window is found without reading everything.
        self._efforts: dict[tuple[str, int], list] = defaultdict(list)
        for w in sorted(self.workouts, key=lambda w: w.day):
            for kind in ("best_power", "best_run", "best_run_flat"):
                for size, effort in w.summary.get(kind, {}).items():
                    self._efforts[kind, int(size)].append((effort["value"], w, effort["hr"]))
        self._loads: dict[int, tuple[float, str]] = {}

    # --- what the person told us

    def told(self, key: str, day: date):
        """The value that counted on a day. Before the first one, the first one counts."""
        history = self.profile.get(key)
        if not history:
            return None
        return next((v for set_on, v in reversed(history) if set_on <= day), history[0][1])

    def weight(self, day: date) -> float | None:
        """The latest weight up to a day, from the profile or a scale."""
        known = [*self.profile.get("weight_kg", []), *self.health["weight_kg"].items()]
        if not known:
            return None
        before = [item for item in known if item[0] <= day]
        return max(before)[1] if before else min(known)[1]

    # --- heart rate

    def max_hr(self, day: date) -> Estimate | None:
        if told := self.told("max_hr", day):
            return Estimate(told, "you")
        options = []
        if self.hr_peak:
            options.append(Estimate(self.hr_peak, "estimate", basis="highest measured"))
        if age := self.told("age", day):
            options.append(Estimate(phys.max_hr_from_age(age), "estimate", basis="from your age"))
        return max(options, key=lambda e: e.value, default=None)

    def resting_hr(self, day: date) -> Estimate:
        if told := self.told("resting_hr", day):
            return Estimate(told, "you")
        month = [v for d, v in self.health["resting_hr"].items() if abs((day - d).days) <= 28]
        if month:
            return Estimate(median(month), "garmin", basis="from Garmin, usual in 4 weeks")
        return Estimate(60, "default", basis="unknown, so 60")

    def threshold_hr(self, day: date) -> Estimate | None:
        if told := self.told("threshold_hr", day):
            return Estimate(told, "you")
        maximum = self.max_hr(day)
        if not maximum:
            return None
        share = phys.THRESHOLD_HR_OF_MAX
        return Estimate(maximum.value * share, "estimate", basis=f"{share:.0%} of maximum")

    def _was_hard(self, hr: float | None, day: date) -> bool | None:
        maximum = self.max_hr(day)
        if hr is None or maximum is None:
            return None
        return hr >= phys.HARD_EFFORT_HR_OF_MAX * maximum.value

    # --- thresholds

    def _window(self, day: date) -> tuple[date, date]:
        """The 90 days up to a day. The very first 90 days share one window."""
        first = min((w.day for w in self.workouts), default=day)
        end = min(max(day, first + timedelta(days=WINDOW_DAYS - 1)), self.today)
        return end - timedelta(days=WINDOW_DAYS - 1), end

    def _best(self, kind: str, size: int, window: tuple[date, date], *, fastest: bool = False):
        """The best effort of one length in a window, as (value, workout, heart rate)."""
        efforts = self._efforts.get((kind, size), [])
        first = bisect_left(efforts, window[0], key=lambda e: e[1].day)
        last = bisect_right(efforts, window[1], key=lambda e: e[1].day)
        return (min if fastest else max)(efforts[first:last], key=lambda e: e[0], default=None)

    def estimate_ftp(self, day: date) -> Estimate | None:
        """95% of the best 20 minutes, or the best full hour if that is higher."""
        window, options = self._window(day), []
        for size, share, basis in ((1200, 0.95, "95% of best 20 min"), (3600, 1, "best hour")):
            if best := self._best("best_power", size, window):
                watts, workout, hr = best
                hard = self._was_hard(hr, workout.day)
                options.append(Estimate(watts * share, "estimate", workout.day, basis, hard))
        return max(options, key=lambda e: e.value, default=None)

    def estimate_threshold_speed(self, day: date) -> Estimate | None:
        window = self._window(day)
        best = {d: self._best("best_run_flat", d, window, fastest=True) for d in (400, 800, 5000)}
        speed = phys.critical_speed({d: b[0] for d, b in best.items() if b})
        if not speed or speed <= 0:
            return None
        _, workout, hr = best[5000]
        hard = self._was_hard(hr, workout.day)
        return Estimate(speed, "estimate", workout.day, "best 400 m, 800 m and 5 km", hard)

    def ftp(self, day: date) -> Estimate | None:
        told = self.told("ftp_w", day)
        return Estimate(told, "you") if told else self.estimate_ftp(day)

    def threshold_speed(self, day: date) -> Estimate | None:
        told = self.told("threshold_pace", day)  # seconds per km
        return Estimate(1000 / told, "you") if told else self.estimate_threshold_speed(day)

    def vo2max(self, day: date) -> list[Estimate]:
        """Every way we can know it. They are estimates and will not agree exactly."""
        found, window = [], self._window(day)
        garmin = [(d, v) for d, v in self.health["vo2max_garmin"].items() if d <= day]
        if garmin:
            latest = max(garmin)
            found.append(Estimate(latest[1], "garmin", latest[0], "from Garmin"))
        best = self._best("best_power", 300, window)
        if best and (weight := self.weight(best[1].day)):
            value = phys.vo2max_from_5min_power(best[0], weight)
            hard = self._was_hard(best[2], best[1].day)
            found.append(
                Estimate(value, "estimate", best[1].day, "best 5 min ride, may read low", hard)
            )
        if best := self._best("best_run_flat", 5000, window, fastest=True):
            value = phys.vo2max_from_race(5000, best[0])
            hard = self._was_hard(best[2], best[1].day)
            found.append(Estimate(value, "estimate", best[1].day, "best 5 km run", hard))
        return found

    def run_efforts(self, metres: int) -> list[tuple[float, date, bool | None]]:
        """The best time over a distance in each run of the last 90 days, and if it was hard."""
        first = self.today - timedelta(days=WINDOW_DAYS - 1)
        return [
            (seconds, w.day, self._was_hard(hr, w.day))
            for seconds, w, hr in self._efforts.get(("best_run_flat", metres), [])
            if w.day >= first
        ]

    # --- load

    def load(self, w: Workout) -> tuple[float, str]:
        """How much a workout asked, and what that is based on. One hour at threshold is 100."""
        if w.id not in self._loads:
            self._loads[w.id] = self._load(w)
        return self._loads[w.id]

    def _load(self, w: Workout) -> tuple[float, str]:
        if w.sport == "ride" and "power" in w.summary:
            ftp = self.ftp(w.day)
            if ftp and ftp.usable:
                ratio = w.summary["power"] / ftp.value
                return phys.load_from_ratio(w.summary["seconds"], ratio), "power"
        if w.sport == "run" and "speed" in w.summary:
            speed = self.threshold_speed(w.day)
            if speed and speed.usable:
                ratio = w.summary["speed"] / speed.value
                return phys.load_from_ratio(w.summary["moving"], ratio), "pace"
        # Lifting raises the heart rate too little to show how hard it was.
        beats, maximum = w.summary.get("hr_seconds"), self.max_hr(w.day)
        if beats and maximum and w.sport != "strength":
            load = phys.load_from_hr(
                {float(hr): seconds for hr, seconds in beats.items()},
                rest=self.resting_hr(w.day).value,
                maximum=maximum.value,
                threshold=self.threshold_hr(w.day).value,
                sex=self.told("sex", w.day),
            )
            if load > 0:
                return load, "heart rate"
        return w.seconds / 3600 * phys.LOAD_PER_HOUR[w.sport], "time"

    def fitness(self) -> list[dict]:
        """Fitness, fatigue and form for every day since the first workout."""
        if not self.workouts:
            return []
        loads: dict[date, float] = defaultdict(float)
        for w in self.workouts:
            loads[w.day] += self.load(w)[0]
        day, fitness, fatigue, result = min(loads), 0.0, 0.0, []
        while day <= self.today:
            form = fitness - fatigue  # how you start the day
            fitness += (loads[day] - fitness) / FITNESS_DAYS
            fatigue += (loads[day] - fatigue) / FATIGUE_DAYS
            result.append(
                {
                    "day": day,
                    "load": loads[day],
                    "fitness": fitness,
                    "fatigue": fatigue,
                    "form": form,
                }
            )
            day += timedelta(days=1)
        return result

    # --- progress

    def weeks(self, count: int) -> list[dict]:
        """The last weeks, from Monday to Sunday, also the empty ones."""
        monday = self.today - timedelta(days=self.today.weekday())
        result = []
        for n in reversed(range(count)):
            start = monday - timedelta(weeks=n)
            sports: dict[str, dict] = {}
            for w in self.workouts:
                if start <= w.day < start + timedelta(days=7):
                    empty = {"count": 0, "hours": 0.0, "km": 0.0, "ascent_m": 0.0, "load": 0.0}
                    total = sports.setdefault(w.sport, empty)
                    total["count"] += 1
                    total["hours"] += w.seconds / 3600
                    total["km"] += w.distance_m / 1000
                    total["ascent_m"] += w.ascent_m
                    total["load"] += self.load(w)[0]
            result.append({"week": start, "sports": sports})
        return result

    def intensity(self, day: date | None = None) -> dict:
        """The share of easy, moderate and hard time over 4 weeks of running, riding, swimming."""
        seconds = dict.fromkeys(("easy", "moderate", "hard"), 0.0)
        unknown, day = 0.0, day or self.today
        for w in self.workouts:
            if w.sport not in ENDURANCE or not 0 <= (day - w.day).days < MIX_DAYS:
                continue
            zones = self.zones(w)
            if not zones:
                unknown += w.seconds
            for name, time in zones.items():
                seconds[name] += time
        total = sum(seconds.values())
        shares = {name: value / total for name, value in seconds.items()} if total else {}
        return {"hours": total / 3600, "unknown_hours": unknown / 3600, "shares": shares}

    def zones(self, w: Workout) -> dict[str, float]:
        """Seconds easy, moderate and hard in one workout. Empty if nothing tells."""
        kind, values, threshold = self.intensity_basis(w)
        if not values:
            return {}
        seconds = dict.fromkeys(("easy", "moderate", "hard"), 0.0)
        for value, time in values.items():
            part = float(value) / threshold
            easy = part < phys.EASY_BELOW[kind]
            seconds["easy" if easy else "moderate" if part <= 1 else "hard"] += time
        return seconds

    def intensity_basis(self, w: Workout) -> tuple[str, dict, float]:
        """What to judge a workout by: the kind, seconds per value, and the threshold."""
        options = []
        if ftp := self.ftp(w.day):
            options.append(("power", "power_seconds", ftp))
        if hr := self.threshold_hr(w.day):
            options.append(("hr", "hr_seconds", hr))
        if speed := self.threshold_speed(w.day):
            options.append(("speed", "speed_seconds", speed))
        for kind, key, threshold in options:
            if threshold.usable and w.summary.get(key):
                return kind, w.summary[key], threshold.value
        return "", {}, 1

    def bests(self) -> dict:
        """Best efforts of the last 90 days and of all time."""
        always = (date.min, self.today)
        recent = (self.today - timedelta(days=WINDOW_DAYS - 1), self.today)

        def table(kind: str, *, fastest: bool) -> dict[int, dict]:
            rows = {}
            for size in sorted(size for of_kind, size in self._efforts if of_kind == kind):
                rows[size] = {}
                for name, window in (("recent", recent), ("ever", always)):
                    if best := self._best(kind, size, window, fastest=fastest):
                        rows[size][name] = {"value": best[0], "day": best[1].day}
                        if kind == "best_power" and (weight := self.weight(best[1].day)):
                            rows[size][name]["per_kg"] = best[0] / weight
            return rows

        return {
            "power_w": table("best_power", fastest=False),
            "run_s": table("best_run", fastest=True),
        }

    def same_heart_rate(self) -> dict:
        """Power and pace per month at the same heart rate. Higher means fitter."""
        threshold = self.threshold_hr(self.today)
        if not threshold:
            return {}
        low, high = (threshold.value * share for share in SAME_HR)
        result: dict = {"from_bpm": low, "to_bpm": high}
        for name, key in (("power_w", "power_at_hr"), ("speed_ms", "speed_at_hr")):
            months: dict[str, list] = defaultdict(lambda: [0, 0.0])
            for w in self.workouts:
                for beat, (seconds, total) in w.summary.get(key, {}).items():
                    if low <= float(beat) <= high:
                        months[f"{w.day:%Y-%m}"][0] += seconds
                        months[f"{w.day:%Y-%m}"][1] += total
            result[name] = {
                month: total / seconds
                for month, (seconds, total) in sorted(months.items())
                if seconds >= MIN_SAME_HR_S
            }
        return result

    def news(self) -> list[str]:
        """Changes in the thresholds that the person should know about."""
        found = []
        checks = (
            ("FTP", "ftp_w", self.estimate_ftp, lambda v: f"{v:.0f} W"),
            (
                "run threshold",
                "threshold_pace",
                self.estimate_threshold_speed,
                lambda v: f"{pace(v)} per km",
            ),
        )
        for name, key, estimate, show in checks:
            now = estimate(self.today)
            told = self.told(key, self.today)
            # Only an effort that was surely hard may change anything. More watts than you
            # thought you had are proof by themselves, also without a heart rate.
            proof = key == "ftp_w" and told and now and now.hard is None
            if not now or not (now.hard or proof):
                continue
            if told:
                told = 1000 / told if key == "threshold_pace" else told
                if now.value >= told * 1.03:
                    found.append(
                        f"Your {name} looks higher: {show(now.value)}, and you entered"
                        f" {show(told)}. Change it if you agree."
                    )
                continue
            before = estimate(self.today - timedelta(days=28))
            if before and before.hard and abs(now.value / before.value - 1) >= 0.03:
                word = "up" if now.value > before.value else "down"
                found.append(
                    f"Your {name} went {word} in 4 weeks:"
                    f" {show(before.value)} to {show(now.value)}."
                )
        return found


def pace(speed: float) -> str:
    """Metres per second as minutes per kilometre."""
    seconds = round(1000 / speed)
    return f"{seconds // 60}:{seconds % 60:02d}"


def _workout(row, summary: dict) -> Workout:
    return Workout(
        id=row["id"],
        day=datetime.fromisoformat(row["start"]).astimezone().date(),
        sport=row["sport"],
        # A forgotten watch can record hours of nothing, so prefer the moving time.
        seconds=row["moving_s"] or summary.get("seconds") or row["duration_s"],
        distance_m=row["distance_m"] or 0,
        ascent_m=row["ascent_m"] or 0,
        summary=summary,
        name=row["name"] or "",
        source=row["source"],
        average_power=row["avg_power"],
    )
