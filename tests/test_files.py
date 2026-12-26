import gzip

import make
import pytest

from vo2ss.files import FileProblem, read_activity
from vo2ss.model import sport_family


def test_fit():
    [ride] = read_activity(make.fit(), "ride.fit")
    assert (ride.sport, ride.start, ride.duration_s) == ("ride", make.START, 3600)
    assert ride.distance_m == 28800
    assert ride.average("hr") == 140
    assert ride.average("power") == 200
    assert ride.streams["t"][:3] == [0, 10, 20]
    assert ride.has_power


def test_fit_without_sensors_has_no_empty_streams():
    [run] = read_activity(make.fit(sport=make.RUN, hr=None, power=None), "run.fit")
    assert run.sport == "run"
    assert set(run.streams) == {"t", "distance"}
    assert not run.has_power and not run.has_hr


def test_multisport_fit_becomes_separate_activities():
    data = make.fit([(make.SWIM, 600), (make.RIDE, 1800), (make.RUN, 900)])
    parts = read_activity(data, "race.fit", source_id="7")
    assert [p.sport for p in parts] == ["swim", "ride", "run"]
    assert [p.source_id for p in parts] == ["7#1", "7#2", "7#3"]
    assert [p.streams["t"][-1] for p in parts] == [600, 1800, 900]


def test_gpx():
    [run] = read_activity(make.gpx(), "run.gpx")
    assert (run.sport, run.name, run.duration_s) == ("run", "Evening run", 1800)
    assert run.average("hr") == 150
    assert run.distance_m == pytest.approx(60 * 111.2, rel=0.01)


def test_tcx_with_spaces_in_front():
    [ride] = read_activity(make.tcx(), "ride.tcx")
    assert (ride.sport, ride.distance_m) == ("ride", 15000)
    assert (ride.average("hr"), ride.average("power")) == (130, 180)


def test_gzip():
    [ride] = read_activity(gzip.compress(make.fit()), "ride.fit.gz")
    assert ride.sport == "ride"


@pytest.mark.parametrize(
    ("data", "name"),
    [
        (b"", "a.fit"),
        (b"not a fit file at all", "a.fit"),
        (make.fit()[:900], "a.fit"),
        (b"<gpx><trk>", "a.gpx"),
        (b"<gpx></gpx>", "a.gpx"),
        (b'<!DOCTYPE x [<!ENTITY a "aa">]>' + make.gpx(), "a.gpx"),
        (b"\x1f\x8bbroken", "a.fit.gz"),
        (b"hello", "a.txt"),
    ],
)
def test_bad_files_give_a_clear_problem(data, name):
    with pytest.raises(FileProblem):
        read_activity(data, name)


@pytest.mark.parametrize(
    ("name", "family"),
    [
        ("strength_training", "strength"),
        ("Weight Training", "strength"),
        ("cardio_training", "other"),
        ("training", "other"),
        ("treadmill_running", "run"),
        ("virtual_ride", "ride"),
    ],
)
def test_sport_names(name, family):
    assert sport_family(name) == family
