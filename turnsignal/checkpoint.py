"""Observe change after a deliberate checkpoint, without sending any message."""

from dataclasses import replace

from .trace import MAX_EVENTS, MAX_SECONDS, TERMINAL, WORK, trace


def _terminal(row):
    return next((kind for _, kind in reversed(row.events) if kind in TERMINAL), None)


class Checkpoint:
    """Before mark: event times. After mark: when changes were observed locally."""

    def __init__(self, row):
        if row.missing:
            raise ValueError("Checkpoint needs a complete snapshot")
        self.previous = replace(row, title="")
        self.events = [*row.events, (row.now, "mark")]

    def invalidate(self):
        if self.events[-1][1] != "gap":
            self.events.append((self.previous.now, "gap"))

    def observe(self, row):
        prev = self.previous
        changed_turn = row.turn != prev.turn
        if (row.missing or row.thread != prev.thread or row.now < prev.now
                or row.now - self.events[0][0] > MAX_SECONDS
                or (changed_turn and row.ordinal <= prev.ordinal)
                or (not changed_turn and (row.input_seq < prev.input_seq
                                          or row.last_item < prev.last_item))):
            self.invalidate()
        if self.events[-1][1] == "gap":
            return trace(self.events, now=prev.now, source="desktop")

        changes = []
        if bool(prev.queue) != bool(row.queue):
            changes.append("queued" if row.queue else "cleared")
        if row.conflict != prev.conflict:
            changes.append("conflict" if row.conflict else "conflict_end")
        if prev.goal != row.goal:
            changes.append("goal" if row.goal else "goal_end")
        if changed_turn:
            changes.append("turn")
        if row.input_seq > prev.input_seq:
            changes.append("input")
        final = _terminal(row)
        if final and (final != _terminal(prev) or changed_turn or "input" in changes):
            changes.append(final)
        elif not final and not changed_turn and "input" not in changes:
            work = [event for event in row.events if event[1] in WORK]
            old = [event for event in prev.events if event[1] in WORK]
            if row.last_item > prev.last_item or work != old:
                changes.append("activity")
        if len(self.events) + len(changes) >= MAX_EVENTS:
            self.invalidate()
        else:
            self.events.extend((row.now, event) for event in changes)
            self.previous = replace(row, title="")
        return trace(self.events, now=row.now, source="desktop")
