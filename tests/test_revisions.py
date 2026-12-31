"""Private inputs stay in the reader even when new activity ends in the same state."""
import json
from pathlib import Path
import unittest

from turnsignal.desktop import Sample
from turnsignal.monitor import Monitor


class RevisionTests(unittest.TestCase):
    def test_revisions_detect_repeated_terminal_state_and_new_input(self):
        row = Sample("private-thread", 30, 50, turn="private-turn", ordinal=7812311,
                     input_seq=178442811, events=[(41, "turn"), (42, "input"), (45, "end")])
        monitor = Monitor(Path("."), reader=lambda *a, **kw: [row])

        def ticks():
            result = monitor.handle({"op": "load"})
            line = result["rows"][0]
            for secret in ("private", str(row.ordinal), str(row.input_seq)):
                self.assertNotIn(secret, json.dumps(result))
            self.assertNotIn("turnRev", json.dumps(result["detail"]))
            self.assertNotIn("inputRev", json.dumps(result["detail"]))
            return line["turnRev"], line["inputRev"]

        self.assertEqual(ticks(), (0, 0))
        row.last_item += 1
        row.now += 5
        row.updated += 5
        self.assertEqual(ticks(), (0, 0))
        row.input_seq += 1
        self.assertEqual(ticks(), (0, 1))
        row.turn, row.ordinal = "private-new", row.ordinal + 1
        row.input_seq += 1
        self.assertEqual(ticks(), (1, 1))
        row.missing = ["history"]
        row.turn = ""
        self.assertEqual(ticks(), (1, 1))
        row.missing.clear()
        row.turn = "private-new"
        self.assertEqual(ticks(), (1, 1))
        row.turn = ""
        self.assertEqual(ticks(), (1, 1))
        row.turn = "private-new"
        row.ordinal += 1
        self.assertEqual(ticks(), (1, 1))
        row.turn = "private-older"
        row.ordinal -= 1
        self.assertEqual(ticks(), (1, 1))
        row.turn = "private-another"
        row.ordinal += 2
        self.assertEqual(ticks(), (2, 1))

    def test_paging_cannot_reach_non_live_reader(self):
        for op, mode in [("find", "examples"), ("load", "live"), ("mark", "live")]:
            monitor = Monitor(Path("."), reader=lambda *a, **kw: self.fail("live read"))
            with self.assertRaises(ValueError):
                monitor.handle({"op": op, "mode": mode, "page": 2})
