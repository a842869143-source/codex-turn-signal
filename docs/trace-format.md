# Turn Signal trace v1

[Home](../README.md) · [Incidents](incidents.md) · [Reference validator](../turnsignal/trace.py)

A trace is a JSON object. The viewer computes its judgment again from the events. It never trusts a precomputed state, an instruction, or executable code supplied in a JSON report.

```json
{
  "format": "turn-signal/1",
  "source": "desktop",
  "clock": "seconds",
  "until": 35,
  "events": [[0, "end"], [2, "mark"], [3, "queued"], [8, "cleared"], [19, "turn"]]
}
```

All five keys are required. Duplicate fields are rejected. The input file limit for JSON is 64 KiB. The API also limits the entire request, including its wrapper, to 64 KiB. The viewer serializes validated data without additional user fields.

| Field | Values |
| --- | --- |
| `format` | `turn-signal/1` |
| `source` | `example`, `desktop`, `history`, `exec`, `rollout`, `app-server` |
| `clock` | `seconds` relative to the first event or `steps` for order without timing |
| `until` | Integer from 0 through 31,622,400 (366 days). Includes the observed tail after the last event. |
| `events` | Up to 512 pairs of an integer time and an event name. Time starts at 0 for nonempty data and never decreases or exceeds `until`. Equal times keep array order. At most one checkpoint. |

## Vocabulary

| Events | Meaning |
| --- | --- |
| `turn`, `input` | Turn started, user message recorded |
| `activity`, `assistant`, `tool`, `tool_end`, `edit` | Observed work. These and the previous row update the last progress time. |
| `end`, `error`, `interrupted`, `quota` | Turn ended, error, interruption or recognized usage limit |
| `approval`, `question`, `resumed`, `idle` | Explicit wait or end of a wait. An approval or question is cleared by a status change, new turn or terminal event. |
| `connected`, `disconnect`, `reconnect`, `retrying` | Environment or transport observations. They never count as task progress. |
| `mark`, `queued`, `cleared` | Checkpoint, queue observed, queue no longer observed |
| `conflict`, `conflict_end` | A queued item reports sending and a pause reason, or that conflict disappears |
| `goal`, `goal_end` | Active goal observed or no longer visible |
| `gap`, `tail` | Missing or inconsistent evidence, or an intentionally bounded activity window |
| `window` | Beginning of a five-minute retrospective. Only `history` traces use it. |

A history trace begins with `[0,"window"]`, lasts 300 seconds and can contain only `turn`, `input` and `gap` after that marker. It reports counts. It cannot describe the current phase of a turn. Local clock labels are added by the live viewer and omitted from exports.

## Interpretation

The reducer adds a final `snapshot` frame at `until`. A trace with N events has CLI frame indices 0 through N. The last frame can change to `quiet` even when the last activity event looked healthy. During playback, the event log shows the state at each event. The extra snapshot is computed and stays outside trace JSON. The HTML viewer embeds derived frames for display.

- `phase` tracks the underlying turn. `state` prioritizes missing evidence, queue conflicts, explicit waits, queued work, a goal that remains active after a turn or with no known turn, then silence and the underlying phase. Interrupted and error phases stay visible even if a goal continues.
- `receipt` starts at `none`. A mark changes it to `watching` or `pending`. A pending queue that disappears without new turn or input evidence produces `unconfirmed`. An input can produce `new_input`. A new turn takes precedence as `new_turn`. No value confirms delivery of specific text.
- `silence` is the elapsed time since recorded work. For a running turn, 120 seconds without observed progress counts as quiet. Untimed streams have no silence estimate. A link event never resets this clock.
- A gap supersedes the normal judgment and remains visible until a new observation begins. A tail marker declares a known display limit and allows continued observation. Traces are descriptive. They are neither signed nor proof of an action.

## Selection and sharing

The log displays positions starting at one. CLI indices start at zero. Event five in the retry log is frame `4`. The HTML selection is a list of one or two integer indices, cursor B first and optional anchor A second. It stays outside the five-key trace. The local `POST /viewer` accepts either a trace or an object with exactly `trace` and `position`. Negative indices, booleans, fractional values and indices beyond the snapshot are rejected.

The log includes both endpoints. Counts measure new evidence after the earlier frame and include the later frame. The snapshot adds no event. Ties follow array order. Filters leave the complete trace available in JSON and HTML. Markdown reports a bounded selection of key events and states with zero-based indices.

A queue entry and a receipt of `new_turn` or `new_input` can coexist. They may refer to different messages.

## Desktop reader

The experimental desktop adapter reads separate SQLite snapshots. A read-only URI, query-only connection, disabled trusted schema and short busy timeout limit the interaction. The upstream application may keep changing the databases, and SQLite may use local WAL coordination files. No cross-file atomicity is assumed.

| Store | Data used |
| --- | --- |
| `state_5.sqlite` | Up to 24 recent non-archived top-level threads from the supported VS Code, CLI, Atlas and ChatGPT source tags, plus eligible marked or starred threads. Titles only on request. |
| `thread_history_1.sqlite` | Latest turn by rollout ordinal, latest 48 item categories and timestamps, last user-input ordinal, terminal status and a selected error code. The five-minute view reads up to 64 input times and 64 turn starts per thread. |
| `queue_1.sqlite` and `.codex-global-state.sqlite` | Queue presence and contradictory sending/pause flags when available. Mirrored counts use the larger observed count. Older JSON-only layouts are not parsed. |
| `goals_1.sqlite` | Presence of an active goal |

