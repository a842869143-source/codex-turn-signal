# Security and privacy

Use the local viewer on a trusted machine with a trusted browser profile. Keep the printed URL local. Stop the process after use.

## Data boundary

The live reader opens [specific SQLite stores](docs/trace-format.md#desktop-reader) under the selected Codex data directory in read-only mode. SQLite may use local WAL coordination files. The reader queries identifiers, timestamps, item categories and status flags. SQLite inspects stored error and queue fields to select categories. The reader has no need for authentication files or message bodies.

The server binds to IPv4 loopback. It checks the exact Host and Origin on JSON requests, serves a fixed list of assets and has no remote access mode. Other local clients can construct those headers, including when requesting titles. This is a single-user tool without local authentication. Do not expose the port through a network tunnel or use it on an untrusted shared host.

## Where information lives

| Location | Information and lifetime |
| --- | --- |
| Local server process | Session ID mappings, change counters, live stars and send checkpoints. Tabs connected to the same process share them. Stop the process to discard this state. Closing one tab leaves the server running. |
| Browser tab | Temporary session numbers, visible activity, the last 40 observed changes, unread flags and review decisions. Snoozing or reviewing a row affects only this tab. Reloading resets these decisions. |
| **Find a send** | The tab caches visited five-minute pages during the search. Each page contains relative events for the listed sessions and a local capture time. An older-page request uses the first capture time and page number. Leaving the search drops the page cache. |
| Imported traces | The browser validates up to 12 JSON files, each at most 64 KiB, before replacing the current view. The collection uses numbers in selection order. File names stay out of the list and exports. Closing a collection discards its traces and review decisions. |

Titles are hidden by default. Revealing them requests a separate local read, and live updates can include them while enabled. Hiding titles clears session searches. Check the screen for titles and queries before sharing it. The detailed diagnostic returns fixed source codes and a count.

The app contains no analytics or third-party browser scripts. It cannot control extensions, endpoint software, browser history, clipboard managers or downloaded files. Closing the viewer does not erase saved copies.

## Choosing what to share

| Output | What it contains |
| --- | --- |
| Trace JSON or replay HTML | The entire selected trace, including events outside a filter or comparison. An HTML replay can also restore one or two frame positions. Other traces in a collection stay out of the export. |
| [Issue report](docs/trace-format.md#issue-reports) | Selected and final judgments, relative times or step numbers, a bounded event excerpt and optional comparison counts. The CLI can emit Markdown or a `turn-signal-report/1` JSON summary. |
| Handoff summary | Collection and review totals, grouped reasons and advice. Individual events, session labels and timestamps are omitted. Even aggregate counts can reveal a distinctive incident. |

File import and JSON validation happen in the browser. When you request an HTML export from a served page, the browser posts the selected validated trace and frame positions to the local `/viewer` endpoint. Standalone pages build their copy in the tab. Both use the viewer template and omit other traces, local titles, search terms and absolute capture times.

`convert` processes the raw JSONL file you specify. It may contain confidential data. Keep the input local, direct the output to a separate file and inspect the result. A trace omits the original conversation, command text, paths and session IDs. Event order and timing can still reveal work patterns.

Reports are unencrypted and unauthenticated. Review them before sharing. Standalone HTML includes executable JavaScript. The supplied offline viewer blocks network connections through a content security policy. This cannot establish who created a file. For reports from other people, open inspected trace JSON in your own trusted copy of the viewer.

## Reporting

If the repository offers private vulnerability reporting, use **Security → Report a vulnerability**. Otherwise open a minimal issue asking for a private reporting channel. Keep reproductions involving sensitive details, exploit steps, tokens or original data out of public issues.

If you think you shared a secret, revoke it through its provider. Removing text from a public report may leave copies elsewhere.
