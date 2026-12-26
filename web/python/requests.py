"""A small stand-in for the package "requests", for Python inside a browser.

It has only what VO-2SS uses. It waits for the answer, which a browser allows in a
web worker. The page itself runs next to it, so it never stands still.
"""

import base64
import json as _json
from urllib.parse import urlencode

from js import XMLHttpRequest


class RequestException(Exception):
    pass


class Response:
    def __init__(self, status, content):
        self.status_code, self.content = status, content

    @property
    def ok(self):
        return 200 <= self.status_code < 300

    @property
    def text(self):
        return self.content.decode("utf-8", "replace")

    def json(self):
        return _json.loads(self.content)


class Session:
    def __init__(self):
        self.auth, self.headers = None, {}

    def get(self, url, *, params=None, headers=None, timeout=30):
        if params:
            url += "?" + urlencode(params)
        sent = {**self.headers, **(headers or {})}
        if self.auth:
            pair = ":".join(self.auth).encode()
            sent["Authorization"] = "Basic " + base64.b64encode(pair).decode()
        ask = XMLHttpRequest.new()
        ask.open("GET", url, False)
        ask.responseType = "arraybuffer"
        ask.timeout = timeout * 1000
        for name, value in sent.items():
            ask.setRequestHeader(name, value)
        try:
            ask.send()
        except Exception as error:  # the browser does not say more than "network error"
            raise RequestException("no connection") from error
        if not ask.status:
            raise RequestException("no connection")
        return Response(ask.status, ask.response.to_bytes() if ask.response else b"")
