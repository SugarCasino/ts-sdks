# Changesets

See the [Changesets documentation](https://changesets.dev).

Run `pnpm run changeset` from the repository root once per directly affected publishable workspace. Each PR must introduce exactly one markdown file in this directory per affected workspace, and each file must name only that package. Notes already on the base branch do not count toward the PR requirement.

Changesets CI determines which workspaces are directly affected using the deepest workspace that owns each changed path. Root-only changes and changes confined to private workspaces, including a nested example or Storybook, require no release note. Neither do a package's own `AGENTS.md`, `CLAUDE.md` or `CHANGELOG.md`.
