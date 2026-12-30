# Turn Signal guide

[Back to the overview](../README.md) · [简体中文](guide.zh-CN.md) · [Incident library](incidents.md) · [Trace format](trace-format.md)

**Codex says a send failed. Did another turn already start?**

Turn Signal helps you check before retrying. It compares local records before and after a send, shows what changed in the queue, and turns the observations into a replay you can inspect without sharing a conversation. It never sends messages, approves actions or retries work.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/retry-dark.png">
  <img src="images/retry.png" alt="Simulated disconnect with a queue entry, a connection loss, a new turn and tool activity. The timeline, selected event and session state share a cursor.">
</picture>

## Try it in a minute

Download the [standalone demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-Demo.html) and open it in a browser. It contains seven synthetic incidents. It needs no account, network, server or Python installation.

Select **Compare 9 seconds**. A stays on the queue disappearing at `00:23`, B starts on the new turn at `00:32`. Use the arrow keys or click a marker to move B. The three visible records answer different questions.

| Time | What the record shows | What to do |
| --- | --- | --- |
| 00:23 | The queue entry disappeared. | Delivery is still uncertain. Check the original message. |
| 00:26 | The connection returned. | Look for activity in the task itself. |
| 00:32 | A new turn started after the checkpoint. | Hold off on retrying. Verify which message started it. |

