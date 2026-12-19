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

## How this fits with other tools

- [CodexMonitor](https://github.com/Dimillian/CodexMonitor) provides a workspace and session manager. Use Turn Signal alongside a client when you need a separate record of a disputed send.
- [Codex Auto Retry](https://github.com/sybxxx/codex-auto-retry) supports retrying interrupted work. Turn Signal lets a person examine whether repeating the work might be harmful.
- [codex-replay](https://github.com/CarloWood/codex-replay) renders conversations for browsing. Turn Signal's JSON is deliberately small enough to review line by line, with a fixed vocabulary and no message text.

For a bug report, start from the closest fixture above. Reduce it to the fewest events that reproduce the surprising judgment. Describe the expected next action and the frame where the viewer first disagrees.
