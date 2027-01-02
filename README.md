# Dor Tools

A Dor Tool is a command that [Dormouse](https://dormouse.sh) runs in a pane and shows as a page. The pane is a terminal and a browser at once: the command runs in the terminal, and the page it serves fills the pane. A dev server, a file viewer, and a review board are all Tools.

This repository holds the Tool protocol, helpers for building a Tool, and the Tools that Dormouse bundles.

## 1. Wrap a command you already run

Put a `dormouse.yml` at the root of your project:

```yaml
tools:
  # This project's dev server.
  dev:
    run: npm run dev
    port: auto
    prespawn_dedupe: [dev, $HERE]
```

Then, in a Dormouse terminal anywhere inside the project:

```sh
dor tool dev
```

Dormouse asks once whether to allow this project's file, then opens a pane showing the page your dev server serves.

- `port: auto` shows the one port the command opens.
- `prespawn_dedupe` is the Tool's identity. Running `dor tool dev` again shows the pane that is already running, and `$HERE` (the folder of this `dormouse.yml`) gives each checkout its own.

`dor tool --list` prints every Tool Dormouse can see from where you are.

## 2. Change a built-in Tool

Dormouse opens files and folders in its own Tools: a Markdown editor, an image viewer and editor, an HTML preview, a media player, a code editor, and a folder view. Their source is [`suite/`](suite/README.md). Build a copy, import the Tool you are changing into your user file, and add a rule for which files open in it. The bundled Tools stay the default for everything else, and stay available by name.

[`suite/README.md`](suite/README.md) has the steps.

## 3. Write your own

Start from [`@dor-tools/scaffold`](https://www.npmjs.com/package/@dor-tools/scaffold). It does the parts of a Tool that are easy to get wrong: it serves your page on loopback under an unguessable address, refuses requests from any other site, tells Dormouse the port, and carries the host's Save button and theme to your page.

```sh
npm install @dor-tools/scaffold
```

A complete Tool, `hello.mjs`:

```js
import { announceTool, reply, startToolServer } from '@dor-tools/scaffold/server';
import { HttpError } from '@dor-tools/scaffold/shared';

const tool = await startToolServer({
  csp: "default-src 'none'",
  unavailable: 'Page unavailable',
  route: async (req, res, prefix) => {
    if (req.url !== prefix) throw new HttpError(404);
    reply(res, 200, '<h1>Hello</h1>', 'text/html; charset=utf-8');
  },
});
announceTool({ ...tool, path: tool.prefix }, 'Hello');
```

Declare it in the project's `dormouse.yml`, beside `hello.mjs`:

```yaml
tools:
  # Says hello.
  hello:
    run: [node, $HERE/hello.mjs]
    prespawn_dedupe: [hello, $HERE]
```

Then run `dor tool hello`. With no `port:`, Dormouse shows nothing until the Tool announces its port, which `announceTool` does once the server listens.

[`scaffold/README.md`](scaffold/README.md) covers the rest: reporting unsaved changes, answering Save, and following the host's theme. The built-in Tools in [`suite/`](suite/README.md) are built on it, and are the fullest examples.

### Where a Tool lives

A Tool is an entry under `tools:` in one of two files:

| File | Holds | Approval |
| - | - | - |
| `dormouse.yml` in a project | Tools for that project | Asked once per project |
| `~/.config/dormouse/dormouse.yml`, your user file | Your own Tools, in every project | None |

A Tool you keep across projects can live in a folder of its own beside the user file. Declare it in a `dormouse.yml` in that folder, then import it into the user file by name:

```yaml
tools:
  # Notes board, declared as `notes` in notes-tool/dormouse.yml beside this file.
  notes:
    from: notes-tool
```

### What a Tool can tell Dormouse

A Tool tells Dormouse things while it runs by writing short escape sequences to its terminal, each ending with the key Dormouse gives that run:

| It says | Dormouse then |
| - | - |
| which port and path to show | shows that page |
| it has unsaved changes | asks before closing the pane, and can ask the Tool to save |
| open this file | opens it as `dor open` would |
| it can be restarted from its arguments | stops it after a while out of sight, and starts it again when shown |

The scaffold's `announceTool` and `tellHost` write them for you, encoded by [`@dor-tools/api`](https://www.npmjs.com/package/@dor-tools/api). A Tool that is not written in JavaScript, or that brings its own server, can use `@dor-tools/api` alone, or write the same bytes from any language.

### Owning chats

A Tool that shows an agent coordinator's chats can let `dor chat` list, read, open, and fork them beside Claude Code's and Codex's. Give its entry a `chats` with the owner's name and a command that answers one JSON request on its standard input ([`PROTOCOL.md`](PROTOCOL.md#chat-owners)):

```yaml
tools:
  ttt:
    run: [node, $HERE/bin/ttt.mjs, pane, $ARGS]
    chats:
      owner: t3
      run: [node, $HERE/bin/ttt.mjs, chats]
      # The marks T3 Code's Claude and Codex sessions record, so dor chat lists each once, as T3's.
      sessions: { claude: t3-code, codex: T3 Code }
```

`dor chat list` runs every owner's command without asking, so Dormouse reads `chats` only from your user file and the Tools it imports. `dor chat open` starts the Tool with the arguments each chat names, unless a pane already shows it.

`dor skill tools` prints the full guide, with every sequence and the loop for changing a running Tool. It is written for a coding agent.

[`PROTOCOL.md`](PROTOCOL.md) is the protocol itself, for a terminal that wants to host Tools and for a Tool written without these packages.

## 4. Show it off

The [Tool showcase](SHOWCASE.md) lists Tools people have made. [Add yours](SHOWCASE.md#add-your-tool) with a pull request.

## Packages

| Package | Folder | What it is |
| - | - | - |
| [`@dor-tools/api`](https://www.npmjs.com/package/@dor-tools/api) | [`api/`](api/README.md) | The Tool protocol (OSC 367), for Tools and for the hosts that run them. No runtime dependencies. |
| [`@dor-tools/scaffold`](https://www.npmjs.com/package/@dor-tools/scaffold) | [`scaffold/`](scaffold/README.md) | Helpers for building a Tool on `api`: the loopback server under a capability URL, the save relay, the page's theme. Depends only on `api`. |
| [`@dor-tools/suite`](https://www.npmjs.com/package/@dor-tools/suite) | [`suite/`](suite/README.md) | The Tools that Dormouse bundles as `builtin:markdown`, `builtin:image`, `builtin:html`, `builtin:media`, `builtin:code`, and `builtin:folder`, built on `scaffold`. |

Each builds on the one above it, and each is published to npm under `@dor-tools`. They follow [semantic versioning](https://semver.org). `api` carries the protocol's version and has [its own changelog](api/CHANGELOG.md); `scaffold` and `suite` share a version and [a changelog](CHANGELOG.md).

An MIT-licensed reference host is on the way.

## Build

It needs [pnpm](https://pnpm.io), which fetches the Node.js version this repository pins:

```sh
pnpm install
pnpm build
pnpm test
```

Each package's `test` script builds it and runs its tests.

## License

[MIT](LICENSE), covering every package.
