from datetime import timedelta

import make
import pytest

from vo2ss.duplicates import refresh_duplicates
from vo2ss.files import read_activity


def add(store, source, **options):
    [activity] = read_activity(make.fit(**options), "a.fit", source=source, source_id=source)
    store.add(activity)


def kept(store):
    refresh_duplicates(store)
    return [row["source"] for row in store.activities()]


@pytest.mark.parametrize("order", [("garmin", "mywhoosh"), ("mywhoosh", "garmin")])
def test_the_ride_with_power_wins_in_any_order(store, order):
    options = {
        "garmin": {"power": None, "seconds": 3700, "start": make.START - timedelta(minutes=2)},
        "mywhoosh": {"power": 210},
    }
    for source in order:
        add(store, source, **options[source])
    assert kept(store) == ["mywhoosh"]
    assert len(store.activities(duplicates=True)) == 2


def test_three_copies_all_point_to_the_kept_one(store):
    add(store, "garmin", power=None)
    add(store, "strava", power=None, hr=None)
    add(store, "mywhoosh")
    assert refresh_duplicates(store) == 2
    [main] = store.activities()
    copies = [r for r in store.activities(duplicates=True) if r["id"] != main["id"]]
    assert {r["duplicate_of"] for r in copies} == {main["id"]}


@pytest.mark.parametrize(
    "other",
    [
        {"sport": make.RUN},  # another sport at the same time
        {"start": make.START + timedelta(hours=1)},  # straight after
        {"start": make.START + timedelta(minutes=30)},  # half overlap
        {"seconds": 1200},  # a short one inside a long one
    ],
)
def test_different_workouts_both_stay(store, other):
    add(store, "garmin")
    add(store, "file", **other)
    assert len(kept(store)) == 2


def test_running_it_twice_changes_nothing(store):
    add(store, "garmin", power=None)
    add(store, "mywhoosh")
    assert kept(store) == kept(store) == ["mywhoosh"]
