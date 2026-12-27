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

The optional browser test uses Node.js, Playwright and a local Chromium browser. With the `playwright` package resolvable by Node and a matching browser already installed, run `node scripts/browser-test.cjs`. Set `TURN_SIGNAL_CHANNEL=msedge` for installed Edge. The test uses `python` from PATH by default. Set `TURN_SIGNAL_PYTHON` to test another interpreter, including the unpacked portable runtime. Set `TURN_SIGNAL_ARTIFACTS` to an existing directory to capture light and dark screenshots of synthetic examples.

The browser checks cover both languages, the narrow sidebar, theme switching, playback, sorting, zoom, concurrent events and untimed traces. They also verify that the exported files omit the test conversation, that offline pages work with networking disabled and that the live viewer loads the shipped assets.

## Boundaries worth preserving

- Readers normalize local observations in `desktop.py` and `stream.py`. No remote client or send path is needed.
- `checkpoint.py` compares two observations from one thread. It must not mistake an older turn for a new submission.
- `trace.py` validates a closed schema and reduces it without clocks, files, network access or random choices. Data gaps should remain visible.
- `monitor.py` keeps private thread IDs local to one process. The browser sees short numbers and, only when requested, titles. Shared traces omit both.
- `offline.py` builds HTML with embedded assets from the same data and replay code. It does not embed raw browser state.

## Release builds

The portable builder is offline. Obtain the [official CPython 3.14.11 embeddable ZIP for Windows x64](https://www.python.org/downloads/release/python-31411/) separately. Verify its source and SHA-256. The builder checks the pinned input digest too.

```sh
python -B -m scripts.build_windows python-3.14.11-embed-amd64.zip --output dist
```

Use a fresh output directory. The builder includes an explicit list of application files, the unchanged Python runtime members and license, an offline demo and startup scripts. The separate SHA-256 file covers the portable ZIP and demo HTML. Check the extracted launchers on Windows, including a path with spaces. Keep build products and original runtime binaries out of Git.

For an optional wheel, use `python -m pip wheel . --no-deps -w dist` in a build environment with the packaging tools from `pyproject.toml`. Test the wheel outside the source tree before publishing.
