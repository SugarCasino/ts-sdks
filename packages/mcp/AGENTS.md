# MCP agent instructions

`@sugarcasino/mcp` is an ESM-only stdio MCP server with a bundled inspector App.

See also the [workspace instructions](../../AGENTS.md).

## Package structure and commands

`tsdown` builds the stdio server, and Vite produces the single-file inspector App in `packages/mcp/dist/`.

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
```

## Architecture and protocol

Keep SDK and chain behavior in `@sugarcasino/sdk` and `@mysten/sui`.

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
- Build transactions through `client.sugar.tx`, inspect configuration through `client.sugar.getConfig()`, and avoid imports from private Sugar workspace packages.
- `src/server/analytics.ts` instruments servers only when telemetry is enabled. Honor both the startup option and the environment opt-out before initializing PostHog. Keep the injected `context`, `llm_model` and `conversation_id` arguments off, so tool schemas and results stay unchanged. Include `network` when the request resolves to a supported network. Build outgoing events only from the operational fields in `buildUsageEvent`. Keep tool arguments, results, error text and client-provided identifiers out of captures.

## TypeScript and tests

- The shared configuration disables `isolatedDeclarations` so Zod can infer tool schema and handler types without declaration-only annotations across the inspector App, tests and build configuration.
- Normalize absent optional tool config fields before forwarding nested configuration overrides to the SDK; do not widen SDK config validation or use casts to bypass schema/handler types.
- Keep tests in `packages/mcp/test/`, grouped into `tools/handlers/`, `tools/schemas/`, `runtime/`, `server/`, `wallet/`, `app/`, and `utils/`, with CLI and package-export coverage alongside them.
- `test/setup.ts` gives the PostHog client the mocked `analyticsFetch`, so analytics run in tests without reaching PostHog. Assert sent events through its calls.

## Cross-package changes and documentation

- If MCP behavior requires an SDK change, read the [SDK instructions](../sdk/AGENTS.md) and make the SDK change in the same task.
- Review the `sugar-mcp` skill in `SugarCasino/agent-skills` when installation, configuration, tool usage, or App guidance changes.
