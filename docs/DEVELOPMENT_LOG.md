# Development log

## 2026-12-18, session 1

- Repo was empty except `.gitattributes`. The design brief and portraits exist only on the owner's PC; transfer failed. Owner said to treat the master prompt as a base idea and design the rest.
- Scaffolded Vite 8 / React 19 / TS 6 / Zustand 5 / three r187 / R3F 9 / vite-plugin-pwa 2 / Vitest 5 / ESLint 10.
- Wrote the deterministic sim (run, grade, drive, profile), the save layer and synthesized horns.
- Created the Hostinger subdomain `loco.consult-matt.com` (docroot `public_html/loco`) and a personal cloud environment allowing the upload host and the site.
- Parallel helpers wrote the procedural render kit, 186 unit tests (found 2 bugs, both fixed) and the economy simulator. Two of the helpers were cut off by the usage limit; their partial work was recovered and finished.
- Balance pass. Built all UI screens. Headless browser flow passed end to end (Yard → run → cattle → refresh → grade → refresh).
- Fixed: canvas not filling flex viewports.

## 2026-12-18, session 3: sandbox train sim

- Owner redirected: free-drive train sim first, story mode second. Built the track graph, switch logic and train physics (`src/sim/sandbox/`, 23 tests), the sandbox world and scene, and the Sandbox screen.
- Owner asked for horns everywhere, better sounds and better-than-slider controls: rebuilt horns, added synthesized running sounds, a bell and notched cab levers.
- Online CC0 sound download was blocked by the session's network policy, so everything is synthesized (D-19).
- Owner's key art became the loading screen (D-20).
- Fixed from screenshot review: cab camera inside the body (now on the engineer's side, ahead of the windows), orbit camera starting far away, oversized minimap, hint text on phones, controls jumping when the engine-swap row hid while moving, and lever end detents that were hard to grab.

## 2026-12-18, session 4: recorded sounds

- The owner opened the cloud environment to freesound/Wikimedia/OpenGameArt. Searched freesound (CC0 filter), downloaded 30 candidates and picked 14 clips by spectrum and level analysis (credits in ASSET_MANIFEST, D-21). Skipped uploads that were synthesized or ripped from YouTube.
- `tools/audio/build_samples.py` cuts, filters and normalises them and builds click-free sustain loops (loop end crossfades into the audio before the loop start, so a decoder's MP3 offset can't cause a click). It also writes `src/audio/sampleManifest.ts`.
- `src/audio/samples.ts` loads them on the first tap; horns, the Road's engine, chuffs, clacks, squeals, brake release, clanks and the bell use them once decoded and fall back to synthesis otherwise.

## 2026-12-18, session 5: iPhone sound, driving tutorial

- Owner: no sound on iPhone, and players don't understand free driving. Cause found in code: audio only resumed on `pointerdown`/`keydown`, and WebKit doesn't treat a touch's pointerdown as a user activation, so the AudioContext stayed suspended on iPhone. Also Web Audio is muted by the ring/silent switch unless the session is "playback".
- Fix: `unlockAudio()` (context.ts) on pointerup/touchend/click/keydown, kept listening for iOS interruptions; `navigator.audioSession.type = 'playback'` (Safari 16.4+) or a looping silent `<audio>` on older iOS; one silent sample primed in the gesture; callback-form `decodeAudioData` for old Safari.
- Added the Yard tutorial (`src/ui/tutorial.ts`, D-23) and lever hints. GitHub had no commits from other sessions to merge.

## 2026-12-18, session 6: more engines, bigger Yard

- Owner: loved the recorded sounds; asked for more track, features, sounds and trains, an easier way to pick trains, faster loading, and a small tutorial.
- Chunk 1 (9a2e366, live): `engines.ts` roster of 8, `engineModels.ts` for the five new ones, `EngineShed.tsx` picker, cached engine bodies. Tutorial's last tip mentions the 🚂 shed.
- Chunk 2: Coldwater line, Lookout wye and oil dock (`sandboxLayout.ts`), grade crossings (`crossings.ts`, lamps in SandboxScene, roads and crossbucks in sandboxWorld), switching jobs (`jobs.ts`, job pill), day/dusk/night lighting and headlight, `ambience.ts` (recorded wind, birds and crossing bell, synthesized crickets), steam-idle loop for steam engines, big map with labels. Sandbox save schema v2 with a v1 migration (D-25).

## 2026-12-19, session 7: Big Iron and heavy haul

- Owner: "a hyper realistic diesel train, pull a lot". Added Big Iron (`buildHeavy`), the Black Ridge mine branch (M1 junction, loaded and empties tracks) with 16 loaded coal hoppers, and a physics pass for every engine (D-26). The HUD shows a load meter (amps, blue in dynamic), the trailing tonnage and a SLIP CTRL light; long runs of identical cars fold into one chip. Slack bumps clank down the train and shake the camera. Big Iron's sound uses the recorded diesel notch set from the sounds thread plus a synthesized dynamic-brake blower.
- Simple controls (D-27): first-play chooser, pedals UI, car keys (W/S hold gas/brake, A/D direction), short help card; the lever tutorial only runs in cab-lever mode.

## 2026-12-19, session 8: ASMR ambience, diesel recordings, weather, tutorial tips

- Owner: "add the new sounds lets go asmr". Fetched the CC0 diesel set for Big Iron (idle, three notch loops, load-up, unload, settle, generator stand-in start and shutdown, heavy pass-by; pushed as 8c66e8a) and an 11-clip ambience set (D-28): far-off horns and trains every minute or two, station murmur near the depots, rain and thunder, wheel-and-rail roar that grows with speed, the air compressor cycling while a diesel or electric stands, and a recorded slack run-in for Big Iron's slack events.
- Weather button in The Yard (Clear, Rain, Storm): rain streaks over the view, overcast sky and closer fog, headlight on, lightning flashes ahead of the thunder (D-29).
- Tutorial: one-time dynamic-brake and load-meter tip (pulses the throttle handle and the A meter; full-width card so it doesn't cover the meter), and a Simple-controls path (hold GAS, hold BRAKE, then the switch, map and job tips) replacing the simple help card.

## 2026-12-19, session 8: meters-driven counter, story hidden

- Owner: hide story mode, add a database entry tracking every meter driven by everyone like a visitor counter, show it where the story button was, and rename the sandbox button "Play now".
- Probed the host first: PHP 8.3 runs on loco.consult-matt.com, no open_basedir, PHP can write beside public_html, REMOTE_ADDR is the real visitor (the CDN's X-Forwarded-For can be spoofed, so it isn't used), and the CDN marks PHP responses DYNAMIC.
- Built `public/api/meters.php`, `src/net/meters.ts`, the odometer on the title screen, and counting in the Sandbox loop. Tested the endpoint under `php -S` (caps, rate limit, bad input, foreign Origin) and the whole loop in headless Chromium against it: a 30 s drive posted 356 m and the title showed 0000356.

## 2026-12-19, session 8: laptop sound glitches

- Owner: the sound sometimes glitches in a laptop browser, "is it too much at once?"
- Measured with an instrumented AudioContext in headless Chromium, light engine, 40 s drive to 57 mph: 540-690 setTargetAtTime calls a second at about 15 fps (so roughly 2,500 a second at 60 fps), with the synthesized engine, flange and brake-squeal oscillators still running silent under the recordings. Voices were not the problem (peak 5 one-shots).
- Fix (D-33): `steer()` + 30 Hz steering, retire replaced synth layers, clack lookahead and voice cap, playback latency hint on desktop. Same drive afterwards: 165 calls a second while starting, falling to 8-40 at cruise. No console errors.

## 2026-12-19, session 8: joined-up railroad, readable switches

- Owner: make switches more obvious, add longer track that connects back on itself, more cars and more yards.
- Laid out the new network on paper and checked it as a rendered map before any 3D work. Rebased twice onto main (Black Ridge mine took `k1`-`k4` and save v3, so the Hollis yard edges are `hy*`/`ht*`/`hw*` and this is save v4).
- Sim: `leadingEnd()`, `routePoints()`, `switchStandSpot()`, `divergingSide()`, `addCuts()`; v3→v4 migration; 7 new tests (grand loop, cutoff both ways, every Hollis track runs through, dead ends only at industries, migration keeps trains put).
- Render: `SwitchMarkers.tsx` (stands, tap targets, route arrows), new car models, scenery for Hollis, Northgate, Ironworks, the power plant and cold storage, tiles, instanced cars, faster ties.
- UI: switch card, zoomable route map with a key, hint text, tutorial tips (with the coordinator's OK).
- Checked in headless Chromium (iPhone 13 emulation and 1280x800): the card, map and route line render; tapping the 3D stand at Coldwater junction threw it (toast and target colour changed). Fixed from screenshots: the card overlapped the job pill; edge-on gold targets were hard to see.
- Owner (phone): pedals too big and the track messages blocked the view. Pedals now 84 px tall (were 176) with an icon bell; the switch card is a one-line pill (diagram, distance, set leg, ⇄) shown only for facing switches; the job pill is one line ("0/2 tank cars → Oil dock", tap for directions) beside it; smaller top bar, horn, crossing button and corner map; the row under the controls scrolls sideways instead of wrapping. Measured 3D view height in headless iPhone emulation: iPhone 13 pedals 340 → 519 px, levers 309 → 396 px; iPhone SE pedals 244 → 423 px.
