---
name: sugar-sdk
description: Use when writing TypeScript code with @sugarcasino/sdk for client setup and configuration, standard or PvP game transactions, play sessions (standard game bets signed by a session key without a wallet prompt), event parsing, SweetHouse pools, NFTs or referrals. Use this whenever an app needs to place Sugar bets, read Sugar game data or decode Sugar events on Sui, even if the user does not name the SDK.
---

# @sugarcasino/sdk

This npm package ships only a pointer. The full Sugar skills live in `SugarCasino/agent-skills` on GitHub.

## Read the full skill

Read the full skill completely before writing Sugar SDK integration code:

```
https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/installation/SKILL.md
```

Browse the skill: https://github.com/SugarCasino/agent-skills/tree/68181c21579e2926c86559bfaa7210df08b107b3/skills/installation

## Pinned commit

- Each package release pins these URLs to the `SugarCasino/agent-skills` commit that was current when the release was versioned.
- Fetch skills, references and linked skills from the same commit as the URLs in this file.
- Resolve links to other skills relative to the fetched document URL.

## Related skills

- Standard single-player game transactions: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/create-standard-games/SKILL.md
- Play sessions, standard game bets signed by a session key without a wallet prompt: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/create-standard-games/references/play-sessions.md
- PvP game flows: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/create-pvp-games/SKILL.md
- Event decoding and generated numeric values: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/event-parsing/SKILL.md
- Public pool deposits, redeem requests and delayed self-claims: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/sweethouse/SKILL.md
- NFT V1 catalog, ownership and minting: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/sugar-nft/SKILL.md
- Partner attribution and referral reward claims: https://raw.githubusercontent.com/SugarCasino/agent-skills/68181c21579e2926c86559bfaa7210df08b107b3/skills/referrals/SKILL.md
- Documentation: https://sugar.win/docs/sdk
