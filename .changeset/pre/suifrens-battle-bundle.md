---
'@sugarcasino/suifrens-display-system': patch
---

`/battle` no longer bundles the accessory artwork, which `SuiFrenBattleSprite` never displays. An app that imports only this entry ships about 300 kB less gzipped JavaScript.
