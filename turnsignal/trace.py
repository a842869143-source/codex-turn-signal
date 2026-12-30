"""Deterministic playback of facts, with no filesystem or wall-clock access."""

from dataclasses import dataclass
import json

QUIET_SECONDS = 120
WORK = {"turn", "input", "activity", "assistant", "tool", "tool_end", "edit"}
TERMINAL = {"end", "interrupted", "error", "quota"}
ATTENTION = {"approval", "question"}


KINDS = WORK | TERMINAL | ATTENTION | {
    "disconnect", "reconnect", "mark", "queued", "cleared", "goal", "goal_end",
    "conflict", "conflict_end", "tail", "gap", "window", "connected", "resumed", "idle", "retrying",
}
MAX_EVENTS = 512
MAX_SECONDS = 366 * 24 * 3600
FORMAT = "turn-signal/1"


def parse_json(raw):
    """Reject duplicate fields rather than retaining an arbitrary value."""
    def unique(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("Repeated JSON field")
        return result
    return json.loads(raw, object_pairs_hook=unique)


def validate(data):
    """Only this closed vocabulary may cross the report boundary."""
    bad = ValueError("Invalid Turn Signal trace")
    if type(data) is not dict or set(data) != {"format", "clock", "source", "until", "events"}:
        raise bad
    if data["format"] != FORMAT or data["source"] not in (
            "example", "desktop", "history", "exec", "rollout", "app-server"):
        raise bad
    if data["clock"] not in ("seconds", "steps"):
        raise bad
    until, events = data["until"], data["events"]
    if type(until) is not int or not 0 <= until <= MAX_SECONDS:
        raise bad
    if type(events) is not list or len(events) > MAX_EVENTS:
        raise bad
    history = data["source"] == "history"
    if history and (until != 300 or data["clock"] != "seconds" or events[:1] != [[0, "window"]]):
        raise bad
    previous, marks = 0, 0
    for i, event in enumerate(events):
        if type(event) is not list or len(event) != 2:
            raise bad
        t, kind = event
        if type(t) is not int or not previous <= t <= until or (i == 0 and t):
            raise bad
        if type(kind) is not str or kind not in KINDS:
            raise bad
        if kind == "window" and (not history or i > 0):
            raise bad
        if history and kind not in {"window", "turn", "input", "gap"}:
            raise bad
        marks += kind == "mark"
        if marks > 1:
            raise bad
        previous = t
    return data


def trace(observations, *, now, source, clock="seconds"):
    start = observations[0][0] if observations else now
    events = [[t - start, kind] for t, kind in observations]
    return validate({"format": FORMAT, "source": source, "clock": clock,
                     "until": now - start, "events": events})


@dataclass
class _State:
    phase: str = "unknown"
    progress: int | None = None
    network: str | None = None
    waiting_after_reconnect: bool = False
    receipt: str = "none"
    queued: bool = False
    goal: bool = False
    conflict: bool = False
    gap: bool = False

    def step(self, t, kind):
        if kind == "mark":
            self.receipt = "pending" if self.queued else "watching"
        elif kind == "queued":
            self.queued = True
            if self.receipt in {"watching", "unconfirmed"}:
                self.receipt = "pending"
        elif kind == "cleared":
            self.queued = False
            if self.receipt == "pending":
                self.receipt = "unconfirmed"
        elif kind in {"conflict", "conflict_end"}:
            self.conflict = kind == "conflict"
        elif kind == "gap":
            self.gap = True
        elif kind in {"goal", "goal_end"}:
            self.goal = kind == "goal"
        elif kind in {"disconnect", "reconnect", "connected"}:
            self.network = kind
            self.waiting_after_reconnect = kind == "reconnect"
        elif kind in {"idle", "resumed"} and self.phase in ATTENTION:
            self.phase = "running" if kind == "resumed" else "unknown"
        elif kind in TERMINAL | ATTENTION:
            self.phase = kind
        elif kind in WORK:
            if self.receipt != "none":
                if kind == "turn":
                    self.receipt = "new_turn"
                if kind == "input" and self.receipt != "new_turn":
                    self.receipt = "new_input"
            self.progress = t
            self.waiting_after_reconnect = False
            if self.phase not in ATTENTION or kind == "turn":
                self.phase = "running"

    def verdict(self, silence):
        if self.gap:
            return "incomplete"
        if self.conflict:
            return "conflict"
        if self.phase in ATTENTION:
            return self.phase
        if self.queued:
            return "queued"
        if self.goal and self.phase in {"unknown", "end"}:
            return "goal"
        if self.phase == "running" and silence is not None and silence >= QUIET_SECONDS:
            return "quiet"
        return self.phase


def replay(data):
    validate(data)
    state = _State()
    frames = []
    turns = inputs = 0
    for t, kind in [*data["events"], [data["until"], "snapshot"]]:
        if data["source"] == "history":
            turns += kind == "turn"
            inputs += kind == "input"
            state.gap |= kind == "gap"
            frames.append(dict(t=t, kind=kind, state="incomplete" if state.gap else "history",
                               waiting_after_reconnect=False, phase="unknown", receipt="none", network=None, silence=None,
                               queued=False, goal=False, turns=turns, inputs=inputs))
            continue
        state.step(t, kind)
        timed = data["clock"] == "seconds" and state.progress is not None
        silence = t - state.progress if timed else None
        frames.append(dict(t=t, kind=kind, state=state.verdict(silence), phase=state.phase,
                           waiting_after_reconnect=state.waiting_after_reconnect,
                           silence=silence, network=state.network, receipt=state.receipt,
                           queued=state.queued, goal=state.goal))
    return frames
