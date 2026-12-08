# hn-readr

A read-only Hacker News reader built with [Native Shell (nsh)](https://github.com/longbridge/nsh). Browse Top, New, Best, and Ask HN, or search stories and comments by relevance or date.

Select a story to read its discussion. Tap a comment header to collapse or expand its replies. Select a domain to open the article inside the reader. Lists support pull to refresh and infinite scroll, with buttons for keyboard and desktop use. On phones, use the system bottom tabs to switch feeds. Each tab keeps its place. Discussions and articles open on the native navigation stack, with system Back and swipe navigation. On tablets and desktop windows at widths of 768 points and above, the list and discussion appear side by side. Drag the divider to adjust the reading width. Use the arrow keys to move between focused feed tabs or search options. Colors follow the system appearance.

## Run

From the project directory, use nsh 0.8.1. On Linux the desktop host needs GTK 4 and WebKitGTK 6.0 (the `webkitgtk-6.0` package on Arch-based distributions).

```sh
nsh run
```

Use `nsh run --target web` for a browser, `nsh run --target android` with the Android SDK and an emulator or device, or `nsh run --target ios` for an iOS simulator on macOS. nsh downloads the runtime for the selected target when needed.

## Verify and package

```sh
nsh check
nsh test
nsh build --release
nsh package --target web --out dist
```

The web package is a static site. For native distribution, run `nsh package --help` for the target's toolchain and signing options.

## Data

The reader uses Firebase for feeds and items, and Algolia for search and bulk comment loading. If the bulk request fails, it loads the comment tree from Firebase. The test suite runs with local fixtures.

## License

MIT
