# Development status

_Last updated: 2026-12-18, session 6 (more engines, bigger Yard; branches `main`, `claude/project-thread-8tepix`, `claude/project-thread-751jk3`)_

## Done

- Phase 0 and Phase 1 (see DEVELOPMENT_LOG): The Line story mode, saves, economy sim, deploy to loco.consult-matt.com.
- Leg 2-5 scripted beats, update banner, lazy-loaded 3D (deployed earlier on 2026-12-18).
- **Sandbox train sim (now the main mode):** track network with 6 switches, yard ladder, quarry spur and siding; realistic driving (notches, adhesion, sand, automatic + independent brakes, emergency, grades); coupling and uncoupling; chase, cab and orbit cameras; minimap with tap-to-throw switches; switch-ahead pill; engine swap; persisted world.
- Cab-style notched levers, synthesized train sounds and horns, bell, crossing horn pattern.
- Owner's key art as the loading screen.
- Recorded CC0 sounds (14 clips from freesound, 365 KB): a recorded horn per engine, EMD prime mover loops, steam chuff, bell, rail clacks, flange and brake squeal, brake release, coupler clanks. Synthesized fallback per clip.
- iPhone audio: unlock on pointerup/touchend/click (iOS doesn't count a touch's pointerdown as a gesture), re-resume after interruptions, "playback" audio session so the silent switch doesn't mute the game.
- **Session 6:** eight engines with an Engine shed picker (cards with drawings, stats and "Try horn"); engine bodies built once and cached. The Yard grew to 14 switches and about 6.4 km: Coldwater line with run-around and grain elevator, Lookout wye with an oil dock, three grade crossings (lamps and recorded bell), ten switching jobs, day/dusk/night with a headlight, recorded wind/birds/steam-idle ambience, big labelled map. Sandbox save v2.
- First-drive tutorial in The Yard (5 steps that advance when the player does each one, pulsing the lever to use; `?` reopens it) and "what it does" hints under each lever.

## Paused mid-task (2026-12-18 19:30Z, owner asked to pause for the usage reset)

Tutorial now has 7 steps: the 4 lever steps, then tap-through tips for switches/horn/shed, the big map (pulses the map; the tip card moves to the top so it doesn't cover it) and the job pill. Gates pass on this commit (typecheck, lint, 256 tests, build). NOT yet deployed.
To finish: check in headless Chromium (iPhone emulation) that tapping the small map enlarges it; a Playwright tap at the map's centre was intercepted by the 3D canvas, which may be a test artefact or a real hit-testing gap in the minimap SVG (check `pointer-events` / z-index on `.overlay.minimap`). Then redeploy to loco.consult-matt.com (docs/DEPLOYMENT.md) and live-check.

## Exact next task

1. Owner to try chunk 2 (bigger Yard) on his iPhone: the shed, jobs, crossings, time of day, big map, and how the new ambience sounds. Tune gains in `ambience.ts` (wind .32, birds .3, bell up to .8) and `trainAudio.ts` (steam idle .45) by ear.
2. Tutorial: add one tip about the job pill and the 🗺 big map (the tutorial code is owned by the sound/tutorial thread; coordinate first).
3. Sandbox polish: compact shed cards on small phones, 3D switch stands, signals, include `loco-sandbox-v1` in export/import, more industries and jobs.
4. Optional sound work: recorded traction motors for the Bullet and Electric.

## How to resume

`git fetch origin claude/project-thread-8tepix && git checkout claude/project-thread-8tepix && npm ci && npm test`. Read CLAUDE.md, then this file.
