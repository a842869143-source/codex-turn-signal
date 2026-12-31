"""A narrow, read-only adapter to the local Codex desktop projections."""

from contextlib import ExitStack
from dataclasses import dataclass, field
import sqlite3
import time

from .trace import MAX_SECONDS, trace

READ_ERRORS = (sqlite3.Error, OSError, TypeError, ValueError, OverflowError)
DEFAULT_LIMIT = 24


@dataclass
class Sample:
    thread: str
    updated: int
    now: int
    title: str = ""
    turn: str = ""
    ordinal: int = -1
    input_seq: int = -1
    last_item: int = -1
    windowed: bool = False
    conflict: bool = False
    queue: int | None = None
    goal: bool | None = None
    missing: list = field(default_factory=list)
    events: list = field(default_factory=list)
    # Recorded second of input_seq, even when it has left the display tail.
    input_at: int | None = None

    def report(self):
        return trace(self.events, now=self.now, source="desktop")


def _connect(stack, path):
    uri = path.absolute().as_uri() + "?mode=ro"
    db = sqlite3.connect(uri, timeout=0.25, uri=True)
    stack.callback(db.close)
    db.execute("PRAGMA query_only = ON")
    db.execute("PRAGMA trusted_schema = OFF")
    db.execute("BEGIN")
    return db


def _open_history(stack, home):
    try:
        db = _connect(stack, home / "thread_history_1.sqlite")
        # BEGIN is deferred. Acquire the read snapshot once, before iterating
        # sessions, so an exclusive writer costs one busy wait per transaction.
        db.execute("PRAGMA schema_version").fetchone()
        return db
    except READ_ERRORS:
        return None


