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
  requests reject unexpected Host values, foreign Origin writes and mutations that are neither JSON nor the supported multipart photo form.
- The shared gallery rejects edits. With DEMO_MODE=1 and RENDER_EXTERNAL_URL set, Try editing starts a separate in-memory SQLite copy using a secure browser cookie. Up to 20 sessions can coexist, with 60 write attempts per session and one upload at a time.
  It does not open a supplied personal database. This prevents a demo deployment from
  accidentally displaying someone's local journal.
- The startup entrypoint rejects public bindings unless demo mode is enabled.

This is not a multi-user hosted journal. Before accepting private user data online,
implement authentication, per-user authorization, secure sessions, appropriate rate limits,
backups, migrations and an operational security review. Read-only demo data disappears
on restart by design; writable local data persists in `data/memories.sqlite`.

## Tradeoffs and limits

Node's synchronous SQLite API keeps transactions and control flow easy to inspect but
can block the event loop during expensive queries. The small journal workload is the
intended scope. No performance or load capacity claims have been measured.
Photo uploads are supported; horizontal zoom, sharing, auth and a full-text index are not implemented.
No secrets or real memories are included in the repository.

## Photo storage and migration

Schema version two adds a `photos` table linked to moments by a cascading foreign key. Optimized images and thumbnails are BLOBs in the same SQLite database, so a database backup includes both captions and images. Existing version-one records are preserved.

Multipart forms contain one `memory` JSON field and up to eight `photos` files. The upload budget is 10 MB total. Sharp decodes each file, checks supported still-image formats and a 60-megapixel bound, auto-orients it, resizes to fit 2400 x 2400, strips metadata and emits WebP plus a thumbnail. Processing is sequential. Images are served from same-origin API routes with no-store caching and nosniff headers. Local blob URLs are allowed only for browser previews.

Moment updates use the existing version check. Photo changes are committed in the same transaction, and retained IDs must belong to the edited moment. Deleting a moment cascades to its image bytes. A stale edit cannot remove or add photos. The read-only demo still opens only its synthetic in-memory database and rejects upload requests before multipart parsing.
