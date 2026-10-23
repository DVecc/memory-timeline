# API

All bodies and responses use JSON except successful DELETE (204, empty body).
Writable requests require application/json. Errors have `{error: "message"}`.

| Method | Route | Behavior |
| --- | --- | --- |
| GET | /health | `{ok:true}` |
| GET | /api/config | Categories and read-only demo flag |
| GET | /api/memories?q=&category=&limit=50&offset=0 | Filtered page, total count, limit, offset |
| GET | /api/memories/:id | One record or 404 |
| POST | /api/memories | Create, return 201 and Location header |
| PUT | /api/memories/:id | Replace editable fields using version; 409 on stale write |
| DELETE | /api/memories/:id | Body `{version:1}`; 204 on success, 409 on stale delete |

Create example:

```json
{"title":"A small beginning","happenedOn":"2026-10-22","category":"Creative","notes":"A fictional example."}
```

PUT includes all four fields plus the last-seen positive integer version.
Title is 1–100 characters after trimming; notes is text up to 2,000 characters; dates
must be real ISO dates in 1900–2199. Categories: Life, Creative, Travel, Milestone.
Search is at most 100 characters; limit is 1–100; offset is a nonnegative safe integer.

Status codes: 400 invalid request; 403 public-demo mutation/unexpected host/origin;
404 unknown resource; 409 version conflict; 413 body over 16 KB; 415 wrong write content
type; 500 unexpected server failure. Database errors are not sent verbatim to clients.
