import pytest

from vo2ss.store import Store


@pytest.fixture(autouse=True)
def private_folder(tmp_path, monkeypatch):
    """Every test gets its own folder, so real data and keys are never touched."""
    monkeypatch.setenv("VO2SS_HOME", str(tmp_path / "home"))
    return tmp_path / "home"


@pytest.fixture
def store():
    with Store() as store:
        yield store
