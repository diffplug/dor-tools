# @dor-tools/suite

Dormouse's built-in Tools: `builtin:markdown` (the Markdown editor), `builtin:image` (the image viewer, with an editor for PNG and JPEG), `builtin:html` (the HTML preview), `builtin:media` (the audio and video player), `builtin:code` (the source editor), and `builtin:folder`. Dormouse bundles them. This folder's `dormouse.yml` also declares each without its `builtin:` prefix, so a copy you change runs from here as your own Tool. The bundled ones stay the default for whatever you do not send to your copy, and stay reachable by their `builtin:` names.

Its version, which [`scaffold`](../scaffold/README.md) shares, counts changes to the six Tools and to what `dormouse.yml` declares. Its JavaScript entry points are for Dormouse, and any release may change them. [CHANGELOG.md](../CHANGELOG.md) lists what changed.

## Build

From the root of this repository:

```sh
pnpm install
pnpm --filter @dor-tools/suite build
```

Each Tool runs `node dist/main.js <name> <target>` with the `node` on your `PATH`. Rebuild after a change, then close the open Tool and open the file again.

## Use your copy

Import the Tool you are changing into your user file, `~/.config/dormouse/dormouse.yml` (or `$XDG_CONFIG_HOME/dormouse/dormouse.yml`), and add an `open` rule sending its files to it. `from` is this folder, relative to the user file or absolute, with no `~` or `$`; this example has this repository cloned at `~/.config/dormouse/dor-tools`. An entry's name is its name here unless it adds `tool:`.

```yaml
tools:
  # My copy of builtin:markdown.
  markdown:
    from: dor-tools/suite

open:
  - match: "*.{md,markdown}"
    tool: markdown
```

Import another the same way when you change it too; a folder's rule matches `"*.📁"`. The first matching rule wins. Everything no rule matches still opens in the bundled built-ins, and `dor open --tool builtin:markdown <file>` picks the bundled one by name; `dor open --tool markdown <file>` picks your copy. Imports need no approval. `dor tool --list` shows what resolved.

Two things still differ from the bundled Tools: a link in your `code` or `folder` to an HTML or SVG page asks before it opens, as it does under every Tool but `builtin:code` and `builtin:folder`, and a file that fails to open shows Dormouse's own error page, not one from your clone. In Dormouse, **Improve this Tool** on a built-in gives an agent these steps.
