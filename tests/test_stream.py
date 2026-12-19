import io
import json
import unittest

from turnsignal.stream import convert
from turnsignal.trace import replay


def stream(*rows):
    return io.BytesIO(b"".join(json.dumps(r).encode() + b"\n" for r in rows))


class StreamTests(unittest.TestCase):
    def test_exec_keeps_order_but_drops_text_and_ids(self):
        data = convert(stream(
            {"type": "thread.started", "thread_id": "hidden-id"},
            {"type": "turn.started"},
            {"type": "item.started", "item": {"type": "command_execution", "command": "hidden"}},
            {"type": "item.completed", "item": {"type": "agent_message", "text": "hidden"}},
            {"type": "turn.completed", "usage": {"anything": "hidden"}},
        ))
        self.assertNotIn("hidden", json.dumps(data))
        self.assertEqual(data["events"], [[0, "turn"], [1, "tool"], [2, "assistant"], [3, "end"]])
        self.assertEqual(data["clock"], "steps")
        self.assertEqual(replay(data)[-1]["state"], "end")

    def test_rollout_uses_relative_clock_and_keeps_transport_separate(self):
        def row(clock, kind, **extra):
            return dict(type="event_msg", timestamp="2026-03-01T" + clock + "Z",
                        payload=dict(type=kind, **extra))
        data = convert(stream(
            row("09:00:08", "task_started", turn_id="abc"),
            row("09:00:15", "user_message", message="never retain me"),
            row("09:00:19", "exec_command_begin", command=["private"]),
            row("09:00:33", "exec_command_end", stdout="private"),
            row("09:04:01", "token_count", info="private"),
        ))
        self.assertEqual(data["source"], "rollout")
        self.assertEqual(data["events"][-1], [25, "tool_end"])
        self.assertNotIn("private", json.dumps(data))
        self.assertEqual(replay(data)[-1]["state"], "quiet")

    def test_truncation_is_bounded_and_visible(self):
        for bad in (b"not-json\n", b"{}\n", b'{"type":{} }\n', b"x" * 5_000_000 + b"\n"):
            with self.assertRaisesRegex(ValueError, "line 1"):
                convert(io.BytesIO(bad))
        with self.assertRaises(ValueError):
            convert(io.BytesIO())
        data = convert(stream({"type": "turn.started"}, *[{"type": "item.started",
                              "item": {"type": "command_execution"}}] * 700))
        self.assertEqual(len(data["events"]), 512)
        self.assertEqual(replay(data)[-1]["state"], "incomplete")

    def test_single_thread_app_server_status_and_environment_are_distinct(self):
        def evt(t, method, **fields):
            return dict(method=method, params=dict(threadId="hidden", **fields),
                        timestamp=f"2026-11-01T{t}Z")
        data = convert(stream(
            evt("04:00:00", "turn/started", turn={"id": "secret"}),
            evt("04:00:02", "item/started", item={"type": "commandExecution", "command": "hidden"}),
            evt("04:00:05", "thread/status/changed",
                status={"type": "active", "activeFlags": ["waitingOnApproval"]}),
            evt("04:03:02", "thread/environment/disconnected", environmentId="private"),
            evt("04:03:03", "thread/environment/connected", environmentId="private"),
            evt("04:03:04", "thread/status/changed", status={"type": "active", "activeFlags": []}),
            evt("04:03:05", "error", error={"message": "private"}, willRetry=True),
            evt("04:03:08", "item/completed", item={"type": "commandExecution", "result": "hidden"}),
            evt("04:03:10", "thread/status/changed",
                status={"type": "active", "activeFlags": ["waitingOnUserInput"]}),
            evt("04:03:11", "turn/completed", turn={"status": "completed"}),
        ))
        self.assertEqual((data["source"], data["clock"]), ("app-server", "seconds"))
        frames = replay(data)
        self.assertEqual([f["state"] for f in frames[4:10]],
                         ["approval", "quiet", "quiet", "running", "question", "end"])
        self.assertEqual(frames[4]["network"], "reconnect")
        self.assertEqual(frames[6]["silence"], 183)
        for private in ("hidden", "secret", "private"):
            self.assertNotIn(private, json.dumps(data))

    def test_untimed_app_server_uses_steps_and_never_invents_a_recovery(self):
        data = convert(stream(
            {"method": "thread/environment/connected", "params": {"threadId": "a", "environmentId": "x"}},
            {"method": "turn/started", "params": {"threadId": "a", "turn": {"id": "secret"}}},
            {"method": "turn/completed", "params": {"threadId": "a", "turn": {
                "status": "failed", "error": {"codexErrorInfo": "usageLimitExceeded"}}}}
        ))
        self.assertEqual(data["events"], [[0, "connected"], [1, "turn"], [2, "quota"]])
        self.assertEqual(data["clock"], "steps")
        self.assertIsNone(replay(data)[-1]["silence"])

    def test_rejects_mixed_sessions_environments_and_clocks(self):
        def env(tid, env, **other):
            return dict(method="thread/environment/disconnected",
                        params=dict(threadId=tid, environmentId=env), **other)
        for events in [
            [env("a", "x"), env("b", "x")], [env("a", "x"), env("a", "y")],
            [env("a", "x"), env("a", "x", timestamp="2026-05-05T00:00:00Z")],
            [{"type": "turn.started"}, env("a", "x")],
            [{"type": "thread.started", "thread_id": "a"}, {"type": "turn.started"},
             {"type": "thread.started", "thread_id": "b"}],
        ]:
            with self.assertRaises(ValueError):
                convert(stream(*events))

    def test_stale_app_server_turn_never_completes_a_new_one(self):
        for late in ({"method": "turn/completed", "params": {
                "threadId": "x", "turn": {"id": "old", "status": "completed"}}},
                {"method": "item/started", "params": {"threadId": "x", "turnId": "old",
                                                     "item": {"type": "userMessage"}}}):
            data = convert(stream(
                {"method": "turn/started", "params": {"threadId": "x", "turn": {"id": "new"}}},
                late))
            final = replay(data)[-1]
            self.assertEqual(final["phase"], "running")
            self.assertEqual(final["state"], "incomplete")
            self.assertNotIn("old", json.dumps(data))
