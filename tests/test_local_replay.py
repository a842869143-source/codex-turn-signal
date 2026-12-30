"""Cross-check the standalone viewer against the reference Python reducer."""

import json
from pathlib import Path
import random
import shutil
import subprocess
import unittest

from turnsignal.trace import FORMAT, KINDS, MAX_EVENTS, MAX_SECONDS, replay

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")


def run_reader(payloads):
    # Run the same plain script as the standalone viewer. Node is test-only.
    script = (ROOT / "turnsignal/web/local.js").read_text("utf-8") + """
const files = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const results = files.map(raw => {
  try { return readLocalTrace(raw); }
  catch (err) { return {error: err.message}; }
});
process.stdout.write(JSON.stringify(results));
"""
    proc = subprocess.run([NODE, "-e", script], input=json.dumps(payloads).encode(),
                          capture_output=True, cwd=ROOT, check=True, timeout=30)
    return json.loads(proc.stdout)


def sample(events, until=300, source="example", clock="seconds"):
    return dict(format=FORMAT, clock=clock, source=source, until=until, events=events)


@unittest.skipUnless(NODE, "Node is needed only to test the browser reader")
class LocalReplayTests(unittest.TestCase):
    def assert_parity(self, cases):
        results = run_reader([json.dumps(case) for case in cases])
        self.assertEqual(len(results), len(cases))
        for index, (trace, result) in enumerate(zip(cases, results)):
            with self.subTest(case=index, source=trace["source"], clock=trace["clock"]):
                self.assertEqual(set(result), {"trace", "frames"})
                self.assertEqual(result["trace"], trace)
                expected = replay(trace)
                self.assertEqual(len(result["frames"]), len(expected))
                for n, (actual, reference) in enumerate(zip(result["frames"], expected)):
                    self.assertEqual(actual, reference, f"frame {n}")

    def test_examples_and_boundaries(self):
        cases = [json.loads(p.read_text("utf-8"))
                 for p in sorted((ROOT / "turnsignal/examples").glob("*.json"))]
        cases.extend([
            sample([], 0),
            sample([[0, "turn"], [MAX_SECONDS, "end"]], MAX_SECONDS),
            sample([[0, "input"]] * MAX_EVENTS, 0, "exec", "steps"),
            sample([[0, "window"], [0, "turn"], [0, "input"], [299, "gap"],
                    [300, "turn"], [300, "input"]], source="history"),
            sample([[0, "turn"], [119, "disconnect"], [120, "reconnect"], [120, "tool"]]),
            sample([[0, "queued"], [0, "mark"], [0, "cleared"], [0, "queued"],
                    [0, "turn"], [0, "input"], [0, "conflict"], [0, "gap"]]),
        ])
        for kind in sorted(KINDS - {"window"}):
            cases.append(sample([[0, kind]], until=120))
        self.assert_parity(cases)

    def test_reproducible_mixed_sequences(self):
        rng = random.Random(20261230)
        ordinary = sorted(KINDS - {"window", "mark"})
        cases = []
        for source in ("example", "desktop", "exec", "rollout", "app-server", "history"):
            for i in range(24):
                if source == "history":
                    events = [[0, "window"]]
                    for t in sorted(rng.randrange(301) for _ in range(i)):
                        events.append([t, rng.choice(["turn", "input", "gap"])])
                    cases.append(sample(events, source=source))
                    continue
                t = 0
                events = []
                for j in range(rng.randrange(1, 60)):
                    kind = "mark" if j == i % 5 else rng.choice(ordinary)
                    events.append([t, kind])
                    t += rng.choice([0, 0, 1, 5, 119, 120, 121])
                cases.append(sample(events, t, source, "steps" if i % 2 else "seconds"))
        self.assert_parity(cases)

    def test_rejects_invalid_shapes_and_values(self):
        case = sample([[0, "turn"]])
        invalid = [
            {"format": "turn-signal/2"}, {"title": "private-test-name"}, {"source": "other"},
            {"clock": "minutes"}, {"until": -1}, {"until": MAX_SECONDS + 1}, {"until": True},
            {"until": 1.0}, {"until": "1"}, {"events": None}, {"events": {}},
            {"events": [[0, "turn", "private-test-text"]]}, {"events": [[0, ["turn"]]]},
            {"events": [[0, "snapshot"]]}, {"events": [[0, "window"]]}, {"events": [[0]]},
            {"events": [[False, "input"]]}, {"events": [[0.0, "input"]]},
            {"events": [[1, "turn"]]}, {"events": [[0, "turn"], [301, "input"]]},
            {"events": [[0, "turn"], [1, "input"], [0, "input"]]},
            {"events": [[0, "input"]] * (MAX_EVENTS + 1)},
            {"events": [[0, "mark"], [0, "mark"]]},
        ]
        history = sample([[0, "window"]], source="history")
        cases = [{**case, **bad} for bad in invalid]
        cases.extend({**history, **bad} for bad in [
            {"clock": "steps"}, {"until": 299}, {"events": []}, {"events": [[0, "input"]]},
            {"events": [[0, "window"], [1, "window"]]},
            {"events": [[0, "window"], [1, "activity"]]},
        ])
        for trace in cases:
            with self.assertRaises(ValueError):
                replay(trace)
        self.assert_rejected([json.dumps(item) for item in cases])

    def assert_rejected(self, payloads):
        results = run_reader(payloads)
        self.assertEqual(len(results), len(payloads))
        for i, result in enumerate(results):
            with self.subTest(case=i):
                self.assertEqual(result, {"error": "Invalid Turn Signal trace"})

    def test_rejects_raw_input_and_duplicate_fields_without_echoing_them(self):
        trace = sample([[0, "turn"]])
        raw = json.dumps(trace)
        self.assert_rejected([
            None, 1, trace, "", "[]", "null", "{}", "<private-test-text>",
            raw + raw, raw[:-1], raw.ljust(65537),
            raw.replace("300", "3e2"), raw.replace("300", "300.00000000000000001"),
            raw.replace("[0,", "[0e0,"), raw.replace("[0,", "[1e-400,"),
            '{"until": 0, ' + raw[1:],
            r'{"\u0065vents": "private-test-text", ' + raw[1:],
            '{"events": [{"secret": "private-test-text"}], ' + raw[1:],
            '{"__proto__": {}, ' + raw[1:],
            raw.replace("turn-signal/1", "private-test-text"),
        ])
        escaped = raw.replace('"events"', r'"\u0065vents"').replace('"turn"', r'"\u0074urn"')
        for result in run_reader([raw.ljust(65536), escaped]):
            self.assertEqual(result, {"trace": trace, "frames": replay(trace)})
