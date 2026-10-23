# Verification record

Verified locally with Node.js 24.19.0 and an isolated Chromium browser.

## Automated API suite: 7 passing tests

- CRUD with version increments and deletion.
- Competing edits: one succeeds, one receives 409; stale deletion is rejected.
- Invalid dates, field types, length limits, JSON, request size, IDs and pagination.
- Database-backed search, category filtering, order and paging.
- Persistence after closing/reopening a SQLite database.
- Read-only demo cannot mutate records or expose a supplied private database.
- Foreign-origin writes, unexpected hosts and non-JSON mutations are rejected.

Run: `cd server` then `npm test`.

## Browser smoke check: passing

The optional script starts two isolated in-memory servers, never the personal database.
It checks fictional demo cards and read-only controls, captures desktop and mobile images,
checks mobile horizontal overflow, and exercises create, literal HTML display, reload,
edit, empty search results and confirmed deletion. No uncaught browser errors were observed.

To reproduce with your own browser installation:

```bash
cd server
npm install --no-save playwright
npx playwright install chromium
cd ..
node scripts/browser-smoke.cjs
```

An existing Chromium executable can be selected with CHROMIUM_EXECUTABLE. The implementation
environment used a separately supplied Chromium binary because the standard browser download
was unavailable. Playwright is an optional smoke-test dependency, not needed to run the app.

Desktop: [demo-desktop.png](demo-desktop.png). Mobile: [demo-mobile.png](demo-mobile.png).
All captured entries are synthetic.

## Limits

The Docker image and Windows emulator were not built here. No public website was deployed.
GitHub Actions has been configured but local results do not imply a remote CI run succeeded.
This is not a load test, accessibility audit, security audit or complete compatibility matrix.
