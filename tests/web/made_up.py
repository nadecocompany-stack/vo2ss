"""Made-up data for the browser test: a year of training, a ZIP to upload, and Garmin itself.

python tests/web/made_up.py <folder>
"""

import json
import sys
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
import make

from vo2ss.store import Store
from vo2ss.webapp import WebApp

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
        "asleep_ms": int(datetime.combine(day, time(0), UTC).timestamp() + (n % 5 * 20 - 60) * 60)
        * 1000,
        "vo2max": round(52 - n / 40, 1) if n % 6 == 0 else None,
    }
    for n, day in enumerate(days)
}
(folder / "garmin.json").write_text(json.dumps({"activities": listed, "health": health}))

# A week that did not go as planned, as the pages get it on Thursday: Monday easy as planned, the
# hard Tuesday missed, and on Wednesday an easy run.
monday = date(2026, 11, 30)
with Store(folder / "week.db") as store:
    store.set_profile(
        on=monday - timedelta(days=90),
        threshold_pace=280,
        max_hr=190,
        safety={"symptoms": False, "disease": False, "cleared": False},
        sports=["run"],
        time=dict.fromkeys(("mon", "tue", "wed", "thu", "fri", "sat", "sun"), 60),
        days_per_week=5,
    )
    easy, hard = ((2700, 0.75),), ((900, 0.75), (1440, 0.98), (600, 0.75))
    normal = {0: easy, 1: hard, 3: easy, 4: hard, 6: ((4200, 0.75),)}
    past = [(-7 * week + n, parts) for week in range(1, 11) for n, parts in normal.items()]
    for n, parts in [*(p for p in past if not -14 <= p[0] < -7), (0, easy), (2, easy)]:
        beats = lambda part: round(167 * (0.83 + (part - 0.77) * 0.72))  # noqa: E731
        make.workout(
            store, monday + timedelta(days=n), sport="run", parts=parts, top=3.571, hr=beats
        )
pages = WebApp(folder / "week.db", today=monday + timedelta(days=3))
answers = {name: json.loads(pages.call(name)) for name in ("settings", "plan", "today")}
(folder / "week.json").write_text(json.dumps(answers))
