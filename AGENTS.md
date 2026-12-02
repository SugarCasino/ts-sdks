# Workspace agent instructions

Read the scoped instructions before editing a package. Run commands from the repository root.

## Workspace and instruction map

This private pnpm workspace has four ESM-only publishable packages, an integration app, Storybook and a Fastify example:

- [`packages/codemod/AGENTS.md`](packages/codemod/AGENTS.md) covers the migration CLI, workflow registration and fixture tests for `@sugarcasino/codemod`.
- [`packages/sdk/AGENTS.md`](packages/sdk/AGENTS.md): `@sugarcasino/sdk`, public SDK APIs, transaction builders, generated Move bindings, configuration, and SDK tests.
- [`packages/mcp/AGENTS.md`](packages/mcp/AGENTS.md): `@sugarcasino/mcp`, stdio protocol, tools, wallet bridges, inspector App, and MCP tests.
- [`packages/suifrens-display-system/AGENTS.md`](packages/suifrens-display-system/AGENTS.md): display rendering, compatibility and release validation.
- [`playground/AGENTS.md`](playground/AGENTS.md): private `@sugarcasino/sdk-playground` Next.js integration app.

Shared dependencies and catalogs are in `pnpm-workspace.yaml`, and shared compiler options are in `tsconfig.shared.json`. Each workspace has its own source, scripts and tests. Build output goes in `dist/`. Keep package-specific instructions in that package's file.

Each instruction directory has a relative `CLAUDE.md -> AGENTS.md` symlink. Edit the corresponding `AGENTS.md`; do not create a separate copy of its instructions.

## Workspace commands

```bash
pnpm install
pnpm run lint
pnpm run lint:fix
pnpm run changeset
pnpm run changeset:version
pnpm run release
```

Use each package's scoped instructions for build, code generation, tests, and typechecks.

## Shared code conventions

- Keep lint fixes focused and preserve behavior and public exports. Refactor shared code when it removes duplication, and review the diff for unnecessary changes.
- Use `value == null` and `value != null` for missing values. Use strict comparisons when `null` and `undefined` mean different things.
- Reuse existing helpers and choice lists. Derive union types from `as const` arrays when those choices are also needed at runtime, and keep internal constants out of public exports.
- Keep domain types intact and make test fixtures match them. Use `unknown` for untyped data. Preserve deliberate `Object.create(null)` dictionaries.
- Keep the strict TypeScript checks from `tsconfig.shared.json` enabled in package source and tests.
- Preserve promise rejection behavior when removing `async`. Avoid dummy awaits and explicit `return undefined` added only to satisfy lint.

## Lint fixes and verification

- Check `.oxlintrc.json` before changing code for a lint rule. Keep rule keys alphabetically sorted, including in overrides.
- Fix issues in code where possible. For a local exception, use `// oxlint-disable-next-line rule-name -- reason` beside the affected code. Avoid file-specific overrides; generated code can have a shared exception.
- For code or lint changes, run `pnpm run lint`, `pnpm exec oxlint --deny-warnings --report-unused-disable-directives-severity error`, and the affected packages' tests and typechecks. For documentation, check formatting and the diff.
- Finish library builds before checks that read `dist/`. A build that cleans that directory must not run alongside typechecks or type-aware lint.
- Keep Git hooks enabled and investigate React Doctor findings in the source before suppressing them.

## Shared testing conventions

- The packages use Vitest 5 in the Node.js environment.
- Declare every case with `it` inside a `describe` suite, including single cases, distribution checks, and Node.js script tests. Name the suite after the function or behavior under test and each case after the expected result. Use `it.each` for parameterized Vitest cases. Avoid the `test` and `test.each` aliases.
- Add regression coverage near the affected behavior. Check observable results, argument normalization, configuration overrides, and actionable failures where relevant. Transaction tests should cover the applicable game or action and its generated contract-call arguments; keep standard and PvP flows separate.
- Reuse nearby test fixtures and helpers. Keep test helpers in the smallest scope that needs them. Preserve deliberately invalid inputs, including explicit `undefined` arguments.
- Mock external services and generated contract boundaries where needed, but exercise the package's own behavior. Keep tests independent of live networks and real wallet credentials; wallet bridge tests may use local loopback servers and temporary storage.
- Vitest clears mock call history before each test by default. If a test changes mock implementations, module state, environment variables, timers or resources, reset them explicitly. Clearing call history does not reset them. Keep `vi.mock`, `vi.unmock`, and `vi.hoisted` at module scope, and use `vi.doMock` for runtime mocking. Await asynchronous assertions.
- Run tests through the package scripts or from the package root so its Vitest config is loaded. For `-t` filters, match an individual test name or use `.*` between suite and test names.
- Run tests and typechecks for every affected package. Package-specific test typechecks and fixtures are documented in the scoped instructions.

