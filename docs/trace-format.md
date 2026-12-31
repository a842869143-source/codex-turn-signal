# Turn Signal trace v1

[Home](../README.md) · [Incidents](incidents.md) · [Reference validator](../turnsignal/trace.py) · [Privacy](../SECURITY.md)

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

All five keys are required. Duplicate fields are rejected. Each JSON input file is limited to 64 KiB. The local API limits an entire request, including its wrapper, to 64 KiB. The browser can open up to twelve files together. It validates each trace separately and replaces the view only after the whole selection passes. Each trace keeps its own clock.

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

### Issue reports

Run either command from the repository root to inspect the [retry trace](../turnsignal/examples/retry.json). Use `-` in place of the path to read one trace from standard input.

```sh
python -m turnsignal report turnsignal/examples/retry.json --compare 4 --frame 6
python -m turnsignal report turnsignal/examples/retry.json --compare 4 --frame 6 --lang zh --format json
```

The first command writes Markdown. The second writes a `turn-signal-report/1` summary with Chinese labels and guidance. Both show one reconnect, one turn and zero inputs in nine seconds. Use the original `turn-signal/1` JSON for replay. The viewer rejects a summary as an input trace.

| Report field | Interpretation |
| --- | --- |
| `selected`, `anchor`, `final` | B defaults to the final snapshot. A is null unless `--compare` supplies a frame. The advice describes B even when the final judgment differs. |
| `interval` | Null without A. Otherwise the endpoints are ordered by index. `frames` is their distance. `seconds` is null on a step clock. |
| `limits`, `interval.limited` | `limits` lists any `gap` or `tail` in the trace. For a comparison, a marker up to the later endpoint limits the counts. In a history trace a gap anywhere limits the entire window because the missing records may belong to an earlier interval. |
| `event_count`, `evidence`, `abridged` | The count excludes the snapshot. The excerpt keeps at most 14 frame references, including the selection and both ends of the range. `abridged` flags skipped frames. Counts use all events in the interval. |

The **Handoff summary** in the review queue groups pending checks by judgment and advice. It gives totals for the collection and the three review states. Sessions that need no review still contribute to the collection total. The summary omits individual timelines and file names.

## Desktop reader

The experimental desktop adapter reads separate SQLite snapshots. A read-only URI, query-only connection, disabled trusted schema and short busy timeout limit the interaction. SQLite may use local WAL coordination files. The reader releases the catalog, queue and goal connections before opening history. A scan and a history lookup each try to acquire their history snapshot once. If an exclusive writer blocks that read, all affected sessions show missing history without repeating the same wait for each row. No cross-file atomicity is assumed.

| Store | Data used |
| --- | --- |
| `state_5.sqlite` | Up to 24 recent non-archived top-level threads from the supported VS Code, CLI, Atlas and ChatGPT source tags, plus eligible marked or starred threads. Titles only on request. |
| `thread_history_1.sqlite` | Latest turn by rollout ordinal, latest 48 item categories and timestamps, latest input ordinal and time even outside that tail, terminal status and a selected error code. Each five-minute window retains up to 64 input times and 64 turn starts per thread. |
| `queue_1.sqlite` and `.codex-global-state.sqlite` | Queue presence and contradictory sending/pause flags when available. Mirrored counts use the larger observed count. Older JSON-only layouts are not parsed. |
| `goals_1.sqlite` | Presence of an active goal |

### Checkpoints and changes

Marks and stars live in the local server process and are shared by tabs connected to it. A star keeps an eligible session in view. A mark starts observing changes against the current baseline. An archived or removed session leaves both lists on a successful scan.

Before a mark, the timeline uses the recorded event times. Later changes use the time the viewer first observed them. If a newly visible input or turn has a recorded time strictly before the mark, the checkpoint gets a `gap`. A record within the same second can still appear as new. A late tool event from before the mark cannot reset the silence clock.

An end time earlier than the start or latest observed item makes the turn history incomplete. Losing history or revising a closed turn can invalidate a checkpoint. Once a checkpoint has a gap, the viewer cannot reconstruct the missing observations. Clear the mark and start a fresh check before another send.

Several changes between scans can collapse into one observation. The server uses temporary change counters to distinguish a new turn or another input even if the visible status stays the same. These counters, the review queue and the tab's unread list stay outside the trace. No counter identifies the message that caused a turn.

### Five-minute windows

In Live, **Find a send** lets you inspect the hour ending at the first capture second `T`. The browser requests one page at a time. Each page reads all listed sessions in one history transaction. Different pages can reflect later database writes. The seven simulated examples have a single shared five-minute view.

| Page | Times included |
| --- | --- |
| 0, latest | `T − 300` through `T`, including both seconds |
| 1 through 11 | For page `p`, the end is `E = T − 300 × p`. Include `E − 300` and exclude `E`. |

An event exactly five minutes before capture belongs only to page 0. The reader applies the time bounds before taking the latest 64 records of each type. It uses rollout ordinals to merge inputs and turns recorded in the same second. Missing or ambiguous ordering, malformed times and excess rows can produce a `gap`. If one query fails, valid observations from the other table remain visible.

The tab caches visited pages for this search. A new page request carries the page number and original capture second. The server rejects an anchor more than 300 seconds old. The browser also checks that the session keys still match the first page. A failed lookup leaves the displayed page intact. Choose **Start from now** to refresh the catalog and anchor.

Each session on a page remains a 300-second v1 history trace. The ten 30-second intervals include their left endpoint. Only the latest page counts inputs and turn starts at second 300 in its last interval. Selecting an interval filters the results and positions the replay. JSON or HTML export keeps the selected session's entire five-minute trace. The local clock, page number and other sessions stay out of that export.

### Reader diagnostics

Use `python -m turnsignal check` to distinguish a supported set of records from unavailable data. Exit 0 means no missing sources on sampled rows. An empty list does not validate the schemas. Exit 1 means some sources are missing. Exit 2 indicates an unreadable catalog or invalid command. If sources are missing, check the data directory and whether Codex has finished starting. Do not edit or delete database files to troubleshoot the reader. Try `demo` or the file converter instead.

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

The converter checks supplied rollout and app-server turn IDs. A late completion tied to the previous turn cannot end the next turn, even when the new start lacks an ID. Late work alone cannot reopen a finished turn. Between rollout turns, the converter holds input timestamps until a compatible start appears. If the next recognized event conflicts or the file ends first, the trace flags a gap and omits the unconfirmed inputs.

Unknown inner event types can be ignored. Unrecognized outer JSONL records, time regressions, conflicting turn references and truncation can mark a gap. The converter keeps a bounded tail, including the gap when necessary. Invalid JSON, overly long lines and mixed sessions fail without echoing the input.
