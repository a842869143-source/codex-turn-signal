"""On-demand compatibility checks. Only fixed statuses and a count leave this module."""

from contextlib import ExitStack
import sqlite3
import stat
import time

from .desktop import DEFAULT_LIMIT, READ_ERRORS, _catalog, _checked_turn, _connect, _queued_followups


def _failure(error):
    if isinstance(error, FileNotFoundError):
        return "missing"
    if isinstance(error, sqlite3.Error):
        # Python 3.10 lacks sqlite_errorname. Match only known SQLite messages
        # locally and never include their contents in the result.
        name = getattr(error, "sqlite_errorname", None) or ""
        message = str(error).lower()
        if name.startswith(("SQLITE_BUSY", "SQLITE_LOCKED")) or message.startswith((
            "database is locked", "database is busy", "database table is locked",
            "database schema is locked",
        )):
            return "busy"
        if message.startswith(("no such table:", "no such column:", "no such function:",
                               "malformed json", "malformed database schema")):
            return "incompatible"
    elif not isinstance(error, OSError):
        return "incompatible"
    return "unreadable"


def _probe(path, check):
    try:
        if not stat.S_ISREG(path.stat().st_mode):
            return "unreadable"
        with ExitStack() as stack:
            return check(_connect(stack, path))
    except READ_ERRORS as error:
        return _failure(error)


def _history(db, rows):
    # Check both projections even without eligible threads. If only one can
    # supply times, Find a send still has partial evidence.
    turns = {info[1].lower() for info in db.execute("PRAGMA table_info(thread_turns)")}
    items = {info[1].lower() for info in db.execute("PRAGMA table_info(thread_items)")}
    turn_times = {"thread_id", "rollout_ordinal", "started_at"} <= turns
    input_times = {"thread_id", "rollout_ordinal", "item_type", "created_at_ms"} <= items
    if not turn_times and not input_times:
        return "incompatible"
    if not (turn_times and input_times
            and {"turn_id", "status", "completed_at", "error_json"} <= turns
            and {"turn_id", "completed_at_ms"} <= items):
        return "partial"
    for row in rows:
        try:
            _checked_turn(db, row)
        except (TypeError, ValueError, OverflowError):
            return "partial"
        if row.missing:
            return "partial"
    return "ok"


def _main_queue(db):
    db.execute("SELECT thread_id FROM queued_items LIMIT 0")
    return "ok"


def _mirrored_queue(db):
    # Exercise the same JSON flags as the adapter. Never fetch the document.
    for _ in _queued_followups(db):
        pass
    return "ok"


def _queues(home):
    main = _probe(home / "queue_1.sqlite", _main_queue)
    alternate = _probe(home / ".codex-global-state.sqlite", _mirrored_queue)
    if "busy" in (main, alternate):
        return "busy"
    if alternate == "missing":
        try:
            legacy = (home / ".codex-global-state.json").is_file()
        except OSError:
            return "unreadable"
        if legacy and main == "missing":
            return "legacy"
        if legacy and main == "ok":
            return "partial"
        return main
    if main == "missing" or main == alternate:
        return alternate
    if "ok" in (main, alternate):
        return "partial"
    return "unreadable"


def _goals(db):
    db.execute("SELECT thread_id, status FROM thread_goals LIMIT 0")
    return "ok"


def health(home):
    """Probe each store independently, without observing or changing a checkpoint."""
    rows = []

    def catalog(db):
        rows.extend(_catalog(db, int(time.time()), False, DEFAULT_LIMIT, ()))
        return "ok"

    sources = {
        "catalog": _probe(home / "state_5.sqlite", catalog),
        "history": _probe(home / "thread_history_1.sqlite", lambda db: _history(db, rows)),
        "queue": _queues(home),
        "goals": _probe(home / "goals_1.sqlite", _goals),
    }
    if sources["catalog"] != "ok":
        return dict(status="unavailable", sessions=None, sources=sources)
    status = "ready" if all(value == "ok" for value in sources.values()) else "partial"
    return dict(status=status, sessions=len(rows), sources=sources)
