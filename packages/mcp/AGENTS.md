# MCP agent instructions

Applies to `packages/mcp/` and its descendants, in addition to the [workspace instructions](../../AGENTS.md). Commands below run from the repository root. Source paths below are repository-relative.

## Package structure and commands

`@sugarcasino/mcp` is an ESM-only stdio MCP server with a bundled inspector App. `tsdown` builds the package, and Vite produces the single-file App in `packages/mcp/dist/`.

- `packages/mcp/src/server/`: server construction, tool registration, and App resource registration.
- `packages/mcp/src/tools/handlers/`: SDK-backed tool handlers.
- `packages/mcp/src/tools/schemas/`: tool input and output schemas.
- `packages/mcp/src/runtime/`: SDK client setup and transaction runtime support.
- `packages/mcp/src/wallet/`: wallet bridges and session setup.
- `packages/mcp/src/app/`: inspector UI.

```bash
# Build the SDK dependency, server, and bundled App
pnpm turbo run build --filter=@sugarcasino/mcp
# Run the built stdio server for manual testing
node packages/mcp/dist/bin.mjs
# Validation
pnpm --dir packages/mcp run test
pnpm --dir packages/mcp run typecheck
pnpm --dir packages/mcp run lint
```

## Architecture and protocol

`packages/mcp` exposes a local stdio MCP server plus a bundled MCP App resource. Keep SDK and chain behavior in `@sugarcasino/sdk` and `@mysten/sui`.

- Use ext-apps 2 with MCP SDK 2: `@modelcontextprotocol/server`, `@modelcontextprotocol/server/stdio`, and `@modelcontextprotocol/client`. Prefer shared types, errors, and transports exported by `@modelcontextprotocol/server`; reserve `@modelcontextprotocol/client` for client-specific APIs. The client package is a development dependency for tests and the bundled App build; the SDK packages supply core transitively. Use the published ext-apps React types. Register tools with complete Standard JSON Schema schemas (such as Zod objects) and preserve schema/handler type inference.
- Target MCP 2026-07-28 and use SDK 2 `serveStdio` for stdio version negotiation, and keep compatibility with legacy initialization. Let the SDK validate request metadata and supply discovery, result discriminators, server identity, and cache hints. Keep tool listings deterministic. Pass application state explicitly in tool arguments. Test modern wire responses as well as legacy clients.
- Unknown tool calls reject with a protocol invalid-params error; schema validation failures return `isError: true`. For Sugar handler failures, return text and structured error details that explain how to recover.
- Return both text `content` and `structuredContent`.
- Include the field, config or network details an agent needs to retry after a tool error.
- Document MCP config to match `SugarConfigOverrides`: both `coins.sui` and `coins.usdc` accept optional `coinType`, `decimals`, and `priceInfoObjectId` metadata.
- Merge partial MCP App host-context updates with the existing context and apply host-provided safe-area insets to every inspector screen.
- Wallet bridge and session setup state comparisons use `sameState()` from `packages/mcp/src/utils/crypto.ts`; keep hex decoding and strict 32-byte state validation in that shared helper.
- Import shared validators from `src/utils/validation.ts` and browser-safe object guards from `src/utils/record.ts`. `isRecord` accepts arrays; use `isNonArrayRecord` when arrays are invalid.
- The MCP App is an inspector UI only. It must not sign or execute transactions, and it should include restrictive `_meta.ui.csp` metadata.
- Do not reintroduce explicit coin object sourcing or copied transaction builders unless the SDK adds a public API for that behavior.
- If a new MCP behavior requires an SDK change, add the SDK change, tests, docs, and an `@sugarcasino/sdk` changeset entry in the same task.
- Build transactions through `client.sugar.tx`, inspect configuration through `client.sugar.getConfig()`, and avoid imports from private Sugar workspace packages.
- `src/server/analytics.ts` instruments servers only when telemetry is enabled. Honor both the startup option and the environment opt-out before initializing PostHog. Keep the injected `context`, `llm_model` and `conversation_id` arguments off, so tool schemas and results stay unchanged. Every event carries `network`, because Sugar's PostHog views filter on it. Build outgoing events only from the operational fields in `buildUsageEvent`. Keep tool arguments, results, error text and client-provided identifiers out of captures.

## Tests and cross-package changes

- The shared configuration disables `isolatedDeclarations` so Zod can infer tool schema and handler types without declaration-only annotations across the inspector App, tests and build configuration. Keep the remaining shared strict checks enabled, including `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `noPropertyAccessFromIndexSignature`.
- Normalize absent optional tool config fields before forwarding nested configuration overrides to the SDK; do not widen SDK config validation or use casts to bypass schema/handler types.
- Keep tests in `packages/mcp/test/`, grouped into `tools/handlers/`, `tools/schemas/`, `runtime/`, `server/`, `wallet/`, `app/`, and `utils/`, with CLI and package-export coverage alongside them.
- Wallet bridge tests may use local loopback servers and temporary storage; keep tests independent of live networks and real wallet credentials.
- `test/setup.ts` gives the PostHog client the mocked `analyticsFetch`, so analytics run in tests without reaching PostHog. Assert sent events through its calls.
- Follow the shared Vitest mock-reset, async assertion, regression coverage, and validation rules in the workspace instructions.
- If MCP behavior needs an SDK change, read the [SDK instructions](../sdk/AGENTS.md), update the SDK, its tests and docs, and include one changeset for MCP and one for the SDK, each covering all changes to its package.

Follow the workspace release, documentation, and PR rules. Review the `sugar-mcp` skill in `SugarCasino/agent-skills` when installation, configuration, tool usage, or App guidance changes.
