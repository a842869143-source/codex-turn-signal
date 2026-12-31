"""Create and advance one disposable, synthetic desktop in the browser test."""

from pathlib import Path
import sqlite3
import sys
import time

root = Path(sys.argv[1])
action = sys.argv[2]
now = int(time.time())
marker = root / "synthetic-test-folder"

if action == "init":
    root.mkdir()
    marker.write_bytes(b"")
elif not marker.is_file():
    raise SystemExit("Use a test folder created by init")


def sql(base, query):
    db = sqlite3.connect(root / (base + ".sqlite"))
    try:
        db.executescript(query)
    finally:
        db.close()


if action == "init":
    sql("state_5", f"""
        CREATE TABLE threads (id, source, archived, updated_at, title);
        INSERT INTO threads VALUES ('private-test-thread','vscode',0,{now},
                                     '<b>private-test-title</b>'),
                                    ('unrelated','cli',0,{now - 90},'Another session');
    """)
    sql("thread_history_1", f"""
        CREATE TABLE thread_turns(thread_id,turn_id,rollout_ordinal,status,
                                  started_at,completed_at,error_json);
        CREATE TABLE thread_items(thread_id,turn_id,rollout_ordinal,item_type,
                                  created_at_ms,completed_at_ms,item_json);
        INSERT INTO thread_turns VALUES ('private-test-thread','prior',0,
                                        'completed',{now - 450},{now - 440},NULL);
        INSERT INTO thread_items VALUES ('private-test-thread','prior',1,'userMessage',
                                        {(now - 449)*1000},NULL,'private-test-text');
        INSERT INTO thread_turns VALUES ('private-test-thread','first',1,
                                        'completed',{now - 70},{now - 60},NULL);
        INSERT INTO thread_items VALUES ('private-test-thread','first',2,'userMessage',
                                        {(now - 68)*1000},NULL,'private-test-text');
    """)
    sql("queue_1", "CREATE TABLE queued_items(thread_id, payload_json);")
    sql("goals_1", "CREATE TABLE thread_goals(thread_id, status);")
elif action == "other":
    sql("thread_history_1", f"""
        INSERT INTO thread_turns VALUES ('unrelated','other-turn',1,'inProgress',{now-101},NULL,NULL);
        INSERT INTO thread_items VALUES ('unrelated','other-turn',2,'userMessage',
                                        {(now-100)*1000},NULL,'private-test-other');
    """)
elif action == "other-again":
    sql("thread_history_1", f"""
        INSERT INTO thread_items VALUES ('unrelated','other-turn',3,'userMessage',
                                        {(now-5)*1000},NULL,'private-test-other');
    """)
elif action == "queue":
    sql("queue_1", "INSERT INTO queued_items VALUES ('private-test-thread','private-test-text');")
elif action == "clear":
    sql("queue_1", "DELETE FROM queued_items;")
elif action == "turn":
    sql("thread_history_1", f"""
        INSERT INTO thread_turns VALUES ('private-test-thread','second',3,
                                        'inProgress',{now},NULL,NULL);
        INSERT INTO thread_items VALUES ('private-test-thread','second',4,'userMessage',
                                        {now*1000},NULL,'private-test-text');
    """)
elif action == "gap":
    sql("goals_1", "DROP TABLE thread_goals;")
else:
    raise SystemExit("Unknown test action")