You can also drop the [example JSON](../turnsignal/examples/retry.json) into your downloaded demo. The browser validates and replays it locally. The file must use the [Turn Signal schema](trace-format.md) and be at most 64 KiB. Use **Open trace** or search for that action to choose a file. Raw Codex logs must be [converted first](#replay-from-the-terminal).

### Compare two events

1. Click an event, then press `C` to pin it as A. Starting at **Latest** uses the checkpoint if present, otherwise the first observation.
2. Choose B with the chart, log or arrow keys. **Pin here** moves A to the cursor. The swap button exchanges A and B. Time runs from the earlier point to the later one whichever way you look.
3. Counts include events **after** the earlier observation **through** the later observation. The log includes both endpoints. `A–B only` restricts the list, never the saved JSON. If the points coincide, the log opens back up so you can choose B.
4. Press `C` again to finish. Comparing holds live refresh, marking and starring. Return to **Latest** with polling enabled to resume.

Equal timestamps keep their recorded order. Untimed traces show frame distance. A missing segment or a truncated history can lower the counts. A new turn and a queue entry can coexist and refer to different sends.

### Read the timeline

- Select a marker or a log entry to inspect the evidence **at that event**. A purple band marks a queue interval. The striped amber band marks a disconnect. Both require recorded start and end events.
- Press `+` or `-` to zoom around the selected event and `0` to reset. Click a numbered marker repeatedly to cycle through overlapping records, or use `←` and `→`.
- Playback advances by event at 0.5×, 1× or 2×. Traces without timestamps show event order only. Select **Latest** to return to the last observation.
- Press `M` for **Key events**. Playback and the arrow keys skip routine activity that leaves the state unchanged. The log’s search button narrows the list by time, event name or signal type. Press Enter in the search box to visit the first visible match. Close the filter to clear its text and type.
- Press `Ctrl+K` or `⌘ K` to find a session, time, event or command. Try `00:23` in the retry example. Use ↑ / ↓ and Enter to select a result, or Esc to close. Search uses visible names only. Press `/` to search the overview or sidebar.
- The viewer follows your system appearance until you change themes in the current tab. Open **How it works** for the shortcut list.

### Find a send

When several Codex windows are open, you may remember **when** you sent something but forget **where**. Press `F` in the overview or an example to compare input and turn-start times. This works without a checkpoint.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="showcase/finder-dark.webp">
  <img src="showcase/finder.webp" alt="A 30-second interval contains two inputs across two examples and one new turn. Both results use the same five-minute clock." width="100%">
</picture>

1. In the offline demo, select `04:00–04:29`, the second-to-last interval. The two results have one input each. Only **Retry after a disconnect** also has a turn start in that interval.
2. Click that row’s title. The replay opens on its last matching event at `04:27`. The examples are aligned so that they all end at `05:00`. This input occurs at `00:33` on the original example’s clock.
3. Press `Esc` to return to the same results. Select **Show all 5 min** to clear the interval or press `Esc` again to leave the snapshot. In Live, press `F` again to read a fresh window.

In Live the interval labels and event log use local time. Each row in the search spans the same five minutes. The regular overview gives each row its own time scale. Opening or exporting a result keeps that session’s entire five-minute record. Missing data, a new input or a turn boundary alone cannot identify a message. Check the original in Codex.

## Inspect your own session

**Windows x64** · Extract the **entire** [portable ZIP](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-0.4.0-windows-x64.zip) and open `Start.cmd`. Use `Demo.cmd` to inspect trace files without reading Codex, or `Check.cmd` for aggregate compatibility information. The portable build includes Python. Its launch scripts are unsigned. Check the [published SHA-256 values](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/SHA256SUMS.txt) against the downloaded files.

**From source** · Use Python 3.10 or newer with SQLite. The application has no third-party Python or JavaScript runtime dependencies. Run these commands from the repository root. Stop each server with **Ctrl+C** before switching modes.

```sh
python -m turnsignal demo
```

Check the local data, then start the live viewer.

```sh
python -m turnsignal check
python -m turnsignal check --details
python -m turnsignal live
```

The viewer opens a browser tab on `127.0.0.1` with an automatically chosen port. Add `--no-browser` to print the URL. The reader uses `CODEX_HOME` or `~/.codex`. Use `--home PATH` with `live` or `check` to select another trusted local data directory.

1. Two or more sessions open in **Session overview**. A single session opens directly. Press `O` for the overview. Titles stay hidden until you click the eye icon.
2. **Already sent it?** Open **Last 5 min**. Compare input and turn-start times in the event log against when you sent the message. Several inputs can belong to one turn. Return to Live to resume observation.
3. **About to send?** Click **Mark before sending** and wait for confirmation. Send in Codex. Leave the viewer open at **Latest**. One checkpoint follows one session until you clear it or stop the server.
4. **Need a second opinion?** Choose **Export trace**. Check the Markdown preview, then copy it or save a `.md` file. It describes the selection, final state and a short event list. Frame indices in brackets start at zero, as in the CLI. An HTML report reopens at the selected frame or A/B pair. JSON and HTML preserve all observations in the selected trace. Filters and search text are not carried over.

### Check data sources

Open **Check data sources** in Live, even with an empty session list. Check the catalog, turn history, message queue and goals independently. The same check is available as `Check.cmd --details` or `python -m turnsignal check --details`.

| Result | What to do |
| --- | --- |
| Readable, zero sessions | Check that you opened the intended Codex profile and that it has a recent eligible session. |
| Busy | Wait for writes to finish, then press **Check again**. |
| Not found or older format | Some stores only appear after first use. Check the corresponding activity in Codex. The reader skips the older JSON queue. |
| Partial access, unreadable or changed format | Check local read permissions and version compatibility. Leave the original databases intact. Missing observations cannot establish that a send failed. |

The diagnostic samples up to 24 eligible sessions. It returns only a count and fixed codes, without names, paths or IDs. A ready result describes the sample. It cannot certify every record. See [status and exit codes](trace-format.md#reader-diagnostics).

### Watch several sessions

Choose **Review** to see sessions that may need attention. The sort button moves these ahead of routine activity. Use the star to keep a session at the top even if it falls out of the most recent 24. A star never creates a send checkpoint. Stars and checkpoints are shared by tabs using the same local server. They disappear when the server stops or the thread leaves the eligible set.

The bell shows the last 40 observed changes in this tab, newest first. Press `U` to open the session with the latest unread change. Opening it marks its changes as read. The viewer only compares successive observations. The first sample establishes a baseline. The bell records detection time and does not send system notifications. Reloading the page clears the list.

The eye button requests titles without advancing a checkpoint or moving your replay cursor. Hide them again before sharing your screen. A temporary read failure keeps your choice. If the session leaves the list, choose another one explicitly. After a lost connection **Retry** reads the state again without repeating a mark, clear or star operation.

### Know what was measured

| Source | What it can show | Limits |
| --- | --- | --- |
| Live desktop reader | Latest turn, user-input changes, activity, queue, conflicting send/pause flags, active goals | Internal SQLite layouts vary. Separate files can update at different times. The reader cannot see all approval prompts or link changes. |
| Find a send / Last 5 min | Recorded input times and turn starts in a fixed window | Up to 64 of each per session. Missing rows cannot rule out a send. |
| [Codex exec JSONL](https://developers.openai.com/codex/noninteractive) | Turn lifecycle and item categories | Event order only. Silence in seconds cannot be inferred. |
| Timestamped rollout | Selected recorded actions, waits and turn boundaries | Coverage depends on the recorded event types. |
| Captured [app-server notifications](https://github.com/openai/codex/tree/main/codex-rs/app-server) | Explicit approval and input flags, environment connection events and work | One thread and environment per input. No live app-server connection. An environment connection says nothing about model connectivity. |

A new input or turn is **evidence of activity**. Confirm the specific message in Codex. A turn that shows no recorded progress for 120 seconds is labeled quiet. A tool may still be running. A finished turn can leave a goal or queued message active.

The live reader checks up to 24 recent unarchived sessions plus marked and starred sessions. It samples every four seconds while the Live view is at the latest frame. Background tabs, pauses, dialogs and replay can interrupt sampling. The latest 48 items of a long turn are shown with an omission marker. Missing evidence gets a warning. See [reader details and troubleshooting](trace-format.md#desktop-reader).

## Replay from the terminal

```sh
python -m turnsignal replay turnsignal/examples/retry.json --frame 4
python -m turnsignal replay turnsignal/examples/retry.json
```

The first command reports `unconfirmed` in the `receipt` field. The final frame reports `new_turn`. To reopen the demonstration at the two selected positions, write a new file using a UTF-8 shell such as Bash or PowerShell 7.4+.

```sh
python -m turnsignal html turnsignal/examples/retry.json --compare 4 --frame 6 > review.html
```

`--compare` sets A and `--frame` sets B. Both are zero-based indices, including a final snapshot after the last recorded event. With only `--frame`, the report opens at that event. Use a new output filename for each redirection. To convert a **single existing** JSONL stream, run

```sh
python -m turnsignal convert capture.jsonl > observation.turnsignal.json
python -m turnsignal replay observation.turnsignal.json
python -m turnsignal html observation.turnsignal.json > observation.html
```

## Privacy and scope

- The live adapter queries local SQLite metadata in read-only mode. It does not use an API key, read authentication files, drive the Codex UI, modify a proxy, or install a service. JSONL conversion reads the file you specify locally, including any sensitive content in that file.
- JSON carries a fixed event vocabulary, ordering, source category and relative timing. HTML can add one or two selected frame indices. Markdown describes the verdicts and a selection of those events. Titles, thread IDs, paths, prompts, raw commands, error text and absolute timestamps are excluded. Timing can still be recognizable. Review any export before sharing it.
- Use this on a trusted personal machine. Local programs or browser extensions might observe the viewer. Treat HTML as active content. For reports from others, prefer inspected JSON and open it in your own viewer. See [security notes](../SECURITY.md).

[CodexMonitor](https://github.com/Dimillian/CodexMonitor) helps manage sessions and workspaces. [Codex Auto Retry](https://github.com/sybxxx/codex-auto-retry) covers automatic recovery. [codex-replay](https://github.com/CarloWood/codex-replay) makes conversations browsable. Turn Signal focuses on the decision immediately before a retry and the evidence a maintainer can review afterward. [Design choices and public incident reports](incidents.md).

## Contributing

Run `python -m unittest discover -s tests`. A useful first contribution is a short, synthetic trace with the expected verdict before and after a single event. See [CONTRIBUTING.md](../CONTRIBUTING.md) for tests and release builds. Please keep actual session files out of issues and pull requests.

Independent community project. No affiliation with OpenAI. [MIT license](../LICENSE).
