# MCP agent instructions

`@sugarcasino/mcp` is an ESM-only stdio MCP server with a bundled inspector App. The [workspace instructions](../../AGENTS.md) also apply.

## Commands

```bash
# Build the SDK dependency, server, and bundled App
pnpm turbo run build --filter=@sugarcasino/mcp
# Run the built stdio server for manual testing
node packages/mcp/dist/bin.mjs
# Sync the package.json version into the plugin manifests, server.json and README examples
pnpm --dir packages/mcp run codegen:version
```

## Package structure

- `tsdown` builds the stdio server into `dist/`.
- Vite builds the single-file inspector App into `dist/app/`.

| Path                  | Contents                                                          |
| --------------------- | ----------------------------------------------------------------- |
| `src/server/`         | Server construction, tool registration, App resource registration |
| `src/tools/handlers/` | SDK-backed tool handlers                                          |
| `src/tools/schemas/`  | Tool input and output schemas                                     |
| `src/runtime/`        | SDK client setup and transaction runtime support                  |
| `src/wallet/`         | Wallet bridges and play session keys                              |
| `src/app/`            | Inspector UI                                                      |

## SDK boundary

- Keep SDK and chain behavior in `@sugarcasino/sdk` and `@mysten/sui`.
- Build transactions through `client.sugar.tx`.
- Inspect configuration through `client.sugar.getConfig()`.
- Do not import from private Sugar workspace packages.
- Do not add explicit coin object sourcing or copied transaction builders unless the SDK adds a public API for that behavior.
- If MCP behavior requires an SDK change, read the [SDK instructions](../sdk/AGENTS.md) and make the SDK change in the same task.

## MCP SDK dependencies

- Use ext-apps 2 with MCP SDK 2: `@modelcontextprotocol/server`, `@modelcontextprotocol/server/stdio` and `@modelcontextprotocol/client`.
- Prefer shared types, errors and transports exported by `@modelcontextprotocol/server`.
- Use `@modelcontextprotocol/client` only for client-specific APIs. It is a development dependency for tests and the bundled App build.
- The SDK packages supply core transitively.
- Use the published ext-apps React types.

## Protocol

- Target MCP 2026-07-28.
- Use SDK 2 `serveStdio` for stdio version negotiation. Keep compatibility with legacy initialization.
- Let the SDK validate request metadata and supply discovery, result discriminators, server identity and cache hints.
- Keep tool listings deterministic.
- Pass application state explicitly in tool arguments.
- Test modern wire responses and legacy clients.

## Tools

- Register tools with complete Standard JSON Schema schemas, such as Zod objects.
- Preserve schema and handler type inference.
- Return both text `content` and `structuredContent`.

Error cases:

- Unknown tool call -> reject with a protocol invalid-params error.
- Schema validation failure -> return `isError: true`.
- Sugar handler failure -> return text and structured error details with the field, config or network details an agent needs to recover and retry.

## Configuration

- Document MCP config to match `SugarConfigOverrides`.
- Normalize absent optional tool config fields before forwarding nested configuration overrides to the SDK.
- Do not widen SDK config validation or use casts to bypass schema or handler types.

## Inspector App

- The MCP App is an inspector UI only. It must not sign or execute transactions.
- Include restrictive `_meta.ui.csp` metadata.
- Merge partial MCP App host-context updates with the existing context.
- Apply host-provided safe-area insets to every inspector screen.

## Wallet and shared utilities

- Compare wallet bridge state with `sameState()` from `src/utils/crypto.ts`.
- Keep hex decoding and strict 32-byte state validation in `sameState()`.
- Import shared validators from `src/utils/validation.ts`.
- Import browser-safe object guards from `src/utils/record.ts`.
- `isRecord` accepts arrays. Use `isNonArrayRecord` when arrays are invalid.

## Analytics

`src/server/analytics.ts` instruments servers only when telemetry is enabled.

- Honor both the startup option and the environment opt-out before initializing PostHog.
- Keep the injected `context`, `llm_model` and `conversation_id` arguments off so tool schemas and results stay unchanged.
- Include `network` when the request resolves to a supported network.
- Build outgoing events only from the operational fields in `buildUsageEvent`.
- Keep tool arguments, results, error text and client-provided identifiers out of captures.

## TypeScript

- The shared configuration disables `isolatedDeclarations` so Zod can infer tool schema and handler types without declaration-only annotations across the inspector App, tests and build configuration.

## Tests

- Keep tests in `test/`, grouped into `tools/handlers/`, `tools/schemas/`, `runtime/`, `server/`, `wallet/`, `app/` and `utils/`, with CLI and package-export coverage alongside them.
- `test/setup.ts` gives the PostHog client the mocked `analyticsFetch`, so analytics run in tests without reaching PostHog.
- Assert sent events through the `analyticsFetch` mock calls.

## Documentation

- Review the `sugar-mcp` skill in `SugarCasino/agent-skills` when installation, configuration, tool usage or App guidance changes.
