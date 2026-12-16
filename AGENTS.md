# Workspace agent instructions

- Read the scoped `AGENTS.md` before editing a package.
- Run commands from the repository root.

## Workspace commands

```bash
pnpm install
pnpm run lint
pnpm run lint:fix
pnpm run changeset
pnpm run changeset:version
pnpm run release
```

Build, code generation, test and typecheck commands are in each package's scoped instructions.

## Workspace map

This private pnpm workspace has five ESM-only publishable packages, an integration app, a passkey wallet demo, Storybook and a Fastify example.

| Scoped instructions | Scope |
| --- | --- |
| [`packages/codemod/AGENTS.md`](packages/codemod/AGENTS.md) | `@sugarcasino/codemod`: migration CLI, workflow registration, fixture tests |
| [`packages/sdk/AGENTS.md`](packages/sdk/AGENTS.md) | `@sugarcasino/sdk`: public SDK APIs, transaction builders, generated Move bindings, configuration, SDK tests |
| [`packages/mcp/AGENTS.md`](packages/mcp/AGENTS.md) | `@sugarcasino/mcp`: stdio protocol, tools, wallet bridges, inspector App, MCP tests |
| [`packages/passkey-wallet/AGENTS.md`](packages/passkey-wallet/AGENTS.md) | `@sugarcasino/passkey-wallet`: Wallet Standard passkey wallet, WebAuthn provider, demo app |
| [`packages/suifrens-display-system/AGENTS.md`](packages/suifrens-display-system/AGENTS.md) | Display rendering, compatibility, release validation |
| [`playground/AGENTS.md`](playground/AGENTS.md) | Private `@sugarcasino/sdk-playground` Next.js integration app |

Shared files:

- `pnpm-workspace.yaml`: shared dependencies, catalogs and `overrides`.
- To force a transitive dependency version, such as for a security fix, add an entry to `overrides` in `pnpm-workspace.yaml`. Do not edit a published dependency's manifest.
- `tsconfig.shared.json`: shared compiler options.
- Each workspace has its own source, scripts, tests and `dist/` build output.

## Instruction files

- Keep package-specific instructions in that package's `AGENTS.md`.
- Order each scoped file the same way, and omit a section that has nothing to say:
  1. Title `# <Name> agent instructions`, then one paragraph: what the workspace is and a link to these workspace instructions.
  2. `## Commands`: a `bash` block with one comment per command. Commands come first because agents run them in almost every task.
  3. `## Package structure`: build output, then a `Path | Contents` table.
  4. Rule sections specific to the workspace, as short bullets.
  5. `## Tests`, then closing sections such as `## Documentation` or `## Release approval`.
- Write only what an agent cannot learn quickly from the code or the README: commands, non-obvious locations, rules and the reason behind a rule that looks arbitrary. List a path in the structure table only when its name does not say what it holds.
- Write paths relative to the scoped file's directory, such as `src/client.ts`. Commands still run from the repository root, so they name the package with `--dir`, `--filter` or a path.
- Each instruction directory has a relative `CLAUDE.md -> AGENTS.md` symlink. Edit the `AGENTS.md`. Never create a separate copy of its instructions.

## Code conventions

- Keep lint fixes focused. Preserve behavior and public exports.
- Refactor shared code when it removes duplication. Review the diff for unnecessary changes.
- Use `value == null` and `value != null` for missing values.
- Use strict comparisons when `null` and `undefined` mean different things.
- Reuse existing helpers and choice lists.
- Derive union types from `as const` arrays when those choices are also needed at runtime.
- Keep internal constants out of public exports.
- Keep domain types intact and make test fixtures match them.
- Use `unknown` for untyped data.
- Preserve deliberate `Object.create(null)` dictionaries.
- Keep the strict TypeScript checks from `tsconfig.shared.json` enabled in package source and tests.
- Preserve promise rejection behavior when removing `async`.
- Do not add dummy awaits or explicit `return undefined` only to satisfy lint.

## Lint rules

- Check `.oxlintrc.json` before changing code for a lint rule.
- Keep `.oxlintrc.json` rule keys alphabetically sorted, including in overrides.
- Fix issues in code where possible.
- For a local exception, put `// oxlint-disable-next-line rule-name -- reason` beside the affected code.
- Avoid file-specific overrides. Generated code can have a shared exception.
- Keep Git hooks enabled.
- Investigate React Doctor findings in the source before suppressing them.

## Verification

For code or lint changes, run these and the affected packages' tests and typechecks:

```bash
pnpm run lint
pnpm exec oxlint --deny-warnings --report-unused-disable-directives-severity error
```

- For documentation changes, check formatting and the diff.
- Finish library builds before checks that read `dist/`.
- Never run a build that cleans `dist/` alongside typechecks or type-aware lint.

## Testing conventions

Package-specific test typechecks and fixtures are in the scoped instructions.

- Use Vitest 5 in the Node.js environment.
- Declare every case with `it` inside a `describe` suite, including single cases, distribution checks and Node.js script tests.
- Name the suite after the function or behavior under test. Name each case after the expected result.
- Use `it.each` for parameterized cases. Do not use the `test` or `test.each` aliases.
- Add regression coverage near the affected behavior.
- Check observable results, argument normalization, configuration overrides and actionable failures where relevant.
- In transaction tests, cover the applicable game or action and its generated contract-call arguments. Keep standard and PvP flows separate.
- Reuse nearby test fixtures and helpers. Keep test helpers in the smallest scope that needs them.
- Preserve deliberately invalid inputs, including explicit `undefined` arguments.
- Mock external services and generated contract boundaries where needed, but exercise the package's own behavior.
- Keep tests independent of live networks and real wallet credentials. Wallet bridge tests may use local loopback servers and temporary storage.
- Vitest clears mock call history before each test by default. Clearing call history does not reset mock implementations, module state, environment variables, timers or resources. If a test changes any of them, reset them explicitly.
- Keep `vi.mock`, `vi.unmock` and `vi.hoisted` at module scope. Use `vi.doMock` for runtime mocking.
- Await asynchronous assertions.
- Run tests through the package scripts or from the package root so the package's Vitest config loads.
- To run one test file: `pnpm --dir packages/<package> exec vitest run <path-from-package-root>`.
- For `-t` filters, match an individual test name or put `.*` between the suite and test names.

