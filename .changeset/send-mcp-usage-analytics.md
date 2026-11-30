---
'@sugarcasino/mcp': patch
---

Send anonymous usage analytics to Sugar's PostHog project for tool calls, tool and resource listings, initialization and tool errors, each tagged with the Sui network it uses. Before sending, remove the wallet bridge `state` from URLs, replace the home directory with `~`, and reduce a custom `providerUrl` to its origin.
