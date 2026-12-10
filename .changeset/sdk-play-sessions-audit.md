---
'@sugarcasino/sdk': major
---

Play sessions apply the security audit's limits on the client.

- `tx.playSession.open` defaults `expiresAtMs` to 30 days from now and throws `RangeError` for an expiry in the past or more than 90 days ahead, which `play_session` refuses.
- `tx.playSession.open` throws `TypeError` for a pinned `metadata` key that is not 1 to 64 of `a-z`, `0-9` and `_`.
- `tx.playSession.open` throws `TypeError` for the pinned key `play_session`: every session bet now carries `play_session = "1"`, after the pinned pairs.
- `getPlaySessionAllowances` returns a `status` per allowance: `expired`, `paused` (spender `0x0`), `limit-reached` or `active`, in that order. The `PlaySessionAllowance` type requires it.
- `getPlaySessionAllowances` and `getPlaySession` reject when an allowance cannot be read, instead of leaving it out: only a deleted or missing allowance is skipped.
- `tx.playSession.open` throws `RangeError` for a coin type outside the configured coins.
- `tx.playSession.open` takes `allowanceName` instead of `name`: `play_session` binds the terms to the allowances carrying it. It defaults to `Sugar ` and 32 random lowercase hex characters per opening; a name outside 1 to 128 bytes throws `RangeError`. Pass a different name to every opening of an owner.
- `tx.playSession.pause` and `tx.playSession.resume` let the owner pause a session and give the same session key its paused allowances back. `end` from the session key now pauses: it accepts only allowances the key still holds, and an empty `allowances` sends only the `refund`.
- `getPlaySession` also finds a paused session, and `FoundPlaySession.allowances` are full `PlaySessionAllowance` entries with their `status`.
