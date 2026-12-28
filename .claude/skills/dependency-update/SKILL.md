---
name: dependency-update
description: Open the PRs that update this repository's npm dependencies and GitHub Actions pins, either the one weekly routine PR or the fix for a published advisory. Use for "update dependencies", "bump X", a `pnpm audit` finding, or a security alert, by hand or from tend.
---

# Update dependencies

No other bot updates dependencies here, so this file is the whole policy. Skip a package an open PR already updates, unless that PR is the routine one (**Routine**, step 3). Never merge.

- **Release age**: at least one day, which `minimumReleaseAge` in `pnpm-workspace.yaml` enforces for npm. Never lower it or pass a flag that skips it.
- **Majors**: report them, never open them.
- **Node.js** (`devEngines.runtime` in the root `package.json`) and `@types/node` stay on major 24, the one Dormouse bundles.

## Security

1. Run `pnpm audit`. It needs no Dependabot alerts, which may be off for this repository.
2. Find every copy in the vulnerable range with `pnpm why -r <pkg>`, not only the one the audit names.
3. If the consumers' ranges admit the fix, lift the lockfile alone. Otherwise add a consumer-scoped entry to `overrides:` in `pnpm-workspace.yaml`, in the form of its neighbours, with the advisory's ID in the comment.
4. Say in the PR whether the vulnerable code reaches a published package. `@dor-tools/suite` bundles its viewers, so its users get a fix only from a new release.

**Monaco bundles its own DOMPurify** in `esm/vs/base/browser/dompurify/` and never imports the npm package. Overriding `monaco-editor>dompurify` would silence `pnpm audit` while the vulnerable copy still ships, so never add that override. Keep one tracking issue open instead, naming the advisories and the version Monaco bundles, which is in the header of `dompurify.js` there. Each run, compare that version with the advisories, both as installed and in Monaco's latest release. When a release bundles a fixed copy, open its update as a security PR that closes the issue.

Open one PR per run for all advisories, unless one needs a migration. When a fix is too young, leave it for the next run. When no fix exists, or it needs a maintainer's decision, file or update one tracking issue.

## Routine

1. List candidates with `pnpm outdated -r`. It omits overrides: compare the pins under `overrides:` with their latest releases, and delete an override whose selector no longer matches anything.
2. Read the release notes between the two versions for every direct dependency. Projects publish security fixes there that raise no advisory. Put such a fix in its own PR, opened first.
3. Open one PR for the rest of the run. Name its branch `deps/routine-<date>`, and no other PR's: that prefix is how the next run knows it. If one is still open, rebuild its branch from `main` and force-push it instead of opening another, keeping a maintainer's changes: a group they dropped stays out.
4. Give each of these with an update its own commit, so each can be reviewed and dropped alone, and put every other patch and minor in one more:
   - `@mdxeditor/editor`, `lexical`, and `@lexical/*`. Lexical moves only to the version MDXEditor resolves, never ahead of it: `suite/test/markdown-dependencies.test.mjs` fails on two copies.
   - `monaco-editor`.
   - `mermaid`, at one version in `suite` and `site`.
   - Node.js and pnpm (`packageManager`).
   - GitHub Actions in `ci.yml`, `release.yml`, and `setup:` in `.config/tend.yaml`: a full commit SHA with its version in the comment, at least a day old. Leave `tend-*.yaml` to tend, which generates them: after changing `setup:`, run `uvx tend@latest init`.
5. Keep `react`, `react-dom`, and their `@types` in one commit, whichever it is.
6. When an update fails the tests, drop its package or group from the PR, and give the failure in the PR body. Drop one by regenerating the lockfile without it, never by reverting its commit alone: groups share lockfile entries.
7. List pending majors in the run's summary, each with what it would take.

## Making the change

- **Where a range already admits the release**: `pnpm update -r --lockfile-only --no-save --depth Infinity <pkgs>`, then `pnpm install`. For an exact pin, edit `package.json` or `pnpm-workspace.yaml` first. Never edit `pnpm-lock.yaml` by hand.
- **Raise a range in `dependencies` of `api`, `scaffold`, or `suite` only when the code needs the newer version**: those packages are published, and their users resolve the range. `api` has no runtime dependencies and never gains one.
- Read the lockfile diff before committing: every changed package must be one you meant to move, or a dependency of one.
- **Merging `main` into a dependency PR**: resolve `package.json` and `pnpm-workspace.yaml` by hand, take `main`'s `pnpm-lock.yaml`, then run the PR's update again, as above, for every package its body lists that `main` still has below the listed version, pinned to the listed version (`<pkg>@<version>`) so the rerun can't move past it. pnpm refuses a version for a package that is only transitive: leave the version off, and put the version it lands on in the PR body. Re-resolving `main`'s lockfile alone leaves a lockfile-only bump at the old version wherever the range still admits it, and CI stays green. Before pushing, check that every listed package is at its listed version or newer, and that the lockfile diff against `main` moves nothing backwards.
- Run `pnpm test` at the root. The tests do not show how a viewer looks, so for Monaco, Mermaid, and MDXEditor say in the PR what a maintainer should open and check.
- Add an entry under Unreleased in `CHANGELOG.md` for a security fix or anything a user of the Tools would notice. Never raise a package's `version`: that is a release (`RELEASING.md`).

The PR body lists each package with its old and new version, and anything in the release notes that affects how we use it.
