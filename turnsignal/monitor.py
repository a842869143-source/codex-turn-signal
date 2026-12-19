"""Application state for one local viewer."""

import json
import threading
from pathlib import Path

from .checkpoint import Checkpoint
from .desktop import READ_ERRORS, recent, scan
from .trace import replay

EXAMPLES = ("retry", "silence", "blocked", "approval", "vanished", "limit", "same-turn")


def example(key):
    path = Path(__file__).parent / "examples" / (key + ".json")
    return json.loads(path.read_text("utf-8"))


def _view(mode, entries, selected):
    if selected not in entries:
        selected = next(iter(entries), None)
    rows, detail = [], None
    for key, (metadata, data) in entries.items():
        frames = replay(data)
        rows.append(dict(metadata, key=key, final=frames[-1]))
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

    def handle(self, request):
        if not isinstance(request, dict):
            raise ValueError
        op = request.get("op")
        selected = request.get("selected")
        if selected is not None and not isinstance(selected, str):
            raise ValueError
        if op == "replay":
            return _view("replay", {"import": ({}, request.get("trace"))}, None)
        mode = request.get("mode", "examples" if self.demo else "live")
        if mode == "examples" and op == "load":
            return _view(mode, {k: ({}, example(k)) for k in EXAMPLES}, selected)
        if self.demo or mode != "live" or op not in ("load", "mark", "clear", "recent"):
            raise ValueError
        with self.lock:
            return self._live(op, selected, request.get("names") is True)

    def _live(self, op, selected, names):
        try:
            rows = self.reader(self.home, pinned=self.watches, names=names)
        except READ_ERRORS:
            for watch in self.watches.values():
                watch.invalidate()
            if op != "load":
                raise ValueError from None
            return dict(_view("live", {}, None), problem="unavailable")
        for row in rows:
            self.keys.setdefault(row.thread, str(len(self.keys) + 1).zfill(2))
        current = {self.keys[row.thread]: row for row in rows}
        lost = set(self.watches) - {row.thread for row in rows}
        for tid in lost:
            del self.watches[tid]
        if op != "load":
            if selected not in current:
                raise ValueError
            target = current[selected]
            if op == "recent":
                data = recent(self.home, target.thread, now=target.now)
                return _view("replay", {"recent": ({"captured": target.now}, data)}, None)
            if op == "mark":
                if target.thread in self.watches:
                    raise ValueError
                self.watches[target.thread] = Checkpoint(target)
            else:
                self.watches.pop(target.thread, None)

        entries = {}
        for key, row in current.items():
            watch = self.watches.get(row.thread)
            data = watch.observe(row) if watch else row.report()
            meta = dict(marked=bool(watch), title=row.title if names else "", queue=row.queue,
                        missing=row.missing, updated=row.updated, windowed=row.windowed)
            entries[key] = (meta, data)
        result = _view("live", entries, selected)
        if selected and selected not in current:
            result["problem"] = "moved"
        return result
