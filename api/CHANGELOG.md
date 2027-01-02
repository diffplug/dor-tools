# Protocol changelog

All notable changes to [the Dor Tool protocol](../PROTOCOL.md) and to `@dor-tools/api`, the package that implements it. They share one version. The scaffold and the built-in Tools have [their own changelog](../CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/), and the version follows [semantic versioning](https://semver.org).

## [Unreleased]

### Added

- `state` gains an optional `chat`: the one chat the Tool's page shows, by the program that drives it and that program's id for it, such as `{"v": 1, "dirty": false, "chat": {"owner": "t3", "id": "<thread>"}}`. A host can then count the Tool's pane as showing that chat. Each `state` replaces the last whole, so one without `chat` shows none. A host that does not know the field ignores it. `dirty` also covers work not yet sent, such as a typed prompt.
- `@dor-tools/api`: `ToolState` and `stateSequence` carry `chat`, `parseToolState` reads it, and `ToolChat` names its shape.
- Chat owners: a Tool can own chats through a chat command, apart from its page, that answers one JSON request (`list`, `show`, `read`, or `fork`) on its standard input with one reply on its standard output. A host lists and reads them among its own, and opens one by starting the Tool with the arguments the chat names. A host that never runs it has left nothing out.
- Chat owners: a host that lists an agent's own sessions, such as Claude Code's or Codex's, leaves out the ones a Tool says its coordinator started, by the mark each records, so it lists each chat once, as the Tool's.
- `@dor-tools/api/chats`: `parseChatRequest` for a Tool's command, `parseChatReply` for a host, and the `ChatRequest`, `ChatReply`, `OwnedChat`, and `OwnedChatMessage` shapes. `validChatOwner` and `validChatId` check the names `state`'s `chat` uses too.

## [1.1.0] - 2026-12-15

### Added

- `open` gains an optional `slot`: with `place: "preview"`, the name of the preview pane to use, so a host can keep more than one. A host that knows it refuses an `open` whose `slot` is invalid, on any `place`; a host that does not know it ignores it and uses its one preview pane.
- `@dor-tools/api`: `ToolOpen` and `openSequence` carry `slot`, `parseToolOpen` reads it, and `validToolSlot` checks one.

## [1.0.0] - 2026-12-14

The protocol is stable. A Tool written to 1.0 keeps working: version 1 only grows, and a host never stops acting on it.

### Added

- The protocol gains a `files` message: a Tool lists the files and folders it has open, each with an optional label such as `before` and `after`, and a host can offer to copy their paths or show them. A host that does not know it ignores it.
- `@dor-tools/api`: add `filesSequence`, `parseToolFiles`, `ToolFile`, and `ToolFiles`.

### Changed

- A host reads an `open` whose `place` it does not know as `"new"`, where it ignored the message, so a later version can add a place. `parseToolOpen` does the same.
- A `serve` that states neither a `port` nor `dehydrate` is ignored, as the protocol already said; `parseToolAnnounce` accepted one with a `name` alone.

### Removed

- `serve`'s `key`, by which a running Tool changed the identity its pane is reused under, is gone from `ServeOptions` and `ToolAnnounce`. It was never in the protocol.

## [0.2.0] - 2026-12-13

### Changed

- The protocol is 0.2: every OSC 367 message ends with the run's key, which the host gives the Tool as `DOR_TOOL_KEY`, and a host acts only on a message carrying the live run's key. A Tool writes its messages to its terminal (`/dev/tty`, the console device `\\.\CONOUT$` on Windows), never its standard output. A 0.1 Tool, writing without a key, is no longer heard.
- `@dor-tools/api`: every encoder takes the key as its last argument, and throws on a malformed one. Add `TOOL_KEY_ENV`, `validToolKey`, and `keyedToolContent`, which a host reads each message through.
- `@dor-tools/api`: the encoders end each message with `ESC \`, the standard terminator, where they wrote BEL. A host still accepts either.

## [0.1.1] - 2026-12-02

No code changes.

### Fixed

- `PROTOCOL.md`'s status line said the protocol was not published yet.

## [0.1.0] - 2026-12-02

The first release to npm.

- A Tool now gets its `dehydrate` state back only as the `rehydrate` query parameter of its page's first request, after a reap and after a document navigation alike: the payload object, plus `"fragment"` when a link named a heading. `api` adds `REHYDRATE_PARAM`, `REHYDRATE_PARAM_LIMIT`, `rehydrateUrl`, and `withoutRehydrateParam`. The parameter's encoded value is at most 4,096 characters, and `dehydrateSequence` throws on a state that would pass it.
- Remove `DEHYDRATE_ENV`: Dormouse no longer sets `DORMOUSE_DEHYDRATE` and no longer has `dor tool --rehydrate`. A Tool with no page gets no state back.
- Every OSC 367 limit counts UTF-8 bytes, not UTF-16 units, in the encoders and the parsers alike: the 4,096 payload, and the 2,048 of `serve`'s `path` and `save` and `open`'s `path` and `fragment`.
- Each `serve` replaces the last whole: a field left out returns to its default, so a Tool restates its `save` path and `dehydrate` every time. A `serve` without `port` leaves the page where it is, and one without `key` keeps the key.
- `serve` requires `"v": 1`, as every other verb does: one without it is not an announcement. `serveSequence` already wrote it.
- `open` replaces `preview` and `disposition` with `place` (`"preview"`, `"self"`, or `"new"`, the default; `"self"` interrupts the sending Tool and puts the target in its pane) and `trusted` (default false), and takes a `fragment` with any `place`. Set `trusted` only for a file the user picked in the Tool's page: Dormouse asks before opening an untrusted target as a page that runs its own script, a preview included. The folder Tool marks its picks `trusted`; the Markdown editor's links do not. `ToolOpen` and `openSequence` change to match.
- Remove `persist` from `serve` (and `ServeOptions` and `ToolAnnounce`). A Tool that must not be stopped announces without `dehydrate: true`; one that opted in withdraws by announcing again without it, or with `dehydrate: false` alone when it has no port.
- The `rehydrate` parameter's value is unpadded base64url of the JSON's UTF-8 bytes, no longer percent-encoded JSON, so its length is four thirds of the JSON's bytes in any language: `REHYDRATE_PARAM_LIMIT` stays 4,096 characters, which is 3,072 bytes of JSON. `readRehydrateParam` replaces `readDehydrated`, returning the `state` and the `fragment`; anything else reads as nothing held.
- The host builds the `rehydrate` object itself: `"v": 1`, the `state` the Tool wrote and nothing else from its `dehydrate`, and the `fragment` an `open` named. Past the limit it drops the state and keeps the fragment. `ToolDehydrate` carries the state alone.
- A `dehydrate` without `state`, `{"v":1}`, means the Tool kept nothing: it ends the host's wait and holds nothing. `dehydrateSequence()` with no argument writes it, and the built-in viewers write it where they wrote `false`, which is now an ordinary state.
- A `serve` `path` or `save` whose query names a `rehydrate` parameter is ignored, and `serveSequence` throws on one: the host's first load could not tell the Tool's from its own.
