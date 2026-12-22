# API

Bodies and responses use JSON except photo multipart forms, image responses and successful DELETE (204, empty body).
Writable requests require application/json or the supported multipart form for POST/PUT moments. Errors have `{error: "message"}`.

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

## Photo forms and responses

POST `/api/memories` and PUT `/api/memories/:id` also accept multipart/form-data. Supply one field named `memory`, containing the JSON record, and up to eight files named `photos`. All new files together must be 10 MB or less. Still JPEG, PNG and WebP files up to 60 megapixels are accepted after decoding; filenames and claimed MIME types are not trusted.

A PUT may include `keepPhotoIds`, an array of unique existing photo IDs to retain. Omit it to retain all existing photos. New photos are appended. IDs belonging to another moment are rejected, and retained plus new photos must not exceed eight. Versions still protect concurrent edits. Legacy JSON creates/updates remain supported.

Each returned moment includes `photos`, an array of `{id,width,height,url,thumbnailUrl}` metadata. GET `/api/photos/:photoId` returns the optimized WebP; GET `/api/photos/:photoId/thumbnail` returns its thumbnail. Unknown/deleted IDs return 404. Image bytes survive restart and are removed with the parent moment. Invalid formats return 400 and exceeded upload/count limits return 413. The shared gallery is read-only. Hosted editing sessions use temporary storage that is cleared on restart.

POST `/api/session` starts a 15-minute session. DELETE `/api/session` resets it. Send same-origin requests with `X-Timeline: demo` and the session cookie. After starting, fetch `/api/config` and include its `version` as `X-Session-Version` on edits and reset.
