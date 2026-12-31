---
'@sugarcasino/suifrens-display-system': patch
---

Correct the peer dependencies to match what the package imports.

- `react-dom` is no longer a peer dependency.
- `@types/react` is an optional peer dependency, needed only by TypeScript projects.
