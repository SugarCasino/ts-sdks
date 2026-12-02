# Suifrens Fastify rendering server

This server renders Suifrens and accessories as SVG or PNG images with the built display library's public exports. It reads each Suifren's attributes and equipped accessories from Sui over gRPC. It has no game or transaction endpoints.

## Setup

Run these commands from the repository root with the Node.js version in `.node-version` and the pnpm version in the root `package.json`:

```bash
pnpm install
pnpm --dir packages/suifrens-display-system run build
pnpm --filter @sugarcasino/suifrens-fastify dev
```

Open [http://localhost:3000](http://localhost:3000). The server listens on `0.0.0.0:3000`; if another server is using port 3000, stop it first.

You don't need an `.env`, wallet, private key or database. Rendering a Suifren requires access to the public Sui fullnode. Accessories come from the local catalogue.

The dev command rebuilds and restarts the server after source edits. Rebuild the display library separately after changing it.

## Network selection

The server uses mainnet by default. Pass `--network` to choose:

```bash
pnpm --filter @sugarcasino/suifrens-fastify dev --network mainnet
pnpm --filter @sugarcasino/suifrens-fastify dev --network testnet
```

The network sets the package IDs and gRPC endpoint (`https://fullnode.<network>.sui.io:443`) and survives restarts after source edits. Use a Suifren object ID from that network.

## HTTP routes

| Method | Route                      | Response                                                 |
| ------ | -------------------------- | -------------------------------------------------------- |
| GET    | `/`                        | Health check: `{"ok":true}`                              |
| GET    | `/suifrens/:suifrenId/svg` | SVG of a Capy or Bullshark with its equipped accessories |
| GET    | `/accessories/:name/svg`   | SVG of a catalogue accessory on an incognito character   |
| GET    | `/suifrens/:suifrenId/png` | PNG of a Capy or Bullshark with its equipped accessories |
| GET    | `/accessories/:name/png`   | PNG of a catalogue accessory on an incognito character   |

SVG responses use `Content-Type: image/svg+xml`; PNG responses use `Content-Type: image/png`. PNGs have a transparent background and default to 1024 pixels wide, with a height that preserves the SVG's proportions. Both formats use the same rendering and network settings.

`?width=512` sets the PNG width in pixels, as a whole number from 1 to 4096. Invalid values return `400` before the server reads from Sui or renders an image.

```text
/accessories/soccer%20team%20shirt/png?width=512
/suifrens/OBJECT_ID/png?width=512
```

`?logo=sui` adds the Sui mark and `?logo=sugar` the native Sugar cane without the wordmark, in the bottom-right corner. Without `logo`, images have no logo. Boolean values such as `true` and `false`, unknown names and repeated selections return `400`.

```text
/accessories/soccer%20team%20shirt/svg?logo=sui
/accessories/soccer%20team%20shirt/png?width=512&logo=sugar
/suifrens/OBJECT_ID/svg?logo=sugar
/suifrens/OBJECT_ID/png?width=512&logo=sui
```

Images show a shadow by default. Turn it off with `?shadow=false` or on with `?shadow=true`; other values return `400`. Options can be combined:

```text
/accessories/soccer%20team%20shirt/svg?shadow=false
/accessories/soccer%20team%20shirt/png?width=512&shadow=false
/suifrens/OBJECT_ID/svg?logo=sugar&shadow=false
/suifrens/OBJECT_ID/png?width=512&shadow=true
```

For `:suifrenId`, copy the object ID from an individual NFT's explorer page. The route accepts 1 to 64 hexadecimal digits with an optional `0x` prefix and normalizes the ID before querying Sui. Invalid IDs that match the route return `400`. Missing or deleted objects return `404`.

For `:name`, use the accessory's exact catalogue name, including case, and URL-encode spaces and special characters. Unknown names return `404`.

The server reads up to eight dynamic-field pages of 32 fields and performs up to 32 equipped accessory lookups per Suifren render. If an accessory disappears after it is listed, the server renders the remaining accessories. If pagination cannot complete within these limits or the server cannot read or render the object, it returns `500`.

Each server instance handles up to four image renders at once across both routes and formats, including any Sui reads. When all slots are busy, further image requests return `503 Service Unavailable` with `Retry-After: 1`.

```bash
curl http://localhost:3000/

# Replace OBJECT_ID with a Suifren object ID on the selected network.
curl "http://localhost:3000/suifrens/OBJECT_ID/svg" -o suifren.svg

curl "http://localhost:3000/accessories/soccer%20team%20shirt/svg" -o accessory.svg

curl "http://localhost:3000/suifrens/OBJECT_ID/png" -o suifren.png
curl "http://localhost:3000/accessories/soccer%20team%20shirt/png" -o accessory.png
```

## Checks

```bash
pnpm --filter @sugarcasino/suifrens-fastify typecheck
pnpm --filter @sugarcasino/suifrens-fastify test
```

See the [package README](../../README.md) for the rendering API and public exports.