## Changesets

Release levels:

- `patch`: bug fixes or internal corrections that do not change the public API shape.
- `minor`: new public methods, new supported fields or additive public type changes.
- `major`: breaking API changes, changed behavior contracts or removed support.

Rules:

- Never edit a package `version` or `CHANGELOG.md` by hand. `pnpm run changeset:version` writes them from the changesets.
- Add exactly one PR-owned changeset file per affected publishable package. List only that package in its frontmatter.
- When the PR changes several packages, give each package its own file.
- Describe only the published behavior of the package listed in the changeset frontmatter. Do not mention root-only, workspace-only, playground-only or tooling-only changes unless they directly affect that package's published behavior.
- Update the same file as the PR evolves.
- Open the summary with one short sentence that says what changed, never with a bullet. The changelog already puts the summary on a bullet, so a leading `- ` renders as `- - …`. When the PR makes several distinct user-facing changes, list them below that sentence, one short bullet each. Changesets CI rejects a summary that opens with a bullet.
- Keep it concise. Each bullet states what changes for the user, with the identifiers, values and migration steps they need. Do not repeat the opening sentence, and give a reason only when it changes what the user must do.
- Select the highest release level required by any change to that package.
- Count only changeset files the PR introduces relative to its base branch. Preserve changesets inherited from the base branch for their original releases.
- Before opening or updating a PR, check its diff against the base branch for exactly one changeset per affected publishable package.

## Implementation checks

- Edit the relevant package under `packages/*/src/`.
- When contract bindings or generated SDK sources change, regenerate SDK bindings with `pnpm --dir packages/sdk run codegen`.
- Run any other generation the affected package requires.

## Documentation updates

- When publishable-package behavior, public types, generated bindings, examples or integration guidance change, update the relevant documentation in the same task without waiting for an extra prompt.
- Review at minimum: root `README.md`, the changed package's README where present, `AGENTS.md`, the Sugar skills in `SugarCasino/agent-skills` that cover the changed behavior, and any other user-facing Markdown that describes it.
- Update the affected skills and their evals in the same task.
- Order package READMEs the way npm readers use them, and omit a section that has nothing to say: title and a short description, `## Installation`, `## Usage` with the shortest working example, reference sections, then `## Documentation` (external docs and the package's agent skill). Leave build and test commands out of package READMEs: npm readers cannot run them, and they belong in the root README `## Development` and the package `AGENTS.md`. A runnable demo gets a `## Demo` section.
- If constants, helper locations or public utility exports move, update docs and examples to use the public import path instead of internal file paths or copied values.
- When generated bindings or public runtime usage change, update examples and event-decoding guidance to match the generated API.
- If installation or client setup guidance changes, keep examples aligned with the current APIs, such as `@mysten/sui/grpc`, explicit `network` and ESM-only package requirements.

## Agent skills

Sugar agent skills live in the separate `SugarCasino/agent-skills` repository. Install them with the skills CLI.

```bash
# All skills
npx skills add SugarCasino/agent-skills
# One skill
npx skills add SugarCasino/agent-skills --skill sugar-mcp
# Codex: the same commands with the Codex agent flags
npx skills add SugarCasino/agent-skills --agent codex --global --yes
npx skills add SugarCasino/agent-skills --skill sugar-mcp --agent codex --global --yes
```

Skills to use when building a product with this SDK:

| Task | Skill |
| --- | --- |
| SDK setup, client extension wiring, config | `installation` |
| Install, configure and operate the `@sugarcasino/mcp` server and MCP App | `sugar-mcp` |
| Standard game transactions | `create-standard-games` |
| PvP game flows | `create-pvp-games` |
| Bet result and other event decoding | `event-parsing` |
| NFT V1 ownership, catalog and minting | `sugar-nft` |
| SweetHouse public pool deposits, redeems and claims | `sweethouse` |
| Partner attribution and referral reward claims | `referrals` |
| Suifrens rendering, accessories and SVG exports | `suifrens-display` |
| Suifrens playback, sequences and duels | `suifrens-animation` |
| Passkey wallet registration, connecting an existing passkey, prompts, relying party ID and errors | `passkey-wallet` |
| Discover installable external skills for requested capabilities or workflows | `find-skills` (from `vercel-labs/skills`, not `SugarCasino/agent-skills`) |

## Pull requests

Title format: `type(scope): summary`.

- `type` describes the change, such as `feat`, `fix`, `refactor`, `chore` or `docs`.
- `scope` is the affected package, workspace or area.
- `summary` states what the PR does.
- Add `!` immediately before the colon only for breaking changes.
- Examples: `fix(playground): restore wallet selection` (bug fix), `refactor(sdk)!: remove the legacy client constructor` (breaking change).

Description rules:

- Describe the package behavior change and include the required branch changesets.
- PRs with publishable-package source changes but no changeset are expected to fail merge checks and receive a PR comment.
- Under Notes, check the boxes that apply. The boxes are enough to report AI involvement or unchanged bindings.
- If bindings changed, explain the impact and include the regeneration command.
- Add details that help the reviewer assess the change.

Description template:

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
