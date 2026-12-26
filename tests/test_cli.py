import io
from datetime import UTC, datetime

import make
import pytest

from vo2ss.cli import main
from vo2ss.keys import load_key, save_key
from vo2ss.model import Activity


def test_import_and_list(tmp_path, capsys):
    (tmp_path / "a.fit").write_bytes(make.fit())
    (tmp_path / "b.fit").write_bytes(make.fit(power=None))
    assert main(["import", str(tmp_path)]) == 0
    assert "Total: 1 activities, 1 copies left out" in capsys.readouterr().out
    assert main(["list"]) == 0
    assert "28.8 km  140 bpm  200 W" in capsys.readouterr().out


def test_profile_keeps_earlier_values(capsys):
    main(["profile", "--weight-kg", "72,5", "--ftp-w", "250"])
    capsys.readouterr()
    main(["profile", "--age", "30"])
    out = capsys.readouterr().out
    assert "72.5" in out and "250" in out and "30" in out


def test_profile_refuses_impossible_values():
    with pytest.raises(SystemExit):
        main(["profile", "--weight-kg", "725"])


@pytest.mark.parametrize("source", ["garmin", "mywhoosh"])
def test_sync_without_a_key_explains_what_to_do(source, capsys):
    assert main(["sync", source]) == 1
    assert "vo2ss key" in capsys.readouterr().err


def test_a_key_from_the_clipboard(private_folder, capsys, monkeypatch):
    monkeypatch.setattr("sys.stdin", io.StringIO("made-up-key-123\n"))
    assert main(["key", "garmin"]) == 0
    assert load_key("garmin") == "made-up-key-123"
    out = capsys.readouterr().out
    assert "15 characters" in out and "made-up" not in out


@pytest.mark.parametrize("pasted", ["", "short", "a whole sentence by mistake"])
def test_a_wrong_paste_keeps_the_old_key(private_folder, capsys, monkeypatch, pasted):
    save_key("garmin", "made-up-key-123")
    monkeypatch.setattr("sys.stdin", io.StringIO(pasted))
    assert main(["key", "garmin"]) == 1
    assert load_key("garmin") == "made-up-key-123"
    assert not pasted or pasted not in capsys.readouterr().err


def test_stopping_with_ctrl_c_is_calm(private_folder, capsys, monkeypatch):
    def stop(_):
        raise KeyboardInterrupt

    monkeypatch.setattr("sys.stdin.isatty", lambda: True, raising=False)
    monkeypatch.setattr("getpass.getpass", stop)
    assert main(["key", "garmin"]) == 130
    assert "Stopped" in capsys.readouterr().err


def test_the_list_leaves_pauses_out(store, capsys):
    start = datetime(2026, 12, 1, 9, tzinfo=UTC)
    store.add(Activity("file", "1", "walk", start, duration_s=9000, moving_s=5400))
    main(["list"])
    assert " 90 min" in capsys.readouterr().out


def test_the_profile_shows_what_the_data_says(store, capsys):
    today = datetime.now(UTC).date()
    make.workout(store, today, parts=((3600, 0.8),), hr=171)
    pulse = {"data": [{"calendarDate": f"{today}", "heartRate": {"restingValue": 48}}]}
    store.save_health("summary", f"{today:%Y-%m}", pulse, today)
    main(["profile"])
    out = capsys.readouterr().out
    assert "max_hr          -  (from your data: 171 bpm, highest measured)" in out
    assert "resting_hr      -  (from your data: 48 bpm, from Garmin" in out
    main(["profile", "--max-hr", "190"])
    out = capsys.readouterr().out
    assert "max_hr          190\n" in out and "threshold_hr    -  (from your data: 167 bpm" in out
