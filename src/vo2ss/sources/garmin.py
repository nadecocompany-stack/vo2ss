"""Garmin Connect, through the official Personal API and the user's own key."""

from __future__ import annotations

import time
from collections.abc import Iterator
from datetime import date, timedelta

import requests
from garmin_personal_api import (
    GarminPersonalApiClient,
    GarminPersonalApiError,
    HttpError,
    PersonalApiAuthenticator,
)

from ..files import FileProblem
from ..keys import load_key
from ..store import Store, data_dir
from .common import Result, SourceProblem, months, open_zip, zip_activities

PAGE = 50
AVERAGE_DAYS = 60
PAUSE_S = 0.5  # Garmin gives no numbers for its limits, so go gently.


def connect(key: str | None = None) -> GarminPersonalApiClient:
    key = key or load_key("garmin")
    try:
        with PersonalApiAuthenticator(
            bearer_token_cache_file=data_dir() / "garmin-token.json"
        ) as authenticator:
            return GarminPersonalApiClient(authenticator.obtain_token(key).access_token)
    except (GarminPersonalApiError, requests.RequestException) as error:
        raise SourceProblem(explain(error)) from error


def sync(
    store: Store, client, *, since: date, today: date | None = None, pause_s: float = PAUSE_S
) -> Result:
    """Fetch new activities and health data. Safe to stop and run again."""
    result = Result()
    for _ in steps(store, client, result, since=since, today=today or date.today()):
        time.sleep(pause_s)
    return result


def steps(store: Store, client, result: Result, *, since: date, today: date) -> Iterator[None]:
    """The same in small steps, so that a screen can show how far it is."""
    try:
        for activity_id in _new_activity_ids(store, client, since, today, result):
            _fetch_activity(store, client, activity_id, result)
            yield
        yield from _fetch_health(store, client, since, today, result)
        yield from _fetch_averages(store, client, since, today, result)
    except (GarminPersonalApiError, requests.RequestException) as error:
        # Everything fetched so far is saved, so the next run continues from here.
        result.notes.append(explain(error))
    except SourceProblem as problem:
        result.notes.append(str(problem))


def _new_activity_ids(store, client, since, today, result) -> Iterator[str]:
    start = 0
    while True:
        page = client.search_activities(start=start, limit=PAGE, start_date=since, end_date=today)
        if not page:
            return
        if not isinstance(page, list):
            raise GarminPersonalApiError("Garmin sent a list of activities in an unknown form")
        for item in page:
            activity_id = str(item.get("activityId") or "")
            if not activity_id:
                continue
            if store.was_seen("garmin", activity_id):
                result.known += 1
            else:
                yield activity_id
        start += len(page)


def _fetch_activity(store, client, activity_id: str, result: Result) -> None:
    try:
        archive = open_zip(client.download_activity(activity_id))
    except HttpError as error:
        if error.status_code != 404:
            raise
        # An activity typed in by hand has no file.
        store.mark_seen("garmin", activity_id, "no file")
        result.skipped.append(f"Garmin {activity_id}: no file")
        return
    except FileProblem as problem:
        result.skipped.append(f"Garmin {activity_id}: {problem}")
        return
    with archive:
        files = list(zip_activities(archive, result))
        readable = [
            result.add_file(store, data, name, source="garmin", source_id=activity_id)
            for name, data in files
        ]
    if all(readable):
        store.mark_seen("garmin", activity_id, "" if files else "no activity file")


def _fetch_health(store, client, since, today, result: Result) -> Iterator[None]:
    kinds = {
        "sleep": client.get_daily_sleep_summaries,
        "hrv": client.get_daily_hrv_summaries,
        "body_battery": client.get_daily_body_battery,
        "summary": client.get_daily_summaries,
        "vo2max": client.get_daily_vo2_max,
        "weight": client.get_weight_measurements,
    }
    # Some calls accept at most 31 days, so ask month by month. A watch can
    # deliver days late, so a month is done once it was fetched a week after its end.
    for kind, fetch in kinds.items():
        saved = store.health_months(kind)
        for first, last in months(since, today):
            month = first.strftime("%Y-%m")
            if month in saved and saved[month] >= last + timedelta(days=7):
                continue
            try:
                store.save_health(kind, month, fetch(first, last), today)
            except HttpError as error:
                if error.status_code not in (400, 403, 404):
                    raise
                # Not every watch measures everything.
                result.notes.append(f"Garmin has no {kind} ({error.status_code})")
                break
            yield


def _fetch_averages(store, client, since, today, result: Result) -> Iterator[None]:
    """Garmin gives no average heart rate of a day, but it does give the values of that day."""
    known = {}
    for answer in store.health("heart_avg"):
        known.update(answer)
    day = max(since, today - timedelta(days=AVERAGE_DAYS))
    while day < today:  # today is not over yet
        # A watch can deliver late, so the last days are asked again.
        if str(day) not in known or (today - day).days <= 2:
            try:
                answer = client.get_daily_heart_rate(day)
            except HttpError as error:
                if error.status_code not in (400, 403, 404):
                    raise
                result.notes.append(f"Garmin has no heart rate per day ({error.status_code})")
                return
            known[str(day)] = _average(answer)
            month = {d: v for d, v in known.items() if d[:7] == str(day)[:7]}
            store.save_health("heart_avg", str(day)[:7], month, today)
            yield
        day += timedelta(days=1)


def _average(answer: object) -> float | None:
    """One value every two minutes. Half a day without the watch says little about a day."""
    rows = answer.get("heartRateValues") if isinstance(answer, dict) else None
    beats = [row[1] for row in rows or [] if len(row) > 1 and row[1]]
    return round(sum(beats) / len(beats), 1) if len(beats) >= 360 else None


def explain(error: Exception) -> str:
    # Never show the raw answer: it may hold personal data.
    if isinstance(error, HttpError):
        if error.status_code in (401, 403):
            return "Garmin refused the key. It may have expired: make a new one."
        if error.status_code == 429:
            return "Garmin asks to slow down. Run the sync again later: it continues from here."
        return f"Garmin answered with error {error.status_code}. Try again later."
    if isinstance(error, requests.RequestException):
        return "Garmin could not be reached. Check your connection."
    return f"Garmin: {error}"
