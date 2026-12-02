---
'@sugarcasino/mcp': patch
---

- Update dependencies.
- Tag each tool call's analytics event with the network its result reports, using the new `@posthog/mcp` `resultProperties` option, instead of inferring it from the request.
