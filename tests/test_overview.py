"""Synthetic multi-session scenarios. No Codex installation is used."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import uuid
from unittest.mock import patch

from turnsignal.desktop import Sample
from turnsignal.monitor import Monitor
from turnsignal.offline import document
from turnsignal.trace import replay


class OverviewTests(unittest.TestCase):
    def setUp(self):
        self.path = Path(tempfile.gettempdir()) / ("turn-signal-test-" + uuid.uuid4().hex)
        self.path.mkdir()
        self.addCleanup(self.path.rmdir)
        self.db = self.path / "thread_history_1.sqlite"
        self.addCleanup(self.db.unlink, missing_ok=True)
        with closing(sqlite3.connect(self.db)) as db:
            db.executescript("""
                CREATE TABLE thread_turns(thread_id, started_at, rollout_ordinal);
                CREATE TABLE thread_items(thread_id, created_at_ms, rollout_ordinal, item_type, payload);
                INSERT INTO thread_turns VALUES ('private-a', 300, 4), ('private-b', 350, 7);
                INSERT INTO thread_items VALUES
                  ('private-a',300501,6,'userMessage','hidden-text'),
                  ('private-a',99999,1,'userMessage','old'),
                  ('private-b',350500,8,'userMessage','hidden-more'),
                  ('private-b',400800,9,'userMessage','hidden-last'),
                  ('private-b',353500,10,'agentMessage','ignored'),
                  ('private-c',330000,2,'userMessage','other');
            """)
        self.samples = [
            Sample("private-a", 310, 400, turn="private-turn", events=[(300, "turn"), (301, "input")]),
            Sample("private-b", 350, 400, events=[(350, "turn")]),
        ]
        self.pins = set()

        def read(home, *, pinned, names):
            self.pins = set(pinned)
            for sample in self.samples:
                sample.title = "hidden-title" if names else ""
            return self.samples

        self.monitor = Monitor(self.path, reader=read)

    def test_find_uses_one_readonly_history_snapshot(self):
        before = self.db.read_bytes()
        with patch("turnsignal.desktop.sqlite3.connect", wraps=sqlite3.connect) as opened:
            result = self.monitor.handle({"op": "find"})
        opened.assert_called_once()
        self.assertIn("mode=ro", opened.call_args.args[0])
        self.assertEqual(before, self.db.read_bytes())
        self.assertNotIn("private", json.dumps(result))
        self.assertNotIn("hidden", json.dumps(result))
        window = result["window"]
        self.assertEqual(window["captured"], 400)
        self.assertEqual(list(window["entries"]), ["01", "02"])
        a, b = window["entries"].values()
        self.assertEqual(a["trace"]["events"], [[0, "window"], [200, "turn"], [200, "input"]])
        self.assertEqual(b["trace"]["events"], [[0, "window"], [250, "turn"], [250, "input"], [300, "input"]])
        self.assertEqual(b["frames"], replay(b["trace"]))
        self.assertEqual(result["rows"][0]["events"], [[0, "turn"], [1, "input"]])
        normal = self.monitor.handle({"op": "load"})
        self.assertNotIn("window", normal)
        self.assertNotIn("captured", b["trace"])
        self.assertNotIn("private", document(b["trace"]))

    def test_limits_and_incomplete_history_are_scoped_to_each_thread(self):
        with closing(sqlite3.connect(self.db)) as db:
            with db:
                db.executemany("INSERT INTO thread_items VALUES ('private-a',?,?, 'userMessage',NULL)",
                               [(200000+i*1000, i+12) for i in range(70)])
        a, b = self.monitor.handle({"op": "find"})["window"]["entries"].values()
        self.assertEqual(a["frames"][-1]["inputs"], 64)
        self.assertEqual(a["frames"][-1]["state"], "incomplete")
        self.assertEqual(b["frames"][-1]["state"], "history")
        with closing(sqlite3.connect(self.db)) as db:
            db.execute("DROP TABLE thread_items")
        for item in self.monitor.handle({"op": "find"})["window"]["entries"].values():
            last = item["frames"][-1]
            self.assertEqual(last["state"], "incomplete")
            self.assertEqual((last["turns"], last["inputs"]), (1, 0))

    def test_missing_turn_table_keeps_independent_input_evidence(self):
        with closing(sqlite3.connect(self.db)) as db:
            db.execute("DROP TABLE thread_turns")
        items = self.monitor.handle({"op": "find"})["window"]["entries"]
        self.assertEqual(items["02"]["frames"][-1]["inputs"], 2)
        self.assertEqual(items["02"]["frames"][-1]["state"], "incomplete")
        self.assertNotIn("hidden", json.dumps(items))

    def test_follow_is_independent_of_checkpoint_and_does_not_leak(self):
        self.monitor.handle({"op": "load"})
        entry = self.monitor.handle({"op": "follow", "selected": "02"})["rows"][1]
        self.assertTrue(entry["followed"])
        self.assertFalse(entry["marked"])
        self.assertNotIn("private", json.dumps(entry))
        self.monitor.handle({"op": "mark", "selected": "01"})
        self.monitor.handle({"op": "find"})
        self.assertEqual(self.pins, {"private-b", "private-a"})
        self.monitor.handle({"op": "clear", "selected": "01"})
        self.monitor.handle({"op": "load"})
        self.assertEqual(self.pins, {"private-b"})
        self.monitor.handle({"op": "unfollow", "selected": "02"})
        self.monitor.handle({"op": "load"})
        self.assertFalse(self.pins)
        for key in ("private-a", "99", None):
            with self.assertRaises(ValueError):
                self.monitor.handle({"op": "follow", "selected": key})
        self.monitor.handle({"op": "follow", "selected": "02"})
        self.samples.pop()
        self.monitor.handle({"op": "load"})
        self.monitor.handle({"op": "load"})
        self.assertFalse(self.pins)

    def test_examples_align_their_ends_and_never_query_the_desktop(self):
        demo = Monitor(None, demo=True, reader=lambda *_a, **_kw: self.fail("desktop read"))
        window = demo.handle({"op": "find", "mode": "examples"})["window"]
        self.assertIsNone(window["captured"])
        self.assertEqual(window["entries"]["retry"]["trace"]["events"],
                         [[0, "window"], [266, "turn"], [267, "input"]])
        for item in window["entries"].values():
            self.assertEqual(item["frames"], replay(item["trace"]))
        self.assertIn('"window":{"captured":null', document())
        self.assertNotIn('"entries":', document(window["entries"]["retry"]["trace"]))
        with self.assertRaises(ValueError):
            demo.handle({"op": "find", "mode": "live"})
        with self.assertRaises(ValueError):
            demo.handle({"op": "follow", "mode": "examples", "selected": "retry"})