## Releases and contributions

### Changeset conventions

- `patch`: Bug fixes or internal corrections that do not change the public API shape
- `minor`: New public methods, new supported fields or additive public type changes
- `major`: Breaking API changes, changed behavior contracts or removed support
- Changeset notes must describe only package behavior for the packages listed in the changeset frontmatter. Do not mention root-only, workspace-only, playground-only, or tooling-only changes unless they directly affect that package's published behavior.
- Add exactly one PR-owned changeset file per affected publishable package. List only that package in its frontmatter. When the PR changes several packages, give each package its own file.
- Update the same file as the PR evolves. Summarize distinct user-facing changes in separate bullets and select the highest release level required by any change to that package.
- Count files introduced by the PR relative to its base branch. Preserve changesets inherited from the base branch for their original releases.

### Implementation checks

- Edit the relevant package under `packages/*/src/`.
- Before opening or updating a PR, check its diff against the base branch for exactly one changeset per affected publishable package.
- Regenerate SDK bindings with `pnpm --dir packages/sdk run codegen` when contract bindings or generated SDK sources change. Run other generation required by the affected package.
- Run tests and typechecks for every changed package using its scoped instructions.

Update documentation with the code:

- When publishable-package behavior, public types, generated bindings, examples, or integration guidance change, update the relevant documentation in the same task without waiting for an extra prompt.
- At minimum, review root `README.md`, the changed package's README where present, `AGENTS.md`, the relevant Sugar skills in `SugarCasino/agent-skills`, and any other user-facing markdown that describes the changed behavior.
- Update skills that cover the changed SDK behavior in the same task.
- If constants, helper locations, or public utility exports move, update docs and examples to use the public import path instead of internal file paths or copied values.
- When generated bindings or public runtime usage change, update examples and event-decoding guidance to match the generated API.
- If installation or client setup guidance changes, keep examples aligned with the current APIs such as `@mysten/sui/grpc`, explicit `network`, and ESM-only package requirements.

## AI skills

Sugar agent skills live in the separate `SugarCasino/agent-skills` repository.

Install the skills for an agent with the skills CLI:

```bash
npx skills add SugarCasino/agent-skills
```

Install a single skill when only one workflow is needed:

```bash
npx skills add SugarCasino/agent-skills --skill sugar-mcp
```

For Codex-specific installs, add the Codex agent flag without replacing the generic install commands above:

```bash
npx skills add SugarCasino/agent-skills --agent codex --global --yes
```

```bash
npx skills add SugarCasino/agent-skills --skill sugar-mcp --agent codex --global --yes
```

Use these Sugar skills when building a product with this SDK:

- `installation` for SDK setup, client extension wiring, and config
- `sugar-mcp` for installing, configuring, and operating the `@sugarcasino/mcp` server and MCP App
- `create-standard-games` for standard game transactions
- `create-pvp-games` for PvP game flows
- `find-skills` to discover installable external skills when users ask for capabilities or workflows that may already exist

## Pull requests

Every PR title must use `type(scope): summary`. Choose the type that best describes the change, such as `feat`, `fix`, `refactor`, `chore`, or `docs`. Use the affected package, workspace, or other relevant area as the scope. State what the PR does in the summary.

Add `!` immediately before the colon only for breaking changes. For example, use `fix(playground): restore wallet selection` for a bug fix or `refactor(sdk)!: remove the legacy client constructor` for a breaking change.

Describe the package behavior change and include the required branch changesets. PRs with publishable-package source changes but no changeset are expected to fail merge checks and receive a PR comment.

Use this format for PR descriptions:

Under Notes, check the boxes that apply. The boxes are enough to report AI involvement or unchanged bindings. If bindings changed, explain the impact and include the regeneration command. Add details that help the reviewer assess the change.

```markdown
## Summary

Explain why the change is needed and what it does.

## Changes

Describe what changed. Mention updates to public APIs, transactions, dependencies, and changesets when they apply.

## Verification

List the checks you ran and whether they passed. If you skipped a check, say why.

## Notes

- [ ] AI helped write or review the code.
- [ ] Generated contract bindings changed.
- [ ] Compatibility issues, limitations, or follow-up work need attention.
```
