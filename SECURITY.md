# Security and privacy

Use the local viewer on a trusted machine with a trusted browser profile. Keep the printed URL local. Stop the process after use.

## Data boundary

- The live adapter accesses internal SQLite stores under the selected Codex data directory. It queries identifiers, metadata and specific flags. It only selects titles when requested. It never needs authentication files or the contents of a prompt. Stored error and queue fields are inspected by SQLite to select categories.
- Stars and send checkpoints live in server memory. Tabs connected to that server share them. The change list stays in the current tab. A five-minute search returns the visible sessions’ input and turn-start times together. Closing the search discards its snapshot. Exports contain one trace and omit session numbers, capture times and titles.
- `convert` reads raw JSONL lines, which may contain confidential data. Process them locally. It emits a separate trace and does not change the original file.
- The server binds to IPv4 loopback. It checks the exact Host and Origin on JSON requests, serves a fixed list of assets, and has no remote access mode. Other local clients can construct those headers. This is a single-user tool without local authentication.
- The app contains no analytics or third-party browser scripts. Extensions, endpoint software and browser history are outside the app's control. Do not expose the port through a network tunnel or use it on an untrusted shared host.
- An exported report contains event categories and relative times. It can still reveal patterns, elapsed durations and the presence of particular operations. Reports are not encrypted or authenticated. Please inspect them before sharing.
- A standalone HTML file includes executable JavaScript. For reports from other people, use inspected JSON in a trusted copy of the viewer. Do not rely on a filename or an in-page warning to determine whether an HTML file is safe.

## Reporting

If the repository offers private vulnerability reporting, use **Security → Report a vulnerability**. Otherwise open a minimal issue asking for a private reporting channel. Keep reproductions involving sensitive details, exploit steps, tokens or original data out of public issues.

If you think you shared a secret, revoke it through its provider. Removing text from a public report may leave copies elsewhere.
