# Releasing

There are two release lines, each with its own version and changelog:

| Line | Packages | Changelog | Tag |
| - | - | - | - |
| The protocol | `@dor-tools/api` | [api/CHANGELOG.md](api/CHANGELOG.md) | `api-v<version>` |
| The Tools | `@dor-tools/scaffold` and `@dor-tools/suite`, at one version | [CHANGELOG.md](CHANGELOG.md) | `suite-v<version>` |

A release is a pull request that raises a line's version; nothing else triggers one. It may raise both.

Both follow semantic versioning: a patch for a fix, a minor for a compatible addition, a major for a breaking change. What each promises is in the packages' READMEs. A change to [PROTOCOL.md](PROTOCOL.md) that a host or a Tool must act on is a release of the protocol.

## Checklist

1. **Open the release pull request.** Raise `version` in the line's `package.json` files, `scaffold`'s and `suite`'s to the same value, and move its changelog's Unreleased entries under that version with today's date. For the protocol, also raise the Status line of [PROTOCOL.md](PROTOCOL.md) to the new major and minor. If `scaffold` or `suite` uses a change to `api` that npm does not have, release both lines together.
2. **Merge it once CI is green** on Linux and Windows.
3. **Wait for the `release` workflow on `main`.** It finds each version npm does not have, runs the tests, and stages those packages. A staged package is not public. Its run summary lists what it staged.
4. **Approve each staged package, in this order: api, scaffold, suite.** `scaffold` depends on `api`, and `suite` on both, so this order keeps every published package installable. A release of one line stages only its own.

   ```sh
   npm stage list
   npm stage download <stage-id>   # look at what will be published
   npm stage approve <stage-id>    # asks for 2FA
   ```

   Run these outside this folder: npm refuses to run here on any Node but the pinned one. The same approvals are on npmjs.com under Staged Packages.
5. **Tag the released commit** for each line it released, and push the tag: `git tag -a api-v<version> <commit> -m "api <version>"`, then `git push origin api-v<version>`, and `suite-v<version>` likewise.
6. **Check [dor.tools/api/changelog](https://dor.tools/api/changelog/) or [dor.tools/changelog](https://dor.tools/changelog/)** shows the new version. Cloudflare Pages redeploys the site on every push to `main`.
7. **Move Dormouse's pin.** While Dormouse reads this repository as its `dor-tools/` submodule, open a pull request there moving the pin to the tagged commit, with the compare link between the old and new commits in its description.

## How publishing is locked down

- **The workflow can stage and cannot publish.** Each package's trusted publisher on npmjs.com names this repository, the workflow file `release.yml`, and the environment `publish`, and leaves "can also publish directly with `npm publish`" unchecked.
- **The `publish` environment on GitHub admits only `main`.**
- **Each package requires 2FA and disallows tokens** (npmjs.com, the package's Settings, Publishing access).
- **No npm token is stored anywhere.**

Renaming `release.yml` or the `publish` environment breaks the trusted publisher until npmjs.com is updated to match.

## History

Version 0.1.0 was published by hand from commit `73fb537`, before the trusted publisher existed. Through 0.2.0 the three packages shared one version and one changelog, and tags were `v<version>`.
