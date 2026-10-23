# Memory Timeline

A local-first photo timeline built with JavaScript, Express and SQLite.
Upload photos, give them a date and optional caption, and browse the moments behind them.

The interface puts photographs first, with dated photo groups and a larger image viewer.

## Run locally

Install Node.js **24.x** (includes the SQLite API used here), then:

```bash
cd server
npm ci
npm start
```

Open http://127.0.0.1:4000 . Choose **Add photos** to try the editor with your own images.
Run `npm test` from `server/` for the API regression suite.
Windows PowerShell accepts the same commands. Stop the server with Ctrl+C.

Photos, thumbnails and captions persist together in `data/memories.sqlite`, which is ignored by Git. There is no login;
local writable mode is intended for a trusted single user on the machine running it.
Keep a backup of this file with the app stopped if storing anything important.

## Try the fictional demo

macOS/Linux:

```bash
cd server
DEMO_MODE=1 npm start
```

PowerShell:

```powershell
cd server
$env:DEMO_MODE = "1"
npm start
```

The demo seeds fictional records and disables all writes. It uses memory-only storage,
ignoring any personal database path. Restarting restores the sample collection.
Unset DEMO_MODE (PowerShell: `Remove-Item Env:DEMO_MODE`) to return to writable local mode.

## Photo uploads

- Up to eight still JPG, PNG or WebP photos per moment, totaling 10 MB per upload.
- Dated photo groups, optional caption/notes, upload previews, photo removal and a larger viewer with arrow-key navigation.
- Photos are auto-oriented, resized to at most 2400 pixels on either side and stored as optimized WebP copies with smaller thumbnails. Embedded EXIF/GPS metadata is removed. Original files on your device are unchanged; this is not an original-resolution photo archive.
- Existing text entries survive the version-two SQLite migration and can have photos added through Edit moment.
- The timeline shows ten moments per page. Newer/Older controls appear only when there is more than one page.
- HEIC, animated images, automatic date extraction, cloud backup and multi-user hosting are not implemented.

## Implemented

- Responsive browser timeline, native accessible dialogs and empty/error states.
- Create, read, update and delete dated entries, with title, notes and category.
- Search, category filters, stable date ordering and paginated results.
- SQLite persistence, parameterized queries, constraints and a date index.
- Version-checked updates/deletes that reject stale clients with HTTP 409.
- Server validation, body limits, local-host/origin checks and security headers.
- Isolated API tests and a GitHub Actions test workflow.
- Read-only public-demo mode with synthetic data.

## Deploy the read-only demo

A Dockerfile is included; it has not been built in the implementation environment.

```bash
docker build -t memory-timeline .
docker run --rm -p 4000:4000 memory-timeline
```

The image defaults to DEMO_MODE=1 and HOST=0.0.0.0. It does not need a database volume.
A Node host can instead run `npm ci` in server and use `node server/index.js` at the
repository root with Node 24, DEMO_MODE=1, HOST=0.0.0.0 and the host-provided PORT.
No public deployment has been created. Add its URL only after testing that deployment.

## Read the code

- [Architecture and tradeoffs](docs/architecture.md)
- [API contract](docs/api.md)
- [Learning exercises and interview prompts](docs/learning-guide.md)
- [Verification record](docs/verification.md)

server/index.js starts the process; app.js owns routes/validation; store.js owns SQL;
public/app.js owns the browser workflow. This extends the original Express health-endpoint
scaffold. SQLite replaces the earlier planned MongoDB setup; this version is not MERN.

## Scope and authorship

An AI-assisted portfolio learning implementation. Review and understand it, add your own
features, and describe your contribution accurately. This is not yet a multi-user hosted
journal: no authentication, sharing, timeline zoom or production operations.
The public demo is read-only by design. No performance or adoption claims are made.
