"""Pack synthetic examples or one validated trace into a standalone HTML viewer."""

import base64
import hashlib
import json
from pathlib import Path

from .monitor import EXAMPLES, example, example_window
from .trace import replay

_EXAMPLES = object()
WEB = Path(__file__).parent / "web"


def _bundle(data):
    samples = {name: example(name) for name in EXAMPLES} if data is _EXAMPLES else {"import": data}
    details = {key: dict(trace=trace, frames=replay(trace)) for key, trace in samples.items()}
    rows = [dict(key=key, final=detail["frames"][-1]) for key, detail in details.items()]
    bundle = dict(mode="examples" if data is _EXAMPLES else "replay", rows=rows, details=details)
    if data is _EXAMPLES:
        bundle["window"] = example_window()
    return bundle


def _digest(source):
    return base64.b64encode(hashlib.sha256(source.encode("utf-8")).digest()).decode("ascii")


def document(data=_EXAMPLES):
    packed = json.dumps(_bundle(data), separators=(",", ":")).replace("<", r"\u003c")
    page = (WEB / "index.html").read_text("utf-8")
    style = (WEB / "style.css").read_text("utf-8")
    icon = "data:image/svg+xml;base64," + base64.b64encode(
        (WEB / "signal.svg").read_bytes()).decode("ascii")
    script = "const bundled = " + packed + ";\n"
    for file in ("i18n.js", "graph.js", "overview.js", "app.js"):
        page = page.replace(f'  <script defer src="/{file}"></script>\n', "")
        script += (WEB / file).read_text("utf-8") + "\n"
    policy = (f"default-src 'none'; connect-src 'none'; img-src data:; base-uri 'none'; "
              f"form-action 'none'; style-src 'sha256-{_digest(style)}'; "
              f"script-src 'sha256-{_digest(script)}'")
    csp = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
    page = page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  ' + csp)
    page = page.replace('"/signal.svg"', '"' + icon + '"')
    page = page.replace('<link rel="stylesheet" href="/style.css">', "<style>" + style + "</style>")
    return page.replace("</body>", "<script>" + script + "</script>\n</body>")
