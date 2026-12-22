# Verification record

Photo timeline update verified on Windows with Node.js 24.19.0 on October 22, 2026.

## Automated API suite

All 12 tests pass. Run `cd server` then `npm test`.

The original checks cover CRUD/version increments, competing edits, stale deletion, validation, query filtering/pagination, database persistence, read-only demo isolation, and local host/origin/content-type rules.

Photo checks additionally cover:

- Multipart uploads with multiple photos and links in timeline responses.
- EXIF orientation handling, metadata removal, decoded WebP output and thumbnails.
- Retaining/removing photos during edits; stale edits cannot mutate image data.
- Cascading image deletion when a moment is removed.
- Invalid image data, oversized/multiple uploads, foreign origins, duplicate IDs and cross-moment photo IDs.
- Image bytes surviving database reopen; demo routes cannot expose a supplied personal photo database.
- Migrating version-one entries without losing their text.

The dependency audit reports zero vulnerabilities at verification time.

## Browser checks for the photo update

The real in-app browser was connected to a separate in-memory app on loopback. Its images were explicitly labeled synthetic upload fixtures; the personal database was not used for these checks.

Verified: select two local files through the actual file chooser, loaded upload previews, save, gallery image loading, open the large viewer, next-photo navigation, edit an existing moment, remove one photo, save and reload. The retained image still loaded and no horizontal page overflow was observed at the browser's existing desktop viewport. The delete confirmation was inspected; permanent image deletion is covered by the API suite.

The personal SQLite database was backed up under ignored `data/backups/` before migration. Its three pre-existing entries remained available after migration. The app is running in writable loopback-only mode on port 4000.

The optional `scripts/browser-smoke.cjs` was updated for the new photo controls. Its earlier pre-photo desktop/mobile checks passed in the initial implementation; the revised script itself was not rerun in this session. Current photo workflows were exercised through the in-app browser instead. The original `demo-desktop.png` and `demo-mobile.png` are historical pre-photo screenshots.

## Limits

The hosted session update passed 14 local tests, including image isolation, reset and expiry. A local two-browser-context check covered uploads. Live checks covered editing and reset. HEIC and animated images are not accepted. Browser mobile breakpoints, large personal libraries and load capacity have not been verified in this update. Stored images are resized WebP copies, not lossless original-resolution backups. The Docker image has not been rebuilt. This is not a complete accessibility or security audit.
