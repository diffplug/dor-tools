# Scaffold and suite changelog

All notable changes to `@dor-tools/scaffold`, the helpers for building a Tool, and `@dor-tools/suite`, the built-in Tools. They share one version. The protocol and `@dor-tools/api` have [their own changelog](api/CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/), and the version follows [semantic versioning](https://semver.org).

## [Unreleased]

### Added

- `@dor-tools/suite`: right-clicking a row in the folder Tool, or pressing Shift+F10, opens a menu that opens a file in its default app, or reveals a file or folder in Finder (File Explorer on Windows; on Linux the file manager opens the folder that holds it). It asks before opening a file that may run a program: any type but a common document, image, audio, or video, or one marked executable. Right-clicking the empty space below the rows reveals the folder itself.

### Changed

- `@dor-tools/suite`: the file Tool is split into one Tool per kind of file: `markdown`, `image`, `html`, and `media`, beside `code` and `folder`, so a copy can replace one without the others. Plain text and source now open in `code`. `dormouse.yml` declares the six, and `file` is gone; rename an import or rule that names it.
- `@dor-tools/suite`: in Markdown, an image's or code block's toolbar shows only on hover or focus, so it no longer covers the image or code.

### Fixed

- `@dor-tools/suite`: the Markdown Tool's editor, MDXEditor, is updated to 4.6.8. Copying rich text no longer copies a hidden frontmatter block, deleting a table column keeps the other columns' alignment, the icon-only table buttons have accessible labels, and dragging an image in a document works more reliably.
- `@dor-tools/suite`: the Markdown Tool's frontmatter editor loads frontmatter with js-yaml 4.3.3, which fixes [GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j): opening the frontmatter editor on frontmatter that repeats aliases inside sequence keys could use enough memory to crash the Markdown page.

## [1.0.1] - 2026-12-15

### Changed

- `@dor-tools/suite`: the folder Tool uses the editor's background and text colors, where it used the sidebar's, so it no longer looks lighter than the terminal and editors next to it.

## [1.0.0] - 2026-12-14

### Added

- `@dor-tools/suite`: the file, code, and folder Tools tell the host what they have open.

### Changed

- `@dor-tools/scaffold` accepts any 1.x of `@dor-tools/api`, where it named one exact version.
- `@dor-tools/scaffold/page` is marked unstable: the protocol does not cover a page's theme yet, so any release may change it.

### Removed

- `@dor-tools/scaffold/server` no longer exports `contentType` or `saveFileOperations`, and `@dor-tools/scaffold/shared` no longer exports `CONTROLS`, `isUncOrDevicePath`, `mediaType`, `parseJsonBody`, or `responseHeaders`. Use `readJsonBody` for a request's JSON. `startToolServer` already sends the response headers.

## [0.2.0] - 2026-12-13

### Changed

- `@dor-tools/scaffold`: add `tellHost`, which writes a message under the run's key to the terminal, or nothing outside a host. Importing `@dor-tools/scaffold/server` takes `DOR_TOOL_KEY` out of the Tool's environment, so no program the Tool starts inherits the key. `announceTool` writes the announcement itself and returns nothing; its `dehydrate` callback takes the key. `toolAnnouncement(tool, key, { title, dehydrate })` takes the key, and the title moves into its options.
- `@dor-tools/suite`: the viewers write to the terminal through `tellHost`, and print nothing on standard output.
- The editors' "Discard unsaved changes?" prompt numbers its choices, `1` Keep edits (was Cancel) and `2` Discard and reload, and a digit (or Enter on the focused choice) sinks it while held and chooses on release; Escape while held drops the press. Enter and Escape still keep the edits.
- The Markdown editor's link and image menu numbers its two choices and takes their digits, on release; Escape or Tab closes it and gives focus back to the editor.
- The Markdown editor's Images panel closes on Escape, from the panel or its toggle, and gives focus back to the toggle. Escape in a rename field still reverts an unfinished rename first.
- Hover highlights apply only on a device with a fine pointer that hovers, so a tap on a phone no longer leaves a button or folder row highlighted; on touch, a table's row and column tools always show.
- The Tools' own buttons shrink slightly while pressed, unless the system asks for reduced motion, and under reduced motion the Markdown editor's image settings dialog fades in without its rise and zoom.

### Fixed

- On Windows, `localRealpath` in `@dor-tools/scaffold/server` rejects links that switch drives or use drive-relative targets. It also rejects network shares and device paths returned by native `realpath`.
- `localRealpath` in `@dor-tools/scaffold/server` applies a `..` in a symlink's target only after following the components before it, as the filesystem does, instead of collapsing it first: for `a -> b/..`, where `b` is itself a link, it now answers where opening `a` leads.
- The folder Tool lists a compacted folder by the canonical path it checked to be inside its root.

## [0.1.1] - 2026-12-02

No code changes. The first release staged by the `release` workflow through npm's trusted publisher ([RELEASING.md](RELEASING.md)).

### Fixed

- `@dor-tools/scaffold`'s README said the package was private until 1.0. It is on npm at 0.x.

## [0.1.0] - 2026-12-02

The first release to npm.

This repository holds `api` (the OSC 367 Tool protocol), `scaffold` (helpers for building a Tool), and `suite` (the file, code, and folder Tools). It was split from the Dormouse repository, with its history, on 2026-12-02; references such as `diffplug/dormouse#1987` in older commits point there.

- Add `scaffold` (`@dor-tools/scaffold`): the capability server, save relay, and page theme every Tool needs, moved out of `suite` under Tool-neutral names.
- Remove `rehydrateFromDor` from `scaffold`: a Tool gets its state back in its page's URL ([protocol 0.1.0](api/CHANGELOG.md#010---2026-12-02)).
- The folder Tool reopens its view after a document navigation's Back or Forward, not only after a reap.
