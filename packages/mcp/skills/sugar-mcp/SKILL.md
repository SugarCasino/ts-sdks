---
name: sugar-mcp
description: Use when installing, configuring, operating or troubleshooting the @sugarcasino/mcp server, including its tools, paired wallet and play session flows, bundled MCP App and Codex, Claude Code, Cursor or Antigravity plugins. Use this whenever the user wants an AI agent to read Sugar data or build, simulate or execute Sugar transactions through MCP, even if they do not name the package.
---

# @sugarcasino/mcp

This npm package ships only a pointer. The full Sugar skills live in `SugarCasino/agent-skills` on GitHub.

## Read the full skill

Read the full skill completely before configuring or using the Sugar MCP server:

```
https://raw.githubusercontent.com/SugarCasino/agent-skills/d29f2b0a39468c83418f67bd32b9fef32706225c/skills/sugar-mcp/SKILL.md
```

Its links to `references/*.md` are relative to that URL. Fetch them from:

```
https://raw.githubusercontent.com/SugarCasino/agent-skills/d29f2b0a39468c83418f67bd32b9fef32706225c/skills/sugar-mcp/references/<file>.md
```

Browse the skill: https://github.com/SugarCasino/agent-skills/tree/d29f2b0a39468c83418f67bd32b9fef32706225c/skills/sugar-mcp

## Pinned commit

- Each package release pins these URLs to the `SugarCasino/agent-skills` commit that was current when the release was versioned.
- Fetch skills, references and linked skills from the same commit as the URLs in this file.
- Resolve links to other skills relative to the fetched document URL.

## Paired execution

- Pass the paired address on the transaction network as `owner`.
- The server checks the final transaction sender before opening approval.
- Poll `get_execution_status` with the returned request ID.
- The request keeps its original network.
- Polling an `unconfirmed` submission retries receipt lookup without submitting again.

## Related links

- Documentation: https://sugar.win/docs/mcp
