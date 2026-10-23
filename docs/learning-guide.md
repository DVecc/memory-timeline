# Make this your project

This version was implemented with AI assistance. Treat it as code to study, verify and
extend, not evidence of skills you have not yet practiced.

## First session: follow one request

1. Run the app and add a fictional entry.
2. Open the browser Network tab. Find POST /api/memories and inspect its request/response.
3. Find the matching route in app.js. Follow validate() and store.create().
4. Find how public/app.js turns the returned record into a card.
5. Explain why validation belongs on the server even though the form uses required fields.

## Second session: demonstrate correctness

Run `npm test` from server. Read the stale-client test and explain how the SQL version
condition prevents lost updates. Change the condition locally, rerun the test, then undo
your change. Repeat for date validation and read-only demo writes.

## Add one feature yourself

Pick one, implement it, and add a meaningful regression test:

- A favorite flag and filter (database schema migration, API validation, browser state).
- JSON export with a versioned format, followed by a validated import preview.
- Month/year groups in the timeline, with tests for equal dates and year boundaries.
- Port the API to PHP/CodeIgniter while preserving its response contract.

Do not add all of them at once. Keep a decision log and commit each working change.

## Interview prompts

- Why store a date separately from createdAt?
- What are the failure modes of read-then-write conflict checking?
- Why does the public demo ignore DATABASE_PATH?
- Why use parameterized SQL and textContent?
- What would authentication change about the schema and each endpoint?
- Which parts did you implement yourself, and which did AI help with?

## Resume wording once you can demonstrate and explain it

> Developed a local-first timeline application with an Express REST API, SQLite persistence,
> validated CRUD operations, search, pagination and optimistic concurrency checks.

Update the bullet to include your own extension and the actual technologies you used.
Do not claim a React client, MongoDB, production users, a public deployment, or measured
performance improvements that do not exist.
