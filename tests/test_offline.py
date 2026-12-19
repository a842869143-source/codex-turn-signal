import base64
import hashlib
from html.parser import HTMLParser
import json
import unittest

from turnsignal.monitor import example, EXAMPLES
from turnsignal.offline import document
from turnsignal.trace import replay


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.policy = ""
        self.resources = []
        self.inline = {}
        self.current = None

    def handle_starttag(self, tag, attrs):
        options = dict(attrs)
        if tag == "meta" and options.get("http-equiv") == "Content-Security-Policy":
            self.policy = options["content"]
        for attr in ("src", "href"):
            if attr in options:
                self.resources.append(options[attr])
        if tag in ("script", "style"):
            self.current = tag
            self.inline[tag] = ""

    def handle_endtag(self, tag):
        if self.current == tag:
            self.current = None

    def handle_data(self, data):
        if self.current:
            self.inline[self.current] += data


class OfflineTests(unittest.TestCase):
    def test_demo_is_self_contained_and_the_csp_matches_actual_bytes(self):
        html = document()
        page = Page()
        page.feed(html)
        self.assertIn("default-src 'none'", page.policy)
        self.assertIn("connect-src 'none'", page.policy)
        self.assertEqual(set(page.inline), {"style", "script"})
        self.assertTrue(all(url.startswith("data:image/") for url in page.resources))
        for content in page.inline.values():
            digest = base64.b64encode(hashlib.sha256(content.encode()).digest()).decode()
            self.assertIn("'sha256-" + digest + "'", page.policy)
        data = json.loads(page.inline["script"].splitlines()[0].removeprefix("const bundled = ")[:-1])
        self.assertEqual(list(data["details"]), list(EXAMPLES))
        for name in EXAMPLES:
            self.assertEqual(data["details"][name]["frames"], replay(example(name)))

    def test_single_trace_uses_a_closed_schema(self):
        data = example("vanished")
        page = Page()
        page.feed(document(data))
        packed = json.loads(page.inline["script"].splitlines()[0].removeprefix("const bundled = ")[:-1])
        self.assertEqual(list(packed["details"]), ["import"])
        self.assertEqual(packed["details"]["import"]["trace"], data)
        with self.assertRaises(ValueError):
            document(dict(data, title="</script><script>private"))
