# A retry decision, one event at a time

[Home](../README.md) · [中文说明](../README.zh-CN.md) · [Trace format](trace-format.md)

A user who sees a failed send has two risks. Retrying can start the same work twice. Waiting can waste time when the agent needs a decision. The useful question is what changed in that particular session after the attempt.

Turn Signal grew from a Windows task manager for long-running coding sessions. It carries forward the checks for old turns, queued follow-ups, goals and uncertain delivery. The public tool has no send path. It leaves control of the conversation with the user.

## What shaped the design

The links below are reports from users of Codex. The fixtures model the decisions raised by those reports. They use invented sequences and timings. They do not recreate the reporters' machines, establish the cause of an upstream bug or demonstrate that it has been fixed.

| Report | Response in Turn Signal | Falsifiable check |
| --- | --- | --- |
| [Windows shows a failed send and retry can duplicate work](https://github.com/openai/codex/issues/52012) | Establish a per-session checkpoint before sending. Inspect new input and turn changes separately. | [Retry](../turnsignal/examples/retry.json) leaves the receipt uncertain at 00:23. Only the turn event at 00:32 makes it `new_turn`. |
| [Expired message still marked sending](https://github.com/openai/codex/issues/67009) | Look for a queue item reporting both sending and a pause reason. Warn while those flags coexist. | [Blocked](../turnsignal/examples/blocked.json) ends in `conflict`. [The checkpoint tests](../tests/test_checkpoint.py) also clear that flag while another message remains. |
| [Stalls after a successful WebSocket reconnect](https://github.com/openai/codex/issues/67685) | Track link events separately from work. SQLite alone cannot capture that WebSocket. | [Silence](../turnsignal/examples/silence.json) ends at 03:29 with 03:06 since the last tool event, even though the last reconnect was at 02:43. |
| [Pending requests across restarts](https://github.com/openai/codex/issues/42622) | Give explicit wait flags priority over a quiet interval. A reconnect cannot resolve an approval request. | [Approval](../turnsignal/examples/approval.json) remains pending. [Notification tests](../tests/test_stream.py) show how an explicit flag change ends the wait. |
| [An active task is hard to find in a crowded sidebar](https://github.com/openai/codex/issues/33730) | Keep starred sessions in the overview while the viewer runs. | Star one session, insert 26 newer synthetic sessions and check that the older one remains visible. Archive it and it should disappear. |
| [A queued input can remain after an interrupted turn](https://github.com/openai/codex/issues/58421) | Show queue presence separately from the last turn. | In the [blocked example](../turnsignal/examples/blocked.json), check that the ended turn and remaining queue are both visible. |

Three more traces test situations that can look alike in a session list.

| Example | Last known turn | Delivery evidence |
| --- | --- | --- |
| [Missing queue entry](../turnsignal/examples/vanished.json) | The previous turn ended. | The queue cleared. No later input or turn is visible. Verify the message. |
| [New input mid-turn](../turnsignal/examples/same-turn.json) | The same turn ended after a new input. | A retry could duplicate the input even though there was no new turn. |
| [Usage limit reached](../turnsignal/examples/limit.json) | A usage-limit event is recorded. | Check the limit and partial work. No availability time is inferred. |

## Reproduce a difference locally

From the repository root, run this Python snippet. It removes a single event in memory. No files or Codex sessions are changed.

```python
from turnsignal.monitor import example
from turnsignal.trace import replay

case = example("retry")
print(replay(case)[-1]["receipt"])       # new_turn
case["events"].remove([32, "turn"])
print(replay(case)[-1]["receipt"])       # new_input
```

The message at 00:33 is still visible, so the appropriate advice is still to check Codex before sending again. Even a correct change detector cannot attribute an event to a particular prompt when a second client, another user, or a background goal can advance the same session.

## Finding a send across sessions

The offline library aligns the seven example endings at five minutes. Press `F` and select `04:00–04:29`. The two inputs in that interval belong to **different sessions**. A turn start in one session is never evidence for delivery in the other. Open either result and export it. The export should contain only that session's complete five-minute trace.

## Compare two observations

Open **Compare 9 seconds** or generate the same selection from the repository root.

```sh
python -m turnsignal html turnsignal/examples/retry.json --compare 4 --frame 6 > review.html
```

Frame 4 has an uncertain receipt. Frame 6 contains a new turn. The interval has one reconnect and one new turn but zero new inputs. Move right once to see the input at `00:33`. A turn alone cannot identify the original message. The report opens at `00:32` and retains the rest of the trace through `01:06`.

## How this fits with other tools

- [Orca](https://github.com/stablyai/orca) makes workspaces reachable from one search. [OpenCode](https://opencode.ai/docs/tui/) surfaces commands for the current view. Here `Ctrl+K` can open a visible session, move to a timestamp or find an action. A checkpoint still requires a deliberate click.
- [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer) connects a selected time span with an event list. Turn Signal uses indices so that two events within one second can be compared. Its range filter leaves the underlying trace intact.

- [CodexMonitor](https://github.com/Dimillian/CodexMonitor) provides a workspace and session manager. Use Turn Signal alongside a client when you need a separate record of a disputed send.
- [cmux](https://github.com/manaflow-ai/cmux) brings agent notifications into a terminal workspace. Turn Signal keeps an in-tab list of observed state changes. Opening an entry takes you to the session without sending a command.
- [MLflow’s trace viewer](https://mlflow.org/docs/latest/genai/tracing/observe-with-traces/ui/) connects a results list to a detailed timeline. Here the time filter narrows the list while leaving the original observation window intact.
- [Codex Auto Retry](https://github.com/sybxxx/codex-auto-retry) supports retrying interrupted work. Turn Signal lets a person examine whether repeating the work might be harmful.
- [codex-replay](https://github.com/CarloWood/codex-replay) renders conversations for browsing. Turn Signal's JSON is deliberately small enough to review line by line, with a fixed vocabulary and no message text.

For a bug report, start from the closest fixture above. Reduce it to the fewest events that reproduce the surprising judgment. Describe the expected next action and the frame where the viewer first disagrees.
