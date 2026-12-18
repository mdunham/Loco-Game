# Development status

_Last updated: 2026-12-18, session 3 (branch `claude/project-thread-8tepix`)_

## Done

- Phase 0 and Phase 1 (see DEVELOPMENT_LOG): The Line story mode, saves, economy sim, deploy to loco.consult-matt.com.
- Leg 2-5 scripted beats, update banner, lazy-loaded 3D (deployed earlier on 2026-12-18).
- **Sandbox train sim (now the main mode):** track network with 6 switches, yard ladder, quarry spur and siding; realistic driving (notches, adhesion, sand, automatic + independent brakes, emergency, grades); coupling and uncoupling; chase, cab and orbit cameras; minimap with tap-to-throw switches; switch-ahead pill; engine swap; persisted world.
- Cab-style notched levers, synthesized train sounds and horns, bell, crossing horn pattern.
- Owner's key art as the loading screen.

## Exact next task

1. Redeploy the current branch head to loco.consult-matt.com (docs/DEPLOYMENT.md), then live-check the sandbox on a phone-sized viewport.
2. Sandbox polish: 3D switch stands, signals, include `loco-sandbox-v1` in export/import, more scenery and industries to spot cars at.
3. Optional: if a session can reach a CC0 sound source (e.g. freesound previews), add recorded horns/engine loops behind the synthesized ones and log each file's source and licence in ASSET_MANIFEST.

## How to resume

`git fetch origin claude/project-thread-8tepix && git checkout claude/project-thread-8tepix && npm ci && npm test`. Read CLAUDE.md, then this file.
