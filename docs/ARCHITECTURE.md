# REEL architecture

`index.html` loads ES modules without a framework/runtime dependency.
`src/app.js` renders native dialogs and handles persistence; `src/domain.js`
validates detached schema-1 values, filtering, statistics and safe CSV.
`src/catalog.js` is a fixed, attributed four-film reference catalog, not a remote
movie API. Backups cannot introduce arbitrary image URLs.

Writes validate the entire next state before replacing memory/storage. A raw
storage snapshot detects another tab's change before writing; storage events
also protect stale tabs. Corrupt/unavailable storage keeps original saved bytes
protected and allows exporting in-memory edits. Restore validates before showing
replacement confirmation. It replaces rather than merges; visitors can cancel
and export their current collection first.

Film status, film-level score and viewing entries are independent. Logging a
viewing marks the film watched but preserves its film-level score. Editing or
deleting a viewing does not silently change the status or other history.

`scripts/build.mjs` copies only the current app, licensed assets and notices to
`dist/`, then hashes all cached resources into an offline release. The generated
worker has a REEL namespace and relative URLs for the `/St4/` Pages scope.
Installation checks integrity before caching. Updates wait for user action;
completion checks open dialogs and protected/unsaved memory before reloading.
Other tabs receive status without forced reloads.

No backend writes, auth, payment, telemetry, streaming or cloud sync are implemented.
