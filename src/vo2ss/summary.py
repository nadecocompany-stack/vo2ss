"""What one activity shows by itself, without knowing FTP or any other threshold.

This is calculated once per activity and saved. A new FTP then only needs the
small summaries, not every second of every workout again.
"""

from __future__ import annotations

from collections import defaultdict
from itertools import accumulate

from .physiology import hill_factor

VERSION = 3  # Raise this when a calculation below changes.

POWER_DURATIONS = (5, 60, 300, 1200, 3600)
RUN_DISTANCES = (400, 800, 1000, 5000, 10000, 21097, 42195)

SMOOTH_S = 30
# Shorter for the time per zone, or 30-second intervals would melt into their rest.
ZONE_SMOOTH_S = 10
LONGEST_GAP_S = 30  # Watches skip seconds to save space. Longer than this is a pause.
LONGEST_ACTIVITY_S = 100 * 3600  # Beyond this a clock was wrong.
WARM_UP_S = 600  # Heart rate needs time to settle before it says something.
POWER_BIN, SPEED_BIN = 10, 0.05

# Values outside these are sensor errors.
MAX_POWER, MIN_HR, MAX_HR = 2500, 30, 230
MAX_RUN_SPEED = 12.0


def summarize(sport: str, streams: dict[str, list]) -> dict:
    times = streams.get("t") or []
    if len(times) < 2 or not 0 < times[-1] <= LONGEST_ACTIVITY_S:
        return {}
    series = _Series(times)
    summary: dict = {"seconds": series.recorded}

    hr = series.hold(streams.get("hr"), MIN_HR, MAX_HR)
    if hr:
        summary["hr_seconds"] = _histogram(hr, 1)
        summary["hr_peak"] = max(_rolling(_recorded(hr), SMOOTH_S))

    power = series.hold(streams.get("power"), 0, MAX_POWER) if sport == "ride" else None
    # A power meter that never woke up sends only zeros.
    if power and any(power):
        smooth = _smooth(power)
        summary["power"] = _weighted(smooth)
        summary["power_seconds"] = _histogram(_smooth(power, ZONE_SMOOTH_S), POWER_BIN)
        summary["best_power"] = _best_power(power, hr)
        summary["power_at_hr"] = _output_at_hr(smooth, hr)

    if turns := _cadence(sport, series, streams):
        summary["cadence"] = turns

    if sport == "run":
        distance = series.distance(streams)
        if distance:
            flat = _hill_corrected(distance, series.line(streams.get("altitude")))
            speed = [b - a for a, b in zip([0.0, *flat], flat, strict=False)]
            # Standing still at a crossing is not running.
            smooth = _moving(_smooth(speed))
            if any(smooth):
                summary["speed"] = _weighted(smooth)
                summary["moving"] = sum(v is not None for v in smooth)
                summary["speed_seconds"] = _histogram(
                    _moving(_smooth(speed, ZONE_SMOOTH_S)), SPEED_BIN
                )
                summary["best_run"] = _best_run(distance, hr)
                summary["best_run_flat"] = _best_run(flat, hr)
                summary["speed_at_hr"] = _output_at_hr(smooth, hr)
    return summary


def _cadence(sport: str, series: _Series, streams: dict[str, list]) -> float | None:
    """Turns of the pedals or steps per minute, without the moments of standing still."""
    if sport not in ("run", "ride"):
        return None
    values = _recorded(series.hold(streams.get("cadence"), 20, 250) or [])
    if not values:
        return None
    mean = sum(values) / len(values)
    # Watches count the steps of one leg. Nobody runs with 120 steps a minute or fewer.
    return mean * 2 if sport == "run" and mean < 120 else mean


class _Series:
    """Puts every stream on the same line of one value per second."""

    def __init__(self, times: list[float]) -> None:
        self.at = [int(t) for t in times]
        self.length = self.at[-1] + 1
        self.recorded = sum(
            b - a for a, b in zip(self.at, self.at[1:], strict=False) if 0 < b - a <= LONGEST_GAP_S
        )

    def hold(self, values: list | None, low: float, high: float) -> list | None:
        """Each value lasts until the next one. Pauses and errors are None."""
        if not values:
            return None
        result: list = [None] * self.length
        for i, value in enumerate(values):
            if value is None or not low <= value <= high:
                continue
            start = self.at[i]
            end = self.at[i + 1] if i + 1 < len(self.at) else start
            if start < end <= start + LONGEST_GAP_S:
                result[start:end] = [value] * (end - start)
        return result if any(v is not None for v in result) else None

    def line(self, values: list | None) -> list[float] | None:
        """Straight lines between the values, also through pauses."""
        points = [(t, v) for t, v in zip(self.at, values or [], strict=False) if v is not None]
        if len(points) < 2:
            return None
        result = [points[0][1]] * self.length
        for (t0, v0), (t1, v1) in zip(points, points[1:], strict=False):
            for t in range(t0, t1):
                result[t] = v0 + (v1 - v0) * (t - t0) / (t1 - t0)
        result[points[-1][0] :] = [points[-1][1]] * (self.length - points[-1][0])
        return result

    def distance(self, streams: dict[str, list]) -> list[float] | None:
        """Metres covered at each second. Jumps in the GPS signal are left out."""
        line = self.line(streams.get("distance"))
        if line:
            steps = [b - a for a, b in zip([line[0], *line], line, strict=False)]
        else:
            speed = self.hold(streams.get("speed"), 0, MAX_RUN_SPEED)
            if not speed:
                return None
            steps = [v or 0.0 for v in speed]
        total = list(accumulate(s if 0 <= s <= MAX_RUN_SPEED else 0.0 for s in steps))
        return total if total[-1] > 0 else None