Marks and stars live in the local server process and are shared by tabs opened against that same server. Before a mark the times are recorded event times. Later changes are timestamped when a scan detects them. Multiple changes in one sample may collapse into one category. Resuming after a pause does not reconstruct missed events. A session that is archived or disappears leaves both lists. A star by itself has no checkpoint semantics.

**Find a send** reads the listed sessions from one history transaction, using the same capture second for each. It does not synchronize the other SQLite files. Each trace starts with `[0, "window"]` and ends at second 300. The viewer groups inputs and turn starts into ten 30-second intervals. An event on an interval boundary belongs to the interval on its right. The last interval also includes second 300. A `gap` flags incomplete evidence for that session. Valid timestamps from the other table remain visible if one query fails.

The interval narrows the results and positions the replay. It leaves the underlying five-minute trace intact. The local capture time, temporary session number, title, star and change list are outside the trace format. An export always contains a single trace.

Use `python -m turnsignal check` to distinguish a supported set of records from unavailable data. Exit 0 means no missing sources on sampled rows. An empty list does not validate the schemas. Exit 1 means some sources are missing. Exit 2 indicates an unreadable catalog or invalid command. If sources are missing, check the data directory and whether Codex has finished starting. Do not edit or delete database files to troubleshoot the reader. Try `demo` or the file converter instead.

### Reader diagnostics

`python -m turnsignal check --details` checks each source even when the session list is empty. In Live use **Check data sources**. Neither check advances a checkpoint.

```json
{"status":"partial","sessions":2,"sources":{"catalog":"ok","history":"ok","queue":"busy","goals":"missing"}}
```

| Status | Exit | Interpretation |
| --- | --- | --- |
| `ready` | 0 | All four sources were readable for these checks. Zero sessions is possible. |
| `partial` | 1 | The catalog was readable. At least one other check was limited. |
| `unavailable` | 2 | The catalog was unavailable. The count is null. Other stores are checked separately. |

Each source reports `ok`, `missing`, `busy`, `incompatible`, `unreadable`, `partial` or `legacy`. The last code means only the older JSON queue is available. A working primary queue and an absent mirror suffice. A broken mirror alongside a working queue can leave the result partial. The check samples at most 24 recent eligible sessions. It cannot establish that every record is present.

## Converting JSONL

`python -m turnsignal convert PATH` accepts binary UTF-8 JSONL or `-` for standard input. Each raw line is limited to 4 MiB. The converter parses raw data locally, then emits only recognized categories. Use one session per file. The converter checks IDs when supplied and rejects mixed formats, distinct session IDs, multiple environment IDs and mixed clocks for app-server events. IDs missing from the source limit what can be checked.

- **exec** uses the item and turn events from [non-interactive mode](https://developers.openai.com/codex/noninteractive). The clock uses steps.
- **rollout** recognizes selected `event_msg` and `response_item` records with time-zone-aware ISO timestamps. Both a tool call and an event describing it may be present. Counts of work events are not unique tool invocations.
- **app-server** accepts an existing stream of server notifications, one JSON object per line. A capture tool may attach an ISO timestamp with a time zone to **every** record as a top-level `timestamp`. Without such timestamps, order is preserved in steps. Turn Signal does not subscribe, authenticate or send requests. The mapping references the [upstream server notifications](https://github.com/openai/codex/blob/8aedba0c4f5e0f52abb8e49388d9cc8b1f84ec1e/codex-rs/app-server-protocol/schema/typescript/ServerNotification.ts) and [active flags](https://github.com/openai/codex/blob/8aedba0c4f5e0f52abb8e49388d9cc8b1f84ec1e/codex-rs/app-server-protocol/schema/typescript/v2/ThreadActiveFlag.ts).

A synthetic notification capture with an added clock might contain

```jsonl
{"timestamp":"2026-01-01T12:00:00Z","method":"turn/started","params":{"threadId":"example","turn":{"id":"a"}}}
{"timestamp":"2026-01-01T12:00:02Z","method":"thread/status/changed","params":{"threadId":"example","status":{"type":"active","activeFlags":["waitingOnApproval"]}}}
{"timestamp":"2026-01-01T12:03:01Z","method":"thread/environment/disconnected","params":{"threadId":"example","environmentId":"demo"}}
{"timestamp":"2026-01-01T12:03:05Z","method":"thread/environment/connected","params":{"threadId":"example","environmentId":"demo"}}
```

The final frame still shows `approval`. These events describe the thread environment. They cannot establish the health of an unrelated WebSocket or the model provider. The viewer does not infer a network outage from inactivity.

Unknown inner event types can be ignored. Unrecognized outer JSONL records, time regressions, conflicting turn references and truncation can mark a gap. The converter keeps a bounded tail, including the gap when necessary. Invalid JSON, overly long lines and mixed sessions fail without echoing the input.
