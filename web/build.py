"""Put the web app together in web/dist: the pages, the Python rules and Pyodide.

python web/build.py            build
python web/build.py --serve    build, and show it on http://localhost:8080
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import importlib.util
import io
import json
import shutil
import tarfile
import urllib.request
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib.metadata import distribution
from pathlib import Path

WEB = Path(__file__).parent
ROOT, DIST, CACHE = WEB.parent, WEB / "dist", WEB / ".cache"

# Python in WebAssembly. The hash is the one npm publishes, so nothing else can slip in.
PYODIDE = "314.0.8"
PYODIDE_SHA512 = (
    "74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ=="
)
PYODIDE_FILES = [
    "pyodide.mjs",
    "pyodide.asm.mjs",
    "pyodide.asm.wasm",
    "python_stdlib.zip",
    "pyodide-lock.json",
]
BRAND = [
    "tokens.css",
    "fonts/DMMono-Regular.woff2",
    "fonts/DMMono-Medium.woff2",
    "fonts/HankenGrotesk-Variable.woff2",
    "logo/logo-on-dark.svg",
    "logo/logo-on-light.svg",
    "logo/favicon.svg",
    "logo/motion.js",
]
FONT_LICENCES = ["OFL-DMMono.txt", "OFL-HankenGrotesk.txt"]
NOT_IN_THE_BROWSER = {"cli.py"}


def pyodide() -> dict[str, bytes]:
    archive = CACHE / f"pyodide-{PYODIDE}.tgz"
    if not archive.exists():
        CACHE.mkdir(exist_ok=True)
        url = f"https://registry.npmjs.org/pyodide/-/pyodide-{PYODIDE}.tgz"
        print("Downloading Pyodide, once")
        with urllib.request.urlopen(url, timeout=120) as answer:
            archive.write_bytes(answer.read())
    data = archive.read_bytes()
    if base64.b64encode(hashlib.sha512(data).digest()).decode() != PYODIDE_SHA512:
        archive.unlink()
        raise SystemExit("Pyodide is not the file we expect, so it is not used")
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        return {name: tar.extractfile(f"package/{name}").read() for name in PYODIDE_FILES}


def rules() -> bytes:
    """Our own Python and the reader for FIT files, as one ZIP that is always the same."""
    files = {
        f"vo2ss/{path.relative_to(ROOT / 'src/vo2ss')}": path
        for path in (ROOT / "src/vo2ss").rglob("*.py")
        if path.name not in NOT_IN_THE_BROWSER
    }
    files |= {path.name: path for path in (WEB / "python").glob("*.py")}
    spec = importlib.util.find_spec("fitdecode")
    if not spec:
        raise SystemExit('Install the project first: pip install -e ".[dev]"')
    reader = Path(spec.origin).parent
    skip = {"cmd", "__pycache__"}
    files |= {
        f"fitdecode/{path.relative_to(reader)}": path
        for path in reader.rglob("*.py")
        if not skip & set(path.relative_to(reader).parts)
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, path in sorted(files.items()):
            archive.writestr(zipfile.ZipInfo(name), path.read_bytes(), zipfile.ZIP_DEFLATED)
    return buffer.getvalue()


def licences() -> str:
    """The app carries work of others, so it carries their licences too."""
    ours = (ROOT / "LICENSE").read_text()
    reader = distribution("fitdecode")
    theirs = [f.locate().read_text() for f in reader.files or [] if "LICENSE" in f.name.upper()]
    if not theirs:
        raise SystemExit("The licence of fitdecode is missing")
    fonts = [(ROOT / f"brand/fonts/{name}").read_text() for name in FONT_LICENCES]
    about = (
        f"Pyodide {PYODIDE}, https://github.com/pyodide/pyodide, is under the Mozilla Public"
        " License 2.0,\nhttps://www.mozilla.org/MPL/2.0/. It holds Python, under the PSF licence,"
        "\nhttps://docs.python.org/3/license.html"
    )
    line = "\n\n" + "=" * 80 + "\n\n"
    return line.join(["VO-2SS\n\n" + ours, about, "fitdecode\n\n" + theirs[0], *fonts])


def build() -> None:
    files = {f"pyodide/{name}": data for name, data in pyodide().items()}
    files["rules.zip"] = rules()
    files["licences.txt"] = licences().encode()
    files |= {f"brand/{name}": (ROOT / "brand" / name).read_bytes() for name in BRAND}
    for pattern in ("*.html", "*.css", "*.js", "*.webmanifest", "icons/*"):
        files |= {str(p.relative_to(WEB)): p.read_bytes() for p in WEB.glob(pattern)}
    worker = files.pop("sw.js").decode()
    hashes = {name: hashlib.sha256(data).hexdigest()[:12] for name, data in sorted(files.items())}
    version = hashlib.sha256(json.dumps(hashes).encode()).hexdigest()[:8]
    files["sw.js"] = worker.replace("{/*FILES*/}", json.dumps(hashes, indent=1)).encode()
    files["version.json"] = json.dumps({"version": version}).encode()
    shutil.rmtree(DIST, ignore_errors=True)
    for name, data in files.items():
        path = DIST / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    size = sum(map(len, files.values())) / 1e6
    print(f"Built version {version}: {len(files)} files, {size:.1f} MB, in {DIST}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve", action="store_true")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    build()
    if args.serve:
        SimpleHTTPRequestHandler.extensions_map |= {
            ".mjs": "text/javascript",
            ".wasm": "application/wasm",
            ".webmanifest": "application/manifest+json",
        }
        handler = partial(SimpleHTTPRequestHandler, directory=DIST)
        # Only this computer can open it.
        server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
        print(f"Open http://localhost:{args.port}  (stop with Ctrl+C)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print()


if __name__ == "__main__":
    main()
