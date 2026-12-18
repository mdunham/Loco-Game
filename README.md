# Loco

A single-player railroad adventure for phones and browsers. Ride **The Line**: six depots, five legs, three stories (plus a locked fourth), events and a mountain-grade crisis. Or play in **The Yard**, a free-drive loop with three locomotives and their horns.

No accounts and no servers. Progress is saved only in your browser on your device. Use *Saves & settings → Export* to back it up.

## Run locally

```
npm ci
npm run dev        # http://localhost:5173
```

## Checks

```
npm run typecheck
npm run lint
npm test           # unit tests + 10,000-run economy simulation
npm run build      # static output in dist/
```

## Deploy

Static files only. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Production: https://loco.consult-matt.com

## Docs

[Architecture](docs/ARCHITECTURE.md) · [Status](docs/DEVELOPMENT_STATUS.md) · [Decisions](docs/DECISIONS.md) · [Spec audit](docs/SPEC_AUDIT.md) · [Economy](docs/ECONOMY_BALANCING.md) · [Tests](docs/TEST_RESULTS.md) · [Assets](docs/ASSET_MANIFEST.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Log](docs/DEVELOPMENT_LOG.md)
