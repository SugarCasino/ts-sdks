---
'@sugarcasino/mcp': patch
---

- Reject `providerUrl` values whose host is localhost or a loopback, private, link-local or unspecified IP address.
- Show inspector action links only for HTTPS URLs or the local wallet bridge on loopback HTTP.
