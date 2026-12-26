"""The names VO-2SS needs from "garmin-connect-personal-api-python", without the package.

In the browser the person's own server talks to Garmin, see vo2ss/sources/server.py.
"""


class GarminPersonalApiError(Exception):
    pass


class HttpError(GarminPersonalApiError):
    def __init__(self, *, status_code, method, url, response_text):
        super().__init__(f"{method} {url} failed with {status_code}")
        self.status_code = status_code


GarminPersonalApiClient = PersonalApiAuthenticator = None
