# Source and media notices

REEL's current film journal is new, AI-assisted implementation in the existing
St4 repository. It keeps the original repository history and a byte-exact legacy
snapshot; it does not claim invented contributors, users or external ratings.

## Historical REEL interface

Original interface/source commit:
`bfa1a2e23806f1500edb623e20bc93568de30157` in
<https://github.com/nguyenhonggiang2407/St4>. Source bytes and Git-blob/SHA-256
records are retained under `legacy/`. That historical source had no explicit code
license and linked external Unsplash/Google Fonts assets without a complete media
rights ledger. It is excluded from the new distribution and is not retrospectively
licensed by the new MIT file. No original author comments or Git history were erased.

## Reused application infrastructure

The static build, local preview and optional offline lifecycle began from
YangAtlas, commit `5ff0d98f6bddeae85972c3194c5264a297981d38`, in
<https://github.com/nguyenhonggiang2407/YangAtlas>. They are adapted for REEL's
name, cache/message namespace and repository subpath. The original MIT notice is
retained in `LICENSES/code/YangAtlas-MIT.txt` and included in the public artifact.

## Open-film stills and fonts

Four Blender open-film stills retain their individual Creative Commons attribution
licenses, separately from code. Exact authors, original URLs, license pages and
unchanged-byte hashes are in `docs/MEDIA.md` and `LICENSES/photos/manifest.json`.
These are genuine authored film frames, not real-world photographs or generated
interface screenshots. The filmmakers do not endorse this project. Film videos,
logos and trademarks are not distributed by the application.

Self-hosted Manrope and Bebas Neue retain SIL OFL notices and pinned upstream
source records in `LICENSES/fonts/`. Bebas is used only for the Latin wordmark;
Manrope supplies Vietnamese interface text. No external font or image is loaded
automatically at runtime. A visitor-selected official film/source link opens a
third-party page.
