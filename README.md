# Turn Signal for Codex

[简体中文](README.zh-CN.md) · [Windows x64](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-0.2.0-windows-x64.zip) · [Offline demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-Demo.html) · [Release notes](https://github.com/a842869143-source/codex-turn-signal/releases) · [Trace format](docs/trace-format.md)

**Codex says a send failed. Did another turn already start?**

Turn Signal helps you check before retrying. It compares local records before and after a send, shows what changed in the queue, and turns the observations into a replay you can inspect without sharing a conversation. It never sends messages, approves actions or retries work.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/retry-dark.png">
  <img src="docs/images/retry.png" alt="Simulated disconnect with a queue entry, a connection loss, a new turn and tool activity. The timeline, selected event and session state share a cursor.">
</picture>

## Try it in a minute

Download the [standalone demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-Demo.html) and open it in a browser. It contains seven synthetic incidents. It needs no account, network, server or Python installation.

Select **Retry after a disconnect**. Use the event log, timeline or left and right arrow keys to inspect three moments in the same incident.

| Time | What the record shows | What to do |
| --- | --- | --- |
| 00:23 | The queue entry disappeared. | Delivery is still uncertain. Check the original message. |
| 00:26 | The connection returned. | Look for activity in the task itself. |
| 00:32 | A new turn started after the checkpoint. | Hold off on retrying. Verify which message started it. |

The same sequence is a [small JSON file](turnsignal/examples/retry.json). A maintainer can replay a report, change one event in a synthetic copy and add a regression test. [Walk through the cases](docs/incidents.md).

### Read the timeline

- Select a marker or a log entry to inspect the evidence **at that event**. The purple band marks a queue interval. The striped amber band marks a disconnect. Both require recorded start and end events.
- Press `+` or `-` to zoom around the selected event and `0` to reset. Click a numbered marker repeatedly to cycle through overlapping records, or use `←` and `→`.
- Playback advances by event at 0.5×, 1× or 2×. Traces without timestamps show event order only. Select **Latest** to return to the last observation.
- Press `/` to search the sidebar. The viewer follows your system appearance until you switch themes in the current tab. Open **How it works** for the full shortcut list.

## Inspect your own session

**Windows x64** · Extract the **entire** [portable ZIP](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-0.2.0-windows-x64.zip) and open `Start.cmd`. Use `Demo.cmd` to inspect trace files without reading Codex, or `Check.cmd` for aggregate compatibility information. The portable build includes Python. Its launch scripts are unsigned. Check the [published SHA-256 values](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/SHA256SUMS.txt) against the downloaded files.

**From source** · Use Python 3.10 or newer with SQLite. The application has no third-party Python or JavaScript runtime dependencies. Run these commands from the repository root.

```sh
python -m turnsignal demo
```

Stop the demo with **Ctrl+C**. To check your local data and start the live viewer, run

```sh
python -m turnsignal check
python -m turnsignal live
```

The viewer opens a browser tab on `127.0.0.1` with an automatically chosen port. Add `--no-browser` to print the URL. The reader uses `CODEX_HOME` or `~/.codex`. Use `--home PATH` with `live` or `check` to select another trusted local data directory.

1. Select a session. Titles are hidden until you click the eye icon.
2. **Already sent it?** Open **Last 5 min**. Compare input and turn-start times in the event log against when you sent the message. Several inputs can belong to one turn. Return to Live to resume observation.
3. **About to send?** Click **Mark before sending** and wait for confirmation. Send in Codex. Leave the viewer open at **Latest**. One checkpoint follows one session until you clear it or stop the server.
4. **Need a second opinion?** Open **Export trace**. Inspect the JSON, copy a short issue summary, or save a standalone HTML replay. The local app opens Turn Signal JSON files via **Open trace** or drag and drop.

### Know what was measured

| Source | What it can show | Limits |
| --- | --- | --- |
| Live desktop reader | Latest turn, user-input changes, activity, queue, conflicting send/pause flags, active goals | Internal SQLite layouts vary. Separate files can update at different times. The reader cannot see all approval prompts or link changes. |
| Last 5 min | Recorded input times and turn starts in a fixed window | Up to 64 of each. Missing rows cannot rule out a send. |
| [Codex exec JSONL](https://developers.openai.com/codex/noninteractive) | Turn lifecycle and item categories | Event order only. Silence in seconds cannot be inferred. |
| Timestamped rollout | Selected recorded actions, waits and turn boundaries | Coverage depends on the recorded event types. |
| Captured [app-server notifications](https://github.com/openai/codex/tree/main/codex-rs/app-server) | Explicit approval and input flags, environment connection events and work | One thread and environment per input. No live app-server connection. An environment connection says nothing about model connectivity. |

A new input or turn is **evidence of activity**. Confirm the specific message in Codex. A turn that shows no recorded progress for 120 seconds is labeled quiet. A tool may still be running. A finished turn can leave a goal or queued message active.

The live reader checks up to 24 recent unarchived sessions plus marked sessions. It samples every four seconds while the Live view is at the latest frame. Background tabs, pauses, dialogs and replay can interrupt sampling. The latest 48 items of a long turn are shown with an omission marker. Missing evidence gets a warning. See [reader details and troubleshooting](docs/trace-format.md#desktop-reader).

## Replay from the terminal

```sh
python -m turnsignal replay turnsignal/examples/retry.json --frame 4
python -m turnsignal replay turnsignal/examples/retry.json
```

The first command reports `unconfirmed` in the `receipt` field. The final frame reports `new_turn`. These commands read only the supplied file. To convert a **single existing** JSONL stream, use a UTF-8 shell such as Bash or PowerShell 7.4+ with a new output filename.

```sh
python -m turnsignal convert capture.jsonl > observation.turnsignal.json
python -m turnsignal replay observation.turnsignal.json
python -m turnsignal html observation.turnsignal.json > observation.html
```

## Privacy and scope

- The live adapter queries local SQLite metadata in read-only mode. It does not use an API key, read authentication files, drive the Codex UI, modify a proxy, or install a service. JSONL conversion reads the file you specify locally, including any sensitive content in that file.
- Exports carry a fixed event vocabulary, ordering, source category and relative timing. Titles, thread IDs, file paths, prompts, raw commands, error text and absolute timestamps are excluded. Timing patterns can be recognizable. Review any export before sharing it.
- Use this on a trusted personal machine. Local programs or browser extensions might observe the viewer. Treat HTML as active content. For reports from others, prefer inspected JSON and open it in your own viewer. See [security notes](SECURITY.md).

[CodexMonitor](https://github.com/Dimillian/CodexMonitor) helps manage sessions and workspaces. [Codex Auto Retry](https://github.com/sybxxx/codex-auto-retry) covers automatic recovery. [codex-replay](https://github.com/CarloWood/codex-replay) makes conversations browsable. Turn Signal focuses on the decision immediately before a retry and the evidence a maintainer can review afterward. [Design choices and public incident reports](docs/incidents.md).

## Contributing

Run `python -m unittest discover -s tests`. A useful first contribution is a short, synthetic trace with the expected verdict before and after a single event. See [CONTRIBUTING.md](CONTRIBUTING.md) for tests and release builds. Please keep actual session files out of issues and pull requests.

Independent community project. No affiliation with OpenAI. [MIT license](LICENSE).
