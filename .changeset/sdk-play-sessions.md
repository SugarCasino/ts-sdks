---
'@sugarcasino/sdk': minor
---

Add play sessions, which let a session key place standard game bets without a wallet prompt.

- `client.sugar.tx.playSession.open` builds the owner's opening: it revokes earlier sessions, opens the session's terms and issues one native Sui allowance per coin to the session key, moving the owner's coin objects into the address balance that session stakes draw from (or the `deposit` amount) and optionally funding the session key's gas. A session expires after one day unless `expiresAtMs` says otherwise, and `name` labels it, for example with the device.
- `createGameBet({ ..., session })` builds a bet signed by the session key. `session` is the session key's address with what `getOpenedPlaySession` returned; the bet uses the allowance of its coin type. The stake comes from the owner's address balance through the allowance and the game pays the owner.
- `client.sugar.tx.playSession.end` and `revoke` stop a session from the session key or from the owner's wallet.
- `client.sugar.getPlaySessionAllowances` and `getOpenedPlaySession` read the owner's allowances and what an opening created. `getPlaySession({ owner, session })` finds a live session from the owner and the session key alone.
- The play session package is not published yet: set `packageIds.playSession` and `objectIds.playSessionRegistry` in the config to use them.