def _recorded(values: list) -> list:
    return [v for v in values if v is not None]


def _rolling(values: list, size: int) -> list[float]:
    """The mean of the last "size" values, or of what there is at the start."""
    result, total = [], 0.0
    for i, value in enumerate(values):
        total += value
        if i >= size:
            total -= values[i - size]
        result.append(total / min(i + 1, size))
    return result


def _moving(speed: list) -> list:
    return [v if v is not None and v >= 0.5 else None for v in speed]


def _smooth(values: list, size: int = SMOOTH_S) -> list:
    """A rolling mean that skips pauses and keeps every value at its own second."""
    smooth = iter(_rolling(_recorded(values), size))
    return [None if v is None else next(smooth) for v in values]


def _weighted(smooth: list) -> float:
    """A mean in which hard parts count more, because they cost more."""
    values = _recorded(smooth)
    return (sum(v**4 for v in values) / len(values)) ** 0.25


def _histogram(values: list, size: float) -> dict[str, int]:
    """Seconds spent at each value. Text keys, because JSON has no others."""
    counts: dict[int, int] = defaultdict(int)
    for value in values:
        if value is not None:
            counts[int(value / size)] += 1
    return {f"{n * size:g}": seconds for n, seconds in sorted(counts.items())}


def _mean_hr(hr: list | None, start: int, end: int) -> float | None:
    values = _recorded(hr[start:end]) if hr else []
    return sum(values) / len(values) if len(values) >= (end - start) / 2 else None


def _best_power(power: list, hr: list | None) -> dict[str, dict]:
    """The best mean per duration. A pause counts as zero, so it never helps."""
    total = [0.0, *accumulate(v or 0 for v in power)]
    result = {}
    for size in POWER_DURATIONS:
        if len(power) - 1 < size:
            continue
        energy, start = max((total[s + size] - total[s], -s) for s in range(len(power) - size + 1))
        start = -start
        if energy > 0:
            result[str(size)] = {"value": energy / size, "hr": _mean_hr(hr, start, start + size)}
    return result


def _best_run(distance: list[float], hr: list | None) -> dict[str, dict]:
    """The shortest time per distance. The clock keeps running in a pause."""
    result = {}
    for metres in RUN_DISTANCES:
        if distance[-1] - distance[0] < metres:
            break
        best, start = None, 0
        for end, covered in enumerate(distance):
            while covered - distance[start + 1 if start < end else start] >= metres:
                start += 1
            if covered - distance[start] >= metres and (best is None or end - start < best[0]):
                best = (end - start, start, end)
        if best:
            result[str(metres)] = {"value": best[0], "hr": _mean_hr(hr, best[1], best[2])}
    return result


def _hill_corrected(distance: list[float], altitude: list[float] | None) -> list[float]:
    """The same run as if it were flat: uphill metres count for more, downhill for less."""
    if not altitude:
        return distance
    altitude = _rolling(altitude, SMOOTH_S)
    # The rolling mean looks back, so the matching distance is halfway back too.
    half, last = SMOOTH_S // 2, len(distance) - 1
    result, total = [0.0], 0.0
    for s in range(1, last + 1):
        a, b = max(0, s - half), min(last, s + half)
        a_alt, b_alt = min(last, a + half), min(last, b + half)
        covered = distance[b] - distance[a]
        grade = (altitude[b_alt] - altitude[a_alt]) / covered if covered > 10 else 0.0
        total += (distance[s] - distance[s - 1]) * hill_factor(grade)
        result.append(total)
    return result


def _output_at_hr(smooth: list, hr: list | None) -> dict[str, list]:
    """Seconds and total power or speed at each heart rate, after the warm-up."""
    result: dict[int, list] = defaultdict(lambda: [0, 0.0])
    for value, beat in zip(smooth[WARM_UP_S:], (hr or [])[WARM_UP_S:], strict=False):
        if value is not None and beat is not None:
            result[int(beat)][0] += 1
            result[int(beat)][1] += value
    return {str(beat): pair for beat, pair in sorted(result.items())}
