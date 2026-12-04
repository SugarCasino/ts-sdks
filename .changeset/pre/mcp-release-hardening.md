---
'@sugarcasino/mcp': patch
---

Pin release references and correct the plugin manifests.

- Bundled agent skill links point to a fixed `SugarCasino/agent-skills` commit per release instead of the moving `main` branch.
- README install and run examples use the exact package version instead of the moving `beta` tag.
- Plugin manifests state that the server can sign and submit transactions with a local session wallet and opens local browser pages for wallet pairing.
