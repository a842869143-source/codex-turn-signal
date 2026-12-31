# Contributing

English and Chinese reports are welcome. A minimal synthetic example is usually more useful than a full log.

1. Pick the closest case in [the incident library](docs/incidents.md).
2. Describe the first frame where you expected a different action. Build a short sequence with invented times. Do not include a real session ID, title, command, prompt, path, token or original database.
3. Add a test to `tests/` that fails before your fix. Keep the change small and explain the evidence for any new inference. Update both languages if you change the UI.
4. Run the tests below and include the relevant results in your pull request.

## Local checks

From the repository root, with Python 3.10+ and SQLite available, run

```sh
python -B -m unittest discover -s tests -v
python -B -m turnsignal demo
```

The unit suite uses synthetic SQLite databases, in-memory streams and a loopback server. It never needs an account. Run `python -B -m turnsignal replay turnsignal/examples/vanished.json` for a CLI-only check.

The browser suite uses Node.js 20+, `playwright-core` and a local Chromium browser. CI runs it against Chrome on Ubuntu. Install the pinned test dependency and select an installed browser.

```sh
npm ci --prefix scripts --ignore-scripts --no-audit --no-fund
TURN_SIGNAL_CHANNEL=chrome node scripts/browser-test.cjs
```

In PowerShell use `$env:TURN_SIGNAL_CHANNEL = 'msedge'` followed by `node scripts/browser-test.cjs`. The test uses `python` from PATH by default. Set `TURN_SIGNAL_PYTHON` to test another interpreter, including an unpacked portable runtime. Set `TURN_SIGNAL_ARTIFACTS` to an existing directory to capture screenshots of synthetic examples.

The browser checks cover both languages, keyboard navigation, narrow screens, light and dark themes, playback, filtering, comparisons and untimed traces. [Review tests](scripts/browser-desk.cjs) exercise keyboard focus, snooze expiry, batch replacement and handoff privacy. [History tests](scripts/browser-history.cjs) cover paging, cached snapshots, title masking and slow responses after navigation. Recovery checks simulate lost connections, busy stores and moved sessions. Offline tests disable networking and re-export a report to check that the original selection and search text cannot leak into a replacement trace.

## Boundaries worth preserving

- Readers normalize local observations in `desktop.py` and `stream.py`. No remote client or send path is needed.
- `checkpoint.py` compares two observations from one thread. It must not mistake an older turn for a new submission.
- `trace.py` validates a closed schema and reduces it without clocks, files, network access or random choices. Data gaps should remain visible.
- `monitor.py` keeps private thread IDs local to one process. The browser sees short numbers and, only when requested, titles. Shared traces omit both.
- `history.py` accepts a fixed capture time for up to twelve five-minute pages. Each page shares a read transaction across sessions in `desktop.py`. Test both sides of each boundary. Keep the two event sources independent and signal missing or truncated records for the affected session. Test both languages and the offline examples when changing `web/overview.js`.
- `web/desk.js` keeps review decisions local to the tab. Previewing a session must preserve unread changes. Acknowledgment, alert state and read status serve different purposes.
- `report.py` summarizes one validated trace using the same labels and frame indexing as the viewer. Test Markdown and JSON with both languages, including a partial history and an untimed trace. Keep the `words` table in `web/i18n.js` parseable as JSON after removal of its final trailing comma.
- `health.py` only returns source codes and a recent count. Keep diagnostic output independent from the state of live observations.
- `offline.py` builds HTML with a static template and selected observations. `web/local.js` validates and replays imported JSON. Run the unit suite with Node available when changing the vocabulary or reducer. The differential test checks the browser result against Python at every frame.

## Release builds

The portable builder is offline. Obtain the [official CPython 3.14.11 embeddable ZIP for Windows x64](https://www.python.org/downloads/release/python-31411/) separately. Verify its source and SHA-256. The builder checks the pinned input digest too.

```sh
python -B -m scripts.build_windows python-3.14.11-embed-amd64.zip --output dist
```

Use a fresh output directory. The builder includes an explicit list of application files, the unchanged Python runtime members and license, an offline demo and startup scripts. The separate SHA-256 file covers the portable ZIP and demo HTML. Check the extracted launchers on Windows, including a path with spaces. Keep build products and original runtime binaries out of Git.

For an optional wheel, use `python -m pip wheel . --no-deps -w dist` in a build environment with the packaging tools from `pyproject.toml`. Test the wheel outside the source tree before publishing.