def _read_turn(db, row):
    current = db.execute("""
        SELECT turn_id, rollout_ordinal, status, started_at, completed_at
        FROM thread_turns WHERE thread_id = ?
        ORDER BY rollout_ordinal DESC LIMIT 1
    """, (row.thread,)).fetchone()
    if not current:
        return
    row.turn, row.ordinal, status, start, end = current
    if not row.turn or type(row.ordinal) is not int or type(start) is not int:
        raise ValueError("Malformed turn")
    row.events.append((start, "turn"))
    items = db.execute("""
        SELECT rollout_ordinal, item_type, created_at_ms, completed_at_ms
        FROM thread_items WHERE thread_id = ? AND turn_id = ?
        ORDER BY rollout_ordinal DESC LIMIT 49
    """, (row.thread, row.turn)).fetchall()
    row.windowed = len(items) > 48
    if row.windowed:
        row.events.append((start, "tail"))
        latest = db.execute("""
            SELECT rollout_ordinal, created_at_ms FROM thread_items
            WHERE thread_id=? AND item_type='userMessage' AND turn_id=?
            ORDER BY rollout_ordinal DESC LIMIT 1
        """, (row.thread, row.turn)).fetchone()
        if latest:
            row.input_seq, created = latest
            if type(row.input_seq) is not int or type(created) is not int:
                raise ValueError("Malformed input order")
            row.input_at = created // 1000
    for ordinal, typ, created, completed in reversed(items[:48]):
        if type(ordinal) is not int or type(created) is not int:
            raise ValueError("Malformed item")
        row.last_item = ordinal
        kind = {"userMessage": "input", "agentMessage": "assistant",
                "commandExecution": "tool", "mcpToolCall": "tool",
                "fileChange": "edit"}.get(typ, "activity")
        if kind == "input":
            row.input_seq = ordinal
            row.input_at = created // 1000
        row.events.append((created // 1000, kind))
        if kind == "tool" and completed is not None:
            if type(completed) is not int or completed < created:
                raise ValueError("Invalid tool completion time")
            row.events.append((completed // 1000, "tool_end"))
    row.events.sort(key=lambda e: e[0])
    if status == "inProgress" and end is None:
        return
    final = {"completed": "end", "interrupted": "interrupted",
             "failed": "error"}.get(status, "gap")
    # A missing or contradictory timestamp must not invent an ending at
    # the time of the last event. Preserve the earlier, independent evidence.
    if final == "gap" or type(end) is not int or end < row.events[-1][0]:
        row.missing.append("history")
        return
    if final == "error":
        # Only fetch an enum. Do not copy raw errors into memory or reports.
        code, = db.execute("""
            SELECT CASE WHEN json_valid(error_json)
                   THEN json_extract(error_json,'$.codexErrorInfo') END
            FROM thread_turns WHERE thread_id = ? AND turn_id = ?
        """, (row.thread, row.turn)).fetchone()
        if code in ("usageLimitExceeded", "rateLimitReached"):
            final = "quota"
    row.events.append((end, final))


def _checked_turn(db, row):
    if db is None:
        raise ValueError
    _read_turn(db, row)
    if row.input_at is not None and not row.now - MAX_SECONDS <= row.input_at <= row.now:
        raise ValueError
    if any(type(t) is not int or not row.now - MAX_SECONDS <= t <= row.now
           for t, _ in row.events):
        raise ValueError


def _queued_followups(db):
    values = db.execute("""
        SELECT json_type(s.value), q.key, q.type, json_array_length(q.value),
               EXISTS (SELECT 1 FROM json_each(q.value) item
                       WHERE json_extract(item.value, '$.submission.status')='sending'
                         AND length(json_extract(item.value, '$.pausedReason')) > 0)
        FROM settings s LEFT JOIN json_each(s.value) q
        WHERE s.scope='global' AND s.key='queued-follow-ups'
    """)
    for root, tid, typ, count, conflict in values:
        if root != "object" or (tid is not None and typ != "array"):
            raise ValueError("Unexpected queue schema")
        if tid is not None:
            yield tid, count, conflict


def _queues(stack, home):
    # A follow-up can be mirrored in both stores. Count the larger projection.
    sizes, conflicts = {}, set()
    main = home / "queue_1.sqlite"
    alternate = home / ".codex-global-state.sqlite"
    if main.is_file():
        db = _connect(stack, main)
        sizes.update(db.execute("SELECT thread_id,count(*) FROM queued_items GROUP BY thread_id"))
    if alternate.is_file():
        db = _connect(stack, alternate)
        for tid, count, conflict in _queued_followups(db):
            if conflict:
                conflicts.add(tid)
            sizes[tid] = max(sizes.get(tid, 0), count)
    elif not main.is_file() or (home / ".codex-global-state.json").is_file():
        return None, set()
    return sizes, conflicts


def _catalog(state, now, names, limit, pinned):
    columns = {info[1] for info in state.execute("PRAGMA table_info(threads)")}
    label = "''"
    if names and "title" in columns:
        label = "substr(coalesce(title,''),1,100)"
        if "name" in columns:
            label = "substr(coalesce(nullif(name,''),title,''),1,100)"
    sql = f"""
        SELECT id,updated_at,{label} FROM threads
        WHERE archived = 0 AND source IN ('vscode','cli','{{"custom":"atlas"}}','{{"custom":"chatgpt"}}')
    """
    if "attached_thread_parent_id" in columns:
        sql += " AND attached_thread_parent_id IS NULL"
    items = state.execute(sql + " ORDER BY updated_at DESC LIMIT ?", (limit,)).fetchall()
    for tid in sorted(set(pinned) - {i[0] for i in items}):
        items.extend(state.execute(sql + " AND id=?", (tid,)))
    return [Sample(tid, int(updated), now, str(title)) for tid, updated, title in items
            if isinstance(tid, str) and tid]


def scan(home, *, now=None, limit=DEFAULT_LIMIT, names=False, pinned=()):
    """Read independent local projections. Absence and an empty queue differ."""
    now = int(time.time()) if now is None else now
    with ExitStack() as stack:
        state = _connect(stack, home / "state_5.sqlite")
        rows = _catalog(state, now, names, limit, pinned)
    if not rows:
        return rows
    # Release each independent store before waiting on another writer.
    try:
        with ExitStack() as stack:
            queues, conflicts = _queues(stack, home)
    except READ_ERRORS:
        queues = None
    try:
        with ExitStack() as stack:
            db = _connect(stack, home / "goals_1.sqlite")
            goals = {tid for tid, in db.execute(
                "SELECT thread_id FROM thread_goals WHERE status='active'")}
    except READ_ERRORS:
        goals = None

    with ExitStack() as stack:
        history = _open_history(stack, home)
        for row in rows:
            try:
                _checked_turn(history, row)
            except READ_ERRORS:
                row.events.clear()
                if "history" not in row.missing:
                    row.missing.append("history")
            if queues is None:
                row.missing.append("queue")
            else:
                row.queue = queues.get(row.thread, 0)
                row.conflict = row.thread in conflicts
            if goals is None:
                row.missing.append("goals")
            else:
                row.goal = row.thread in goals
            if row.queue:
                row.events.append((now, "queued"))
            if row.conflict:
                row.events.append((now, "conflict"))
            if row.goal:
                row.events.append((now, "goal"))
            if row.missing:
                row.events.append((now, "gap"))
        return rows


def _window(db, thread, now, *, historical=False):
    start = now - 300
    indexed, positions = [], set()
    # Read the two projections independently. One may still be available if
    # a desktop update changes the other. Neither failure proves zero activity.
    sources = (
        ("turn", 1, "started_at", "thread_turns", ""),
        ("input", 1000, "created_at_ms", "thread_items", "AND item_type='userMessage'"),
    )
    partial = db is None
    for kind, scale, column, table, filter_sql in sources:
        if db is None:
            break
        # Only fixed schema names enter the query. In earlier windows a row
        # at the right boundary belongs to the next window, before LIMIT.
        source = f"FROM {table} WHERE thread_id = ? {filter_sql}"
        bounds = f"{column} >= ?"
        parameters = [thread, start * scale]
        if historical:
            bounds += f" AND ({column} < ? OR typeof({column}) <> 'integer')"
            parameters.append(now * scale)
        query = f"""SELECT {column}, rollout_ordinal {source} AND {bounds}
                    ORDER BY rollout_ordinal DESC LIMIT 65"""
        try:
            records = db.execute(query, parameters).fetchall()
            # Do not put an OR across the lower bound: the reader can seek
            # into a timestamp index even on a thread with a long history.
            if not partial:
                missing = f"SELECT 1 {source} AND {column} IS NULL LIMIT 1"
                partial = db.execute(missing, (thread,)).fetchone() is not None
        except READ_ERRORS:
            partial = True
            continue
        partial |= len(records) > 64
        for stamp, ordinal in records[:64]:
            if type(stamp) is not int or not start <= stamp // scale <= now:
                partial = True
                continue
            # Keep counts when order is missing, but flag ambiguous frames.
            if type(ordinal) is not int or ordinal < 0:
                ordinal, partial = -1, True
            position = (stamp // scale, ordinal)
            partial |= position in positions
            positions.add(position)
            indexed.append((*position, kind))
    # Seconds alone cannot order an input against another turn in that
    # same second. Rollout ordinals are local to this thread.
    indexed.sort(key=lambda item: item[:2])
    events = [(start, "window")]
    events.extend((stamp, kind) for stamp, _, kind in indexed)
    if partial:
        events.append((now, "gap"))
    return trace(events, now=now, source="history")


def recent_many(home, threads, *, now, historical=False):
    """Use one read transaction and a single clock for all candidate sessions."""
    if not threads:
        return {}
    with ExitStack() as stack:
        db = _open_history(stack, home)
        return {thread: _window(db, thread, now, historical=historical) for thread in threads}


def recent(home, thread, *, now=None):
    """A retrospective count, independent of any pre-send checkpoint."""
    now = int(time.time()) if now is None else now
    return recent_many(home, [thread], now=now)[thread]
