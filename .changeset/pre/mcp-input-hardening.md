---
'@sugarcasino/mcp': patch
---

Restrict accepted and linked URLs.

- Reject `providerUrl` hosts that are localhost or a loopback, private, link-local or unspecified IP address.
- Show inspector action links only for HTTPS URLs or the local wallet bridge on loopback HTTP.
