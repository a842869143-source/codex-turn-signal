<p align="center">
  <picture>
    <source media="(max-width: 900px) and (prefers-color-scheme: dark)" srcset="docs/showcase/signal-narrow-dark.svg">
    <source media="(max-width: 900px)" srcset="docs/showcase/signal-narrow.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/signal-dark.svg">
    <img src="docs/showcase/signal.svg" width="100%" alt="Turn Signal for Codex">
  </picture>
</p>

<h3 align="center">Did Codex start the task?</h3>

<p align="center">Check the last five minutes of local activity before you retry.</p>

<p align="center">
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-Demo.html"><picture><source media="(max-width: 378px)" srcset="docs/showcase/demo-small.svg"><img alt="Download the offline demo" src="docs/showcase/demo.svg"></picture></a>
  &nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-0.2.0-windows-x64.zip"><picture><source media="(max-width: 378px) and (prefers-color-scheme: dark)" srcset="docs/showcase/windows-small-dark.svg"><source media="(max-width: 378px)" srcset="docs/showcase/windows-small.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/showcase/windows-dark.svg"><img alt="Download for Windows x64" src="docs/showcase/windows.svg"></picture></a>
</p>

<p align="center">
  <a href="README.zh-CN.md"><strong>简体中文</strong></a> &nbsp;·&nbsp;
  <a href="docs/guide.md">Guide</a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/tag/v0.2.0">v0.2.0</a>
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

## The next 9 seconds

`00:23` **The queue clears.** No new input or turn is visible yet. Delivery is uncertain.<br>
`00:26` **The connection returns.** There's still no evidence that the task started.<br>
`00:32` **A new turn starts.** Check which message triggered it in Codex before sending again.

Download the [offline demo](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-Demo.html). Open the HTML file and choose **Retry after a disconnect**. Use ← and → to step through the events. All seven examples are synthetic. The demo never reads your Codex data.

## Check a live session

On Windows x64, extract the [portable ZIP](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/Turn-Signal-0.2.0-windows-x64.zip) and open `Start.cmd`. Select a session in the browser. Titles stay hidden until you click the eye icon.

- **Already sent it?** Choose **Last 5 min** and compare the recorded inputs and turn starts with the time you pressed Send. No earlier setup is needed.
- **About to send?** Choose **Mark before sending**. Wait for confirmation, then send in Codex. Leave the viewer at **Latest** to observe changes.
- **Still quiet?** After two minutes without recorded progress, check Codex for a running tool or a request for input. The local reader can miss short events and approval prompts.

The portable build includes Python. Its launch scripts are unsigned. [Verify the download](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.2.0/SHA256SUMS.txt) · [Reader limits](docs/trace-format.md#desktop-reader)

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
