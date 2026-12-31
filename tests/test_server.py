from http.client import HTTPConnection
import json
from pathlib import Path
import threading
import unittest

from turnsignal.monitor import Monitor
from turnsignal.server import ASSETS, local_server


class ServerTests(unittest.TestCase):
    def setUp(self):
        self.srv = local_server(Monitor(Path("."), demo=True))
        self.addCleanup(self.srv.server_close)
        runner = threading.Thread(target=self.srv.serve_forever, args=(0.02,), daemon=True)
        runner.start()
        self.addCleanup(runner.join, 2)
        self.addCleanup(self.srv.shutdown)
        self.address = self.srv.server_address
        self.origin = "http://%s:%d" % self.address

    def request(self, method="POST", path="/api", data=b'{"op":"load"}', **extra):
        headers = {"Origin": self.origin, "Content-Type": "application/json", **extra}
        con = HTTPConnection(*self.address, timeout=4)
        try:
            con.request(method, path, data, headers)
            res = con.getresponse()
            return res.status, res.headers, res.read()
        finally:
            con.close()

    def test_local_only_api(self):
        self.assertEqual(self.address[0], "127.0.0.1")
        status, headers, body = self.request()
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["mode"], "examples")
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.request(Origin="https://other.invalid")[0], 403)
        self.assertEqual(self.request(Host="other.invalid")[0], 403)
        self.assertEqual(self.request("GET", "/../README.md")[0], 404)
        self.assertEqual(self.request(data=b"a" * 65537)[0], 413)
        status, _, body = self.request(data=b'{"op":"replay","trace":{"text":"private"}}')
        self.assertEqual(status, 400)
        self.assertNotIn(b"private", body)

    def test_local_assets_are_present_and_self_contained(self):
        self.assertTrue({"/", "/desk.js", "/desk.css", "/library.js"}.issubset(ASSETS))
        for path, (_, content_type) in ASSETS.items():
            status, headers, body = self.request("GET", path, None)
            self.assertEqual(status, 200, path)
            self.assertEqual(headers.get_content_type(), content_type)
            self.assertIn("connect-src 'self'", headers["Content-Security-Policy"])
            self.assertNotIn(b"https://", body)
            self.assertGreater(len(body), 200)

    def test_html_share_position_accepts_only_valid_offsets(self):
        from turnsignal.monitor import example
        trace = example("retry")
        share = dict(trace=trace, position=[6, 4])
        status, _, page = self.request(path="/viewer", data=json.dumps(share).encode())
        self.assertEqual(status, 200)
        self.assertIn(b'"position":[6,4]', page)
        self.assertNotIn(b'"captured":', page)
        for pos in (None, [], [True], [1.0], ["1"], [0, -1], [13], [0, 1, 2]):
            status, _, _ = self.request(path="/viewer", data=json.dumps(dict(share, position=pos)).encode())
            self.assertEqual(status, 400, pos)
        private = json.dumps(dict(share, title="private-test")).encode()
        repeated = b'{"title":"private-test","title":"x"}'
        duplicate = b'{"position":"private-test",' + json.dumps(share).encode()[1:]
        for bad in (private, repeated, duplicate):
            status, _, page = self.request(path="/viewer", data=bad)
            self.assertEqual(status, 400)
            self.assertNotIn(b"private-test", page)

    def test_html_download_contains_only_allowed_trace_data(self):
        from turnsignal.monitor import example
        data = json.dumps(example("retry")).encode()
        status, headers, body = self.request(path="/viewer", data=data)
        self.assertEqual(status, 200)
        self.assertEqual(headers.get_content_type(), "application/octet-stream")
        self.assertIn(b"const bundled = ", body)
        status, _, body = self.request(path="/viewer", data=b'{"private":"hidden"}')
        self.assertEqual(status, 400)
        self.assertNotIn(b"hidden", body)
        self.assertEqual(self.request(path="/viewer", data=data, Origin="https://other.invalid")[0], 403)
