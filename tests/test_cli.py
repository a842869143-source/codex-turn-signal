import json
import subprocess
import sys
import unittest


def cli(*args, data=b""):
    return subprocess.run([sys.executable, "-B", "-m", "turnsignal", *args],
                          input=data, capture_output=True, timeout=8)


class CommandTests(unittest.TestCase):
    def test_pipeline(self):
        out = cli("convert", "-", data=b'{"type":"turn.started"}\n{"type":"turn.completed"}\n')
        self.assertEqual(out.returncode, 0, out.stderr)
        view = cli("replay", "-", "--frame", "0", data=out.stdout)
        self.assertEqual(json.loads(view.stdout)["state"], "running")
        self.assertEqual(json.loads(cli("replay", "-", data=out.stdout).stdout)["state"], "end")
        for result in (cli("replay", "-", data=b'{"extra":"secret"}'),
                       cli("convert", "-", data=b'invalid-secret\n'),
                       cli("check", "--home", "missing-secret")):
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(b"secret", result.stderr)
            self.assertNotIn(b"Traceback", result.stderr)

    def test_share_position_and_reject_duplicate_fields(self):
        trace = b'{"format":"turn-signal/1","source":"exec","clock":"seconds","until":2,"events":[[0,"turn"]]}'
        result = cli("html", "-", "--compare", "0", "--frame", "1", data=trace)
        self.assertEqual(result.returncode, 0)
        self.assertIn(b'"position":[1,0]', result.stdout)
        for args in [("html", "--frame", "2"), ("html", "--compare", "-1")]:
            self.assertEqual(cli(*args, "-", data=trace).returncode, 2)
        self.assertEqual(cli("html", "--frame", "0").returncode, 2)
        for cmd in ("html", "replay"):
            duplicate = b'{"source":"private-test",' + trace[1:]
            denied = cli(cmd, "-", data=duplicate)
            self.assertEqual(denied.returncode, 2)
            self.assertNotIn(b"private-test", denied.stdout + denied.stderr)

    def test_standalone_demo_and_trace_html(self):
        page = cli("html")
        self.assertEqual(page.returncode, 0, page.stderr)
        self.assertTrue(b'"mode":"examples"' in page.stdout)
        self.assertTrue(b"connect-src 'none'" in page.stdout)
        data = cli("convert", "-", data=b'{"type":"turn.started","private":"hidden"}\n')
        page = cli("html", "-", data=data.stdout)
        self.assertEqual(page.returncode, 0)
        self.assertTrue(b'"mode":"replay"' in page.stdout)
        self.assertFalse(b'"private":"hidden"' in page.stdout)
        self.assertEqual(cli("html", "-", data=b'null').returncode, 2)
