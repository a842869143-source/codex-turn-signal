"""Frozen, non-overlapping lookups using only synthetic desktop records."""

from contextlib import closing
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
import uuid

from turnsignal.desktop import Sample
from turnsignal.history import history_page
from turnsignal.monitor import Monitor
from turnsignal.trace import replay


class HistoryTests(unittest.TestCase):
    anchor = 1_700_000_000

    def setUp(self):
        self.home = Path(tempfile.gettempdir()) / ("turn-signal-test-" + uuid.uuid4().hex)
        self.home.mkdir()
        self.addCleanup(self.home.rmdir)
        self.db = self.home / "thread_history_1.sqlite"
        self.addCleanup(self.db.unlink, missing_ok=True)
        with closing(sqlite3.connect(self.db)) as db:
            db.executescript("""
                CREATE TABLE thread_turns(thread_id, started_at, rollout_ordinal);
                CREATE TABLE thread_items(thread_id, created_at_ms, rollout_ordinal,
                                          item_type, payload);
            """)

    def test_hour_includes_each_boundary_once_even_when_viewer_clock_advances(self):
        with closing(sqlite3.connect(self.db)) as db, db:
            for i in range(13):
                stamp = self.anchor - 3600 + 300 * i
                db.execute("INSERT INTO thread_turns VALUES ('a',?,?)", (stamp, i*2))
                db.execute("INSERT INTO thread_items VALUES ('a',?,?,'userMessage','secret')",
                           (stamp * 1000 + 999, i*2 + 1))
            db.execute("INSERT INTO thread_turns VALUES ('a',?,-1)", (self.anchor - 3601,))
        before = self.db.read_bytes()
        for page in range(12):
            with self.subTest(page=page):
                end, traces = history_page(self.home, ["a"], page=page, anchor=self.anchor,
                                           now=self.anchor + page * 5)
                self.assertEqual(end, self.anchor - 300 * page)
                events = [[0, "window"], [0, "turn"], [0, "input"]]
                if page == 0:
                    events.extend([[300, "turn"], [300, "input"]])
                self.assertEqual(traces["a"]["events"], events)
                self.assertEqual(traces["a"]["until"], 300)
                self.assertEqual(replay(traces["a"])[-1]["state"], "history")
        self.assertEqual(before, self.db.read_bytes())

    def test_cutoff_precedes_both_limits_and_keeps_same_second_order(self):
        start = self.anchor - 600
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("INSERT INTO thread_turns VALUES ('a',?,2)", (start + 299,))
            db.executemany("INSERT INTO thread_items VALUES ('a',?,?,'userMessage','hidden')",
                           [((start + 299)*1000 + 1, 1), ((start + 300)*1000 - 1, 3)])
            for i in range(70):
                stamp = start + 300 + i
                db.execute("INSERT INTO thread_turns VALUES ('a',?,?)", (stamp, 4+i*2))
                db.execute("INSERT INTO thread_items VALUES ('a',?,?,'userMessage','hidden')",
                           (stamp*1000, 5+i*2))
        _, traces = history_page(self.home, ["a"], page=1, anchor=self.anchor,
                                 now=self.anchor + 300)
        self.assertEqual(traces["a"]["events"],
                         [[0, "window"], [299, "input"], [299, "turn"], [299, "input"]])
        # The same limit applies to the chosen slice itself. Truncation is explicit.
        _, latest = history_page(self.home, ["a"], page=0, anchor=self.anchor, now=self.anchor)
        frame = replay(latest["a"])[-1]
        self.assertEqual((frame["state"], frame["turns"], frame["inputs"]), ("incomplete", 64, 64))

    def test_bad_page_or_expired_anchor_never_opens_history(self):
        cases = [(page, self.anchor) for page in (-1, 12, True, False, 1.0, "1", [], None)]
        cases += [(1, t) for t in (None, [], "", True, -1, self.anchor + 1,
                                    float(self.anchor), self.anchor - 301)]
        cases.append((0, self.anchor - 1))
        with patch("turnsignal.history.recent_many") as query:
            for page, anchor in cases:
                with self.subTest(page=page, anchor=anchor), self.assertRaises(ValueError):
                    history_page(self.home, ["a"], now=self.anchor, anchor=anchor, page=page)
            query.assert_not_called()

    def test_paging_does_not_swallow_a_future_timestamp_in_a_fresh_capture(self):
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("INSERT INTO thread_turns VALUES ('a',?,1)", (self.anchor + 1,))
        _, traces = history_page(self.home, ["a"], now=self.anchor, anchor=self.anchor)
        self.assertEqual(traces["a"]["events"], [[0, "window"], [300, "gap"]])

    def test_refresh_reanchors_and_an_expired_request_cannot_drop_a_watch(self):
        first = Sample("first", self.anchor, self.anchor)
        second = Sample("second", self.anchor, self.anchor)
        catalog = [first, second]
        monitor = Monitor(self.home, reader=lambda *_a, **_kw: catalog)
        initial = monitor.handle({"op": "find"})["window"]
        self.assertEqual((initial["page"], initial["anchor"], initial["captured"]),
                         (0, self.anchor, self.anchor))
        monitor.handle({"op": "mark", "selected": "01"})
        monitor.handle({"op": "follow", "selected": "01"})
        catalog.remove(first)
        first.now = second.now = self.anchor + 301
        with self.assertRaises(ValueError):
            monitor.handle({"op": "find", "page": 1, "anchor": initial["anchor"]})
        catalog.append(first)
        refreshed = monitor.handle({"op": "find"})
        self.assertEqual(refreshed["window"]["anchor"], self.anchor + 301)
        self.assertEqual(refreshed["rows"][1]["key"], "01")
        self.assertTrue(refreshed["rows"][1]["marked"])
        self.assertTrue(refreshed["rows"][1]["followed"])
        catalog.remove(first)
        older = monitor.handle({"op": "find", "page": 1,
                                "anchor": refreshed["window"]["anchor"]})
        self.assertEqual(list(older["window"]["entries"]), ["02"])

    def test_viewer_pages_only_catalog_threads_and_keeps_absolute_time_out_of_trace(self):
        when = self.anchor - 450
        with closing(sqlite3.connect(self.db)) as db, db:
            db.executemany("INSERT INTO thread_turns VALUES (?,?,1)",
                           [("secret-id", when), ("secret-other", when)])
            db.execute("DROP TABLE thread_items")
        monitor = Monitor(self.home, reader=lambda *_a, **_kw: [
            Sample("secret-id", when, self.anchor + 12)])
        with self.assertRaises(ValueError):
            monitor.handle({"op": "find", "page": 1})
        result = monitor.handle({"op": "find", "page": 1, "anchor": self.anchor})
        window = result["window"]
        self.assertEqual((window["page"], window["anchor"], window["captured"]),
                         (1, self.anchor, self.anchor - 300))
        self.assertEqual(list(window["entries"]), ["01"])
        self.assertNotIn("secret", json.dumps(result))
        item = window["entries"]["01"]
        self.assertEqual(item["trace"], {"format": "turn-signal/1", "clock": "seconds",
                                         "source": "history", "until": 300,
                                         "events": [[0, "window"], [150, "turn"], [300, "gap"]]})
        self.assertEqual(item["frames"][-1]["state"], "incomplete")
