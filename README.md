<p align="center">
  <picture>
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/signal-narrow-dark.svg">
    <source media="(max-width: 900px)" srcset="docs/showcase/signal-narrow.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/signal-dark.svg">
    <img src="docs/showcase/signal.svg" width="100%" alt="Turn Signal for Codex">
  </picture>
</p>

<h3 align="center">Did Codex start the task?</h3>

<p align="center">Check activity before you retry.</p>

<p align="center">
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-Demo.html"><picture><source media="(max-width: 378px)" srcset="docs/showcase/demo-small.svg"><img alt="Download the offline demo" src="docs/showcase/demo.svg"></picture></a>
  &nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-0.4.0-windows-x64.zip"><picture><source media="(max-width: 378px) and (prefers-color-scheme: dark)" srcset="docs/showcase/windows-small-dark.svg"><source media="(max-width: 378px)" srcset="docs/showcase/windows-small.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/showcase/windows-dark.svg"><img alt="Download for Windows x64" src="docs/showcase/windows.svg"></picture></a>
</p>

<p align="center">
  <a href="README.zh-CN.md"><strong>简体中文</strong></a> &nbsp;·&nbsp;
  <a href="docs/guide.md">Guide</a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/tag/v0.4.0">v0.4.0</a>
</p>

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

## What changed in those 9 seconds?

Open the [offline demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-Demo.html) and choose **Compare 9 seconds**. A marks the moment the queue cleared. Press <kbd>←</kbd> to move B back to the reconnect, then <kbd>→</kbd> to see why the advice changes.

`00:23` **The queue clears.** No new input or turn is visible yet. Delivery is uncertain.<br>
`00:26` **The connection returns.** There's still no evidence that the task started.<br>
`00:32` **A new turn starts.** Check which message triggered it in Codex before sending again.

## Which session got my message?

Remember roughly when you sent it? Press <kbd>F</kbd> to compare the last five minutes across sessions. Select `04:00–04:29` in the demo. Two sessions recorded an input. Only **Retry after a disconnect** started a new turn.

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

## Check your own sessions

Extract the [Windows x64 ZIP](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-0.4.0-windows-x64.zip) and open `Start.cmd`. Titles stay hidden until you click the eye icon.

- **Watching several tasks?** Press <kbd>O</kbd> for the overview, star the important ones and press <kbd>U</kbd> for the latest unread change.
- **About to send?** Select **Mark before sending**, wait for confirmation, send in Codex and leave the viewer at **Latest**.
- **Looking for a specific moment?** Press <kbd>Ctrl</kbd> + <kbd>K</kbd> to find a time, session or command. Press <kbd>C</kbd> to pin A and select a second event.
- **Missing activity?** Use **Check data sources** to inspect the list, history, queue and goals independently. Check in Codex when records are missing.

The portable build includes Python. Its launch scripts are unsigned. [Verify the download](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/SHA256SUMS.txt) · [Reader limits](docs/trace-format.md#desktop-reader)

<details>
<summary><strong>Run from source with Python 3.10+ and SQLite</strong></summary>

From the repository root, run the demo or check compatibility and start the local reader. There are no third-party runtime dependencies.

```sh
python -m turnsignal demo
```

Stop the demo with **Ctrl+C** before starting the local viewer.

```sh
python -m turnsignal check --details
python -m turnsignal live
```

[Full guide](docs/guide.md) · [Replay and convert local logs](docs/guide.md#replay-from-the-terminal)

</details>

## Share the moment that changed the diagnosis

<p align="center">
  <picture>
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/event-narrow-dark.svg">
    <source media="(max-width: 900px)" srcset="docs/showcase/event-narrow.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/event-dark.svg">
    <img src="docs/showcase/event.svg" width="100%" alt="Example event [32, &quot;turn&quot;] means a new turn began 32 seconds into the replay.">
  </picture>
</p>

Use **Export trace** to save a Markdown summary of the selected and final states, or send a trusted reviewer an HTML replay that opens at A and B. To inspect someone else’s [JSON](docs/trace-format.md), drop it into your own copy of the demo, even offline.

JSON and HTML include the full trace. Exports omit prompts, session titles, paths and raw commands. Timing can still reveal patterns. Review the file before sharing.

Turn Signal reads local records without an API key. It never sends, approves or retries work. A new turn alone cannot identify a specific message.

[See the incident cases](docs/incidents.md) · [Contribute a synthetic trace](CONTRIBUTING.md) · [Security](SECURITY.md)

---

<p align="center"><sub>Turn Signal for Codex &nbsp;·&nbsp; <a href="LICENSE">MIT</a> &nbsp;·&nbsp; Independent community project, unaffiliated with OpenAI.</sub></p>
