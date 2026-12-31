import unittest

from turnsignal.checkpoint import Checkpoint
from turnsignal.desktop import Sample
from turnsignal.trace import replay


def sample(now, *, turn="A", ordinal=4, seq=5, queued=0, state="end", missing=None, start=1):
    events = [(start, "turn"), (start + 1, "input")]
    if state != "running":
        events.append((start + 2, state))
    if queued:
        events.append((now, "queued"))
    return Sample("thread", 1, now, turn=turn, ordinal=ordinal, input_seq=seq,
                  last_item=seq, queue=queued, goal=False, events=events, missing=missing or [])


class CheckpointTests(unittest.TestCase):
    def test_detects_changes_and_does_not_recount_old_turn(self):
        watch = Checkpoint(sample(10))
        path = [sample(16), sample(20, queued=1), sample(26),
                sample(29, turn="B", ordinal=9, seq=10, state="running", start=28),
                sample(41, turn="B", ordinal=9, seq=10, start=28)]
        observations = [replay(watch.observe(s))[-1] for s in path]
        self.assertEqual([r["receipt"] for r in observations],
                         ["watching", "pending", "unconfirmed", "new_turn", "new_turn"])
        self.assertEqual(observations[-1]["state"], "end")
        self.assertEqual(sum(f["kind"] == "turn" for f in replay(watch.observe(path[-1]))), 2)

    def test_input_within_same_turn_and_ambiguous_changes(self):
        watch = Checkpoint(sample(10, state="running"))
        more = sample(15, state="running", seq=7)
        more.events.append((13, "input"))
        data = watch.observe(more)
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

    def test_terminal_regressions_do_not_masquerade_as_a_valid_watch(self):
        for changed in [sample(20, state="running"), sample(20, state="interrupted"),
                        sample(20, ordinal=8), sample(20, seq=10)]:
            with self.subTest(changed=changed):
                watch = Checkpoint(sample(10))
                final = replay(watch.observe(changed))[-1]
                self.assertEqual(final["state"], "incomplete")
                self.assertEqual(final["receipt"], "watching")
                self.assertEqual(replay(watch.observe(sample(30)))[-1]["state"], "incomplete")
        # A distinct, later turn remains an ordinary next action.
        data = Checkpoint(sample(10)).observe(sample(20, turn="next", ordinal=8,
                                                     seq=9, state="running", start=18))
        self.assertEqual(replay(data)[-1]["receipt"], "new_turn")

    def test_delayed_projection_does_not_turn_past_activity_into_a_new_send(self):
        before = sample(200, state="running")
        earlier = sample(210, state="running", seq=7)
        earlier.events.append((150, "input"))
        for changed in (earlier, sample(210, turn="B", ordinal=8, seq=9, start=155)):
            watch = Checkpoint(before)
            data = watch.observe(changed)
            final = replay(data)[-1]
            self.assertEqual((final["receipt"], final["state"]), ("watching", "incomplete"))
            self.assertEqual([kind for _, kind in data["events"]][3:], ["gap"])
        old_tool = sample(210, state="running")
        old_tool.last_item += 1
        old_tool.events.append((150, "tool_end"))
        state = replay(Checkpoint(before).observe(old_tool))[-1]
        self.assertEqual((state["receipt"], state["state"]), ("watching", "quiet"))
        current = sample(210, state="running")
        current.last_item += 1
        current.events.append((210, "tool"))
        watch = Checkpoint(before)
        watch.observe(current)
        old_tool.last_item += 1
        old_tool.now = 360
        old_tool.events.append((210, "tool"))
        state = replay(watch.observe(old_tool))[-1]
        self.assertEqual((state["state"], state["silence"]), ("quiet", 150))
        for sent in (200, 201):
            with self.subTest(sent=sent):
                active = sample(210, state="running", seq=7)
                active.events.append((sent, "input"))
                watch = Checkpoint(before)
                watch.observe(sample(205, state="running"))
                self.assertEqual(replay(watch.observe(active))[-1]["receipt"], "new_input")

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
            new = replay(watch.observe(sample(20, turn="B", ordinal=12, seq=14, start=18)))
            self.assertEqual(new[-1]["state"], "end")
            self.assertEqual(new[-1]["receipt"], "new_turn")
