# hn-readr

The reader is written in TypeScript and TSX for nsh. Run `nsh run` from the root. Check changes with `nsh check`, `nsh test`, and `nsh build --release`.

`App.tsx` mounts the reader and handles navigation and responsive layout. `ui/feed.tsx` renders the feeds and search controls. `lib/reader-list.ts` owns feed and search paging. `ui/discussion.tsx` renders threaded comments. The Firebase and Algolia client, comment-tree operations, and HTML formatting live in `lib/`.

The CLI generates TypeScript declarations under `.nsh/`. The shared light and dark theme, app metadata, and capabilities live in `nsh.json`.
