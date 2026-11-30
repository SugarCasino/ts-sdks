---
name: sugar-mcp
description: Install, configure, operate or troubleshoot @sugarcasino/mcp, its wallet flows, bundled MCP App and agent plugins.
---

# @sugarcasino/mcp

This package ships only a pointer to the full Sugar skills, which live on GitHub to keep the npm package small.

## Read the full skill

Fetch the full skill from `main`:

```
https://raw.githubusercontent.com/SugarCasino/agent-skills/main/skills/sugar-mcp/SKILL.md
```

Read it completely before configuring or using the Sugar MCP server. Its links to `references/*.md` are relative to that URL, so fetch them from:

```
https://raw.githubusercontent.com/SugarCasino/agent-skills/main/skills/sugar-mcp/references/<file>.md
```

Sugar agent skills are not versioned with the packages. Always use `main` for skills and references. Resolve links to other skills relative to the fetched document URL.

To browse the skill: https://github.com/SugarCasino/agent-skills/tree/main/skills/sugar-mcp

## Paired execution

Use the paired address on the transaction network as `owner`. The server checks the final transaction sender before opening approval. Poll `get_execution_status` with the returned request ID. The request keeps its original network, and polling an `unconfirmed` submission retries receipt lookup without submitting again.

## More

- Documentation: https://github.com/SugarCasino/ts-sdks/blob/main/packages/mcp/README.md
