---
'@sugarcasino/sdk': major
---

Play sessions apply the security audit's limits on the client.

- `tx.playSession.open` defaults `expiresAtMs` to 30 days from now and throws `RangeError` for an expiry in the past or more than 90 days ahead, which `play_session` refuses.
- `tx.playSession.open` throws `RangeError` for more than eight pinned pairs, the partner included, or a pinned value above 64 bytes.
- `tx.playSession.open` throws `TypeError` for a pinned `metadata` key that is not 1 to 64 of `a-z`, `0-9` and `_`.
- `tx.playSession.open` throws `TypeError` for the pinned key `play_session`: every session bet now carries `play_session = "1"`, after the pinned pairs.
- `getPlaySessionAllowances` returns a `status` per allowance: `expired` (from one minute before the expiry), `limit-reached`, `paused` (spender `0x0`) or `active`, in that order. The `PlaySessionAllowance` type requires it.
- `getPlaySessionAllowances` and `getPlaySession` reject when an allowance cannot be read, instead of leaving it out: only a deleted or missing allowance is skipped.
- `tx.playSession.open` throws `RangeError` for a coin type outside the configured coins.
- `tx.playSession.open` takes `allowanceName` instead of `name`: `play_session` binds the terms to the allowances carrying it. It must start with the session address without `0x`; the default adds 32 random lowercase hex characters per opening. Another name or one above 128 bytes throws `RangeError`. Pass a different name to every opening of an owner.
- `tx.playSession.pause` and `tx.playSession.resume` let the owner pause a session and give the same session key its paused allowances back. `end` from the session key now pauses: it accepts only allowances the key still holds, and an empty `allowances` sends only the `refund`.
- `isPlaySessionAddressAliased({ session })` tells whether another key may sign for the session address: check it before `resume`.
- `getPlaySession` also finds a paused session, and `FoundPlaySession.allowances` are full `PlaySessionAllowance` entries with their `status`.
