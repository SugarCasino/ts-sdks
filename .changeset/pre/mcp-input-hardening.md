---
'@sugarcasino/mcp': patch
---

Restrict which URLs the server accepts and links to.

- Reject `providerUrl` values whose host is localhost or a loopback, private, link-local or unspecified IP address.
- Show inspector action links only for HTTPS URLs or the local wallet bridge on loopback HTTP.
