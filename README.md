<p align="center">
  <picture>
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/signal-narrow-dark.svg">
    <source media="(max-width: 900px)" srcset="docs/showcase/signal-narrow.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/signal-dark.svg">
    <img src="docs/showcase/signal.svg" width="100%" alt="Turn Signal for Codex">
  </picture>
</p>

<h3 align="center">Did Codex start the task?</h3>

<p align="center">Check recent activity across sessions before you retry.</p>

<p align="center">
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/Turn-Signal-Demo.html"><picture><source media="(max-width: 378px)" srcset="docs/showcase/demo-small.svg"><img alt="Download the offline demo" src="docs/showcase/demo.svg"></picture></a>
  &nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/Turn-Signal-0.3.0-windows-x64.zip"><picture><source media="(max-width: 378px) and (prefers-color-scheme: dark)" srcset="docs/showcase/windows-small-dark.svg"><source media="(max-width: 378px)" srcset="docs/showcase/windows-small.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/showcase/windows-dark.svg"><img alt="Download for Windows x64" src="docs/showcase/windows.svg"></picture></a>
</p>

<p align="center">
  <a href="README.zh-CN.md"><strong>简体中文</strong></a> &nbsp;·&nbsp;
  <a href="docs/guide.md">Guide</a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/tag/v0.3.0">v0.3.0</a>
</p>

<p align="center">
  <picture>
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/overview-narrow-dark.webp">
    <source media="(max-width: 900px)" srcset="docs/showcase/overview-narrow.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/overview-dark.webp">
    <img alt="Seven simulated sessions with their status and timelines for queue, connection and turn events." src="docs/showcase/overview.webp" width="100%">
  </picture>
  <br>
  <sub>7 synthetic cases &nbsp;·&nbsp; No Codex data needed &nbsp;·&nbsp; <a href="docs/guide.md#find-a-send">Walkthrough</a></sub>
</p>

## Which session got my message?

Open the [offline demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/Turn-Signal-Demo.html), press <kbd>F</kbd> and select the second-to-last interval, `04:00–04:29`. Two sessions recorded an input. Only one started a new turn.

Choose **Retry after a disconnect** to land on the input at `04:27`. Press <kbd>Esc</kbd> twice to return to the overview, then open the same example for the full sequence.

## The next 9 seconds

On the original timeline, nine seconds pass between the queue clearing and the next turn starting.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/still-narrow-dark.webp">
    <source media="(prefers-reduced-motion: reduce) and (max-width: 900px)" srcset="docs/showcase/still-narrow.webp">
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/showcase/still-dark.webp">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/still.webp">
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/replay-narrow-dark.webp">
    <source media="(max-width: 900px)" srcset="docs/showcase/replay-narrow.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/replay-dark.webp">
    <img alt="Synthetic replay. The queue clears at 00:23. The connection returns at 00:26. A new turn starts at 00:32." src="docs/showcase/replay.webp" width="100%">
  </picture>
  <br>
  <sub>Simulated replay &nbsp;·&nbsp; <a href="docs/images/retry.png">Full view</a> &nbsp;·&nbsp; <a href="turnsignal/examples/retry.json">JSON</a></sub>
</p>

`00:23` **The queue clears.** No new input or turn is visible yet. Delivery is uncertain.<br>
`00:26` **The connection returns.** There's still no evidence that the task started.<br>
`00:32` **A new turn starts.** Check which message triggered it in Codex before sending again.

## Check your own sessions

Extract the [Windows x64 ZIP](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/Turn-Signal-0.3.0-windows-x64.zip) and open `Start.cmd`. Titles stay hidden until you click the eye icon.

- **Watching several tasks?** Press <kbd>O</kbd> for the overview. Star a session to keep it at the top. Press <kbd>U</kbd> to open the session with the latest unread change.
- **Already sent it?** Press <kbd>F</kbd> to compare sessions in a fixed five-minute snapshot. Pick an interval, then open a row.
- **About to send?** Select **Mark before sending**. Wait for confirmation, send in Codex and leave the viewer at **Latest**.
- **Long replay?** Press <kbd>M</kbd> to skip routine activity. Exports keep the entire selected trace.

The portable build includes Python. Its launch scripts are unsigned. [Verify the download](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/SHA256SUMS.txt) · [Reader limits](docs/trace-format.md#desktop-reader)

<details>
<summary><strong>Run from source with Python 3.10+ and SQLite</strong></summary>

From the repository root, run the demo or check compatibility and start the local reader. There are no third-party runtime dependencies.

```sh
python -m turnsignal demo
```

Stop the demo with **Ctrl+C** before starting the local viewer.

```sh
python -m turnsignal check
python -m turnsignal live
```

[Full guide](docs/guide.md) · [Replay and convert local logs](docs/guide.md#replay-from-the-terminal)

</details>

## Inside a replay

<p align="center">
  <picture>
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/event-narrow-dark.svg">
    <source media="(max-width: 900px)" srcset="docs/showcase/event-narrow.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/event-dark.svg">
    <img src="docs/showcase/event.svg" width="100%" alt="Example event [32, &quot;turn&quot;] means a new turn began 32 seconds into the replay.">
  </picture>
</p>

**Export trace** saves event types, order, source category and relative timing as [JSON](docs/trace-format.md) or a standalone HTML replay. It leaves out prompts, session titles, paths and raw commands. Review the file before sharing it. Timing patterns can still be recognizable.

Turn Signal reads local records without an API key. It never sends, approves or retries work. A new turn alone cannot identify a specific message.

[See the incident cases](docs/incidents.md) · [Contribute a synthetic trace](CONTRIBUTING.md) · [Security](SECURITY.md)

---

<p align="center"><sub>Turn Signal for Codex &nbsp;·&nbsp; <a href="LICENSE">MIT</a> &nbsp;·&nbsp; Independent community project, unaffiliated with OpenAI.</sub></p>
