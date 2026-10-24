# LAN collaboration TLS (mkcert)

Production LAN sessions should use **wss://** so pairing tokens and document sync are not sent in cleartext.

## Generate certificates

```bash
pnpm run collab:mkcert
```

This writes `cert.pem`, `key.pem`, and `rootCA.pem` under `~/.config/data-navigator/collab-tls` (override with `--out`).

## Packaged Electron

Copy the three files into the app user data directory:

`<userData>/data-navigator/collab-tls/{cert.pem,key.pem,rootCA.pem}`

On Linux desktop builds, user data is typically `~/.config/<app-name>/`.

Restart the app, enable **Online** workspace mode, then start or join a LAN hub. Discovered URLs use `wss://` when TLS material is present.

## Environment overrides

- `COLLAB_TLS_CERT` — server certificate path
- `COLLAB_TLS_KEY` — private key path
- `COLLAB_TLS_CA` — optional CA bundle (Electron trusts private-LAN hosts when CA is available)

## Network policy

The renderer cannot reach the public internet in Online or Offline mode. Only loopback app traffic and private LAN addresses (Online only) are allowed. External links are not opened from the shell.
