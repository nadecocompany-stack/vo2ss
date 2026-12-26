"""Find the same workout recorded twice, such as by a watch and by MyWhoosh."""

from __future__ import annotations

from datetime import datetime

from .store import Store

# The copies must share most of the shorter one, and be of similar length.
# The second rule keeps a short run inside an all-day walk apart.
MIN_OVERLAP = 0.8
MIN_LENGTH_RATIO = 0.5


def refresh_duplicates(store: Store) -> int:
    """Mark every copy with the activity to use instead. Returns the number of copies."""
    rows = [
        {
            **dict(row),
            "from": (start := datetime.fromisoformat(row["start"]).timestamp()),
            "to": start + row["duration_s"],
        }
        for row in store.activities(duplicates=True)
    ]
    # Best first: power, then heart rate, then the longest recording.
    rows.sort(key=lambda r: (-r["has_power"], -r["has_hr"], -r["duration_s"], r["id"]))

    kept: list[dict] = []
    duplicate_of: dict[int, int] = {}
    for row in rows:
        # Only compare with activities we keep, so copies never form a chain.
        main = next((k for k in kept if _same_workout(row, k)), None)
        if main:
            duplicate_of[row["id"]] = main["id"]
        else:
            kept.append(row)
    store.set_duplicates(duplicate_of)
    return len(duplicate_of)


def _same_workout(a: dict, b: dict) -> bool:
    if a["sport"] != b["sport"] and "other" not in (a["sport"], b["sport"]):
        return False
    shorter, longer = sorted((a["duration_s"], b["duration_s"]))
    if shorter <= 0 or shorter / longer < MIN_LENGTH_RATIO:
        return False
    overlap = min(a["to"], b["to"]) - max(a["from"], b["from"])
    return overlap / shorter >= MIN_OVERLAP
