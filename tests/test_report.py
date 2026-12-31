"""Offline report semantics, CLI privacy and correspondence to the viewer."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import unittest
from unittest.mock import patch

from turnsignal.monitor import EXAMPLES, example
from turnsignal.report import _words, build_report, markdown
from turnsignal.trace import KINDS, MAX_EVENTS, MAX_SECONDS, replay, trace

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")


def cli(*args, data=b""):
    return subprocess.run([sys.executable, "-B", "-m", "turnsignal", "report", *args],
                          input=data, capture_output=True, cwd=ROOT, timeout=10)


def sample(kinds, **kwargs):
    return trace(list(enumerate(kinds)), source="example", now=kwargs.pop("now", len(kinds)), **kwargs)


class ReportTests(unittest.TestCase):
    def test_public_example_markdown_json_and_stdin(self):
        result = cli("turnsignal/examples/retry.json", "--compare", "4", "--frame", "6", "--lang", "zh")
        self.assertEqual(result.returncode, 0, result.stderr)
        text = result.stdout.decode("utf-8")
        self.assertIn("A · 00:23 [4] — 无法确认是否送达", text)
        self.assertIn("B · 00:32 [6] — 已出现新回合", text)
        self.assertIn("9 秒 · 0 条输入 · 1 个新回合 · 1 次重连", text)
        self.assertIn("观察结束 · 01:06 [12]", text)
        raw = json.dumps(example("retry")).encode()
        result = cli("-", "--compare", "4", "--frame", "6", "--format", "json",
                     data=raw.ljust(65536))
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(report["format"], "turn-signal-report/1")
        self.assertEqual(report["selected"]["receipt"], "new_turn")
        self.assertEqual(report["anchor"]["receipt"], "unconfirmed")
        self.assertEqual(report["final"]["index"], report["event_count"])
        self.assertEqual(report["interval"], dict(start=4, end=6, frames=2, seconds=9,
                                                  inputs=0, turns=1, reconnects=1, limited=False))
        self.assertEqual([e["kind"] for e in report["evidence"]], ["cleared", "reconnect", "turn"])
        self.assertFalse(report["abridged"])
        with self.assertRaises(ValueError):
            replay(report)  # a summary is never a substitute for the original trace

    def test_reversed_endpoints_ties_snapshot_and_same_frame(self):
        data = trace([(0, "turn"), (0, "input"), (0, "turn"), (0, "reconnect")],
                     source="example", now=0)
        forward = build_report(data, compare=0)
        reverse = build_report(data, compare=4, frame=0)
        self.assertEqual(reverse["anchor"]["kind"], "snapshot")
        self.assertEqual(reverse["selected"]["kind"], "turn")
        self.assertEqual(forward["interval"], reverse["interval"])
        self.assertEqual(forward["interval"]["turns"], 1)
        self.assertEqual(forward["interval"]["inputs"], 1)
        self.assertEqual(forward["interval"]["seconds"], 0)
        self.assertIn("Same second", markdown(reverse))
        same = build_report(data, frame=2, compare=2)
        self.assertEqual(same["interval"]["turns"], 0)
        self.assertEqual(len(same["evidence"]), 1)
        self.assertIn("One point", markdown(same))

    def test_untimed_and_history_cannot_imply_current_activity(self):
        steps = trace([(0, "turn"), (99, "input")], now=800, source="exec", clock="steps")
        item = build_report(steps, compare=0)
        self.assertIsNone(item["interval"]["seconds"])
        self.assertIsNone(item["final"]["silence"])
        self.assertIn("2 frames apart", markdown(item))
        self.assertIn("#800 [2]", markdown(item))
        history = trace([(0, "window"), (30, "input"), (30, "turn"), (300, "gap")],
                        source="history", now=300)
        item = build_report(history, frame=2, compare=1)
        self.assertEqual(item["selected"]["label"], "1 input · 1 turn")
        self.assertTrue(item["interval"]["limited"])  # a history gap can affect earlier evidence
        self.assertEqual(item["final"]["state"], "incomplete")
        self.assertIn("Some records are missing", markdown(item))

    def test_limits_and_excerpt_do_not_change_counts_or_hide_the_cursor(self):
        data = sample(["tail", "gap"] + ["input"] * (MAX_EVENTS - 2))
        item = build_report(data, compare=1)
        self.assertTrue(item["abridged"])
        self.assertEqual(item["limits"], ["gap", "tail"])
        self.assertTrue(item["interval"]["limited"])
        self.assertEqual(item["interval"]["inputs"], MAX_EVENTS - 2)
        self.assertLessEqual(len(item["evidence"]), 14)
        self.assertEqual(item["evidence"][0]["index"], 1)
        self.assertEqual(item["evidence"][-1]["kind"], "snapshot")
        middle = build_report(data, frame=251)
        self.assertIn(251, [e["index"] for e in middle["evidence"]])
        self.assertIn("Selected events only", markdown(middle))
        self.assertIn("48", markdown(middle))
        routine = build_report(sample(["turn", "tool", "assistant", "edit", "activity"]), frame=3)
        self.assertEqual([e["index"] for e in routine["evidence"]], [0, 3, 5])

    def test_priority_empty_trace_and_untouched_final_state(self):
        data = sample(["turn", "disconnect", "reconnect"], now=120)
        item = build_report(data, frame=1)
        self.assertEqual(item["selected"]["state"], "running")
        self.assertEqual(item["final"]["state"], "quiet")
        self.assertIn("The link recovered", build_report(data)["advice"])
        self.assertIsNone(item["anchor"])
        self.assertIsNone(item["interval"])
        item = build_report(sample([]))
        self.assertEqual(item["event_count"], 0)
        self.assertEqual(item["final"]["state"], "unknown")
        self.assertEqual(item["evidence"], [dict(index=0, t=0, kind="snapshot")])
        both = build_report(sample(["mark", "input", "queued"]))
        self.assertEqual(both["final"]["label"], "New input, still queued")
        self.assertIn("different messages", both["advice"])
        question = build_report(sample(["mark", "input", "queued", "question"]))
        self.assertEqual(question["selected"]["label"], "Your input is needed")

    def test_invalid_input_errors_never_echo_paths_raw_fields_or_values(self):
        raw = json.dumps(example("retry")).encode()
        for args, data in [
            (("missing-private-test.json",), b""),
            (("-",), b'{"title":"private-test"}'),
            (("-",), b'{"source":"private-test",' + raw[1:]),
            (("-",), raw.ljust(65537)),
            (("-", "--frame", "13"), raw),
            (("-", "--compare", "-1"), raw),
            (("-", "--frame", "private-test"), raw),
            (("-", "--format", "private-test"), raw),
            (("-", "--private-test"), raw),
        ]:
            with self.subTest(args=args):
                result = cli(*args, data=data)
                self.assertEqual(result.returncode, 2)
                self.assertFalse(result.stdout)
                self.assertNotIn(b"private-test", result.stderr)
                self.assertNotIn(b"Traceback", result.stderr)
        for key in ("frame", "compare"):
            for bad in (True, False, 1.0, "1", -1, 3):
                with self.assertRaises(ValueError):
                    build_report(sample(["turn"]), **{key: bad})

    def test_damaged_translation_cannot_leak_lookup_keys(self):
        self.addCleanup(_words.cache_clear)
        _words.cache_clear()
        source = 'const words = {\n  "source": ["Source", "来源"],\n};'
        with patch.object(Path, "read_text", return_value=source):
            with self.assertRaisesRegex(ValueError, "^Missing report text$"):
                build_report(sample(["turn"]))
        with self.assertRaises(ValueError):
            build_report(sample(["turn"]), lang="unsupported")

    @unittest.skipUnless(NODE, "Node is needed only to cross-check viewer copy")
    def test_same_markdown_as_the_offline_viewer_in_both_languages(self):
        web = ROOT / "turnsignal/web"
        # Load the viewer's pure functions up to DOM event registration.
        scripts = [(web / name).read_text("utf-8") for name in
                   ("i18n.js", "local.js", "review.js", "app.js")]
        scripts[-1] = scripts[-1].split("\ndrawer.addEventListener(", 1)[0]
        cases = [example(name) for name in EXAMPLES]
        cases.extend(sample([kind]) for kind in sorted(KINDS - {"window"}))
        cases.extend([
            sample([]), sample(["queued", "mark", "input"]), sample(["queued", "mark", "turn"]),
            sample(["turn", "disconnect", "reconnect"], now=120),
            sample(["tool", "edit", "activity", "end"], clock="steps"),
            sample(["input"] * MAX_EVENTS),
            trace([(0, "window"), (0, "input"), (0, "turn"), (300, "gap")],
                  source="history", now=300),
            trace([(0, "input"), (MAX_SECONDS, "tail")], source="desktop", now=MAX_SECONDS),
        ])
        positions = []
        for data in cases:
            n = len(data["events"])
            for frame, compare in [(n, None), (0, n), (n, 0), (n // 2, None), (0, 0)]:
                for lang in ("en", "zh"):
                    positions.append((data, frame, compare, lang))
        script = "\n".join([
            'const navigator = { language: "en" }, matchMedia = () => ({});',
            *scripts,
            "const tests = " + json.dumps(positions) + ";",
            """process.stdout.write(JSON.stringify(tests.map(([data, i, a, language]) => {
                view = {detail:readLocalTrace(JSON.stringify(data)), rows:[]};
                cursor = i;
                anchor = a;
                lang = language === "zh" ? 1 : 0;
                return issueSummary();
            })));""",
        ])
        proc = subprocess.run([NODE, "-"], input=script.encode(), capture_output=True,
                              cwd=ROOT, timeout=30)
        self.assertEqual(proc.returncode, 0, proc.stderr[:500])
        results = json.loads(proc.stdout)
        self.assertEqual(len(results), len(positions))
        for i, ((data, frame, compare, lang), actual) in enumerate(zip(positions, results)):
            with self.subTest(case=i, frame=frame, compare=compare, lang=lang):
                report = build_report(data, frame=frame, compare=compare, lang=lang)
                self.assertEqual(markdown(report), actual)
