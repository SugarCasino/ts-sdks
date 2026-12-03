---
'@sugarcasino/mcp': patch
---

- Options forwarded to Sui and SDK APIs now drop `undefined` fields through the SDK's `optionalOptions`, which also keeps a `__proto__` key as a plain field. Tool results are unchanged.
