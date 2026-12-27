"""Made-up activity files, so no real training data is ever needed in the tests."""

import io
import struct
import zipfile
from datetime import UTC, datetime, time, timedelta
from itertools import accumulate

from vo2ss.model import Activity

FIT_EPOCH = datetime(1989, 12, 31, tzinfo=UTC)
START = datetime(2026, 11, 2, 18, 0, tzinfo=UTC)
RUN, RIDE, SWIM = 1, 2, 5

_CRC = (0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401)
_CRC += (0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400)


def _crc(data: bytes) -> int:
    crc = 0
    for byte in data:
        for part in (byte & 0xF, byte >> 4):
            crc = ((crc >> 4) & 0x0FFF) ^ _CRC[crc & 0xF] ^ _CRC[part]
    return crc


def fit(parts=None, *, start=START, seconds=3600, sport=RIDE, hr=140, power=200, step=10) -> bytes:
    """A FIT file with one session, or several from (sport, seconds) parts."""
    body = bytearray()
    # Record: timestamp, heart rate, power, distance (cm).
    body += struct.pack("<BBBHB", 0x40, 0, 0, 20, 4)
    body += bytes((253, 4, 0x86, 3, 1, 0x02, 7, 2, 0x84, 5, 4, 0x86))
    # Session: timestamp, start, sport, elapsed (ms), timer (ms), distance (cm).
    body += struct.pack("<BBBHB", 0x41, 0, 0, 18, 6)
    body += bytes((253, 4, 0x86, 2, 4, 0x86, 5, 1, 0x00, 7, 4, 0x86, 8, 4, 0x86, 9, 4, 0x86))
    begin = int((start - FIT_EPOCH).total_seconds())
    for part_sport, length in parts or [(sport, seconds)]:
        for t in range(0, length + 1, step):
            body += struct.pack(
                "<BIBHI",
                0,
                begin + t,
                0xFF if hr is None else hr,
                0xFFFF if power is None else power,
                t * 800,
            )
        end = begin + length
        ms = length * 1000
        body += struct.pack("<BIIBIII", 1, end, begin, part_sport, ms, ms, length * 800)
        begin = end + 60
    header = struct.pack("<BBHI4s", 14, 0x10, 2000, len(body), b".FIT")
    data = header + struct.pack("<H", _crc(header)) + bytes(body)
    return data + struct.pack("<H", _crc(data))


def gpx(*, start=START, points=61, kind="running") -> bytes:
    rows = "".join(
        f'<trkpt lat="{51 + i * 0.001}" lon="4.0"><ele>{i}</ele>'
        f"<time>{(start + timedelta(seconds=30 * i)).strftime('%Y-%m-%dT%H:%M:%SZ')}</time>"
        "<extensions><x:TrackPointExtension><x:hr>150</x:hr></x:TrackPointExtension>"
        "</extensions></trkpt>"
        for i in range(points)
    )
    return (
        '<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:x="http://garmin.com/x">'
        f"<trk><name>Evening run</name><type>{kind}</type><trkseg>{rows}</trkseg></trk></gpx>"
    ).encode()


def tcx(*, start=START) -> bytes:
    rows = "".join(
        f"<Trackpoint><Time>{(start + timedelta(minutes=i)).isoformat()}</Time>"
        f"<DistanceMeters>{i * 500}</DistanceMeters>"
        "<HeartRateBpm><Value>130</Value></HeartRateBpm>"
        "<Extensions><TPX><Watts>180</Watts></TPX></Extensions></Trackpoint>"
        for i in range(31)
    )
    return (
        "   <TrainingCenterDatabase><Activities>"
        f'<Activity Sport="Biking"><Lap><Track>{rows}</Track></Lap></Activity>'
        "</Activities></TrainingCenterDatabase>"
    ).encode()


def zipped(files: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, data in files.items():
            archive.writestr(name, data)
    return buffer.getvalue()


def workout(
    store, day, *, sport="ride", parts=((3600, 0.65),), top=250, hr=None, source="file"
) -> None:
    """Save a workout made of (seconds, part of the threshold). "top" is that threshold."""
    values = [part * top for seconds, part in parts for _ in range(seconds)]
    streams = {"t": list(range(len(values) + 1))}
    distance = None
    if sport == "ride":
        streams["power"] = [*values, 0]
    elif sport == "run":
        streams["distance"] = [0.0, *accumulate(values)]
        distance = streams["distance"][-1]
    if hr:
        # One heart rate for all, or a function that makes one from the part of the threshold.
        beats = [hr(p) if callable(hr) else hr for seconds, p in parts for _ in range(seconds)]
        streams["hr"] = [*beats, beats[-1]]
    added = store.add(
        Activity(
            source=source,
            source_id=f"{day}-{sport}",
            sport=sport,
            start=datetime.combine(day, time(12), UTC),
            duration_s=len(values),
            distance_m=distance,
            streams=streams,
        )
    )
    assert added, "There already is a workout of this sport on this day"
