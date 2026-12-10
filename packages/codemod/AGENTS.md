# Codemod agent instructions

`@sugarcasino/codemod` ships the migration CLI and its Codemod workflows. The [workspace instructions](../../AGENTS.md) also apply. CLI examples and the scope of each migration are in the [package README](README.md).

## Commands

```bash
# Build the CLI
pnpm --filter @sugarcasino/codemod build
# Typecheck
pnpm --filter @sugarcasino/codemod typecheck
# Validate the workflows, then run the CLI tests and the fixtures through each workflow
pnpm --filter @sugarcasino/codemod test
# Regenerate codemod.yaml from the codemods field of package.json
pnpm --filter @sugarcasino/codemod run codegen:version
# Preview a named workflow through the native runner. The filtered command runs in the package directory, so pass an absolute target path (-t)
pnpm --filter @sugarcasino/codemod exec codemod workflow run -w . --workflow-name sui-1-to-2 -t /path/to/app --dry-run --param output=source
```

## Develop a migration

- Keep argument handling in `src/bin.ts`.
- Both the CLI and the native Codemod runner require an explicit migration name.
- Keep the `usage` workflow first in the generated manifest. The native runner falls back to the first entry.
- Write each migration as a Codemod `workflow.ts` ([workflow reference](https://docs.codemod.com/community/workflows/reference)) in `migrations/<family>/<migration>/`, beside its `transform.ts`.
- `transform.ts` exports `migrate(root)`. The workflow wraps it in an inline callback: an imported callback gets no parameters, and the engine extracts callbacks only from the workflow file. Callbacks cannot use `fs`, `child_process`, `fetch` or the environment.
- The CLI always runs the workflow. For a single file it targets the file's directory and passes `--param file=<name>`.
- Register the public identifier and directory in the `codemods` field of `package.json`.
- Regenerate `codemod.yaml` with `codegen:version`. Changesets runs the same generator when versioning packages.

## Tests

- Add `input.tsx` and `expected.tsx` under `tests/fixtures/<identifier>/<case>/`. These files represent source code across SDK versions.
- Preserve formatting that a test case exercises, such as a statement boundary after a removed import.
- Add `changes.json` with the case's change counts from `countChange`, `{}` when nothing changes. `test/workflow.test.ts` runs each case through its migration's workflow with `codemod/testing` and compares the files and the counts.
- Keep `host: 'quickjs'` in `runWorkflow`: it runs the workflow in the CLI runtime. Under the default Node.js host, 7 fixtures produce different output with Codemod 2.1.0.
- Cover CLI behavior in `test/cli.test.ts`: dry runs, applying a migration, and running it again on the migrated source.

## Release

- Changesets publishes the package to npm. When it does, `.github/workflows/publish-codemod-registry.yaml` publishes the same version to the Codemod registry with the release run's GitHub OIDC token. The SugarCasino organization on app.codemod.com owns the `@sugarcasino` scope, so no API key or Trusted Publisher entry is needed. A prerelease such as `0.1.0-beta.2` goes to the `beta` channel.
