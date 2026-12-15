# dor.tools

The site at [dor.tools](https://dor.tools), built from this repository's Markdown: `README.md`, `DIRECTORY.md`, `PROTOCOL.md`, each package's `README.md`, and the two changelogs, `api/CHANGELOG.md` and `CHANGELOG.md`. The Markdown is the only source of the text; `build.mjs` adds the page shell (with its wrench mark and favicon, and the home page's comic), heading ids with a link to copy, a table of contents, and the Mermaid diagrams, and maps links between those files to the site's pages. A relative link to a missing file, or a fragment naming no heading, fails the build.

From the root of this repository:

```sh
pnpm --filter @dor-tools/site build     # writes site/dist
pnpm --filter @dor-tools/site test      # builds, then checks the output
pnpm --filter @dor-tools/site preview   # serves site/dist at http://127.0.0.1:8080/
```

`preview` is a one-line Node server in `package.json`, with no dependency. Cloudflare Pages builds and serves it: every push to `main` deploys, and every pull request gets a preview. Its build command is `pnpm --filter @dor-tools/site build` and its output directory is `site/dist`.
