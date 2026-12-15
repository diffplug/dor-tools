# Tool showcase

Dor Tools that people have made, newest first. [Add yours](#add-your-tool) with a pull request.

A Tool is a command that runs on your machine. Being listed here is not a review of its code, so look at a Tool before you run it.

## Tools

### [Selfie](https://selfie.dev/) - distributed storybook snapshot testing and diffs, local or remote

Added 2026-12-14 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/selfie) · FSL-1.1-MIT

Distributed Storybook testing, for $0 per snapshot. Your agent renders its own snapshots on your machine, and you review what changed, with notes on the image that go back to the agent.

**Needs:** a project with a Storybook, Node.js 24.7, and Docker.

### [priδm](https://github.com/diffplug/pridm) - a prism for diffs

Added 2026-12-14 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/pridm) · MIT

A review dashboard for every change you have in progress, across your local checkouts and open pull requests. It splits each change into spec, prod, test, and other, so you can read the parts you care about first, with Markdown shown rendered and marked up. It also shows which Dormouse panes are working on each change.

**Needs:** Node.js 24, Bun, and the GitHub CLI, signed in.

### [dor-blyg](https://github.com/diffplug/dor-blyg) - mobile and desktop reader and editor for your blyg

Added 2026-12-14 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/dor-blyg) · MIT

Read and write a [blyg](https://blygger.org) from a phone or a desktop. Select text in a post to respond with that quote, and draft alongside an agent that can touch only the draft's own files.

**Needs:** macOS, Node.js 24, pnpm, a blyg on Blygger Studio, and Claude Code for the agent.

## Add your Tool

[Edit this file on GitHub](https://github.com/diffplug/dor-tools/edit/main/SHOWCASE.md), which forks the repository for you, and open a pull request. Put your entry at the top under [Tools](#tools), in this form:

```md
### [Your Tool](https://example.com) - what it is, in a few words

Added 2026-12-31 · By [you](https://github.com/you) · [Source](https://github.com/you/your-tool) · MIT

What it does, in a sentence or two.

**Needs:** the systems it runs on, and anything to install or sign up for first.
```

- Link the name to a page that says how to run it as a Tool: a website, or a repository whose README has the `dormouse.yml` entry.
- Date it the day you open the pull request.
- Give the license by its [SPDX identifier](https://spdx.org/licenses/). If the source is not public, write `Closed source` in place of the source link and the license.
- Say what someone can do with it, rather than how it is built.
- Leave out **Needs** if it runs anywhere Dormouse does, with nothing else to install.
- Use text and links only. [dor.tools/showcase](https://dor.tools/showcase/) is built from this file and cannot show images.

If you have not written one yet, start with [Write your own](README.md#3-write-your-own).
