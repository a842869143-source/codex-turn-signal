import unittest

from turnsignal.checkpoint import Checkpoint
from turnsignal.desktop import Sample
from turnsignal.trace import replay


def sample(now, *, turn="A", ordinal=4, seq=5, queued=0, state="end", missing=None):
    events = [(1, "turn"), (2, "input")]
    if state != "running":
        events.append((3, state))
    if queued:
        events.append((now, "queued"))
    return Sample("thread", 1, now, turn=turn, ordinal=ordinal, input_seq=seq,
                  last_item=seq, queue=queued, goal=False, events=events, missing=missing or [])


class CheckpointTests(unittest.TestCase):
    def test_detects_changes_and_does_not_recount_old_turn(self):
        watch = Checkpoint(sample(10))
        path = [sample(16), sample(20, queued=1), sample(26),
                sample(29, turn="B", ordinal=9, seq=10, state="running"),
                sample(41, turn="B", ordinal=9, seq=10)]
        observations = [replay(watch.observe(s))[-1] for s in path]
        self.assertEqual([r["receipt"] for r in observations],
                         ["watching", "pending", "unconfirmed", "new_turn", "new_turn"])
        self.assertEqual(observations[-1]["state"], "end")
        self.assertEqual(sum(f["kind"] == "turn" for f in replay(watch.observe(path[-1]))), 2)

    def test_input_within_same_turn_and_ambiguous_changes(self):
        watch = Checkpoint(sample(10, state="running"))
        data = watch.observe(sample(15, state="running", seq=7))
        self.assertEqual(replay(data)[-1]["receipt"], "new_input")
        # Losing our observations is sticky, even if the old turn reappears.
        watch.observe(sample(20, missing=["queue"]))
        data = watch.observe(sample(25, seq=7))
        self.assertEqual(replay(data)[-1]["state"], "incomplete")
        for change in (sample(19, turn="B", ordinal=2), sample(1), sample(15, seq=1)):
            watch = Checkpoint(sample(10))
            data = watch.observe(change)
            self.assertEqual(replay(data)[-1]["state"], "incomplete")
        with self.assertRaises(ValueError):
            Checkpoint(sample(15, missing=["queue"]))

    def test_resolved_conflict_is_history_even_when_the_queue_stays_populated(self):
        for remaining in [1, 0]:
            before = sample(11, queued=1)
            before.conflict = True
            before.events.append((11, "conflict"))
            watch = Checkpoint(before)
            frames = replay(watch.observe(sample(15, queued=remaining)))
            self.assertEqual(frames[4]["state"], "conflict")
            self.assertEqual(frames[-1]["state"], "queued" if remaining else "end")
            self.assertIn("conflict_end", [frame["kind"] for frame in frames])
            new = replay(watch.observe(sample(20, turn="B", ordinal=12, seq=14)))
            self.assertEqual(new[-1]["state"], "end")
            self.assertEqual(new[-1]["receipt"], "new_turn")
