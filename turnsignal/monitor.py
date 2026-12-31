"""Application state for one local viewer."""

import json
import threading
import time
from pathlib import Path

from .checkpoint import Checkpoint
from .desktop import READ_ERRORS, recent, scan
from .health import health
from .history import history_page
from .trace import replay, trace

EXAMPLES = ("retry", "silence", "blocked", "approval", "vanished", "limit", "same-turn")


def example(key):
    path = Path(__file__).parent / "examples" / (key + ".json")
    return json.loads(path.read_text("utf-8"))


def _window(captured, traces):
    # Keep capture time and session keys outside exportable traces. The viewer
    # opens one frozen detail, even if the local history has since changed.
    return dict(captured=captured, entries={
        key: dict(trace=data, frames=replay(data)) for key, data in traces.items()
    })


def example_window():
    """Align independent examples by their end, with no wall-clock timestamp."""
    traces = {}
    for key in EXAMPLES:
        data = example(key)
        offset = 300 - data["until"]
        events = [(0, "window")]
        events.extend((t + offset, kind) for t, kind in data["events"]
                      if kind in ("turn", "input") and t + offset >= 0)
        traces[key] = trace(events, now=300, source="history")
    return _window(None, traces)


def _view(mode, entries, selected):
    if selected not in entries:
        selected = next(iter(entries), None)
    rows, detail = [], None
    for key, (metadata, data) in entries.items():
        frames = replay(data)
        rows.append(dict(metadata, key=key, final=frames[-1], events=data["events"]))
        if key == selected:
            detail = dict(trace=data, frames=frames)
    return dict(mode=mode, selected=selected, rows=rows, detail=detail)


class Monitor:
    def __init__(self, home, *, demo=False, reader=scan):
        self.demo = demo
        self.home = home
        self.reader = reader
        self.lock = threading.Lock()
        self.keys = {}
        self.watches = {}
        self.followed = set()
        self.revisions = {}

    def handle(self, request):
        if not isinstance(request, dict):
            raise ValueError
        op = request.get("op")
        selected = request.get("selected")
        if selected is not None and not isinstance(selected, str):
            raise ValueError
        if ("page" in request or "anchor" in request) and (op != "find" or self.demo):
            raise ValueError
        if op == "replay":
            return _view("replay", {"import": ({}, request.get("trace"))}, None)
        mode = request.get("mode", "examples" if self.demo else "live")
        if mode == "examples" and op in ("load", "find"):
            if "page" in request or "anchor" in request:
                raise ValueError
            result = _view(mode, {k: ({}, example(k)) for k in EXAMPLES}, selected)
            if op == "find":
                result["window"] = example_window()
            return result
        allowed = ("load", "mark", "clear", "recent", "find", "follow", "unfollow",
                   "health", "titles")
        if self.demo or mode != "live" or op not in allowed:
            raise ValueError
        with self.lock:
            if op == "health":
                return health(self.home)
            if op == "titles":
                if request.get("mode") != "live" or request.get("names") is not True:
                    raise ValueError
                # A label lookup must not advance a frozen view or its checkpoints.
                try:
                    rows = self._rows(names=True)
                except READ_ERRORS:
                    raise ValueError from None
                return {"titles": {self.keys[r.thread]: r.title for r in rows
                                   if r.thread in self.keys and r.title}}
            return self._live(op, selected, request.get("names") is True, request)

    def _rows(self, names):
        return self.reader(self.home, pinned=self.followed.union(self.watches), names=names)

    def _change_counters(self, row):
        """Expose changes even when two consecutive samples end in the same state.

        The browser only gets in-memory counters, never the turn ID or database
        ordinals. A missing history is not a new turn or a removed input.
        """
        before = self.revisions.get(row.thread)
        turns, inputs = before[2:] if before else (0, 0)
        if "history" not in row.missing:
            turn = (row.turn, row.ordinal)
            if before:
                previous, ordinal = before[0]
                if turn[0] != previous:
                    if not row.turn or row.ordinal <= ordinal:
                        return turns, inputs  # Missing or older projection.
                    turns += 1
                else:
                    if row.input_seq < before[1] or row.ordinal < ordinal:
                        return turns, inputs
                    if row.input_seq > before[1]:
                        inputs += 1
            self.revisions[row.thread] = (turn, row.input_seq, turns, inputs)
        return turns, inputs

    def _live(self, op, selected, names, request):
        try:
            rows = self._rows(names)
        except READ_ERRORS:
            for watch in self.watches.values():
                watch.invalidate()
            if op != "load":
                raise ValueError from None
            return dict(_view("live", {}, None), problem="unavailable")
        if op == "find":
            now = rows[0].now if rows else int(time.time())
            page = request.get("page", 0)
            anchor = request.get("anchor", now if page == 0 else None)
            end, history = history_page(self.home, [r.thread for r in rows],
                                        now=now, anchor=anchor, page=page)
        for row in rows:
            self.keys.setdefault(row.thread, str(len(self.keys) + 1).zfill(2))
        current = {self.keys[row.thread]: row for row in rows}
        lost = set(self.watches) - {row.thread for row in rows}
        for tid in lost:
            del self.watches[tid]
        self.followed.intersection_update(row.thread for row in rows)
        if op not in ("load", "find"):
            if selected not in current:
                raise ValueError
            target = current[selected]
            if op == "recent":
                data = recent(self.home, target.thread, now=target.now)
                return _view("replay", {"recent": ({"captured": target.now}, data)}, None)
            if op == "follow":
                self.followed.add(target.thread)
            elif op == "unfollow":
                self.followed.discard(target.thread)
            elif op == "mark":
                if target.thread in self.watches:
                    raise ValueError
                self.watches[target.thread] = Checkpoint(target)
            else:
                self.watches.pop(target.thread, None)

        active = {row.thread for row in rows}
        for thread in self.revisions.keys() - active:
            del self.revisions[thread]
        entries = {}
        for key, row in current.items():
            watch = self.watches.get(row.thread)
            data = watch.observe(row) if watch else row.report()
            turns, inputs = self._change_counters(row)
            meta = dict(marked=bool(watch), followed=row.thread in self.followed,
                        turnRev=turns, inputRev=inputs,
                        title=row.title if names else "", queue=row.queue,
                        missing=row.missing, updated=row.updated, windowed=row.windowed)
            entries[key] = (meta, data)
        result = _view("live", entries, selected)
        if op == "find":
            window = _window(end, {self.keys[tid]: data for tid, data in history.items()})
            result["window"] = dict(window, page=page, anchor=anchor)
        if selected and selected not in current:
            result["problem"] = "moved"
        return result
