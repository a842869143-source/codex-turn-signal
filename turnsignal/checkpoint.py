"""Observe change after a deliberate checkpoint, without sending any message."""

from collections import Counter
from dataclasses import replace

from .trace import MAX_EVENTS, MAX_SECONDS, TERMINAL, WORK, trace


def _terminal(row):
    return next((kind for _, kind in reversed(row.events) if kind in TERMINAL), None)


class Checkpoint:
    """Before mark: event times. After mark: when changes were observed locally."""

    def __init__(self, row):
        if row.missing:
            raise ValueError("Checkpoint needs a complete snapshot")
        self.marked_at = row.now
        self.previous = replace(row, title="")
        self.events = [*row.events, (row.now, "mark")]

    def invalidate(self):
        if self.events[-1][1] != "gap":
            self.events.append((self.previous.now, "gap"))

    def _predates_mark(self, row, changed_turn, changed_input):
        if changed_turn and any(t < self.marked_at for t, k in row.events if k == "turn"):
            return True
        if not changed_input:
            return False
        # Prefer the timestamp of the actual input ordinal. Other samplers
        # may have only a timeline, in which case an unchanged list of old
        # inputs cannot date a newly observed sequence number.
        stamp = row.input_at
        if stamp is None:
            inputs = [t for t, k in row.events if k == "input"]
            previous = [t for t, k in self.previous.events if k == "input"]
            if changed_turn or inputs != previous:
                stamp = max(inputs, default=None)
        return stamp is not None and stamp < self.marked_at

    def observe(self, row):
        prev = self.previous
        changed_turn = row.turn != prev.turn
        changed_input = row.input_seq > prev.input_seq
        old_terminal, final = _terminal(prev), _terminal(row)
        # A revised projection of an already closed turn cannot tell us
        # whether a newly visible input was sent before or after the mark.
        revised = old_terminal is not None and (
            final != old_terminal or row.input_seq != prev.input_seq
        )
        if (row.missing or row.thread != prev.thread or row.now < prev.now
                or row.now - self.events[0][0] > MAX_SECONDS
                or self._predates_mark(row, changed_turn, changed_input)
                or (changed_turn and row.ordinal <= prev.ordinal)
                or (not changed_turn and (revised or row.ordinal != prev.ordinal
                                          or row.input_seq < prev.input_seq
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
        if changed_input:
            changes.append("input")
        if final and (final != old_terminal or changed_turn):
            changes.append(final)
        elif not final and not changed_turn and not changed_input:
            # A shifted tail or a backfilled old tool must not restart the
            # silence clock. Count duplicates recorded within one second.
            added = Counter(row.events) - Counter(prev.events)
            if any(t >= self.marked_at and kind in WORK for t, kind in added):
                changes.append("activity")
        if len(self.events) + len(changes) >= MAX_EVENTS:
            self.invalidate()
        else:
            self.events.extend((row.now, event) for event in changes)
            self.previous = replace(row, title="")
        return trace(self.events, now=row.now, source="desktop")
