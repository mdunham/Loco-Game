# Development status

_Last updated: 2026-12-18, session 4 (recorded sounds; branches `main`, `claude/project-thread-8tepix`, `claude/project-thread-751jk3`)_

## Done

- Phase 0 and Phase 1 (see DEVELOPMENT_LOG): The Line story mode, saves, economy sim, deploy to loco.consult-matt.com.
- Leg 2-5 scripted beats, update banner, lazy-loaded 3D (deployed earlier on 2026-12-18).
- **Sandbox train sim (now the main mode):** track network with 6 switches, yard ladder, quarry spur and siding; realistic driving (notches, adhesion, sand, automatic + independent brakes, emergency, grades); coupling and uncoupling; chase, cab and orbit cameras; minimap with tap-to-throw switches; switch-ahead pill; engine swap; persisted world.
- Cab-style notched levers, synthesized train sounds and horns, bell, crossing horn pattern.
- Owner's key art as the loading screen.
- Recorded CC0 sounds (14 clips from freesound, 365 KB): a recorded horn per engine, EMD prime mover loops, steam chuff, bell, rail clacks, flange and brake squeal, brake release, coupler clanks. Synthesized fallback per clip.

## Exact next task

1. Get the owner's ear on the recorded sounds and tune gains (`HORN_SAMPLE_MIX` in horns.ts, levels in trainAudio.ts). To swap a clip, edit SPECS in `tools/audio/build_samples.py` and rerun it.
2. Sandbox polish: 3D switch stands, signals, include `loco-sandbox-v1` in export/import, more scenery and industries to spot cars at.
3. Optional sound work: recorded traction motors for the Bullet, a steam blower/safety-valve loop for the Kettle.

## How to resume

`git fetch origin claude/project-thread-8tepix && git checkout claude/project-thread-8tepix && npm ci && npm test`. Read CLAUDE.md, then this file.
