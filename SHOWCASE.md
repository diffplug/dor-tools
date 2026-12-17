# Tool showcase

Dor Tools that people have made, newest first. [Add yours](#add-your-tool) with a pull request.

A Tool is a command that runs on your machine. Being listed here is not a review of its code, so look at a Tool before you run it.

## Tools

### [dor-ttt](https://github.com/diffplug/dor-ttt/tree/HEAD/dor-tools/ttt)

*T3 Code's threads, as Dormouse panes*

![T3 Code's thread list on its own as a sidebar: four threads across two projects, each marked Done](showcase/dor-ttt/1-sidebar.webp)
![One T3 Code thread in its own pane: the agent's reply with a code sample and a table of its steps, and the message box below](showcase/dor-ttt/2-thread.webp)

Added 2026-12-16 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/dor-ttt) · MIT

Run T3 Code's agent threads from Dormouse. Pin the thread list as your sidebar. Picking a thread opens it in a pane in the Workspace that holds its code, or brings back the pane that already shows it, and you start and continue threads there. An unofficial fork of T3 Code, not affiliated with T3 Tools, Inc.

**Needs:** T3 Code running, with its `t3` command, and Node.js 24 with pnpm to build it.

### [Selfie](https://selfie.dev/)

*Storybook snapshots and diffs, local or remote*

![A changed story in Selfie: four changes listed, each outlined on the image below](showcase/selfie/1-review.webp)
![A note typed for the agent on the image: "This bar went white in dark mode, and you can't read it."](showcase/selfie/2-note.webp)
![The agent's answer under the note, saying what it changed](showcase/selfie/3-reply.webp)
![One change repeated across 133 snapshots, shown once, with a button to accept it for all of them](showcase/selfie/4-repeated.webp)

Added 2026-12-14 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/selfie) · FSL-1.1-MIT

Distributed Storybook testing, for $0 per snapshot. Your agent renders its own snapshots on your machine, and you review what changed, with notes on the image that go back to the agent.

**Needs:** a project with a Storybook, Node.js 24.7, and Docker.

### [priδm](https://github.com/diffplug/pridm)

*A prism for diffs*

![The dashboard: each change in progress, with how much it changes in spec, test, prod, and other](showcase/pridm/1-dashboard.webp)
![One change split into spec, test, prod, and other, in a dark theme](showcase/pridm/2-change.webp)
![A spec's diff shown rendered, removed text struck through in red and added text in green](showcase/pridm/3-markdown.webp)

Added 2026-12-14 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/pridm) · MIT

A review dashboard for every change you have in progress, across your local checkouts and open pull requests. It splits each change into spec, prod, test, and other, so you can read the parts you care about first, with Markdown shown rendered and marked up. It also shows which Dormouse panes are working on each change.

**Needs:** Node.js 24, Bun, and the GitHub CLI, signed in.

### [dor-blyg](https://github.com/diffplug/dor-blyg)

*Mobile and desktop reader and editor for your blyg*

![The feed on a phone, with unread posts marked](showcase/dor-blyg/1-feed.webp)
![A passage selected in a post on a phone, with a button to respond with that quote](showcase/dor-blyg/2-quote.webp)
![A draft beside the feed on a desktop: the quote, the reply, and a conversation with the agent about it](showcase/dor-blyg/3-draft.webp)

Added 2026-12-14 · By [DiffPlug](https://github.com/diffplug) · [Source](https://github.com/diffplug/dor-blyg) · MIT

Read and write a [blyg](https://blygger.org) from a phone or a desktop. Select text in a post to respond with that quote, and draft alongside an agent that can touch only the draft's own files.

**Needs:** macOS, Node.js 24, pnpm, a blyg on Blygger Studio, and Claude Code for the agent.

## Add your Tool

[Edit this file on GitHub](https://github.com/diffplug/dor-tools/edit/main/SHOWCASE.md), which forks the repository for you, and open a pull request. Put your entry at the top under [Tools](#tools), in this form:

```md
### [Your Tool](https://example.com)

*What it is, in a few words*

![What the first screenshot shows](showcase/your-tool/1-first.webp)
![What the second shows](showcase/your-tool/2-second.webp)

Added 2026-12-31 · By [you](https://github.com/you) · [Source](https://github.com/you/your-tool) · MIT

What it does, in a sentence or two.

**Needs:** the systems it runs on, and anything to install or sign up for first.
```

- Link the name to a page that says how to run it as a Tool: a website, or a repository whose README has the `dormouse.yml` entry.
- Date it the day you open the pull request.
- Give the license by its [SPDX identifier](https://spdx.org/licenses/). If the source is not public, write `Closed source` in place of the source link and the license.
- Say what someone can do with it, rather than how it is built.
- Leave out **Needs** if it runs anywhere Dormouse does, with nothing else to install.
- Add up to four screenshots, numbered in the order to show them, in a folder of their own under [`showcase/`](showcase). Each is a WebP, PNG, JPEG or GIF under 300 KB; 1600 pixels wide is plenty. Give each one alt text that says what it shows. On [dor.tools/showcase](https://dor.tools/showcase/) they become a row to scroll through. Leave them out if you have none.

If you have not written one yet, start with [Write your own](README.md#3-write-your-own).
