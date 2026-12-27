"""Made-up data for the browser test: a year of training, a ZIP to upload, and Garmin itself.

python web/test/made_up.py <folder>
"""

import json
import sys
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / "tests"))
import make

folder = Path(sys.argv[1])
today = date.today()
files, listed = {}, []
for n in range(1, 85):
    day = today - timedelta(days=n)
    if n % 7 in (0, 2, 3, 5):
        run = n % 2 == 0
        start = datetime.combine(day, time(17), UTC)
        minutes = 40 + n % 4 * 10
        beats = 150 if n % 7 == 2 else 132
        data = make.fit(
            start=start,
            seconds=minutes * 60,
            sport=make.RUN if run else make.RIDE,
            hr=beats,
            power=None if run else 160 + n % 5 * 15,
        )
        listed.append({"activityId": 1000 + n, "day": str(day)})
        files[f"garmin-{1000 + n}.zip"] = make.zipped({f"{1000 + n}_ACTIVITY.fit": data})
older = {
    f"activities/{n}.fit": make.fit(
        start=datetime.combine(today - timedelta(days=100 + n), time(9), UTC), sport=make.RUN
    )
    for n in range(12)
}
files["strava.zip"] = make.zipped(older)
for name, data in files.items():
    (folder / name).write_bytes(data)

days = [today - timedelta(days=n) for n in range(100)]
health = {
    str(day): {
        "hrv": 58 + n % 6,
        "resting": 48 + n % 4,
        "highest": 140 + n % 30,
        "sleep": 25000 + n % 7 * 700,
        "score": 74 + n % 14,
        "average": 62 + n % 5,
        "grams": 72000 + n * 10,
        "steps": 2100 if n == 0 else 6500 + n % 9 * 900,
        "bed": n % 5 * 20 - 60,
        "vo2max": round(52 - n / 40, 1) if n % 6 == 0 else None,
    }
    for n, day in enumerate(days)
}
(folder / "garmin.json").write_text(json.dumps({"activities": listed, "health": health}))
