# Codemod agent instructions

`@sugarcasino/codemod` ships the migration CLI and its Codemod workflows. Follow the [workspace instructions](../../AGENTS.md). For CLI examples and the scope of each migration, see the [package README](README.md).

## Develop a migration

- Keep argument handling in `src/bin.ts`. Both the CLI and the native Codemod runner require an explicit migration name. Keep the `usage` workflow first in the generated manifest because the native runner falls back to the first entry.
- Follow the package's `ast-grep-js` scaffold. Put the JSSG `transform.ts` beside its `workflow.yaml` in `migrations/<family>/<migration>/`. The CLI runs the transform directly for a single file and the workflow for a directory. [Codemod OSS quickstart](https://docs.codemod.com/community/oss-quickstart)
- Register the public identifier and directory in the `codemods` field of `package.json`. Regenerate `codemod.yaml` with `pnpm --filter @sugarcasino/codemod run codegen:version` from the repository root. Changesets runs the same generator when versioning packages.

## Fixtures and verification

- Add `input.tsx` and `expected.tsx` under `tests/fixtures/<identifier>/<case>/`. These files represent source code across SDK versions. Preserve formatting that a test case exercises, such as a statement boundary after a removed import.
- Cover CLI behavior in `test/cli.test.ts`, including dry runs, applying a migration, and running it again on the migrated source.
- Run the following checks from the repository root. The test command checks the generated manifest, validates the workflows and exercises the fixtures with JSSG.

```bash
pnpm --filter @sugarcasino/codemod build
pnpm --filter @sugarcasino/codemod typecheck
pnpm --filter @sugarcasino/codemod test
```

To preview a named workflow through the native runner, use an absolute target path because the filtered pnpm command runs in the package directory.

```bash
pnpm --filter @sugarcasino/codemod exec codemod workflow run -w . --workflow-name sui-1-to-2 -t /path/to/app --dry-run --param output=source
```
