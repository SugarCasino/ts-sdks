---
'@sugarcasino/codemod': patch
---

Run the migrations on Codemod 2.1.2, as TypeScript workflows.

- Single files and directories both run through the migration workflow. The engine prints the progress, `--print` source and diagnostics on stderr.
- A run ends with the total change counts, such as `Output: {"changes":{"transaction-commands":2}}`.
- Migration results and diagnostics are unchanged.
