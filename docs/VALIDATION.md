# REEL verification — 2026-12-03

Current film-journal verification is separate from the historical
[November 4 static UI audit](verification.md), which remains unchanged.

## Local build acceptance

On December 3, Node 24.19.0: syntax checks passed; **25/25 native tests**
(23 domain, 2 byte-exact historical snapshots), **13/13 Chromium browser scenarios**,
8 unchanged photo/font/license hashes and npm audit with 0 vulnerabilities passed.
Build: 27 static files, 26 integrity-checked precache entries, no runtime dependency.
See [machine-readable evidence and source hashes](evidence/local-20261203.json).

The actual `/St4/` build was served on an owned ephemeral localhost server.
Isolated desktop 1440×1000/mobile 390×844 contexts exercised film CRUD, separate
per-watch history/ratings, undo, filtering, real JSON/CSV downloads and atomic
restore, quota/unavailable/corrupt storage, stale tabs and fresh-page offline
editing/reload. Two regression cases cover editing/deleting the selected final
genre and an overlong pasted search. No runtime/console/HTTP/third-party-request
or backend-write errors were observed by the test diagnostics.

## Actual interface captures

These unmodified PNGs were captured from the running built application by the
browser suite, then visually inspected. Journal entries are clearly fictional
test input; they do not imply real users or externally measured viewing figures.
Film artwork is a licensed Blender frame, not a generated UI mockup.

![Desktop, initially empty journal](screenshots/reel/welcome-desktop.png)

<details><summary>Mobile and viewing history</summary>

![Mobile homepage](screenshots/reel/welcome-mobile.png)
![Actual viewing-history interface](screenshots/reel/viewing-history-desktop.png)
![Mobile journal](screenshots/reel/journal-mobile.png)

</details>

CI and public deployment are checked separately after pushing the source; the
final run/URL will be appended here. A workflow file alone does not prove success.

## Limits

Chromium and mobile viewport emulation were tested, not physical phones,
Firefox/WebKit or OS-level PWA installation. Offline availability requires the
first complete online build load; external official film pages still need a
network. Browser-local data has no account/cloud backup: use JSON export.
