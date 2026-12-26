"""Garmin through the person's own small server, for the web app. See server/README.md."""

from __future__ import annotations

from datetime import date
from urllib.parse import urlsplit

import requests
from garmin_personal_api import HttpError

from .common import SourceProblem

HERE = ("localhost", "127.0.0.1")


class ServerClient:
    """Answers the same questions as Garmin's own client."""

    def __init__(self, session: requests.Session, address: str, password: str) -> None:
        self.session, self.address = session, clean_address(address)
        self.headers = {"Authorization": f"Bearer {password.strip()}"}

    def check(self) -> None:
        self._get("/check")

    def search_activities(self, *, start: int, limit: int, start_date: date, end_date: date):
        params = {"from": start, "limit": limit, "start": start_date, "end": end_date}
        return self._get("/garmin/activities", params).json()

    def download_activity(self, activity_id: str) -> bytes:
        return self._get(f"/garmin/file/{activity_id}").content

    def get_daily_heart_rate(self, day: date):
        return self._get("/garmin/heart_rate", {"day": day}).json()

    def get_daily_sleep_summaries(self, first: date, last: date):
        return self._period("sleep", first, last)

    def get_daily_hrv_summaries(self, first: date, last: date):
        return self._period("hrv", first, last)

    def get_daily_body_battery(self, first: date, last: date):
        return self._period("body_battery", first, last)

    def get_daily_summaries(self, first: date, last: date):
        return self._period("summary", first, last)

    def get_daily_vo2_max(self, first: date, last: date):
        return self._period("vo2max", first, last)

    def get_weight_measurements(self, first: date, last: date):
        return self._period("weight", first, last)

    def _period(self, kind: str, first: date, last: date):
        return self._get(f"/garmin/{kind}", {"start": first, "end": last}).json()

    def _get(self, path: str, params: dict | None = None) -> requests.Response:
        params = {name: str(value) for name, value in (params or {}).items()}
        try:
            answer = self.session.get(
                self.address + path, params=params, headers=self.headers, timeout=60
            )
        except requests.RequestException as error:
            raise SourceProblem(
                "Your Garmin server could not be reached. Check its address and your connection."
            ) from error
        if answer.ok:
            return answer
        try:
            problem = answer.json()
        except ValueError:
            problem = {}
        kind = problem.get("error") if isinstance(problem, dict) else None
        # These say something about one question, so the sync goes on.
        status = {"nothing": 404, "refused": 403, "slow": 429}.get(kind)
        if status:
            raise HttpError(status_code=status, method="GET", url=path, response_text="")
        text = problem.get("message") if kind else f"it answered with {answer.status_code}"
        raise SourceProblem(f"Your Garmin server says: {text}")


def clean_address(text: str) -> str:
    """Only the start of the address, and only over a safe connection."""
    text = text.strip()
    parts = urlsplit(text if "://" in text else f"https://{text}")
    if not parts.hostname or parts.username or parts.password:
        raise SourceProblem("That is not the address of a server")
    if parts.scheme != "https" and not (parts.scheme == "http" and parts.hostname in HERE):
        raise SourceProblem("The address of your server must start with https://")
    return f"{parts.scheme}://{parts.netloc}"
