from pathlib import Path
import json
import unittest

from turnsignal.desktop import Sample
from turnsignal.monitor import Monitor


class MonitorTests(unittest.TestCase):
    def test_demo_and_import_never_call_live_reader(self):
        def unexpected(*a, **kw):
            self.fail("live scan")
        monitor = Monitor(Path("."), demo=True, reader=unexpected)
        view = monitor.handle({"op": "load"})
        self.assertEqual(view["mode"], "examples")
        self.assertGreaterEqual(len(view["rows"]), 4)
        detail = view["detail"]
        self.assertEqual(detail["frames"][-1]["receipt"], "new_turn")
        replayed = monitor.handle({"op": "replay", "trace": detail["trace"]})
        self.assertEqual(replayed["detail"]["frames"], detail["frames"])
        with self.assertRaises(ValueError):
            monitor.handle({"op": "load", "mode": "live"})

    def test_checkpoint_bound_to_session_never_discloses_ids(self):
        step = 0

        def scan(_home, **options):
            nonlocal step
            step += 1
            seq = 2 if step > 2 else 1
            return [Sample("secret-thread-id", 100, 100 + step, title="secret" if options["names"] else "",
                           turn="private", ordinal=1, input_seq=seq, last_item=seq,
                           events=[(90, "turn"), (95, "input")])]
        monitor = Monitor(Path("."), reader=scan)
        view = monitor.handle({"op": "load"})
        self.assertNotIn("secret", json.dumps(view))
        key = view["selected"]
        marked = monitor.handle({"op": "mark", "selected": key, "names": True})
        self.assertTrue(marked["rows"][0]["marked"])
        self.assertNotIn("private", json.dumps(marked))
        self.assertNotIn("secret", json.dumps(marked["detail"]))
        next_view = monitor.handle({"op": "load", "selected": key})
        self.assertEqual(next_view["rows"][0]["final"]["receipt"], "new_input")
        self.assertNotIn("secret", json.dumps(next_view))
        cleared = monitor.handle({"op": "clear", "selected": key})
        self.assertFalse(cleared["rows"][0]["marked"])
        with self.assertRaises(ValueError):
            monitor.handle({"op": "mark", "selected": "not-a-session"})

    def test_recent_view_needs_a_known_key_and_preserves_the_checkpoint(self):
        from unittest.mock import patch
        from turnsignal.trace import trace
        def scan(_home, **options):
            return [Sample("private", 400, 400)]
        monitor = Monitor(Path("."), reader=scan)
        monitor.handle({"op": "load"})
        monitor.handle({"op": "mark", "selected": "01"})
        with patch("turnsignal.monitor.recent", return_value=trace(
                [(100, "window"), (140, "input")], now=400, source="history")) as read:
            result = monitor.handle({"op": "recent", "selected": "01"})
            self.assertEqual(result["mode"], "replay")
            self.assertEqual(result["detail"]["frames"][-1]["inputs"], 1)
            self.assertNotIn("private", json.dumps(result))
            for bad in ({"op": "recent"}, {"op": "recent", "selected": "private"}):
                with self.assertRaises(ValueError):
                    monitor.handle(bad)
            read.assert_called_once_with(Path("."), "private", now=400)
            self.assertEqual(result["rows"][0]["captured"], 400)
            self.assertNotIn("captured", result["detail"]["trace"])
        self.assertTrue(monitor.handle({"op": "load"})["rows"][0]["marked"])
        with self.assertRaises(ValueError):
            Monitor(Path("."), demo=True).handle({"op": "recent", "selected": "01"})

    def test_failed_mark_and_archived_thread_do_not_mislead_other_sessions(self):
        a, b = Sample("a", 1, 1), Sample("b", 2, 2)
        snapshots = iter([[a, b], None, [a, b], [b], [b]])
        def scan(_home, **options):
            rows = next(snapshots)
            if rows is None:
                raise OSError
            return rows
        monitor = Monitor(Path("."), reader=scan)
        first = monitor.handle({"op": "load"})
        self.assertEqual(first["selected"], "01")
        with self.assertRaises(ValueError):
            monitor.handle({"op": "mark", "selected": "01"})
        self.assertFalse(monitor.watches)
        monitor.handle({"op": "mark", "selected": "01"})
        self.assertEqual(monitor.handle({"op": "load", "selected": "01"})["problem"], "moved")
        self.assertFalse(monitor.watches)
        self.assertNotIn("problem", monitor.handle({"op": "load", "selected": "02"}))
