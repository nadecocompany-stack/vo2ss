"""A shortcut on a Mac: a small app that starts VO-2SS and opens the browser."""

from __future__ import annotations

import plistlib
import shlex
import shutil
import subprocess
import sys
from pathlib import Path

NAME = "VO-2SS.app"
OURS = "io.github.vo2ss.shortcut"


def make(folder: Path | None = None) -> Path:
    folder = folder or Path.home() / "Applications"
    app = folder / NAME
    if app.exists() and _name(app) != OURS:
        raise FileExistsError(f"{app} is something else, so it stays as it is")
    shutil.rmtree(app, ignore_errors=True)
    (app / "Contents/MacOS").mkdir(parents=True)
    (app / "Contents/Resources").mkdir()
    about = {
        "CFBundleIdentifier": OURS,
        "CFBundleName": "VO-2SS",
        "CFBundleExecutable": "start",
        "CFBundleIconFile": "icon",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": "1.0",
        "LSUIElement": True,  # it is gone again at once, so no place in the Dock
        # Without this, a Mac takes a script for an app from the Intel time and asks for Rosetta.
        "LSArchitecturePriority": ["arm64", "x86_64"],
        "LSRequiresNativeExecution": True,
    }
    (app / "Contents/Info.plist").write_bytes(plistlib.dumps(about))
    start = app / "Contents/MacOS/start"
    start.write_text(
        "#!/bin/sh\n"
        f"words=$({shlex.quote(sys.executable)} -m vo2ss app --background 2>&1) && exit 0\n"
        "exec osascript -e 'on run what' -e 'display alert \"VO-2SS\" message (item 1 of what)'"
        ' -e "end run" "$words"\n'
    )
    start.chmod(0o755)
    picture = Path(__file__).parent / "web/icons/app-512.png"
    icon = app / "Contents/Resources/icon.icns"
    command = ["sips", "-s", "format", "icns", str(picture), "--out", str(icon)]
    subprocess.run(command, capture_output=True, check=False)  # without it, it still works
    return app


def _name(app: Path) -> str | None:
    try:
        return plistlib.loads((app / "Contents/Info.plist").read_bytes()).get("CFBundleIdentifier")
    except (OSError, plistlib.InvalidFileException):
        return None
