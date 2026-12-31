from contextlib import closing
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
import uuid

from turnsignal.checkpoint import Checkpoint
from turnsignal.desktop import recent, recent_many, scan
from turnsignal.monitor import Monitor
from turnsignal.trace import replay


class DesktopTests(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.gettempdir()) / ("turn-signal-" + uuid.uuid4().hex)
        self.home.mkdir()
        self.addCleanup(self.home.rmdir)
        self.sql("state_5", """
            CREATE TABLE threads(id, source, archived, updated_at, name, title);
            INSERT INTO threads VALUES ('private-id','vscode',0,200,'Private title','secret');
            INSERT INTO threads VALUES ('archived','cli',1,300,'','skip');
            INSERT INTO threads VALUES ('helper','{"subagent":{}}',0,600,'','skip');
        """)
        self.sql("thread_history_1", """
            CREATE TABLE thread_turns(thread_id,turn_id,rollout_ordinal,status,
                                      started_at,completed_at,error_json);
            CREATE TABLE thread_items(thread_id,turn_id,rollout_ordinal,item_type,
                                      created_at_ms,completed_at_ms,item_json);
            INSERT INTO thread_turns VALUES ('private-id','new',10,'inProgress',100,NULL,NULL);
            INSERT INTO thread_turns VALUES ('private-id','old',1,'completed',60,80,NULL);
            INSERT INTO thread_items VALUES ('private-id','new',11,'userMessage',101000,101000,'secret');
            INSERT INTO thread_items VALUES ('private-id','new',12,'commandExecution',120000,150000,'secret');
        """)
        self.sql("queue_1", "CREATE TABLE queued_items(thread_id, payload_json);")
        self.sql("goals_1", "CREATE TABLE thread_goals(thread_id, status);")

    def sql(self, name, script):
        path = self.home / (name + ".sqlite")
        if not path.exists():
            self.addCleanup(path.unlink, missing_ok=True)
        db = sqlite3.connect(path)
        try:
            db.executescript(script)
        finally:
            db.close()

    def test_star_keeps_an_older_session_without_revealing_archived_or_helper_rows(self):
        viewer = Monitor(self.home)
        self.assertEqual(viewer.handle({"op": "load"})["selected"], "01")
        viewer.handle({"op": "follow", "selected": "01"})
        self.sql("state_5", """
            WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 26)
            INSERT INTO threads SELECT 'new-' || i, 'cli', 0, 300+i, '', 'hidden' FROM n;
        """)
        rows = viewer.handle({"op": "load"})["rows"]
        self.assertEqual(len(rows), 25)
        self.assertEqual([row["key"] for row in rows if row["followed"]], ["01"])
        self.assertNotIn("hidden", json.dumps(rows))
        self.sql("state_5", "UPDATE threads SET archived=1 WHERE id='private-id'")
        self.assertEqual(len(viewer.handle({"op": "load"})["rows"]), 24)
        self.assertFalse(viewer.followed)
        self.assertEqual(len(scan(self.home, pinned={"helper", "archived"})), 24)

    def test_latest_ordinal_not_rowid_and_no_private_fields(self):
        before = {p.name: p.read_bytes() for p in self.home.iterdir()}
        rows = scan(self.home, now=300)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].events, [(100, "turn"), (101, "input"),
                                         (120, "tool"), (150, "tool_end")])
        self.assertEqual(rows[0].title, "")
        data = rows[0].report()
        self.assertEqual(replay(data)[-1]["state"], "quiet")
        self.assertNotIn("private", json.dumps(data).lower())
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.home.iterdir()})

    def test_keeps_queue_and_goal_separate_from_terminal_turn(self):
        self.sql("thread_history_1", "UPDATE thread_turns SET status='completed', completed_at=160")
        self.sql("queue_1", "INSERT INTO queued_items VALUES ('private-id', 'secret')")
        self.sql("goals_1", "INSERT INTO thread_goals VALUES ('private-id', 'active')")
        row, = scan(self.home, now=300, names=True)
        self.assertEqual(row.title, "Private title")
        frame = replay(row.report())[-1]
        self.assertEqual((frame["state"], frame["phase"], frame["goal"]), ("queued", "end", True))
        self.assertNotIn("Private", json.dumps(row.report()))
        self.sql("queue_1", "DELETE FROM queued_items")
        row, = scan(self.home, now=301)
        self.assertEqual(replay(row.report())[-1]["state"], "goal")

    def test_dual_queue_is_not_double_counted_and_errors_are_not_completion(self):
        self.sql(".codex-global-state", """
            CREATE TABLE settings(scope, key, value);
            INSERT INTO settings VALUES
            ('global','queued-follow-ups','{"private-id":[{"message":"private"}]}');
        """)
        self.sql("queue_1", "INSERT INTO queued_items VALUES ('private-id','private')")
        self.sql("thread_history_1", """
            UPDATE thread_turns SET status='failed',completed_at=220,
            error_json='{"message":"private","codexErrorInfo":"usageLimitExceeded"}';
        """)
        row, = scan(self.home, now=300)
        self.assertEqual(row.queue, 1)
        self.assertEqual(replay(row.report())[-1]["phase"], "quota")
        self.assertNotIn("private", json.dumps(row.report()))
        self.sql(".codex-global-state", "UPDATE settings SET value='not json'")
        row, = scan(self.home, now=300)
        self.assertIn("queue", row.missing)
        self.assertEqual(replay(row.report())[-1]["state"], "incomplete")

    def test_no_silent_green_on_unavailable_or_unfamiliar_data(self):
        self.sql("thread_history_1", "UPDATE thread_turns SET status='futureStatus'")
        self.sql("goals_1", "DROP TABLE thread_goals")
        row, = scan(self.home, now=300)
        self.assertEqual(replay(row.report())[-1]["state"], "incomplete")
        self.assertIn("goals", row.missing)
        self.sql("thread_history_1", "DROP TABLE thread_turns")
        row, = scan(self.home, now=300)
        self.assertIn("history", row.missing)
        self.assertEqual(replay(row.report())[-1]["state"], "incomplete")
        self.assertFalse((self.home / ".codex-global-state.sqlite").exists())

    def test_impossible_end_times_cannot_create_a_completed_turn(self):
        for end in ("40", "130", "NULL", "160.5"):
            with self.subTest(end=end):
                self.sql("thread_history_1", f"""
                    UPDATE thread_turns SET status='completed',completed_at={end}
                    WHERE turn_id='new'
                """)
                row, = scan(self.home, now=300)
                self.assertEqual(row.missing, ["history"])
                self.assertEqual(replay(row.report())[-1]["state"], "incomplete")
                self.assertNotIn("end", [kind for _, kind in row.events])
        self.sql("thread_history_1", """
            UPDATE thread_turns SET status='inProgress', completed_at=NULL WHERE turn_id='new';
            UPDATE thread_items SET completed_at_ms=110000 WHERE item_type='commandExecution';
        """)
        row, = scan(self.home, now=300)
        self.assertEqual(replay(row.report())[-1]["state"], "incomplete")
        self.assertNotIn("tool_end", [kind for _, kind in row.events])

    def test_busy_history_is_waited_for_once_per_transaction(self):
        self.sql("state_5", """
            INSERT INTO threads VALUES ('another', 'cli', 0, 200, '', 'private');
            INSERT INTO threads VALUES ('third', 'cli', 0, 201, '', 'private');
        """)
        connection = sqlite3.connect
        failed = []

        class CountingConnection(sqlite3.Connection):
            def execute(self, statement, *args):
                try:
                    return super().execute(statement, *args)
                except sqlite3.OperationalError:
                    failed.append(statement)
                    raise

        def opened(*args, **options):
            return connection(*args, **{**options, "timeout": 0, "factory": CountingConnection})

        with closing(connection(self.home / "thread_history_1.sqlite")) as writer:
            writer.execute("BEGIN EXCLUSIVE")
            with patch("turnsignal.desktop.sqlite3.connect", side_effect=opened):
                rows = scan(self.home, now=300)
                self.assertEqual(len(rows), 3)
                self.assertTrue(all(row.missing == ["history"] for row in rows))
                self.assertEqual(len(failed), 1)
                failed.clear()
                history = recent_many(self.home, [row.thread for row in rows], now=300)
                self.assertEqual(len(history), 3)
                self.assertTrue(all(replay(t)[-1]["state"] == "incomplete"
                                    for t in history.values()))
                self.assertEqual(len(failed), 1)
        self.assertTrue(all(not row.missing for row in scan(self.home, now=301)))

    def test_bounded_window_with_older_input_records(self):
        self.sql("thread_history_1", "".join(
            f"INSERT INTO thread_items VALUES ('private-id','new',{i},'agentMessage',160000,160000,'');"
            for i in range(20, 90)))
        row, = scan(self.home, now=300)
        self.assertEqual(row.input_seq, 11)
        self.assertTrue(row.windowed)
        self.assertIn([0, "tail"], row.report()["events"])
        self.assertLessEqual(len(row.events), 50)
        self.assertEqual(replay(row.report())[-1]["state"], "quiet")

    def test_new_input_ordinal_uses_its_recorded_time_even_behind_the_tail(self):
        before, = scan(self.home, now=300)
        self.sql("thread_history_1", """
            INSERT INTO thread_items VALUES ('private-id','new',13,'userMessage',295900,NULL,'secret');
        """)
        for tail in (False, True):
            if tail:
                self.sql("thread_history_1", """
                    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<49)
                    INSERT INTO thread_items SELECT 'private-id','new',13+i,'agentMessage',
                                                    309000,NULL,'secret' FROM n;
                """)
            for stamp in (299999, 300000, 301000):
                with self.subTest(tail=tail, stamp=stamp):
                    self.sql("thread_history_1", f"""
                        UPDATE thread_items SET created_at_ms={stamp} WHERE rollout_ordinal=13
                    """)
                    after, = scan(self.home, now=310)
                    self.assertEqual(after.windowed, tail)
                    data = Checkpoint(before).observe(after)
                    final = replay(data)[-1]
                    if stamp < 300000:
                        self.assertEqual((final["state"], final["receipt"]), ("incomplete", "watching"))
                    else:
                        self.assertEqual(final["receipt"], "new_input")
                    self.assertNotIn("secret", json.dumps(data))
                    self.assertNotIn(str(stamp), json.dumps(data))

    def test_conflicting_queue_evidence_from_paused_send(self):
        # Public incident openai/codex#67009. All data below is synthetic.
        self.sql(".codex-global-state", """
            CREATE TABLE settings(scope, key, value);
            INSERT INTO settings VALUES ('global','queued-follow-ups',
              '{"private-id":[{"submission":{"status":"sending"},"pausedReason":"private reason"},
                              {"submission":{"status":"pending"}}]}');
        """)
        row, = scan(self.home, now=300)
        self.assertEqual(row.queue, 2)
        self.assertEqual(replay(row.report())[-1]["state"], "conflict")
        self.assertNotIn("reason", json.dumps(row.report()))

    def test_five_minute_review_counts_only_input_and_turn_starts_in_one_session(self):
        self.sql("thread_history_1", """
            INSERT INTO thread_items VALUES ('other','x',120,'userMessage',351000,NULL,'hidden');
            INSERT INTO thread_items VALUES ('private-id','new',13,'userMessage',352400,NULL,'hidden');
            INSERT INTO thread_turns VALUES ('private-id','later',14,'completed',365,368,NULL);
            INSERT INTO thread_items VALUES ('private-id','later',15,'userMessage',365500,NULL,'hidden');
        """)
        data = recent(self.home, "private-id", now=400)
        self.assertEqual(data["events"], [[0, "window"], [0, "turn"], [1, "input"], [252, "input"],
                                          [265, "turn"], [265, "input"]])
        self.assertEqual(data["until"], 300)
        self.assertNotIn("hidden", json.dumps(data))
        frames = replay(data)
        self.assertEqual((frames[-1]["turns"], frames[-1]["inputs"]), (2, 3))
        self.assertEqual((frames[3]["turns"], frames[3]["inputs"]), (1, 2))
        self.assertEqual(frames[-1]["state"], "history")
        self.assertIsNone(frames[-1]["silence"])
        blank = replay(recent(self.home, "private-id", now=1000))[-1]
        self.assertEqual((blank["turns"], blank["inputs"], blank["state"]), (0, 0, "history"))
        self.sql("thread_history_1", "DROP TABLE thread_items")
        self.assertEqual(replay(recent(self.home, "private-id", now=400))[-1]["state"], "incomplete")

    def test_five_minute_review_merges_same_second_by_rollout_order(self):
        self.sql("thread_history_1", """
            INSERT INTO thread_items VALUES ('private-id','old',9,'userMessage',100001,NULL,'private');
            INSERT INTO thread_items VALUES ('private-id','new',12,'userMessage',100500,NULL,'private');
        """)
        data = recent(self.home, "private-id", now=400)
        self.assertEqual(data["events"], [[0, "window"], [0, "input"], [0, "turn"],
                                          [0, "input"], [1, "input"]])
        self.assertNotIn("private", json.dumps(data))
        for ordinal in ("10", "NULL", "'bad'"):
            with self.subTest(ordinal=ordinal):
                self.sql("thread_history_1", f"""
                    UPDATE thread_items SET rollout_ordinal={ordinal} WHERE created_at_ms=100001
                """)
                item = recent(self.home, "private-id", now=400)
                frame = replay(item)[-1]
                self.assertEqual((frame["state"], frame["turns"], frame["inputs"]),
                                 ("incomplete", 1, 3))

    def test_bad_window_times_do_not_turn_unknowns_into_zero_activity(self):
        for stamp in ("401", "NULL", "'invalid'", "200.5"):
            with self.subTest(stamp=stamp):
                self.sql("thread_history_1", f"""
                    UPDATE thread_turns SET started_at={stamp} WHERE turn_id='old'
                """)
                key = "private-id"
                current = replay(recent(self.home, key, now=400))[-1]
                self.assertEqual((current["turns"], current["inputs"]), (1, 1))
                self.assertEqual(current["state"], "incomplete")
                older = recent_many(self.home, [key], now=400, historical=True)[key]
                self.assertEqual(replay(older)[-1]["state"],
                                 "history" if stamp == "401" else "incomplete")
