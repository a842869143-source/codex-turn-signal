"""Pack synthetic examples or one validated trace into a standalone HTML viewer."""

import base64
import hashlib
import json
from pathlib import Path

from .monitor import EXAMPLES, example, example_window
from .trace import replay

_EXAMPLES = object()
WEB = Path(__file__).parent / "web"
SCRIPTS = ("i18n.js", "local.js", "graph.js", "overview.js", "review.js", "commands.js",
           "desk.js", "library.js", "app.js")
STYLES = ("style.css", "tools.css", "desk.css")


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


def _inline(data):
    return json.dumps(data, separators=(",", ":")).replace("<", r"\u003c")


def document(data=_EXAMPLES, *, position=None):
    bundle = _bundle(data)
    if position is not None:
        # Only a cursor and an optional anchor can travel with an HTML report.
        if (data is _EXAMPLES or type(position) is not list or len(position) not in (1, 2)
                or any(type(i) is not int or not 0 <= i <= len(data["events"]) for i in position)):
            raise ValueError("Invalid viewer position")
        bundle["position"] = position

    page = (WEB / "index.html").read_text("utf-8")
    style = "\n".join((WEB / name).read_text("utf-8") for name in STYLES)
    for file in STYLES[1:]:
        page = page.replace(f'  <link rel="stylesheet" href="/{file}">\n', "")
    for file in SCRIPTS:
        page = page.replace(f'  <script defer src="/{file}"></script>\n', "")
    icon = "data:image/svg+xml;base64," + base64.b64encode(
        (WEB / "signal.svg").read_bytes()).decode("ascii")
    policy = (f"default-src 'none'; connect-src 'none'; img-src data:; base-uri 'none'; "
              f"form-action 'none'; style-src 'sha256-{_digest(style)}'; "
              "script-src 'sha256-__TURN_HASH__'")
    csp = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
    page = page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  ' + csp)
    page = page.replace('"/signal.svg"', '"' + icon + '"')
    page = page.replace('<link rel="stylesheet" href="/style.css">', "<style>__TURN_STYLE__</style>")
    page = page.replace("</body>", "<script>__TURN_CODE__</script>\n</body>")

    # Keep all observations on the first line. Offline re-export uses the
    # static shell and code after that line, never the live DOM or old bundle.
    script = "const bundled = " + _inline(bundle) + ";\n"
    script += "const viewerShell = " + _inline(page) + ";\n"
    script += "\n".join((WEB / name).read_text("utf-8") for name in SCRIPTS)
    return (page.replace("__TURN_STYLE__", style)
            .replace("__TURN_HASH__", _digest(script))
            .replace("__TURN_CODE__", script))
