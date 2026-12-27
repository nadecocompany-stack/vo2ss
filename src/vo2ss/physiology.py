"""The formulas, each with its source. "Judgement" marks our own choices."""

from __future__ import annotations

import math

# Where easy ends, as a part of the threshold. For running speed: 82% of critical speed on average
# in 26 studies, doi 10.1123/ijspp.2024-0101. People differ. docs/research/numbers.md has the rest.
EASY_BELOW = {"power": 0.76, "hr": 0.89, "speed": 0.82}

# Threshold heart rate when unknown, as a part of the maximum. Judgement.
THRESHOLD_HR_OF_MAX = 0.88
# An effort counts as hard from this part of the maximum heart rate. Judgement.
HARD_EFFORT_HR_OF_MAX = 0.88

# Load per hour without heart rate, power or pace. Judgement: a normal session of that sport.
LOAD_PER_HOUR = {"ride": 45, "run": 55, "swim": 50, "strength": 40, "walk": 20, "other": 30}


def hill_factor(grade: float) -> float:
    """How much harder running is on a slope than on the flat, at the same speed.

    Minetti et al. 2002, doi 10.1152/japplphysiol.01177.2001, measured from -0.45 to +0.45.
    """
    i = max(-0.45, min(0.45, grade))
    cost = 155.4 * i**5 - 30.4 * i**4 - 43.3 * i**3 + 46.3 * i**2 + 19.5 * i + 3.6
    return cost / 3.6


def max_hr_from_age(age: float) -> float:
    """Tanaka et al. 2001, doi 10.1016/s0735-1097(00)01054-8."""
    return 208 - 0.7 * age


def vo2max_from_5min_power(watts: float, weight_kg: float) -> float:
    """Sitko et al. 2022, doi 10.1123/ijspp.2020-0923. Made with 46 road cyclists."""
    return 16.6 + 8.87 * watts / weight_kg


def vo2max_from_race(distance_m: float, seconds: float) -> float:
    """Daniels and Gilbert 1979, "Oxygen Power". Assumes an all-out effort."""
    minutes = seconds / 60
    speed = distance_m / minutes
    cost = -4.60 + 0.182258 * speed + 0.000104 * speed**2
    share = (
        0.8 + 0.1894393 * math.exp(-0.012778 * minutes) + 0.2989558 * math.exp(-0.1932605 * minutes)
    )
    return cost / share


def race_time(vo2max: float, distance_m: float) -> float:
    """Seconds for a distance at this VO2max: the same formula, the other way round."""
    fast, slow = distance_m / 10, distance_m / 0.8
    for _ in range(60):
        middle = (fast + slow) / 2
        if vo2max_from_race(distance_m, middle) > vo2max:
            fast = middle
        else:
            slow = middle
    return slow


def speed_at(vo2max: float, share: float) -> float:
    """Metres per second that ask for this share of VO2max, with the same formula."""
    oxygen = vo2max * share
    return (-0.182258 + math.sqrt(0.182258**2 + 4 * 0.000104 * (oxygen + 4.60))) / 0.000208 / 60


def critical_speed(times: dict[int, float]) -> float | None:
    """The slope of distance against time, in m/s, from best times per distance.

    400, 800 and 5000 m predicted marathons best in Smyth and Muniz-Pumares 2020,
    doi 10.1249/mss.0000000000002412.
    """
    points = [(times[d], d) for d in (400, 800, 5000) if d in times]
    if len(points) < 3:
        return None
    mean_t = sum(t for t, _ in points) / 3
    mean_d = sum(d for _, d in points) / 3
    spread = sum((t - mean_t) ** 2 for t, _ in points)
    return sum((t - mean_t) * (d - mean_d) for t, d in points) / spread


def load_from_ratio(seconds: float, ratio: float) -> float:
    """One hour at threshold is 100. "ratio" is weighted power or pace against threshold."""
    return seconds / 3600 * ratio**2 * 100


def load_from_hr(
    hr_seconds: dict[int, float], *, rest: float, maximum: float, threshold: float, sex: str | None
) -> float:
    """Banister's training impulse, scaled so one hour at threshold is 100."""
    # Banister's exponents. Without a sex, the middle of both.
    exponent = {"male": 1.92, "female": 1.67}.get(sex or "", 1.795)

    def weight(hr: float) -> float:
        reserve = max(0.0, min(1.0, (hr - rest) / (maximum - rest)))
        return reserve * math.exp(exponent * reserve)

    if not rest < threshold <= maximum:
        return 0.0
    total = sum(seconds * weight(hr) for hr, seconds in hr_seconds.items())
    return total / (3600 * weight(threshold)) * 100
