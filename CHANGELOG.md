# Changelog

All notable changes to Dor Tools will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

## [0.2.1] - 2026-12-14

### Added

- The protocol gains a `files` message: a Tool lists the files and folders it has open, each with an optional label such as `before` and `after`, and a host can offer to copy their paths or show them. The document is 0.3; a 0.2 host ignores the message.
- `@dor-tools/api`: add `filesSequence`, `parseToolFiles`, and `ToolFile`.
- `@dor-tools/suite`: the file, code, and folder Tools tell the host what they have open.

## [0.2.0] - 2026-12-13

### Changed

- The protocol is 0.2: every OSC 367 message ends with the run's key, which the host gives the Tool as `DOR_TOOL_KEY`, and a host acts only on a message carrying the live run's key. A Tool writes its messages to its terminal (`/dev/tty`, the console device `\\.\CONOUT$` on Windows), never its standard output. A 0.1 Tool, writing without a key, is no longer heard.
- `@dor-tools/api`: every encoder takes the key as its last argument, and throws on a malformed one. Add `TOOL_KEY_ENV`, `validToolKey`, and `keyedToolContent`, which a host reads each message through.
- `@dor-tools/api`: the encoders end each message with `ESC \`, the standard terminator, where they wrote BEL. A host still accepts either.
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
- `PROTOCOL.md`'s status line said the protocol was not published yet.

## [0.1.0] - 2026-12-02

The first release to npm, as `@dor-tools/api`, `@dor-tools/scaffold`, and `@dor-tools/suite`.

This repository holds `api` (the OSC 367 Tool protocol), `scaffold` (helpers for building a Tool), and `suite` (the file, code, and folder Tools). It was split from the Dormouse repository, with its history, on 2026-12-02; references such as `diffplug/dormouse#1987` in older commits point there.

- Add `scaffold` (`@dor-tools/scaffold`): the capability server, save relay, and page theme every Tool needs, moved out of `suite` under Tool-neutral names.
- A Tool now gets its `dehydrate` state back only as the `rehydrate` query parameter of its page's first request, after a reap and after a document navigation alike: the payload object, plus `"fragment"` when a link named a heading. `api` adds `REHYDRATE_PARAM`, `REHYDRATE_PARAM_LIMIT`, `rehydrateUrl`, and `withoutRehydrateParam`. The parameter's encoded value is at most 4,096 characters, and `dehydrateSequence` throws on a state that would pass it.
- Remove `DEHYDRATE_ENV` from `api` and `rehydrateFromDor` from `scaffold`: Dormouse no longer sets `DORMOUSE_DEHYDRATE` and no longer has `dor tool --rehydrate`. A Tool with no page gets no state back.
- The folder Tool reopens its view after a document navigation's Back or Forward, not only after a reap.
- Every OSC 367 limit counts UTF-8 bytes, not UTF-16 units, in the encoders and the parsers alike: the 4,096 payload, and the 2,048 of `serve`'s `path` and `save` and `open`'s `path` and `fragment`.
- Each `serve` replaces the last whole: a field left out returns to its default, so a Tool restates its `save` path and `dehydrate` every time. A `serve` without `port` leaves the page where it is, and one without `key` keeps the key.
- `serve` requires `"v": 1`, as every other verb does: one without it is not an announcement. `serveSequence` already wrote it.
- `open` replaces `preview` and `disposition` with `place` (`"preview"`, `"self"`, or `"new"`, the default; `"self"` interrupts the sending Tool and puts the target in its pane) and `trusted` (default false), and takes a `fragment` with any `place`. Set `trusted` only for a file the user picked in the Tool's page: Dormouse asks before opening an untrusted target as a page that runs its own script, a preview included. The folder Tool marks its picks `trusted`; the Markdown editor's links do not. `ToolOpen` and `openSequence` change to match.
- Remove `persist` from `serve` (and `ServeOptions` and `ToolAnnounce`). A Tool that must not be stopped announces without `dehydrate: true`; one that opted in withdraws by announcing again without it, or with `dehydrate: false` alone when it has no port.
- The `rehydrate` parameter's value is unpadded base64url of the JSON's UTF-8 bytes, no longer percent-encoded JSON, so its length is four thirds of the JSON's bytes in any language: `REHYDRATE_PARAM_LIMIT` stays 4,096 characters, which is 3,072 bytes of JSON. `readRehydrateParam` replaces `readDehydrated`, returning the `state` and the `fragment`; anything else reads as nothing held.
- The host builds the `rehydrate` object itself: `"v": 1`, the `state` the Tool wrote and nothing else from its `dehydrate`, and the `fragment` an `open` named. Past the limit it drops the state and keeps the fragment. `ToolDehydrate` carries the state alone.
- A `dehydrate` without `state`, `{"v":1}`, means the Tool kept nothing: it ends the host's wait and holds nothing. `dehydrateSequence()` with no argument writes it, and the built-in viewers write it where they wrote `false`, which is now an ordinary state.
- A `serve` `path` or `save` whose query names a `rehydrate` parameter is ignored, and `serveSequence` throws on one: the host's first load could not tell the Tool's from its own.
