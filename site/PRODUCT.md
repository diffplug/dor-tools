# Product

<!-- impeccable:product-schema 1 -->

Scope: the dor.tools website, built from this folder. The bundled Tools in `../suite/` are a separate product surface and are not covered here.

## Platform

web

## Users

- **Developers who use Dormouse** and want to do one of four things, in the order the home page gives them: wrap a command they already run, change a built-in Tool, write their own Tool, or list their Tool in the showcase. They usually arrive with a terminal open and a concrete task, and they copy YAML and commands straight from the page.
- **Developers who have not tried Dormouse yet.** The site should help bring them in: show what a Tool is and why a pane that is a terminal and a browser at once is worth trying.
- **Secondary readers:** coding agents that read the docs while writing a Tool, and people building a terminal host from `PROTOCOL.md`.

## Product Purpose

dor.tools is the home of Dor Tools: the Tool protocol, the packages for building a Tool (`@dor-tools/api`, `@dor-tools/scaffold`, `@dor-tools/suite`), and the Tool showcase. It exists so that someone can go from "I run this command" to "it opens as a page in Dormouse" quickly, and so the protocol is public and documented well enough for others to implement it. Success means people get a Tool running from the page alone, and more Tools show up in the showcase through pull requests.

## Positioning

A Dor Tool is just a command. Dormouse runs it in a pane that is a terminal and a browser at once: the command runs in the terminal, and the page it serves fills the pane. A dev server, a file viewer, and a review board are all Tools. Wrapping an existing command takes three lines of `dormouse.yml`. The protocol (OSC 367 escape sequences written to the terminal) is open, MIT-licensed, and can be written from any language, and an MIT-licensed reference host is on the way.

## Operating Context

- Readers move between this site, their terminal, their editor, and GitHub. Code blocks and tables carry most of the instructions.
- Pages: home (`README.md`), Showcase (`SHOWCASE.md`), Protocol (`PROTOCOL.md`), `api`, `scaffold`, `suite` (each package's `README.md`), and the two changelogs.
- New Tools get into the showcase by pull request against `SHOWCASE.md`, using the entry format documented there.
- Every push to `main` deploys on Cloudflare Pages, and every pull request gets a preview.

## Capabilities and Constraints

- **The Markdown is the only source of the text.** `build.mjs` adds only the page shell (header, nav, footer, mark, favicon, the home page's comic), heading ids with a link that copies, a table of contents, and Mermaid diagrams. It also maps links between the source files to site pages. Any new sentence goes in the Markdown, not in the template.
- The build fails on a relative link to a missing file, or on a fragment that names no heading.
- Images come only from files in the repository, each under 300 KB, with alt text; the build fails any other. In the showcase, each entry may have up to four screenshots in `showcase/<tool>/`, shown as a row to scroll through. The images are real views of each Tool, or fixtures for it, never mockups.
- The site follows the reader's light or dark scheme. Mermaid diagrams read the same color tokens as the page.
- The current build serves only same-origin assets under a strict CSP. That is the current state, not a confirmed commitment.
- Terminology: a **Tool** (capitalized) is an entry under `tools:` in a `dormouse.yml`. **Dormouse** is the host. The **user file** is `~/.config/dormouse/dormouse.yml`. The bundled Tools are `builtin:markdown`, `builtin:image`, `builtin:html`, `builtin:media`, `builtin:code`, and `builtin:folder`.

## Brand Commitments

- **Relationship to Dormouse:** Dor Tools is its own brand, more independent than Dormouse's: it is MIT-licensed, where Dormouse is FSL-1.1-MIT. It should still evoke Dormouse, without reading as a Dormouse sub-site.
- **Voice (binding for all copy and UI text):** plain and literal. Short sentences, each thing named exactly, no marketing adjectives. Say what someone can do with something rather than how it is built.
- **Mark:** Phosphor's wrench is the dor.tools mark and favicon (`src/wrench.mjs`), drawn in Dormouse's caramel (`#b47624`).
- **Comic:** the home page shows the dormouse comic, copied from Dormouse's website (`src/dor-tools.webp`, with its full alt text in `src/template.mjs`).
- **Markdown is the source:** see Capabilities. The site's chrome never adds content of its own.

## Evidence on Hand

- The showcase lists four real Tools, all by DiffPlug: dor-ttt (added 2026-12-16), and Selfie, priδm, and dor-blyg (added 2026-12-14).
- Working code examples in `README.md` (a three-line `dormouse.yml` wrapper, a complete `hello.mjs` Tool).
- `PROTOCOL.md`, the package READMEs, and two changelogs.
- The comic (`src/dor-tools.webp`).
- None of these exist: testimonials, usage numbers, benchmarks, or third-party press. Do not invent them.

## Product Principles

1. The fastest route to a running Tool comes first: code you can copy, in the order someone would do it.
2. One source of truth: the repository's Markdown is the site, so the site and GitHub never disagree.
3. Speak to developers and agents as peers: exact names, no hype, nothing they have to decode.
4. Open by default: the protocol is documented well enough to implement without Dormouse's packages, and the showcase is open to anyone's pull request.
