import unittest

from turnsignal.trace import trace, replay


class DiagnosisTests(unittest.TestCase):
    def test_reconnect_does_not_count_as_task_progress(self):
        data = trace([(0, "turn"), (4, "tool"), (9, "disconnect"), (119, "reconnect")],
                     now=125, source="example")
        frames = replay(data)
        self.assertEqual(frames[1]["state"], "running")
        self.assertEqual(frames[-1]["state"], "quiet")
        self.assertEqual(frames[-1]["silence"], 121)
        self.assertEqual(frames[-1]["network"], "reconnect")

    def test_removing_queue_entry_does_not_prove_non_delivery(self):
        data = trace([(0, "end"), (6, "mark"), (7, "queued"), (17, "cleared"),
                      (23, "turn"), (23, "input"), (33, "end")],
                     now=35, source="desktop")
        frames = replay(data)
        self.assertEqual([f["receipt"] for f in frames[:5]],
                         ["none", "watching", "pending", "unconfirmed", "new_turn"])
        self.assertEqual(frames[-1]["receipt"], "new_turn")
        self.assertEqual(frames[-1]["state"], "end")

    def test_pending_action_and_conflicts_take_priority_over_quiet(self):
        paths = [
            (["turn", "approval", "reconnect"], "approval"),
            (["turn", "question", "queued"], "question"),
            (["turn", "mark", "input", "tool"], "quiet"),
            (["turn", "end", "goal"], "goal"),
            (["turn", "quota", "goal"], "quota"),
            (["queued", "conflict"], "conflict"),
            (["turn", "error", "reconnect"], "error"),
            (["interrupted", "gap"], "incomplete"),
        ]
        for events, expected in paths:
            with self.subTest(events=events):
                frame = replay(trace(list(enumerate(events)), now=400, source="example"))[-1]
                self.assertEqual(frame["state"], expected)
                if "input" in events:
                    self.assertEqual(frame["receipt"], "new_input")

    def test_share_file_rejects_extension_fields_raw_identifiers_and_bogus_time(self):
        from turnsignal.trace import validate
        case = trace([(5000, "turn"), (5020, "end")], now=5050, source="desktop")
        self.assertEqual(validate(case)["until"], 50)
        self.assertEqual(case["events"], [[0, "turn"], [20, "end"]])
        for payload in (
            {"title": "not for export"}, {"source": "/private"},
            {"until": True}, {"until": 12}, {"events": [[0, "text"]]},
            {"events": [[0, "input", "private"]]}, {"events": [[1, "turn"]]},
            {"events": [[0, "turn"], [3, "goal"], [1, "end"]]},
            {"events": [[0, ["reconnect"]]]}, {"events": [[0, "tool"]] * 513},
            {"events": [[0, "mark"], [1, "mark"]]},
        ):
            with self.assertRaises(ValueError):
                validate({**case, **payload})

    def test_step_only_streams_do_not_invent_seconds(self):
        case = trace([(0, "turn"), (1, "assistant")], now=900, clock="steps", source="exec")
        final = replay(case)[-1]
        self.assertEqual(final["state"], "running")
        self.assertIsNone(final["silence"])

    def test_work_after_reconnect_clears_no_progress_annotation_even_in_same_second(self):
        data = trace([(0, "turn"), (5, "disconnect"), (6, "reconnect"),
                      (6, "tool"), (10, "retrying")], now=160, source="app-server")
        frames = replay(data)
        self.assertTrue(frames[2]["waiting_after_reconnect"])
        self.assertFalse(frames[-1]["waiting_after_reconnect"])
        self.assertEqual(frames[-1]["silence"], 154)
        self.assertEqual(frames[-1]["state"], "quiet")

    def test_same_turn_message_is_not_an_approval_decision(self):
        events = ["turn", "approval", "input", "tool_end", "resumed", "end"]
        frames = replay(trace(list(enumerate(events)), now=10, source="app-server"))
        self.assertEqual([f["phase"] for f in frames[2:5]], ["approval", "approval", "running"])
