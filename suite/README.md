# @dor-tools/suite

Dormouse's built-in Tools: `builtin:file` (the local-file viewer with its text, Markdown, and image editors), `builtin:code` (the source editor), and `builtin:folder`. Dormouse bundles them. This folder's `dormouse.yml` also declares them as `file`, `code`, and `folder`, so a copy you change runs from here as your own Tools. The bundled ones stay the default, and stay reachable as `builtin:file`, `builtin:code`, and `builtin:folder`.

Its version, which [`scaffold`](../scaffold/README.md) shares, counts changes to the three Tools and to what `dormouse.yml` declares. Its JavaScript entry points are for Dormouse, and any release may change them. [CHANGELOG.md](../CHANGELOG.md) lists what changed.

## Build

From the root of this repository:

```sh
pnpm install
pnpm --filter @dor-tools/suite build
```

Each Tool runs `node dist/main.js <file|code|folder> <target>` with the `node` on your `PATH`. Rebuild after a change, then close the open Tool and open the file again.

## Use your copy

Import the Tools into your user file, `~/.config/dormouse/dormouse.yml` (or `$XDG_CONFIG_HOME/dormouse/dormouse.yml`), and add `open` rules sending files and folders to them. `from` is this folder, relative to the user file or absolute, with no `~` or `$`; this example has this repository cloned at `~/.config/dormouse/dor-tools`. An entry's name is its name here unless it adds `tool:`.

```yaml
tools:
  # My copy of builtin:file.
  file:
    from: dor-tools/suite
  # My copy of builtin:code.
  code:
    from: dor-tools/suite
  # My copy of builtin:folder.
  folder:
    from: dor-tools/suite

open:
  - match: "*.{md,markdown}"
    tool: file
  - match: "*.{png,jpg,jpeg,gif,webp,avif,svg}"
    tool: file
  - match: "*.{txt,json,yaml,yml,toml,css,js,ts,tsx,py,rs,go,sh}"
    tool: file
  - match: "*.📁"
    tool: folder
```

The first matching rule wins. A file or folder no rule matches still opens in the bundled built-in, and `dor open --tool builtin:file <file>` picks the bundled one by name; `dor open --tool code <file>` picks your copy. Imports need no approval. `dor tool --list` shows what resolved.

Two things still differ from the bundled Tools: a link in your `code` to an HTML or SVG page asks before it opens, as it does under every Tool but `builtin:code` and `builtin:folder`, and a file that fails to open shows Dormouse's own error page, not one from your clone. In Dormouse, **Improve this Tool** on a built-in gives an agent these steps.
