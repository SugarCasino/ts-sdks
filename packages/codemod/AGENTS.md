# Codemod agent instructions

`@sugarcasino/codemod` ships the migration CLI and its Codemod workflows. The [workspace instructions](../../AGENTS.md) also apply. CLI examples and the scope of each migration are in the [package README](README.md).

## Develop a migration

- Keep argument handling in `src/bin.ts`.
- Both the CLI and the native Codemod runner require an explicit migration name.
- Keep the `usage` workflow first in the generated manifest. The native runner falls back to the first entry.
- Follow the package's `ast-grep-js` scaffold ([Codemod OSS quickstart](https://docs.codemod.com/community/oss-quickstart)).
- Put the JSSG `transform.ts` beside its `workflow.yaml` in `migrations/<family>/<migration>/`.
- The CLI runs the transform directly for a single file and the workflow for a directory.
- Register the public identifier and directory in the `codemods` field of `package.json`.
- Regenerate `codemod.yaml` from the repository root. Changesets runs the same generator when versioning packages.

```bash
pnpm --filter @sugarcasino/codemod run codegen:version
```

## Fixtures

- Add `input.tsx` and `expected.tsx` under `tests/fixtures/<identifier>/<case>/`. These files represent source code across SDK versions.
- Preserve formatting that a test case exercises, such as a statement boundary after a removed import.
- Cover CLI behavior in `test/cli.test.ts`: dry runs, applying a migration, and running it again on the migrated source.

## Verification

Run from the repository root. The test command validates the workflows and exercises the fixtures with JSSG.

```bash
pnpm --filter @sugarcasino/codemod build
pnpm --filter @sugarcasino/codemod typecheck
pnpm --filter @sugarcasino/codemod test
```

Preview a named workflow through the native runner. Use an absolute target path (`-t`), because the filtered pnpm command runs in the package directory.

```bash
pnpm --filter @sugarcasino/codemod exec codemod workflow run -w . --workflow-name sui-1-to-2 -t /path/to/app --dry-run --param output=source
```
