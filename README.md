# Memory Timeline

A local-first photo journal built with **Node.js 24, Express, SQLite and Sharp**. The Express REST API supports search and pagination, saves edits and photos in one SQLite transaction, and rejects stale updates.

**[Live demo](https://dvecc-memory-timeline.onrender.com)** · Browse and search fictional entries in read-only mode. The first visit after inactivity may take about a minute. Run locally to upload or edit photos.

![Memory Timeline showing a photo gallery with synthetic landscape illustrations and timeline filters](docs/photo-timeline-preview.webp)

*Screenshot of the running app with fictional entries and synthetic images. No personal data is included.*

[Developer profile](https://github.com/DVecc) · [Run locally](#run-the-sample-demo) · [Architecture](docs/architecture.md) · [API reference](docs/api.md) · [Verification](docs/verification.md)

## What this project demonstrates

| Area | Implementation |
| --- | --- |
| API and SQL | Express REST endpoints for creating, editing, searching and paginating moments. SQLite persists moments and images using bound SQL parameters. |
| Image pipeline | Multipart uploads are validated, auto-oriented and converted to WebP. The server generates thumbnails and removes embedded metadata, including GPS tags. |
| Data integrity | Photo changes and moment edits commit together. Stale edits return HTTP 409, and a schema migration preserves older text entries. |
| Testing and demo | Isolated API regression tests cover the photo pipeline and persistence. Read-only demo mode uses an independent, in-memory dataset and cannot open a personal photo database. |

## Run the sample demo

Requires **Node.js 24.x**. Install dependencies:

```sh
cd server
npm ci
```

Start with fictional sample entries:

- **macOS/Linux:** `DEMO_MODE=1 npm start`
- **Windows PowerShell:** `$env:DEMO_MODE = '1'; npm start`

Open <http://127.0.0.1:4000>. Browse the seeded moments or try **Search**. Demo mode does not save changes. The demo generates three fictional landscapes at startup. The screenshot shows a separate sample gallery.

## Try adding photos locally

Stop the demo with Ctrl+C. In PowerShell, clear demo mode first with `Remove-Item Env:DEMO_MODE`. Then run `npm start` from `server/` and choose **Add photos**. This mode listens on loopback by default and is intended for one trusted local user.

The app stores captions, resized photo copies and thumbnails in `data/memories.sqlite`, which is ignored by Git. Stop the app before backing up the file.

## Photo uploads

- Up to eight still JPG, PNG or WebP photos per moment, totaling 10 MB per upload.
- Dated photo groups, optional caption/notes, upload previews, photo removal and a larger viewer with arrow-key navigation.
- Photos are auto-oriented, resized to at most 2400 pixels on either side and stored as optimized WebP copies with smaller thumbnails. Embedded EXIF/GPS metadata is removed. Original files on your device are unchanged; this is not an original-resolution photo archive.
- Existing text entries survive the version-two SQLite migration and can have photos added through Edit moment.
- The timeline shows ten moments per page. Newer/Older controls appear only when there is more than one page.
- HEIC, animated images, automatic date extraction, cloud backup and multi-user hosting are not implemented.

## Code and tests

- [`server/app.js`](server/app.js): REST routes, validation and local/demo access rules.
- [`server/photos.js`](server/photos.js): multipart parsing, image normalization and thumbnails.
- [`server/store.js`](server/store.js): SQLite schema, migrations, queries and transactions.
- [`public/app.js`](public/app.js): timeline, filters, photo viewer and editing flow.

Run `npm test` from `server/`. See the [verification notes](docs/verification.md) for test coverage and limits. For tradeoffs and the request flow, see [Architecture](docs/architecture.md) and the [API contract](docs/api.md).

## Scope

An AI-assisted learning project, not a production photo backup service. It does not provide accounts, sharing, cloud sync or original-resolution archival storage. Run the read-only demo locally with Node.js or [Docker](Dockerfile).
