"""The real program for the browser test, with a made-up Garmin and intervals.icu behind it.

python tests/web/run.py <folder with the made-up data> <port> [seconds per answer]
"""

import json
import os
import sys
import tempfile
import time
from pathlib import Path

folder, port = Path(sys.argv[1]), int(sys.argv[2])
slow = float(sys.argv[3]) if len(sys.argv) > 3 else 0
os.environ["VO2SS_HOME"] = tempfile.mkdtemp(dir=folder)

from vo2ss import ai, app  # noqa: E402
from vo2ss.sources import garmin, mywhoosh  # noqa: E402
from vo2ss.sources.common import SourceProblem  # noqa: E402

KEY = "made-up-key-of-the-test"
made_up = json.loads((folder / "garmin.json").read_text())


class Garmin:
    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def search_activities(self, *, start, limit, start_date, end_date):
        time.sleep(slow)
        found = [a for a in made_up["activities"] if str(start_date) <= a["day"] <= str(end_date)]
        return found[start : start + limit]

    def download_activity(self, activity_id):
        time.sleep(slow)
        return (folder / f"garmin-{activity_id}.zip").read_bytes()

    def _days(self, first, last):
        return [(day, d) for day, d in made_up["health"].items() if str(first) <= day <= str(last)]

    def get_daily_hrv_summaries(self, first, last):
        rows = [
            {"calendarDate": day, "lastNightAvg": d["hrv"]} for day, d in self._days(first, last)
        ]
        return {"hrvSummaries": rows}

    def get_daily_sleep_summaries(self, first, last):
        return [
            {
                "calendarDate": day,
                "sleepTimeSeconds": d["sleep"],
                "sleepScores": {"overall": {"value": d["score"]}},
                "deepSleepSeconds": 5000 + d["sleep"] % 900,
                "remSleepSeconds": 6000,
                "averageRespirationValue": 14,
                "sleepStartTimestampLocal": d["asleep_ms"],
            }
            for day, d in self._days(first, last)
        ]

    def get_daily_summaries(self, first, last):
        return {
            "data": [
                {
                    "calendarDate": day,
                    "heartRate": {"restingValue": d["resting"], "maxValue": d["highest"]},
                    "movement": {
                        "steps": {"value": d["steps"], "goal": 8000},
                        "floorsAscended": {"value": d["steps"] % 13},
                    },
                    "calories": {"burnedActive": d["steps"] / 20},
                    "intensityMinutes": {"moderate": d["steps"] % 20, "vigorous": d["steps"] % 30},
                    "stress": {"avgLevel": 20 + d["steps"] % 17},
                    "bodyBattery": {"maxValue": 70 + d["steps"] % 25},
                }
                for day, d in self._days(first, last)
            ]
        }

    def get_weight_measurements(self, first, last):
        rows = [
            {"summaryDate": day, "latestWeight": {"weight": d["grams"]}}
            for day, d in self._days(first, last)
        ]
        return {"dailyWeightSummaries": rows}

    def get_daily_vo2_max(self, first, last):
        return [
            {"generic": {"calendarDate": day, "vo2MaxPreciseValue": d["vo2max"]}}
            for day, d in self._days(first, last)
            if d["vo2max"]
        ]

    def get_daily_body_battery(self, first, last):
        return []

    def get_daily_heart_rate(self, day):
        average = made_up["health"].get(str(day), {}).get("average")
        return {"heartRateValues": [[n, average] for n in range(720)]}


def connect(key=None):
    key = key or garmin.load_key("garmin")
    if key != KEY or (folder / f"refuse-{port}").exists():
        raise SourceProblem("Garmin refused the key. It may have expired: make a new one.")
    return Garmin()


class Intervals:
    """Every question is written down, and there is nothing there."""

    auth, headers = None, {}

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def get(self, url, **_):
        with open(folder / f"asked-{port}", "a") as file:
            file.write(url + "\n")
        answer = mywhoosh.requests.Response()
        answer.status_code, answer._content = 200, b"[]"
        return answer


# Ollama is there as soon as the test says so.
fake = folder / f"ollama-{port}"
os.environ["FAKE_MODELS"] = str(folder / f"models-{port}")
ai.find_program = lambda: str(fake) if fake.exists() else None

garmin.connect, mywhoosh.connect = connect, lambda key: Intervals()
app.webbrowser.open = lambda address: print(address, flush=True)
app.run(port)
