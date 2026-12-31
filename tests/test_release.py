from pathlib import Path
import unittest

from scripts.build_windows import application_files, verify_runtime
from turnsignal.monitor import EXAMPLES
from turnsignal.server import ASSETS


class ReleaseTests(unittest.TestCase):
    def test_packages_only_explicit_sources_and_public_examples(self):
        files = application_files()
        for filename, _ in ASSETS.values():
            self.assertIn("runtime/turnsignal/web/" + filename, files)
        for example in EXAMPLES:
            self.assertIn("runtime/turnsignal/examples/" + example + ".json", files)
        self.assertIn("LICENSE", files)
        self.assertIn("Start.cmd", files)
        self.assertIn("runtime/turnsignal/health.py", files)
        self.assertIn("runtime/turnsignal/report.py", files)
        self.assertIn("runtime/turnsignal/history.py", files)
        self.assertIn("Demo.cmd", files)
        for name in files:
            self.assertNotIn("..", Path(name).parts)
            self.assertNotIn("\\", name)
            self.assertNotIn(Path(name).suffix, {".jsonl", ".sqlite", ".log", ".pyc", ".exe"})
        self.assertEqual(files, application_files())

    def test_runtime_is_pinned(self):
        with self.assertRaises(ValueError):
            verify_runtime(b"wrong")
