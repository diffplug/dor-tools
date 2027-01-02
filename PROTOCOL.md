# The Dor Tool protocol

> **Status: 1.1.** This is the protocol as Dormouse implements it. Its version is that of [`@dor-tools/api`](api/README.md), and [its changelog](api/CHANGELOG.md) lists what each version changed. A 0.1 Tool, which writes its messages without a key, is not heard.

A **Dor Tool** is a command that runs in a terminal and serves a page. A **host** is a terminal that runs the command and shows its page in the same pane. [Dormouse](https://dormouse.sh) is the first host. This document is what a second host, or a Tool written without this repository's packages, needs to agree on.

A **run** is one execution of the command, from its start to its exit. Everything a Tool tells a host holds for that run alone, and the host forgets it when the run ends. Each run has its own [key](#the-runs-key), which is how the host tells the Tool's messages from anything else in its terminal.

What this document says a host or a Tool does is a rule for all of them; what it says Dormouse does is that one host's choice. Every length is counted in UTF-8 bytes.

One run, in order:

| Message | Example |
| - | - |
| Host → Tool: env var | `DOR_TOOL_KEY=cheese` |
| Tool → Host: OSC 367 | `ESC ] 367 ; serve ; {"v":1,"port":6008,"path":"/?t=Qx7","save":"/save?t=Qx7","dehydrate":true} ; cheese ESC \` |
| Host → Tool: HTTP GET | `GET http://127.0.0.1:6008/?t=Qx7&rehydrate=eyJ2IjoxLCJzdGF0ZSI6eyJ0b3AiOjQwfX0` |
| Tool → Host: OSC 367 | `ESC ] 367 ; state ; {"v":1,"dirty":true} ; cheese ESC \` |
| Host → Tool: HTTP POST | `POST http://127.0.0.1:6008/save?t=Qx7` with body `{"v":1}` |
| Tool → Host: HTTP reply | `200 {"v":1,"dirty":false}` |
| Host → Tool: interrupt | `SIGINT`, or `CTRL_C_EVENT` on Windows |
| Tool → Host: OSC 367 | `ESC ] 367 ; dehydrate ; {"v":1,"state":{"top":40}} ; cheese ESC \` |
| Tool | exits, and its key is dead |

The `t=Qx7` in `path` and `save` is a random token the Tool makes fresh each run, so that no other page open in the user's browser can guess the Tool's URLs ([Guard the port](#the-page), [Saving](#saving)).

## What a host must do

A Tool never asks what its host supports. It sends the messages it has a use for, and a Tool that never sends one never sees what that message brings. So the burden is on the host: **a host does everything a Tool would notice missing.**

| A Tool sends | Every host |
| - | - |
| `serve` with a `port` | shows the page, once it has checked that the port is the Tool's |
| `state`, and a `save` path | marks the pane unsaved, asks before closing it, and can ask the Tool to save |
| `open` | opens the named file in a pane other than the Tool's |
| `open` with `place: "self"` | interrupts the Tool and puts the target in its pane, keeps a history, and offers Back and Forward once there is one |
| `open` without `trusted: true` | asks the user before opening a file that would run script of its own |
| `open` with a `fragment` | hands the fragment to the run it starts for the target |
| `dehydrate`, on the host's interrupt | hands that state to the run it starts in the Tool's place |

Those duties are 1.0's. A later 1.x adds only what a Tool can do without, since an older host ignores it.

A host may leave out only what a Tool cannot notice:

| A Tool sends | A host may |
| - | - |
| `dehydrate: true` | stop the Tool while it is out of sight and start it again later with its state; a host that never does has left nothing out |
| `files` | show the user what the Tool has open, with actions such as copying a path; a host that shows nothing has left nothing out |
| `open` with `place: "preview"` | reuse one preview pane; a host without one opens the file as any other |
| `open` with a `slot` | keep a preview pane for each `slot`, and replace a Tool shown in that pane when it names its own `slot`; a host with one preview pane uses it for every `slot`, and opens such a target in another pane |
| a chat command | list and read the Tool's chats among its own, and open one in the Tool; a host that never runs it has left nothing out |

## The run's key

**A host makes a fresh key for each run and gives it to the Tool's process in its environment, as `DOR_TOOL_KEY`, when it starts it.** The key is 128 random bits, written as 22 characters of unpadded base64url (letters, digits, `-`, and `_`). It is good for that run alone: when the run ends, the host retires it and ignores every message that carries it.

- **A Tool ends every message with its key.** A Tool started without `DOR_TOOL_KEY` is not running in a host, and writes no message.
- **A Tool never writes its key anywhere but a message**: not to its output, a log, or its page. It does not pass the key to a child it does not trust, since a process holding the key can speak for the Tool.
- **A host retires the key when the run ends**, and a message written after that is not the Tool's: a child left running, or a file that captured a message, can only repeat a retired key.
- **A host never gives a terminal it starts a `DOR_TOOL_KEY` it inherited**, so a terminal opened from inside a Tool's run holds none of its key.
- How a host knows when a run starts and ends is its own. Dormouse runs the command in a shell, and its shell integration reports each command's start and end.

## Messages

A Tool writes a message to its terminal as one escape sequence. The spaces here are for reading; none is written:

```
ESC ] 367 ; <verb> ; <json> ; <key> ESC \
```

- `<verb>` is `serve`, `state`, `files`, `open`, or `dehydrate`.
- `<json>` is one JSON object of at most 4,096 bytes, with `"v": 1`. A host ignores a message without it, one whose `v` it does not speak, and any field it does not know.
- `<key>` is the run's [key](#the-runs-key). It holds no `;`, so a host takes it from after the last `;`, and the JSON may hold `;` in its strings.
- The sequence ends at `ESC \`, the standard string terminator, which no terminal sounds. A host also accepts `BEL`. A Tool writes no raw control character inside it: JSON already escapes U+0000 to U+001F, and a Tool escapes U+007F to U+009F as `\u00XX` too, since one of those can end the sequence early.
- **Version 1 only grows.** New optional fields, new verbs, and new values of `open`'s [`place`](#open) may be added. A host ignores a field or verb it does not know, and reads a `place` it does not know as `"new"`. A message a version 1 host would misread carries `"v": 2`, and a Tool that sends one sends the version 1 form first.
- **A host never stops acting on version 1**, whatever it learns later, so a Tool written to this document keeps working.
- A host ignores a malformed message whole. `serve` is the exception: a host ignores each invalid field of one and keeps the rest.
- No other terminal uses the number. The published sequence lists of xterm, iTerm2, WezTerm, ConEmu, mintty and DomTerm, and the terminfo.dev table, were read in 2026-12; none assigns `OSC 367`, and the nearest is mintty's `OSC 440`. A terminal that is not a host ignores it, as terminals do every `OSC` they do not know.

### Writing to the terminal

**A Tool writes its messages to its controlling terminal, never to its standard output or error.** On Linux and macOS that is `/dev/tty`; on Windows it is the console device `\\.\CONOUT$`, opened for reading and writing (a bare `CONOUT$` is an ordinary file to some runtimes, Node's among them). A command whose output is piped into a file or another program (`tool | tee log`) still reaches the host, and the key never lands in the file. A Tool that cannot open its terminal has no host to tell, and writes nothing.

A shell script does it in one line:

```sh
printf '\033]367;state;{"v":1,"dirty":true};%s\033\\' "$DOR_TOOL_KEY" > /dev/tty
```

### What a host does with them

Terminal output is not trusted. A file printed with `cat`, a child's log line, or a program on another machine can write these bytes too. The key is what makes a message the Tool's.

- **A host removes every `OSC 367` sequence from the terminal's output where it first reads it**, valid or not, keyed or not, of any verb, including one split across reads, before it stores, shows, or forwards any of that output. A key never reaches a scrollback, a replay, or another viewer.
- **A host acts on a message only when its key equals the live run's key**, compared in constant time, and ignores every other one. It never replies.
- **A host treats every field as untrusted text** even from the Tool: it bounds it, drops control characters, and never lets a path name another machine.

### `serve`

Written once the Tool's server is listening, and again whenever a field changes.

| Field | Type | Meaning |
| - | - | - |
| `port` | integer, 1 to 65535 | the loopback port to show |
| `path` | string | the path and query to open on that port; default `/` |
| `save` | string | the path and query on that port for the [save request](#saving) |
| `dehydrate` | boolean | `true`: this run can be [stopped and started again](#stopping-and-restoring) from its arguments alone |
| `name` | string | reserved; hosts read and ignore it |

- **Each `serve` replaces the one before it.** A `path`, `save`, or `dehydrate` left out returns to its default, so a Tool restates them each time. A `serve` with no `port` leaves the page showing.
- A changed `port` or `path` moves the page there. An unchanged one never reloads the page, or undoes where the user went in it.
- `path` and `save` are at most 2,048 bytes, start with exactly one `/`, and hold no backslash, space, or control character (C0, DEL, C1). Each needs a `port` in the same message.
- A `serve` with no `port` is valid when it states `dehydrate`, `true` or `false`: a Tool with no page can still say how it stops, and takes it back with `false`.
- **A host must show a port only if the Tool's own process tree is listening on it.** `serve` chooses among the Tool's ports; it never grants access to another program's.

### `state`

```json
{"v": 1, "dirty": true}
{"v": 1, "dirty": false, "chat": {"owner": "t3", "id": "thread-1"}}
```

What the Tool's page is in now. Written whenever any of it changes.

| Field | Type | Meaning |
| - | - | - |
| `dirty` | boolean | the page holds work the user has not saved or sent, such as an edited file or a typed prompt |
| `chat` | object | the one chat the page shows, such as a thread of an agent coordinator; absent when it shows none, as a list of chats, a draft, or a settings page |
| `chat.owner` | string | the program that drives the chat, such as `t3`: 1 to 32 lowercase letters and digits, starting with a letter |
| `chat.id` | string | that owner's id for the chat: 1 to 256 letters, digits, `_`, `.`, `:` and `-` |

- **Each `state` replaces the one before it whole**: a field it leaves out is gone. A host starts each run not knowing, and takes the latest report.
- A message without a boolean `dirty` is malformed. A host ignores an invalid `chat` alone, reading it as none.
- A report is never a save and never permission to stop the Tool.
- **A host may count the Tool's pane as showing the chat**, for example to bring it forward instead of opening the chat again. It never reads it as permission to drive the chat or as the Tool's identity, and one that does not know the owner may ignore it.

### `files`

```json
{"v": 1, "files": [{"path": "/abs/notes/todo.md"}]}
{"v": 1, "files": [{"label": "before", "path": "/abs/a.json"}, {"label": "after", "path": "/abs/b.json"}]}
```

What the Tool has open, in the order to show it. Written whenever the list changes.

| Field | Type | Meaning |
| - | - | - |
| `files` | array | every file and folder the Tool has open; empty when it has none |
| `files[].path` | string | an absolute local path, by the rule of [`open`](#open)'s `path`; a folder's ends with a separator, `/` or `\` |
| `files[].label` | string | its part among the others, such as `before` and `after` in a comparison; at most 200 bytes, not blank, with no control character |

- **Each `files` replaces the one before it.** A host starts each run with an empty list. One invalid entry makes the whole message malformed, so a host never shows half of a comparison.
- **The list is for the user to see and act on**, such as copying a path or showing a file in the system's file manager. It opens nothing by itself, and a host never reads it as the Tool's identity or as a grant to reach a file.
- A host does not expect a path to exist: a file can be deleted while a Tool shows it.
- A Tool whose list does not fit one message sends the entries that matter most.

### `open`

```json
{"v": 1, "path": "/abs/notes/todo.md", "place": "preview", "trusted": true}
{"v": 1, "path": "/abs/notes/other.md", "place": "self", "fragment": "second-heading"}
```

| Field | Type | Meaning |
| - | - | - |
| `path` | string | an absolute local path: starting with `/`, or a drive letter followed by `:\` or `:/`; at most 2,048 bytes, with no control character (C0, DEL, C1) |
| `place` | `"preview"`, `"self"`, or `"new"` | where it opens: the host's reusable preview pane, this Tool's own pane, or a pane other than this one, which may be one already showing the file; default `"new"`, as is any value the host does not know |
| `trusted` | boolean | `true`: the user picked this exact file in the Tool's page; default `false` |
| `fragment` | string | a place in the target, such as a link's fragment, decoded: the text after `#`; at most 2,048 bytes, with no control character |
| `slot` | string | with `place: "preview"`, which preview pane: any name the Tool chooses, from 1 to 256 bytes, with no control character; default the host's one unnamed preview pane |

- **`place` says where, and `trusted` says who chose.** A Tool sets `trusted: true` only for a file the user picked directly, as in a file listing. It leaves it out for a target that came from content, such as a link in a document, whose author chose it.
- **A host asks before it opens a target that is not trusted and would run script of its own**, such as an HTML file, and opens nothing if the user declines. It does not ask for a trusted one. A host cannot check the claim: it protects a user from content passing through an honest Tool, and is no defence against the Tool itself.
- **The Tool gets no answer.** It cannot tell an `open` that worked from one the host refused or the user cancelled.
- A host passes a `fragment` unread to the run it starts for the target, in [`rehydrate`](#restoring-state). It is lost when the host shows a pane that already has the target.
- What a `fragment` names is the target Tool's to decide. For a Markdown heading, use the rule GitHub does, so that two Tools agree: lowercase the heading's text, drop every character but letters, digits, `_`, `-`, and spaces, turn each space into `-`, and give a repeat `-1`, `-2`, and so on.
- **A `slot` names a preview pane, and grants nothing.** Every Tool naming the same `slot` shares its pane, so a Tool shown in a slot can name that slot again to be replaced there by what it opens, as `place: "self"` would replace it. A host that does not know `slot` opens that target in another pane, so a Tool never depends on being replaced. One that wants a pane of its own names something no other Tool would, such as its project's path. Slots are as wide as the host's preview pane: in Dormouse, one Workspace's. A host that knows `slot` checks it wherever it appears: an invalid one makes the whole message malformed, whatever its `place`, and the host ignores the message. It places by `slot` only on `place: "preview"`, and ignores a valid one on another `place`. An older host that does not know `slot` ignores the field, as any unknown field, and a host with one preview pane shows every preview there.
- **`place: "self"` stops the sender.** The host checks that it can open the target, asks the user if the Tool reported `dirty: true`, then [interrupts the Tool](#stopping-and-restoring) and puts the target in its pane. From a Tool that was not started on a file or folder, there is nothing for Back to return to, so the host opens the target in another pane and leaves the Tool running. It stops nothing when the Tool or another pane already shows the target; it shows that pane.

### `dehydrate`

```json
{"v": 1, "state": {"tab": "open", "scroll": 1240}}
```

A small state the Tool writes after the host's interrupt, just before it exits, which is still inside the run, so its key is still live. `state` is any JSON value except `null`, and means nothing to the host. A Tool with nothing to restore writes `{"v": 1}` with no `state`, which tells the host not to wait for one. A host keeps a state only from a run that announced `dehydrate: true`, only when it is written after the host's own interrupt, and only the last. It keeps the `state` value and nothing else from the message. [Restoring state](#restoring-state) has the size limit.

## The page

- The host opens `http://<address>:<port><path>`. `<address>` is the loopback address the Tool listens on, `127.0.0.1` or `[::1]`, never the name `localhost`.
- The Tool's server sees a `Host` header naming that address and port. A request from the Tool's own page carries no `Origin`, or one naming the same.
- The page may run at another origin than the Tool's: Dormouse shows it through a proxy on a port of its own, which passes the Tool no cookies and refuses a service worker. A page uses relative URLs, and keeps what it must remember in its URL or its server.
- **Guard the port.** Any page open in the user's browser can send a request to a loopback port, and a hostile site can point its own name at `127.0.0.1`. A Tool that shows anything private puts an unguessable token, made fresh each run, in `path`, and refuses a request whose `Host` is not its own address and port.

## Saving

A Tool that announced a `save` path can be saved from the host's "unsaved changes" prompt.

1. The host sends `POST <save>` to the announced port, at [the page's address](#the-page), with `Content-Type: application/json`, the body `{"v":1}`, and no `Origin` header. It sends nothing unless that port is still the Tool's own.
2. The Tool saves, then answers `200` with `{"v":1,"dirty":false}`, or with `{"v":1,"dirty":true,"error":"Disk full"}` to say why it could not.
3. The host counts it saved only on a 2xx reply with `dirty: false` and no `error`, and only if no `dirty: true` report came while it waited. It waits at most 15 seconds, follows no redirect, and reads at most 4,096 bytes. It takes the reply's `dirty` as a `state` report.

```mermaid
sequenceDiagram
  participant P as Tool's page
  participant T as Tool's process
  participant H as Host
  H->>T: env var: DOR_TOOL_KEY, as the run starts
  T->>H: OSC 367: serve, with a port and a save path
  H->>P: HTTP GET to the Tool's port: opens the page
  P->>T: the user's edit, in the Tool's own way
  T->>H: OSC 367: state, dirty true
  Note over H: marks the pane unsaved
  Note over H: the user closes the pane and picks Save
  H->>T: HTTP POST to the save path: save now
  T->>P: save, in the Tool's own way
  alt saved
    T-->>H: HTTP reply: 200, dirty false
    Note over H: closes the pane, which ends the run and its key
  else not saved
    T-->>H: HTTP reply: 200, dirty true, and an error
    Note over H: keeps the pane and shows the error
  end
```

**Put an unguessable token in the `save` path, made fresh each run, and refuse a save request that carries an `Origin`.** A browser always sends `Origin` on a cross-site POST, so the refusal stops another web page; the token stops anything else that was never told the path.

## Stopping and restoring

A host stops a Tool with the terminal's interrupt, the one a person sends by pressing Ctrl+C at a running command: the Tool's process receives `SIGINT`, or `CTRL_C_EVENT` on Windows.

| A host interrupts a Tool | Only if |
| - | - |
| to stop it while it is out of sight | its latest `serve` says `dehydrate: true`, and it did not report `dirty: true` |
| to replace it, after its own `open` with `place: "self"`, or on Back or Forward | the user agreed, when it reported `dirty: true` |
| to show another file in a preview pane | it did not report `dirty: true` |

- **A Tool exits within one second of the interrupt.** A host may give up on one that has not: Dormouse abandons a replacement after that second, and kills a Tool it stopped out of sight after three.
- **This is not the copy shortcut.** A key pressed in the Tool's page belongs to the page. A host never turns it into an interrupt, so copying in a page never stops a Tool.
- **A Tool cannot tell the host's interrupt from a person's.** Both mean stop.
- **A Tool with a terminal interface that reads keys itself** receives the interrupt as the byte `0x03`, with no signal. If it announced `dehydrate: true` it must treat that byte as stop, so it cannot use Ctrl+C for anything else.

A Tool that announced `dehydrate: true` promises that its command and arguments alone start it correctly: the host runs the same command again, in the same directory. A host that may stop such a Tool may also close its pane without asking. Such a Tool may write a [`dehydrate`](#dehydrate) message before it exits. The state only adds fidelity: a scroll position, an open tab. It is never a document; unsaved work belongs to [`state` and saving](#saving).

### Restoring state

The run a host starts in a stopped Tool's place gets the state back in the URL of its page's first request. The host appends one query parameter to the path the Tool announced:

```
http://<address>:<port><path>?rehydrate=<base64url of JSON>
```

The host builds the JSON: `{"v": 1}`, with `"state"` when it holds one, and `"fragment"` when an `open` named one. The value is base64url of the JSON's UTF-8 bytes, with no padding, so it uses only letters, digits, `-`, and `_`. For a state of `{"top": 40}` and a fragment `setup`:

```
?rehydrate=eyJ2IjoxLCJzdGF0ZSI6eyJ0b3AiOjQwfSwiZnJhZ21lbnQiOiJzZXR1cCJ9
```

A path that already has a query gets the parameter after `&`, and before any `#`. A Tool's own `path` and `save` never have a `rehydrate` parameter; a host ignores one that does.

- **A host puts it on the first load of that run only, and hands a state to one run.** The URL it remembers for the pane, and any reload, never carries it. A browser may request that first URL more than once.
- **A Tool reads it from the first request for its page only**, keeps it in its server for later requests, and starts from its arguments when it is absent or unreadable. A value that is not base64url of JSON of this shape is never an error; it is nothing held.
- **A Tool treats it as untrusted**: whoever reaches the page first can write that URL.
- **The value is at most 4,096 characters, which is 3,072 bytes of JSON.** A host that holds more drops the state and keeps the fragment. A Tool with more to keep can write a file and put its path in the state. Since the state is untrusted, it reads only a path it wrote itself; what that file holds is the Tool's own risk.
- **A Tool with no page gets nothing back.** It can still announce `dehydrate: true` and be stopped; it starts from its arguments.

A Tool stopped while hidden, and shown again:

```mermaid
sequenceDiagram
  participant T as Tool, first run
  participant H as Host
  participant N as Tool, next run
  H->>T: env var: DOR_TOOL_KEY, as the run starts
  T->>H: OSC 367: serve, with a port and dehydrate true
  H->>T: HTTP GET: the page
  Note over H: the pane goes out of sight, and the Tool has not reported dirty true
  H->>T: interrupt: stop now
  T->>H: OSC 367: dehydrate, with a state
  Note over T: exits, and its key is dead
  Note over H: keeps the state
  Note over H: the pane is shown again
  H->>N: env var: a fresh DOR_TOOL_KEY, as it runs the same command
  N->>H: OSC 367: serve
  H->>N: HTTP GET: the page, rehydrate on this first URL
  Note over N: restores from the state
  H->>N: HTTP GET: any later load, no rehydrate
```

### A link, then Back

A link from one document to a heading in another, then Back. Each run is its own process, and the two Tools need not be the same program:

```mermaid
sequenceDiagram
  participant A as Tool on a.md
  participant H as Host
  participant B as Tool on b.md
  Note over A: announced dehydrate true
  Note over A: the user clicks a link to b.md, heading second
  A->>H: OSC 367: open b.md, place self, fragment second
  Note over H: checks it can open b.md, and asks first if a.md is unsaved
  H->>A: interrupt: stop now
  A->>H: OSC 367: dehydrate, with its position
  Note over A: exits, and its key is dead
  Note over H: history is a.md with that state, then b.md
  H->>B: env var: a fresh DOR_TOOL_KEY, as it runs the command for b.md in the same pane
  B->>H: OSC 367: serve
  H->>B: HTTP GET: the page, rehydrate carries the fragment
  Note over H: offers Back, and the user presses it
  H->>B: interrupt: stop now
  B->>H: OSC 367: dehydrate, with its position
  Note over B: exits, and its key is dead
  H->>A: env var: a fresh DOR_TOOL_KEY, as it runs the command for a.md again
  A->>H: OSC 367: serve
  H->>A: HTTP GET: the page, rehydrate carries the state a.md left
```

## Chat owners

A Tool that shows an agent coordinator's chats, such as T3 Code's threads, can **own** them: its host then lists and reads them beside its own, and opens one in the Tool. The Tool answers through a **chat command**, apart from its page, which the host runs once per request:

| Host → chat command | Chat command → host |
| - | - |
| `{"v":1,"verb":"list","all":false}` | `{"v":1,"chats":[<chat>, …]}` |
| `{"v":1,"verb":"show","id":"thread-1"}` | `{"v":1,"chat":<chat>}`, or `{"v":1,"chat":null}` when it has none by that id |
| `{"v":1,"verb":"read","id":"thread-1"}` | `{"v":1,"chat":<chat>,"messages":[{"role":"user","text":"…"}, …]}` |
| `{"v":1,"verb":"fork","id":"thread-1"}` | `{"v":1,"chat":<the new chat>}` |
| any | `{"v":1,"error":{"code":"unavailable","message":"T3 Code is not running"}}` |

- **The host writes the request to the command's standard input and closes it, and reads one JSON object from its standard output** once it exits 0, at most 64 MiB. It reads anything else, or a nonzero exit, as a failure. The command writes nothing else to standard output; what it writes to standard error is its own.
- **The command runs with the user's environment but never a `DOR_TOOL_KEY`**, outside any terminal, and is no run of the Tool. How a host learns of it is as much its own as [declaring a Tool](#not-in-10); Dormouse reads `chats` in the Tool's `dormouse.yml` entry.
- **The owner's name** follows [`state`](#state)'s `chat.owner`, and each id its `chat.id`. A host names a chat by the two, as Dormouse's `chat:t3_thread-1`. A host keeps its own owners' names, and ignores a Tool that declares a name already taken.
- `list` answers every chat a person started, and with `all: true`, those other agents started too. `show`, `read`, and `fork` name one by `id`. **`fork` alone changes anything**: it makes a new branch of the chat and answers it. A host asks it only when its user does.
- `read`'s messages are oldest first. `role` is `user`, `assistant`, `tool` (one line per tool call), or `summary` (a recap of what came before); a host drops any other. A message's `text` keeps its line breaks and tabs; a host drops its other control characters, reads a carriage return as a line break, and may cut one past a million characters.
- An error's `code` is `unavailable` (what the Tool reaches is not running), `not_found`, or `failed`, and its `message` is for the user. A host lists the other owners' chats without an owner that cannot answer.
- A coordinator that runs other agents leaves their sessions behind too, and a host that lists those agents' chats would list each twice. **A host that lists an agent's own sessions leaves out the ones the Tool says its coordinator started**, by the mark each records: Claude Code's `entrypoint`, Codex's `originator`. It does so even while the Tool cannot answer, since the coordinator resumes them once it can, and a second program resuming one meanwhile would make two writers. Dormouse reads them in `chats.sessions`.
- A host may give up on a command that has not answered. Dormouse waits 30 seconds.

A `<chat>`:

| Field | Type | Meaning |
| - | - | - |
| `id` | string | the owner's id for it |
| `title` | string or null | what the user or the agent called it; a host bounds it and drops control characters |
| `cwd` | string or null | the absolute local folder it works in, by the rule of [`open`](#open)'s `path` |
| `updated` | string | when it last changed, as ISO 8601 |
| `parent` | string or null | the id of the chat that started it |
| `subagent` | boolean | another agent started it; default `false` |
| `open` | array of strings | the arguments that start the Tool on this chat: at most 16, each at most 2,048 bytes with no control character |

- **A host drops an invalid chat or message alone**, and treats every field as untrusted text, as it does a [message](#what-a-host-does-with-them).
- **To open a chat, the host shows the pane whose [`state`](#state) names it, else starts the Tool with the chat's `open`.** Those arguments go to the Tool as any user's would: they grant nothing.

## Not in 1.0

- **Declaring and starting a Tool.** Each host has its own way. Dormouse reads a `dormouse.yml` and runs `dor tool <name>`; the [README](README.md) shows both. A second host may read the same file or not. Either way it gives the run its key.
- **Theme.** Dormouse gives a Tool's page its colors by rewriting the page as it passes through a proxy, publishing `--vscode-*` CSS variables, a body class, and a `dormouse:theme` event. None of that is protocol yet. A page should give every variable a fallback and follow `prefers-color-scheme` without one.
- **`X-Dormouse-Preserve-CSP`.** A response header that tells Dormouse's proxy to keep the page's own Content Security Policy. It goes with the theme.
