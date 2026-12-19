# Development status

_Last updated: 2026-12-19, session 8 (joined-up railroad, switch UX; branch `main`)_

## Done

- Phase 0 and Phase 1 (see DEVELOPMENT_LOG): The Line story mode, saves, economy sim, deploy to loco.consult-matt.com.
- Leg 2-5 scripted beats, update banner, lazy-loaded 3D (deployed earlier on 2026-12-18).
- **Sandbox train sim (now the main mode):** track network with 6 switches, yard ladder, quarry spur and siding; realistic driving (notches, adhesion, sand, automatic + independent brakes, emergency, grades); coupling and uncoupling; chase, cab and orbit cameras; minimap with tap-to-throw switches; switch-ahead pill; engine swap; persisted world.
- Cab-style notched levers, synthesized train sounds and horns, bell, crossing horn pattern.
- Owner's key art as the loading screen.
- Recorded CC0 sounds (14 clips from freesound, 365 KB): a recorded horn per engine, EMD prime mover loops, steam chuff, bell, rail clacks, flange and brake squeal, brake release, coupler clanks. Synthesized fallback per clip.
- iPhone audio: unlock on pointerup/touchend/click (iOS doesn't count a touch's pointerdown as a gesture), re-resume after interruptions, "playback" audio session so the silent switch doesn't mute the game.
- **Session 6:** eight engines with an Engine shed picker (cards with drawings, stats and "Try horn"); engine bodies built once and cached. The Yard grew to 14 switches and about 6.4 km: Coldwater line with run-around and grain elevator, Lookout wye with an oil dock, three grade crossings (lamps and recorded bell), ten switching jobs, day/dusk/night with a headlight, recorded wind/birds/steam-idle ambience, big labelled map. Sandbox save v2.
- **Session 7:** Big Iron, a detailed six-axle AC heavy-haul diesel, and a 16-car 1,760 t coal train at the new Black Ridge mine branch (16 switches). All engines got realistic traction: power builds up over seconds, adhesion falls with speed and dew, AC creep control vs DC slip, dynamic brakes (combined throttle/dynamic handle), slack action with run-in/run-out bumps, load meter and tonnage in the HUD. Big Iron uses the recorded diesel notch set. Sandbox save v3.
- **Session 8:** recorded ambience set (far-off trains, depot murmur, rain and thunder, rail roar with speed, compressor cycling at a stand, slack run-in), loaded on demand; Clear/Rain/Storm weather button; dynamic-brake and load-meter tip; Simple-controls tutorial path.
- First-drive tutorial in The Yard (5 steps that advance when the player does each one, pulsing the lever to use; `?` reopens it) and "what it does" hints under each lever.

## Tutorial (done 2026-12-18 evening)

7 steps: 4 lever lessons that advance when done, then tap-through tips for switches/horn/shed, the big map and the job pill (each pulses what it describes). Fixed a real phone bug found while testing: `.overlay { pointer-events: none }` also applied to the minimap SVG and the job pill themselves, so taps on the map background or pill padding fell through to the 3D view; big-map switch dots also got finger-sized invisible hit circles.

## Session 8 (2026-12-19): joined-up railroad and readable switches

- The Yard is now ~16 km with 35 switches and loops: East line, Cold storage, Ironworks (lumber mill, scrap yard, chemical plant), north line with Hollis classification yard and Northgate passenger station, west line past the power plant back into the wye, and the Summit cutoff (D-30). Gondolas, covered hoppers, reefers and coaches; 22 jobs. Sandbox save v4 with a v3 migration.
- Switches: 3D switch stands you can tap, route arrows on the track, a switch card with a diagram, a blue route line and near-my-train zoom on the big map (D-31). Tutorial switch and map tips updated to match.
- Tiled static geometry, instanced cars, raw-triangle ties (D-32).
- Sound glitches on a laptop (owner report): parameter updates throttled to 30 Hz and sent only on change (`steer()` in context.ts), synth layers switched off once recordings replace them, rail clacks scheduled 50 ms ahead at the true crossing time with at most 10 at once, and a `playback` latency hint on mouse-and-keyboard devices (D-33). Owner to confirm by ear.

## Exact next task

- Share preview (2026-12-19): Open Graph and Twitter card tags in index.html, image `public/art/og-image.jpg` (1200x630 from the key art).
- Title screen (2026-12-19): story mode hidden, "Play now" opens The Yard, a shared meters-driven odometer sits where the story button was (D-34). Counter endpoint `public/api/meters.php`, data in `domains/consult-matt.com/loco-data/meters.json`. To bring story mode back set `SHOW_STORY = true` in Title.tsx.
0. Owner to confirm the laptop sound no longer glitches. If it still does, note the browser and what was happening (horn, long train, rain); next suspects are main-thread work (HUD re-render at 10 Hz, minimap route) and the limiter in context.ts.
1. Owner to drive Big Iron with the coal train (mine junction is the switch just west of Ember Tank; the train sits on the loaded track) and judge the feel and the diesel sound by ear. Tunables: `loadRate`, `dynamicBrake` and adhesion in `engines.ts`; FREE_SLACK, SLACK_PERIOD_* and SLACK_FELT in `physics.ts`; notch-set levels in `trainAudio.ts` (`level = 0.55 + load*0.25`).
2. Owner to judge the ambience mix by ear (gains in `ambience.ts` updateWorld and `trainAudio.ts` updateLineside), and the storm look.
3. A coal job (haul the loaded train to Coldwater, bring empties back), and `diesel-pass` as a lineside sound.
4. Owner to drive the new network on his iPhone: is the switch card, the arrows on the track and the stands enough? Does it stay smooth around Hollis and Northgate? (Tile size `TILE` in sandboxWorld.ts, `CARS_PER_KIND` in SandboxScene.tsx.)
5. Sandbox polish: signals on the north line, passenger stops (stop at Northgate platform for points), coal job to the power plant, include `loco-sandbox-v1` in export/import.

## How to resume

`git fetch origin claude/project-thread-8tepix && git checkout claude/project-thread-8tepix && npm ci && npm test`. Read CLAUDE.md, then this file.
