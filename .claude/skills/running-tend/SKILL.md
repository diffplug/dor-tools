---
name: running-tend
description: Project-specific instructions for tend workflows running on this repo.
---

Project-specific guidance for tend workflows. Add to it as needed; tend workflows load this file alongside the project's instruction file, if it has one.

## Dependency updates

Both follow `.claude/skills/dependency-update/SKILL.md`; load it.

- **`tend-nightly` Step 5: run its Security section every night.** This replaces the upstream step's Dependabot alert check, and its "open for more than a few days": `pnpm audit` finds advisories whether or not alerts are on, and each gets a PR or a tracking issue the first night it is found.
- **`tend-weekly` Step 5: run its Routine section.** Leave every PR for a maintainer to merge.
- **Merging `main` into a dependency PR** (`resolve-conflicts`, or any session updating its branch): follow its **Merging `main` into a dependency PR**.
