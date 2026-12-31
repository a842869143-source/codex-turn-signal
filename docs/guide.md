# Turn Signal guide

[Back to the overview](../README.md) · [简体中文](guide.zh-CN.md) · [Incident library](incidents.md) · [Trace format](trace-format.md)

**Did Codex start the task?** Check the queue, input and turn records before you retry. Turn Signal reads local signals and leaves all actions in Codex to you.

[Review several sessions](#review-queue) · [Find a send](#find-a-send) · [Run on Windows](#inspect-your-own-session) · [Write a report](#write-a-report)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/retry-dark.png">
  <img src="images/retry.png" alt="Simulated disconnect with a queue entry, a connection loss, a new turn and tool activity. The timeline, selected event and session state share a cursor.">
</picture>

## Try it in a minute

Download the [standalone demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.5.0/Turn-Signal-Demo.html). Open it in a browser, even offline. The seven simulated examples need no account, local data or Python.

1. Press `I`. Five of the seven examples need review. Select **Stuck in the queue** to see a message marked both sending and paused.
2. Press `E` to check it off. Four remain. Click **Undo last action** to bring it back, then `Esc` to return to the overview.
3. Select **Compare 9 seconds**. A marks the queue entry disappearing at `00:23`. B starts at `00:32`. Press `←` once to see what was known when the connection returned, then `→` to see the next turn.

| Time | What the record shows | What to do |
| --- | --- | --- |
| 00:23 | The queue entry disappeared. | Delivery is still uncertain. Check the original message. |
| 00:26 | The connection returned. | Look for activity in the task itself. |
| 00:32 | A new turn started after the checkpoint. | Hold off on retrying. Verify which message started it. |

### Review queue

Press `I` in the overview or a session. The queue groups warnings and new changes into one row per session. The **Alerts** tab still shows warnings after you check them off.

| Task | Use |
| --- | --- |
| Preview the next or previous item | `J` or `K`. Preview advice and recent events without marking changes read. |
| Inspect the evidence | Select a marker or press `Enter` on the selected row. `Esc` returns to the queue. |
| Finish reviewing the current signal | `E` or **Reviewed, next**. Moves the item to **Reviewed**. |
| Come back later | Choose 5, 15 or 30 minutes and select **Snooze**. Use **Return to queue** in **Later** or **Reviewed** to bring an item back. |
| Return to the overview | `Esc` while the queue is open. |

**Unread and reviewed are separate.** Opening a live session marks its changes read. Checking off a session keeps its unread count intact. New input, another turn or a state change can bring a reviewed or snoozed session back early. Reloading this tab clears decisions and timers. The viewer sends no system notifications.

**Handoff summary** groups pending items by reason and includes suggested next steps. Its total covers all sessions, including those that never needed review. Preview the Markdown before you copy or save it. It omits titles, filenames, IDs, individual events and timestamps.

### Local traces

Choose **Open trace** or drop files into the demo. Try [retry.json](../turnsignal/examples/retry.json) and [blocked.json](../turnsignal/examples/blocked.json) together.

- One file opens a timeline. **2–12 files** open a collection numbered in the order received. Search by number or source, star a trace or press `I` to review the warnings. Each timeline uses its own clock.
- Each file must be a [Turn Signal v1 trace](trace-format.md) of at most **64 KiB and 512 events**. If one fails, the viewer gives its position and keeps the current collection. [Convert raw JSONL first](#replay-from-the-terminal).
- Filenames stay hidden. **Export trace** saves only the open trace. **Close collection**, a successful replacement or a reload clears the collection and its stars and review choices. In the standalone demo the entire process works offline.

### Compare two events

1. Select an event and press `C` to pin A. Starting from **Latest** uses the send checkpoint if there is one, otherwise the first event.
2. Choose B from the chart, log or arrow keys. **Pin here** moves A to the cursor. Use the swap button to exchange A and B.
3. Counts start **after** the earlier frame and include the later one. The event list includes both. **A–B only** narrows the list and leaves exports intact. The full list returns when A and B coincide.
4. Press `C` again to finish. Live refresh, marking and starring pause during comparison. Return to **Latest** with polling enabled to resume.

Ties keep their recorded order. Untimed traces show frame distance. Gaps can lower the counts. A new turn and a queue entry can refer to different messages.

### Read the timeline

- Select a marker or event to inspect the evidence at that point. Purple bands show queue intervals. Striped amber bands show disconnects. Each needs a recorded start and end.
- Zoom with `+` or `-` and reset with `0`. Click a numbered marker repeatedly to cycle through nearby events. Use `←` or `→` to step through the log, or play at 0.5×, 1× or 2×. **Latest** jumps to the final frame.
- Use `M` for **Key events** to skip routine activity. Filter the log by event, time or type and press `Enter` for the first match. Closing the filter clears it.
- To search across sessions, press `/` in the live, demo or local collection overview. Try `disconnect`, `approval`, `00:26` or a step number like `#7`. Press `Enter` to open the first result at its latest matching event, if any. You can also select a marker directly. This searches loaded events, visible names and statuses. In **Find a send**, the search box filters by visible name only.
- Press `Ctrl+K` or `⌘ K` for sessions, commands and events in the current trace. Try `00:23`, then `↑`, `↓` and `Enter`. Press `Esc` to close. Open **How it works** for all shortcuts. Theme changes apply to this tab.

### Find a send

Remember **when** you sent a message but forget **where**? Press `F` in Live or the demo to compare inputs and turn starts across the listed sessions. No checkpoint required.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="showcase/finder-dark.webp">
  <img src="showcase/finder.webp" alt="A 30-second interval contains two inputs across two examples and one new turn. Both results use the same five-minute clock." width="100%">
</picture>

1. In the offline demo, select `04:00–04:29`, the second-to-last interval. The two results have one input each. Only **Retry after a disconnect** also has a turn start in that interval.
2. Click that row’s title. The replay opens on its last matching event at `04:27`. The examples are aligned so that they all end at `05:00`. This input occurs at `00:33` on the original example’s clock.
3. Press `Esc` to return to the same results. **Show all 5 min** clears the interval. Press `Esc` again to leave the snapshot.

**Looking further back in Live?** Use the arrows or time menu to check the past hour in twelve five-minute windows. For a send 17 minutes before your first scan, pick **15–20 min ago**. The demo has only its original five minutes. **Last 5 min** in a single live session also covers just one window.

- All rows share one local clock. The newest window includes the capture second. A send exactly on a boundary belongs to the newer window, so it appears once.
- Earlier windows load on demand and stay fixed once viewed. Select **Start from now** to refresh if the session list changes or the first scan is over five minutes old.
- Exporting a result keeps that session’s full five-minute trace with relative times only. A timestamp alone cannot identify a message. Verify it in Codex.

## Inspect your own session

Extract the **entire** [Windows x64 ZIP](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.5.0/Turn-Signal-0.5.0-windows-x64.zip). Python is included. The scripts are unsigned. Check the [published SHA-256 values](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.5.0/SHA256SUMS.txt) before running them.

| Open | What happens |
| --- | --- |
| `Start.cmd` | Opens Live in your browser. Keep the terminal open. `Ctrl+C` stops the service. |
| `Demo.html` | Opens examples or your JSON files offline. |
| `Demo.cmd` | Serves the examples locally without reading Codex data. |
| `Check.cmd` | Checks compatibility. Add `--details` in the terminal to inspect each source. |

With two or more sessions you start in **Session overview**. A single session opens directly. Press `O` for the overview. Titles stay hidden until you click the eye icon.

- **Already sent it?** Choose **Last 5 min** in a session. Compare input and turn times with the send time. A turn can have several inputs. Choose **Back to live** to resume.
- **About to send?** Select **Mark before sending** and wait for confirmation. Send in Codex and leave the viewer at **Latest**. Check whether a new turn began or the existing one received input.
- **Reporting an issue?** Select **Export trace**. Markdown includes the selection, final state and a short event list. Brackets show zero-based frame indices. HTML reopens at the selected frame or A/B pair. JSON and HTML preserve the full trace, omitting search text and filters.

### Check data sources

Choose **Check data sources** even if Live is empty. Run the same check with `Check.cmd --details` or `python -m turnsignal check --details`.

| Result | What to do |
| --- | --- |
| Readable, zero sessions | Check your Codex profile for an eligible, unarchived session. |
| Busy | Wait for writes to finish, then select **Check again**. |
| Not found or older format | Some stores appear after first use. The reader skips the older JSON queue. Check Codex directly. |
| Partial, unreadable or incompatible | Check permissions and version compatibility. Leave the original databases intact. |

The check samples up to 24 sessions across the catalog, turn history, queue and goals. It returns counts and [status codes](trace-format.md#reader-diagnostics) only. Even a readable source can have missing records.

### Watch several sessions

- **Star** a session to follow it beyond the latest 24. Priority sorting puts alerts first, then stars within each level. Tabs on the same server share stars and checkpoints until the server stops or the session leaves the eligible set.
- The **bell** keeps the latest 40 changes since this tab’s first scan. Times show when changes were detected. Three unread changes in one session count as three on the bell and one under **Unread**. Press `U` to open the latest unread session still listed. **Mark all read** leaves [review decisions](#review-queue) alone. Reloading clears the change list.
- The **eye** shows titles without moving your cursor or checkpoint. Hide them before sharing your screen.
- A failed read preserves your selection. If the session leaves the list, choose another one. **Retry** reads state again without repeating a mark, clear or star.

### Know what was measured

| Source | What it can show | Limits |
| --- | --- | --- |
| Live desktop reader | Latest turn, user-input changes, activity, queue, conflicting send/pause flags, active goals | Internal SQLite layouts vary. Separate files can update at different times. The reader cannot see all approval prompts or link changes. |
| Find a send / Last 5 min | Recorded input times and turn starts in a fixed window | Up to 64 of each per session per five-minute window. Missing rows cannot rule out a send. |
| [Codex exec JSONL](https://developers.openai.com/codex/noninteractive) | Turn lifecycle and item categories | Event order only. Silence in seconds cannot be inferred. |
| Timestamped rollout | Selected recorded actions, waits and turn boundaries | Coverage depends on the recorded event types. |
| Captured [app-server notifications](https://github.com/openai/codex/tree/main/codex-rs/app-server) | Explicit approval and input flags, environment connection events and work | One thread and environment per input. No live app-server connection. An environment connection says nothing about model connectivity. |

A **quiet** turn has gone 120 seconds without recorded progress. A tool may still be running. A goal or queued message can outlast the turn.

Live checks the 24 most recent eligible sessions plus marked or starred ones. At **Latest**, it samples about every four seconds. Background tabs, pauses, dialogs and replay can delay checks. Long turns show the latest 48 items with an omission marker. See [reader limits](trace-format.md#desktop-reader).

## Replay from the terminal

From the repository root, use Python 3.10 or newer with SQLite. No third-party dependencies are needed to run the app. Try the examples, then stop the local server with `Ctrl+C`.

```sh
python -m turnsignal demo
```

To inspect your own sessions, run the following commands.

```sh
python -m turnsignal check
python -m turnsignal check --details
python -m turnsignal live
```

The viewer uses `127.0.0.1` with a free port. Add `--no-browser` to `live` or `demo` to print the URL. The reader uses `CODEX_HOME` or `~/.codex`. To choose another trusted directory, pass `--home PATH` to `live` or `check`.

Replay a single example without a server.

```sh
python -m turnsignal replay turnsignal/examples/retry.json --frame 4
python -m turnsignal replay turnsignal/examples/retry.json
```

The example’s `receipt` changes from `unconfirmed` at frame 4 to `new_turn` by the final frame. To share the comparison, write a new file using a UTF-8 shell such as Bash or PowerShell 7.4+.

```sh
python -m turnsignal html turnsignal/examples/retry.json --compare 4 --frame 6 > review.html
```

`--compare` sets A and `--frame` sets B. Both are zero-based. The last frame is a snapshot after the recorded events. With only `--frame`, the page opens at that event. Choose a new filename for each redirection.

For a single existing [JSONL stream](trace-format.md#converting-jsonl), convert it locally and keep the original private.

```sh
python -m turnsignal convert capture.jsonl > observation.turnsignal.json
python -m turnsignal replay observation.turnsignal.json
python -m turnsignal html observation.turnsignal.json > observation.html
```

### Write a report

Use `report` to summarize **one v1 trace** without opening a browser or reading the local session list. The first command prints English Markdown. The second prints a structured summary with Chinese labels.

```sh
python -m turnsignal report turnsignal/examples/retry.json --compare 4 --frame 6
python -m turnsignal report turnsignal/examples/retry.json --compare 4 --frame 6 --format json --lang zh
```

The example shows 9 seconds, no new inputs, one turn and one reconnect. The advice refers to B. The final snapshot appears separately. Omit `--frame` to select the final snapshot or `--compare` to skip the comparison.

- Use `-` in place of the input path for standard input. The same 64 KiB and 512-event limits apply. Invalid files or indices return exit code `2`.
- `--lang en` and `--format markdown` are the defaults. Redirect the UTF-8 output to a new file to keep it. `--format json` generates a [`turn-signal-report/1` summary](trace-format.md#issue-reports) for scripts, with up to 14 evidence entries. The viewer only opens the original `turn-signal/1` trace.

Using the Windows ZIP? Open PowerShell in the extracted folder and run the bundled Python.

```powershell
.\runtime\python.exe -m turnsignal report .\runtime\turnsignal\examples\retry.json --compare 4 --frame 6
```

## Privacy and scope

- Live reads local SQLite metadata. It uses no API key or authentication files, never drives Codex and installs no service. JSONL conversion reads the raw file you choose locally.
- Replay JSON preserves event types, order, source and relative timing. HTML can add one or two frame indices. Reports may excerpt events. Exports exclude titles, IDs, paths, prompts, raw commands, error text and absolute times. Timing patterns may still be recognizable.
- Use a trusted computer. Other local programs or extensions may observe the viewer. Inspect exports before sharing. Open HTML only from trusted sources. For other reports, open inspected JSON in your own viewer. [Security notes](../SECURITY.md).

[CodexMonitor](https://github.com/Dimillian/CodexMonitor) helps manage sessions and workspaces. [Codex Auto Retry](https://github.com/sybxxx/codex-auto-retry) covers automatic recovery. [codex-replay](https://github.com/CarloWood/codex-replay) makes conversations browsable. Turn Signal focuses on the decision immediately before a retry and the evidence a maintainer can review afterward. [Design choices and public incident reports](incidents.md).

## Contributing

Run `python -m unittest discover -s tests`. A useful first contribution is a short, synthetic trace with the expected verdict before and after a single event. See [CONTRIBUTING.md](../CONTRIBUTING.md) for tests and release builds. Please keep actual session files out of issues and pull requests.

Independent community project. No affiliation with OpenAI. [MIT license](../LICENSE).
