import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import uuid

from turnsignal.desktop import scan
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
        from turnsignal.desktop import recent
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
