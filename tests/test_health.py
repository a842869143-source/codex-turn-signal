"""Synthetic, read-only compatibility checks for CLI and Live."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
import uuid

from turnsignal.desktop import Sample
from turnsignal.monitor import Monitor


class HealthTests(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.gettempdir()) / ("turn-signal-test-" + uuid.uuid4().hex)
        self.home.mkdir()
        self.addCleanup(self.home.rmdir)
        self.monitor = Monitor(self.home)

    def file(self, name):
        path = self.home / name
        self.addCleanup(path.unlink, missing_ok=True)
        return path

    def sql(self, name, script):
        with closing(sqlite3.connect(self.file(name + ".sqlite"))) as db:
            db.executescript(script)

    def desktop(self):
        self.sql("state_5", "CREATE TABLE threads(id, source, archived, updated_at, title)")
        self.sql("thread_history_1", """
            CREATE TABLE thread_turns(thread_id, turn_id, rollout_ordinal, status,
                                      started_at, completed_at, error_json);
            CREATE TABLE thread_items(thread_id, turn_id, rollout_ordinal, item_type,
                                      created_at_ms, completed_at_ms, item_json);
        """)
        self.sql("goals_1", "CREATE TABLE thread_goals(thread_id, status)")
        self.sql("queue_1", "CREATE TABLE queued_items(thread_id, payload_json)")

    def check(self):
        return self.monitor.handle({"op": "health"})

    def cli(self, *options):
        return subprocess.run([sys.executable, "-B", "-m", "turnsignal", "check",
                               "--home", str(self.home), *options],
                              capture_output=True, timeout=8)

    def test_empty_catalog_is_distinct_from_missing_catalog(self):
        absent = self.check()
        self.assertEqual(absent, {
            "status": "unavailable", "sessions": None,
            "sources": dict.fromkeys(("catalog", "history", "queue", "goals"), "missing"),
        })
        self.assertFalse(list(self.home.iterdir()))
        self.desktop()
        self.assertEqual(self.check(), {
            "status": "ready", "sessions": 0,
            "sources": dict.fromkeys(absent["sources"], "ok"),
        })
        self.sql("state_5", """
            INSERT INTO threads VALUES ('private-thread', 'cli', 1, 1, 'private-title');
            INSERT INTO threads VALUES ('private-helper', 'subagent', 0, 2, 'private-title');
        """)
        self.assertEqual(self.check()["sessions"], 0)
        self.sql("state_5", """
            WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 30)
            INSERT INTO threads SELECT 'new-' || i, 'cli', 0, 300+i, 'private-title' FROM n;
        """)
        self.assertEqual(self.check()["sessions"], 24)

    def test_details_obey_cli_contract_even_without_samples(self):
        result = self.cli("--details")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stderr, b"")
        self.assertEqual(json.loads(result.stdout), self.check())
        self.desktop()
        result = self.cli("--details")
        self.assertEqual(result.returncode, 0)
        self.assertEqual(json.loads(result.stdout), self.check())
        self.sql("goals_1", "DROP TABLE thread_goals")
        default = self.cli()
        self.assertEqual(default.returncode, 0)
        self.assertEqual(json.loads(default.stdout), {"sessions": 0, "states": {}, "missing": {}})
        result = self.cli("--details")
        self.assertEqual(result.returncode, 1)
        report = json.loads(result.stdout)
        self.assertEqual(report, self.check())
        self.assertEqual(report["sources"]["goals"], "incompatible")

    def test_distinguishes_busy_unreadable_and_incompatible_sources(self):
        self.desktop()
        self.sql("state_5", "DROP TABLE threads; CREATE TABLE threads(private_field)")
        (self.home / "thread_history_1.sqlite").write_bytes(b"private-corrupt-data")
        with closing(sqlite3.connect(self.home / "queue_1.sqlite")) as db:
            db.execute("BEGIN EXCLUSIVE")
            report = self.check()
            self.assertEqual(report["status"], "unavailable")
            self.assertIsNone(report["sessions"])
            self.assertEqual(report["sources"], {"catalog": "incompatible", "queue": "busy",
                                                 "history": "unreadable", "goals": "ok"})
            self.assertNotIn("private", json.dumps(report))
        self.assertEqual(self.check()["sources"]["queue"], "ok")

    def test_queue_sources_are_alternatives_and_old_json_is_not_read(self):
        legacy = self.file(".codex-global-state.json")
        legacy.write_bytes(b"private-old-data")
        self.assertEqual(self.check()["sources"]["queue"], "legacy")
        self.desktop()
        self.assertEqual(self.check()["sources"]["queue"], "partial")
        self.sql(".codex-global-state", """
            CREATE TABLE settings(scope, key, value);
            INSERT INTO settings VALUES ('global','queued-follow-ups',
                                         '{"private-id":[{"message":"private-message"}]}');
        """)
        self.assertEqual(self.check()["sources"]["queue"], "ok")
        (self.home / "queue_1.sqlite").unlink()
        self.assertEqual(self.check()["sources"]["queue"], "ok")
        self.sql(".codex-global-state", "UPDATE settings SET value='private-invalid-json'")
        self.assertEqual(self.check()["sources"]["queue"], "incompatible")
        self.sql("queue_1", "CREATE TABLE queued_items(thread_id)")
        self.assertEqual(self.check()["sources"]["queue"], "partial")

    def test_history_probes_both_tables_and_uncertain_turn_data(self):
        self.desktop()
        self.sql("state_5", """
            INSERT INTO threads VALUES ('private-id','cli',0,1,'private-title');
        """)
        self.sql("thread_history_1", f"""
            INSERT INTO thread_turns VALUES
                ('private-id','private-turn',1,'futureStatus',{int(time.time())-10},NULL,NULL);
        """)
        self.assertEqual(self.check()["sources"]["history"], "partial")
        self.sql("thread_history_1", "DELETE FROM thread_turns; DROP TABLE thread_items")
        self.assertEqual(self.check()["sources"]["history"], "partial")
        self.sql("thread_history_1", "DROP TABLE thread_turns")
        self.assertEqual(self.check()["sources"]["history"], "incompatible")

    def test_bad_item_time_or_ordinal_marks_the_session_incomplete(self):
        self.desktop()
        self.sql("state_5", "INSERT INTO threads VALUES ('private-id','cli',0,1,'private-title')")
        now = int(time.time())
        self.sql("thread_history_1", f"""
            INSERT INTO thread_turns VALUES
                ('private-id','private-turn',1,'inProgress',{now-10},NULL,NULL);
            INSERT INTO thread_items VALUES
                ('private-id','private-turn',2,'userMessage',{(now-5)*1000},NULL,NULL);
        """)
        for assignment in ("created_at_ms=created_at_ms+0.5",
                           "created_at_ms=CAST(created_at_ms AS INTEGER),rollout_ordinal='bad'"):
            with self.subTest(assignment=assignment):
                self.sql("thread_history_1", "UPDATE thread_items SET " + assignment)
                self.assertEqual(self.check()["sources"]["history"], "partial")
                row, = self.monitor.handle({"op": "load"})["rows"]
                self.assertEqual(row["missing"], ["history"])
                self.assertEqual(row["final"]["state"], "incomplete")

    def test_health_never_exposes_private_values_or_changes_viewer_state(self):
        self.desktop()
        self.sql("state_5", "INSERT INTO threads VALUES ('private-id','cli',0,1,'private-title')")
        self.sql("queue_1", "INSERT INTO queued_items VALUES ('private-id','private-body')")
        self.monitor.handle({"op": "load"})
        self.monitor.handle({"op": "mark", "selected": "01"})
        self.monitor.handle({"op": "follow", "selected": "01"})
        watch = self.monitor.watches["private-id"]
        events = list(watch.events)
        self.sql("state_5", "UPDATE threads SET archived=1")
        before = {p.name: p.read_bytes() for p in self.home.iterdir()}
        with patch("turnsignal.desktop.sqlite3.connect", wraps=sqlite3.connect) as connect:
            report = self.monitor.handle({"mode": "live", "op": "health", "names": True})
            self.assertGreaterEqual(connect.call_count, 4)
            for call in connect.call_args_list:
                self.assertIn("mode=ro", call.args[0])
                self.assertTrue(call.kwargs["uri"])
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.home.iterdir()})
        self.assertEqual(report["sessions"], 0)
        self.assertEqual(set(report), {"status", "sessions", "sources"})
        self.assertNotIn("private", json.dumps(report))
        self.assertNotIn(self.home.name, json.dumps(report))
        self.assertEqual(self.monitor.followed, {"private-id"})
        self.assertEqual(self.monitor.keys, {"private-id": "01"})
        self.assertIs(self.monitor.watches["private-id"], watch)
        self.assertEqual(watch.events, events)

    def test_health_is_unavailable_in_examples_and_replay(self):
        with patch("turnsignal.desktop.sqlite3.connect", side_effect=AssertionError("desktop access")):
            for mode in ("examples", "replay"):
                with self.assertRaises(ValueError):
                    self.monitor.handle({"op": "health", "mode": mode})
            with self.assertRaises(ValueError):
                Monitor(self.home, demo=True).handle({"op": "health", "mode": "live"})


class TitleTests(unittest.TestCase):
    def test_opt_in_labels_do_not_advance_or_reassign_sessions(self):
        def read(home, *, names, pinned):
            if names:
                self.assertEqual(pinned, {"private-a", "private-b"})
                return [Sample("private-new", 3, 3, title="new"),
                        Sample("private-b", 3, 3, title="Known title")]
            return [Sample("private-a", 1, 1), Sample("private-b", 1, 1)]

        viewer = Monitor(None, reader=read)
        viewer.handle({"op": "load"})
        viewer.handle({"op": "mark", "selected": "01"})
        viewer.handle({"op": "follow", "selected": "02"})
        watch = viewer.watches["private-a"]
        events = list(watch.events)
        request = {"op": "titles", "mode": "live", "names": True}
        self.assertEqual(viewer.handle(request), {"titles": {"02": "Known title"}})
        viewer.reader = lambda *a, **kw: self.fail("unexpected read")
        for bad in ({"op": "titles", "names": True}, {"op": "titles", "mode": "live"},
                    {**request, "names": 1}, {**request, "mode": "examples"}):
            with self.assertRaises(ValueError):
                viewer.handle(bad)
        with self.assertRaises(ValueError):
            Monitor(None, demo=True, reader=viewer.reader).handle(request)

        def unavailable(*args, **kwargs):
            raise OSError("private path")

        viewer.reader = unavailable
        with self.assertRaises(ValueError):
            viewer.handle(request)
        self.assertIs(viewer.watches["private-a"], watch)
        self.assertEqual(watch.events, events)
        self.assertEqual(viewer.keys, {"private-a": "01", "private-b": "02"})
        self.assertEqual(viewer.followed, {"private-b"})
