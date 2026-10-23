# Architecture and decisions

## Request path

```mermaid
flowchart TD
  UI["Browser timeline"] --> API["Express routes and validation"]
  API --> Store["SQLite store"]
  Store --> DB["Local database file"]
  API --> UI
```

`server/index.js` owns startup and shutdown. `server/app.js` creates the app without
opening a port, allowing tests to create isolated instances. `server/store.js` owns SQL.
The browser builds DOM elements using textContent, rather than treating user notes as HTML.

## Why SQLite and plain JavaScript?

The previous repository was an Express health endpoint with a MERN learning description.
This version deliberately uses SQLite instead of adding a MongoDB service. It makes the
first full vertical slice runnable with one Node runtime, while still demonstrating
parameterized queries, schema constraints, an index, persistence and concurrency rules.
It is no longer accurate to call this version a MERN app.

Plain JavaScript keeps the browser code short enough to study. A framework migration is
a later exercise, not a prerequisite to demonstrating a working application.

## Dates

Memories use date-only ISO strings, not timestamps. Validation rejects impossible dates;
the browser formats them with a UTC timezone so a memory does not move to the previous day
for users west of UTC. Supported years are 1900–2199. Dates are sorted descending, then by
ID descending so pagination has a stable tie-breaker.

## Conflicting edits

Each record includes `version`. A client sends its last-seen version when editing or
deleting. UPDATE/DELETE checks it inside the SQL statement. Only one writer can update
the same version. A stale request receives 409 instead of silently overwriting new data.
The browser preserves unsaved editor text and refreshes the list after an error.

## Search and pagination

GET returns `{items,total,limit,offset}`. Queries are parameterized and limit is capped
at 100. Search is a literal substring of title/notes, not a SQL wildcard expression.
SQLite's built-in `lower` is primarily ASCII case folding, so this is not full multilingual
search. The UI uses ten entries per page and puts the current search/category in the URL.
Offset pagination is intentionally simple; insertion between pages can shift records.

## Operating modes

- Local writable mode binds to loopback by default. It has no user accounts. Local
  requests reject unexpected Host values, foreign Origin writes and non-JSON mutations.
- Public demo mode ALWAYS uses a fresh in-memory synthetic dataset and rejects writes.
  It does not open a supplied personal database. This prevents a demo deployment from
  accidentally displaying someone's local journal.
- The startup entrypoint rejects public bindings unless read-only demo mode is enabled.

This is not a multi-user hosted journal. Before accepting private user data online,
implement authentication, per-user authorization, secure sessions, appropriate rate limits,
backups, migrations and an operational security review. Read-only demo data disappears
on restart by design; writable local data persists in `data/memories.sqlite`.

## Tradeoffs and limits

Node's synchronous SQLite API keeps transactions and control flow easy to inspect but
can block the event loop during expensive queries. The small journal workload is the
intended scope. No performance or load capacity claims have been measured.
There are no photo uploads, horizontal zoom, sharing, auth or full-text index yet.
No secrets or real memories are included in the repository.
