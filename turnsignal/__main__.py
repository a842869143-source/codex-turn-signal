"""Console entry point. Only the explicit web modes bind a local socket."""

import argparse
from collections import Counter
from contextlib import nullcontext
import json
import os
from pathlib import Path
import sqlite3
import sys
import webbrowser

from . import __version__
from .desktop import scan
from .health import health
from .monitor import Monitor
from .server import LIMIT, local_server
from .offline import document
from .report import build_report, markdown
from .stream import convert
from .trace import parse_json, replay


class _ReportParser(argparse.ArgumentParser):
    def error(self, message):
        # argparse normally echoes bad values, including private paths.
        super().error("Invalid report options. See turnsignal report --help.")


def parser(parser_class=argparse.ArgumentParser):
    p = parser_class(prog="turnsignal", description="Read-only Codex task diagnostics")
    p.add_argument("--version", action="version", version=__version__)
    commands = p.add_subparsers(dest="command")
    live = commands.add_parser("live", help="Monitor recent local Codex threads (default)")
    demo = commands.add_parser("demo", help="Open synthetic incidents, no local data")
    check = commands.add_parser("check", help="Print aggregate reader health, no names or IDs")
    check.add_argument("--details", action="store_true",
                       help="Check each source even if no sessions are visible")
    for cmd in (live, demo):
        cmd.add_argument("--port", default=0, type=int, help="Loopback port (default: automatic)")
        cmd.add_argument("--no-browser", action="store_true", help="Print the local URL only")
    for cmd in (live, check):
        cmd.add_argument("--home", type=Path, help="Directory containing Codex state databases")
    for name, help_text in (("convert", "Convert a Codex JSONL stream into a shareable trace"),
                            ("replay", "Evaluate an existing trace and print a JSON verdict")):
        cmd = commands.add_parser(name, help=help_text)
        cmd.add_argument("path", help="Input file, or - for stdin")
        if name == "replay":
            cmd.add_argument("--frame", type=int, help="Zero-based frame number (default: final)")
    html = commands.add_parser("html", help="Write a standalone HTML demo or trace viewer to stdout")
    html.add_argument("path", nargs="?", help="Trace JSON, - for stdin, or omit for examples")
    report = commands.add_parser("report", help="Write a bounded Markdown or JSON issue summary to stdout")
    report.add_argument("path", help="Turn Signal v1 trace, or - for stdin")
    report.add_argument("--format", choices=("markdown", "json"), default="markdown",
                        help="Summary format (default: markdown). JSON is not a replay file.")
    report.add_argument("--lang", choices=("en", "zh"), default="en",
                        help="Language for labels and advice (default: en)")
    for cmd in (html, report):
        cmd.add_argument("--frame", type=int, help="Select zero-based frame B (default: final)")
        cmd.add_argument("--compare", type=int, help="Pin frame A for comparison with --frame")
    return p


def _file_command(args):
    if args.command == "html" and args.path is None:
        if args.frame is not None or args.compare is not None:
            raise ValueError
        return document()
    inp = nullcontext(sys.stdin.buffer) if args.path == "-" else open(args.path, "rb")
    with inp as stream:
        if args.command == "convert":
            return convert(stream)
        raw = stream.read(LIMIT + 1)
        if len(raw) > LIMIT:
            raise ValueError
        data = parse_json(raw)
        if args.command == "report":
            report = build_report(data, frame=args.frame, compare=args.compare, lang=args.lang)
            if args.format == "markdown":
                return markdown(report) + "\n"
            return json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n"
        if args.command == "html":
            position = None
            if args.frame is not None or args.compare is not None:
                position = [args.frame if args.frame is not None else len(replay(data)) - 1]
                if args.compare is not None:
                    position.append(args.compare)
            return document(data, position=position)
        frames = replay(data)
        if args.frame is None:
            return frames[-1]
        if not 0 <= args.frame < len(frames):
            raise ValueError
        return frames[args.frame]


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    cli = parser(_ReportParser) if argv and argv[0] == "report" else parser()
    args = cli.parse_args(argv)
    try:
        if args.command in ("html", "report"):
            sys.stdout.buffer.write(_file_command(args).encode("utf-8"))
            return 0
        if args.command in ("convert", "replay"):
            print(json.dumps(_file_command(args), separators=(",", ":")))
            return 0
        home = getattr(args, "home", None) or Path(os.getenv("CODEX_HOME") or Path.home() / ".codex")
        if args.command == "check":
            if args.details:
                report = health(home)
                print(json.dumps(report))
                return {"ready": 0, "partial": 1, "unavailable": 2}[report["status"]]
            rows = scan(home)
            states = Counter(replay(row.report())[-1]["state"] for row in rows)
            missing = Counter(name for row in rows for name in row.missing)
            print(json.dumps(dict(sessions=len(rows), states=states, missing=missing)))
            return 1 if missing else 0
        monitor = Monitor(home, demo=args.command == "demo")
        with local_server(monitor, getattr(args, "port", 0)) as server:
            url = "http://" + server.authority + "/"
            print(f"Turn Signal {__version__}    {url}", flush=True)
            print("Keep this window open. Press Ctrl+C to stop.", flush=True)
            if not getattr(args, "no_browser", False):
                webbrowser.open(url)
            server.serve_forever()
    except KeyboardInterrupt:
        return 0
    except (ValueError, TypeError, OverflowError, RecursionError, sqlite3.Error, OSError):
        errors = {"check": "Local Codex data unavailable. Verify CODEX_HOME or try demo.",
                  "convert": "No usable Codex JSONL. Check the input format and line sizes.",
                  "html": "Invalid trace or position. Use a v1 JSON file with valid frame numbers.",
                  "report": "Unable to create report. Check the v1 trace and zero-based frame indices.",
                  "replay": "Invalid trace or frame. Use a Turn Signal v1 JSON file."}
        print(errors.get(args.command, "Unable to start. Check the local port."), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
