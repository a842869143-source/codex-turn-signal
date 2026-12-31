"""Build offline from an existing PSF archive. Run as python -m scripts.build_windows."""

import argparse
import hashlib
import io
from pathlib import Path
import zipfile

from turnsignal import __version__
from turnsignal.monitor import EXAMPLES
from turnsignal.offline import document
from turnsignal.server import ASSETS

ROOT = Path(__file__).resolve().parents[1]
RUNTIME_SHA256 = "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964"
MODULES = ("__init__", "__main__", "checkpoint", "desktop", "health", "history", "monitor",
           "offline", "report", "server", "stream", "trace")
PACKAGING = ("Start.cmd", "Demo.cmd", "Check.cmd", "READ-ME.txt", "THIRD-PARTY.txt")
NAME = "Turn-Signal-" + __version__ + "-windows-x64"


def verify_runtime(raw):
    if hashlib.sha256(raw).hexdigest() != RUNTIME_SHA256:
        raise ValueError("Expected the official CPython 3.14.11 Windows x64 embedded archive")


def application_files():
    # An explicit list keeps local databases, conversation logs and stray files out.
    files = {"LICENSE": (ROOT / "LICENSE").read_bytes(), "Demo.html": document().encode("utf-8")}
    for name in PACKAGING:
        text = (ROOT / "packaging" / name).read_text("utf-8")
        files[name] = text.replace("\n", "\r\n").encode("utf-8")
    sources = [name + ".py" for name in MODULES]
    sources.extend("examples/" + name + ".json" for name in EXAMPLES)
    sources.extend("web/" + name for name, _ in ASSETS.values())
    for name in sources:
        text = (ROOT / "turnsignal" / name).read_text("utf-8")
        files["runtime/turnsignal/" + name] = text.encode("utf-8")
    return files


def package(archive, output):
    raw = archive.read_bytes()
    verify_runtime(raw)
    files = application_files()
    with zipfile.ZipFile(io.BytesIO(raw)) as runtime:
        for name in runtime.namelist():
            files["runtime/" + name] = runtime.read(name)
    output.mkdir(parents=True, exist_ok=True)
    portable = output / (NAME + ".zip")
    demo = output / "Turn-Signal-Demo.html"
    sums = output / "SHA256SUMS.txt"
    if any(item.exists() for item in (portable, demo, sums)):
        raise FileExistsError("Use a fresh output folder to preserve previous builds")
    with zipfile.ZipFile(portable, "x", compression=zipfile.ZIP_DEFLATED) as bundle:
        for name, content in sorted(files.items()):
            info = zipfile.ZipInfo(NAME + "/" + name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            bundle.writestr(info, content, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(portable) as check:
        if check.testzip() is not None:
            raise ValueError("Archive integrity check failed")
    demo.write_bytes(files["Demo.html"])
    lines = [hashlib.sha256(p.read_bytes()).hexdigest() + "  " + p.name for p in (portable, demo)]
    sums.write_bytes(("\n".join(lines) + "\n").encode("ascii"))
    return lines


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("dist"))
    args = parser.parse_args()
    print(*package(args.archive, args.output), sep="\n")
