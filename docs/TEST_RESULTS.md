# Test results


## 2026-12-19, session 8: joined-up railroad and switch UX (observed in this session)

| Check | Result |
|---|---|
| `npm run typecheck`, `npm run lint` | Pass |
| `npm test` | Pass: 17 files, 285 tests (new: grand loop, Summit cutoff both ways, every Hollis track runs through, dead ends only at industries/sidings, industries on real edges, v3→v4 migration keeps trains put and adds the new cars) |
| `npm run build` | Pass; SandboxScene chunk 37 kB |
| World build (node, desktop CPU) | Scenery 280 ms / 87k triangles, track 158 ms / 271k triangles, split into 45 tiles in 75 ms. Before: 226 ms + 165 ms for 215k triangles in 2 always-drawn meshes |
| Headless Chromium, iPhone 13 emulation | Yard loads with no page errors; switch card shows facing and trailing switches with the right-hand diagram; big map opens near the train with the blue route and set-leg stubs; 🔍 shows the whole railroad with all new places labelled |
| Headless Chromium, 1280×800 | Switch stands render (gold/green targets) with arrows on the track; tapping the Coldwater junction stand threw it (toast "Coldwater junction: set for Main line", target and card turned green) |
| Phone HUD fix (headless iPhone 13 and SE emulation) | 3D view height: iPhone 13 pedals 340 → 519 px, levers 309 → 396 px; iPhone SE pedals 244 → 423 px. Pills fit one row on SE (320 px) with ellipsis |
| Real phone frame rate, sound, feel | NOT TESTED |

## 2026-12-18 (session 1), all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (0 problems) |
| `npm test` | Pass: 8 files, 196 tests (rng, drive, run, grade, profile, saves, transfer, economy sim) |
| `npm run sim:economy` | Pass: 10,080 campaign runs + 315 pace runs; tables in ECONOMY_BALANCING.md |
| `npm run build` | Pass: dist 1.3 MB, `.htaccess` included, service worker + manifest generated |
| `npm audit --omit=dev` | 0 vulnerabilities |

## Browser acceptance (headless Chromium + SwiftShader, 412×860 touch and 1280×800), via `vite preview`

| Acceptance item | Result |
|---|---|
| Opens with no account, backend or .env | Pass |
| The Yard: Kettle, Road, Bullet accelerate on throttle, stop on brake | Pass |
| Horn sustains while held, stops on release (aria-pressed true → false) for all 3 | Pass. The audible difference between the three is NOT TESTED by ear in headless; recipes differ by chord, waveform and two-tone alternation |
| Horn stops on pointercancel / blur / tab hide | Implemented; only the release path was exercised automatically |
| New run → pick Matthew → leave Ember Tank → cattle card | Pass |
| Refresh with the cattle card pending → same card, byte-identical run save | Pass |
| Resolve cattle card → result → travel continues | Pass |
| Switchback grade crisis → climb mini-game → summit applied once | Pass (1 slip, summit) |
| Refresh after crisis → run and profile preserved, backup present | Pass |
| No page or console errors during the flow | Pass |

## Not tested

- Real phone (Android/iOS) frame rate and touch feel: NOT TESTED (no hardware). Manual steps: open the site on the phone, enter The Yard, hold full throttle for 30 s, and watch for stutter. In Chrome Android, open DevTools via USB, Performance panel, and record 10 s; target ≥ 30 fps.
- PWA install prompt and offline reload: NOT TESTED on a device. Manual steps: visit once, then Chrome menu → Install app. Turn on airplane mode and relaunch; the title screen should load.
- PWA install prompt on a real device: NOT TESTED (offline reload was checked in headless Chromium on the live site, see below).

## 2026-12-18 (session 2): live deploy to https://loco.consult-matt.com

Built from `claude/project-thread-8tepix` at 32f8919 (typecheck, lint, 196/196 tests, build all pass), zipped `dist/` with `.htaccess`, uploaded to `public_html/loco/loco-dist.zip` and deployed with Hostinger's static-site-archive deploy (job succeeded 14:09:58Z). The archive was unpacked and is no longer served.

Checked against the live site in headless Chromium (Pixel 7 emulation and 1280×800):

| Check | Result |
|---|---|
| Served `index.html` matches `dist/index.html` byte for byte | Pass |
| `http://` redirects to `https://` (301) | Pass |
| `/some/deep/link` falls back to the app (200, title screen) | Pass |
| `.htaccess` not readable (403) | Pass |
| `index.html` no-cache; hashed assets `max-age=31536000, immutable` | Pass |
| `sw.js` and `manifest.webmanifest` served (200) | Pass |
| Service worker registers and activates | Pass (both viewports) |
| Title screen renders | Pass |
| The Yard renders the 3D scene (canvas, Kettle on track, throttle/brake/horn) | Pass |
| New run → Leave Ember Tank → depot screen with resources and next leg | Pass |
| Reload keeps the run (`loco-run-v1` saved, "Continue" offered) | Pass |
| Offline reload after first visit loads the title screen | Pass |
| Console errors, page errors, or HTTP 4xx/5xx responses | None |

## 2026-12-18 (session 2b): redeploy of bce830f (leg 2–5 beats, update banner, lazy 3D)

Typecheck, lint, 200/200 tests and build pass. Deployed the same way (deploy job succeeded 14:19:43Z); served `index.html` matches `dist/index.html` and the archive is no longer served. Live check in headless Chromium (Pixel 7 emulation and 1280×800), all observed:

| Check | Result |
|---|---|
| Title screen, service worker active | Pass |
| The Yard lazy-loads and renders the 3D scene | Pass |
| New run → Ember Tank depot → Depart → "Cattle on the Line" event card with 3 choices | Pass |
| Reload keeps the run; deep link falls back to the app; offline reload loads the title | Pass |
| Console errors, page errors, HTTP 4xx/5xx | None |
| Update banner for returning visitors | NOT TESTED live (needs a visitor holding the previous service worker) |

## 2026-12-18 (session 3): sandbox, levers, sounds, loading screen

Typecheck and lint clean; 223/223 tests pass (9 files, includes 23 sandbox tests); build passes. Headless Chromium against `vite preview`, all observed:

| Check | Result |
|---|---|
| Loading screen shows key art + title, fades and is removed (~1.8 s); portrait 412×900 and landscape 900×420 screenshots reviewed | Pass |
| Sandbox: drag levers (Reverser FWD, Engine brake REL, Throttle N5) | Pass |
| 25 mph after 10 s at N5; switch-ahead pill shows; horn press/release | Pass |
| Throttle to IDLE, train brake FULL, reverser refused past N while moving; 0 mph after 25 s | Pass |
| Throw a switch from the minimap, saved as `{"P1":1}`; position identical after reload | Pass |
| Cab view (Road, Kettle, Bullet) and orbit view screenshots reviewed | Pass |
| Story flow (new run, cattle card, refresh identical, grade climb, reload) | Pass |
| Page errors / console errors | None |
| Sound quality by ear | NOT TESTED (headless; code paths run without errors) |
| Real phone | NOT TESTED |

## 2026-12-18 (session 2c): redeploy of 2220e48 (train-sim sandbox, cab levers, sounds, key-art loading screen)

Typecheck, lint, 223/223 tests (9 files) and build pass. Deployed the same way (deploy job succeeded 14:55:13Z); served `index.html` matches `dist/index.html`, `/art/key-art-960.webp` serves as image/webp, and the archive is no longer served. Live check in headless Chromium (Pixel 7 emulation and 1280×800), all observed:

| Check | Result |
|---|---|
| Key-art loading screen shows before the app ("Raising steam…") | Pass |
| Service worker active | Pass |
| Title → "Drive: Sandbox railroad" → 3D scene, minimap and 4 cab levers render | Pass |
| Levers by keyboard: Reverser FWD, Throttle N8, Train brake REL, Engine brake REL (readouts match) | Pass |
| Road engine accelerates 1 → 36 mph in 12 s at N8 | Pass |
| Throttle IDLE + train brake EMERG → stops to 0 mph in 15 s | Pass |
| Minimap toggle, camera cycle, Bell toggle (aria-pressed true) | Pass |
| Leaving saves `loco-sandbox-v1` plus `.backup`; reload returns to title | Pass |
| Offline reload, then open the sandbox: 3D scene loads from cache | Pass |
| Console errors, page errors, HTTP 4xx/5xx | None |
| Sounds (horn, bell, engine, brakes) | NOT TESTED by ear (headless) |

## 2026-12-18 (session 4): recorded CC0 sounds, all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass (0 problems) |
| `npm test` | Pass: 10 files, 227 tests (adds `audioSamples.test.ts`: every manifest file ships and is under 80 KB, 600 KB total cap, loop/release points sane, each engine has its own recorded horn, quiet fallback without Web Audio) |
| `npm run build` | Pass; 14 MP3s in `dist/audio`, precached by the service worker |
| Loop seams (offline, decoded MP3 with 0/529/1105/2257-sample decoder offsets) | Every wrap step within the clip's normal 99.9th-percentile sample step: no clicks |
| Headless Chromium via `vite preview`: all 14 files fetched (HTTP 200) and decoded after the first tap | Pass; Chromium decodes them gaplessly (no added lead-in) |
| Headless Chromium in The Yard (instrumented `AudioBufferSourceNode.start`): Road horn loop, engine idle and run loops, flange and brake loops, bell (17 strikes), rail clacks, brake release, soft coupling; Kettle whistle loop + release, chuffs; Bullet horn loop + release | Pass, recorded buffers used; no console or page errors |
| How it sounds by ear | NOT TESTED (no audio output in this environment) |

## 2026-12-18 (session 4b): redeploy of 2bfca0e (recorded sounds) to https://loco.consult-matt.com

Built from 2bfca0e (gates above), zipped `dist/` with `.htaccess`, uploaded and deployed with the static-site-archive deploy (job succeeded 15:19:04Z). The archive is no longer served (`/loco-dist.zip` falls back to the app's HTML).

| Live check (headless Chromium, 420×860) | Result |
|---|---|
| `/audio/horn-road.mp3` | 200, `audio/mpeg`, `Cache-Control: public, max-age=86400` |
| All 14 recordings fetched after the first tap | Pass (all HTTP 200) and decoded |
| The Yard with Road, Kettle and Bullet: recorded horns (loop + release), engine loops, chuffs, bell, clacks, squeal loops, brake release, coupling clank all played from recorded buffers | Pass |
| Console or page errors | None |

## 2026-12-18 (session 5): iPhone audio unlock and Yard tutorial, all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | Pass / Pass (0 problems) |
| `npm test` | Pass: 12 files, 235 tests (adds `audioUnlock.test.ts`: resume on touchend, re-resume after "interrupted", playback session requested, no-op without Web Audio; `tutorial.test.ts`: step order, no rewind, skip-ahead for experienced drivers, finished flag with blocked storage) |
| `npm run build` | Pass |
| Headless Chromium, iPhone 13 emulation, fresh storage: tutorial shows "Pick a direction", then advances through brakes, power (train reached 5 mph), slow down, tips; "Got it" hides it and sets the flag; stays hidden after reload; `?` reopens it (skips to the first unfinished step) | Pass, no console or page errors. Screenshots: project files `loco-screens/tutorial-step1-phone.png`, `tutorial-step3-phone.png` |
| Sound on a real iPhone | NOT TESTED (no device) |

## 2026-12-18 (session 5b): redeploy of 9c2b08f to https://loco.consult-matt.com

Deployed with the static-site-archive deploy (job succeeded 19:00:11Z); live HTML references the new bundle `index-97zVimpa.js`; the archive is no longer served.

| Live check (headless Chromium) | Result |
|---|---|
| iPhone 13 emulation, fresh storage: tutorial runs all 5 steps, hides after "Got it", stays hidden after reload, `?` reopens it | Pass. Screenshot: project files `loco-screens/live-tutorial-phone.png` |
| Recorded horns for Road, Kettle and Bullet, engine loops, chuffs, bell and clacks still play | Pass |
| Console or page errors | None |

## 2026-12-18 (session 6): redeploy of 9a2e366 (five more engines, engine shed) and ambience clips

- Gates on 9a2e366: typecheck pass, lint pass, 13 files / 247 tests pass, build pass. Deployed with the static-site-archive deploy (job succeeded 19:08:48Z); live HTML references the new bundle `index-hpDKNTT2.js`.
- Live, headless Chromium (iPhone 13 emulation): the Yard loads with the engine-shed button, the tutorial runs all 5 steps, no console or page errors.
- Added 4 CC0 ambience clips (crossing bell, wind, birds, steam idle; not wired in yet). Loop seams checked offline at 4 decoder offsets: every wrap step within the clip's normal 99.9th-percentile sample step. The crossing-bell loop spans exactly 7 strikes. Tests still 247/247 (asset size cap raised to 800 KB total).

## 2026-12-18 (session 6b): chunk 2, bigger Yard (not deployed yet), all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | Pass / Pass |
| `npm test` | Pass: 14 files, 256 tests (adds `sandboxWorld.test.ts`: wye turns a train, Coldwater run-around and elevator reachable, job progress only counts standing cars clear of the engine's train, job advance, crossing warns on approach and clears after, v1→v2 save migration, bad `time` rejected; switch count 14, length 5.5–8 km) |
| `npm run build` | Pass |
| Headless Chromium (`vite preview`, 412×900): drive, brake to a stop, reverser refused while moving, big map opens from the small map and throws a switch (saved `{"P1":1}`), position and switches survive a reload | Pass, no console or page errors |
| Headless Chromium: job pill shows "Job 1 Spot 2 tank cars at the Oil dock 0/2"; dusk crossing with flashing lamps; Coldwater in orbit view; night wye lit by the headlight; engine shed opens and swaps engines | Pass by screenshot, no errors |
| Sounds by ear, real phone | NOT TESTED |

## 2026-12-19 (session 7): Big Iron heavy haul (not deployed yet), all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | Pass / Pass |
| `npm test` | Pass: 15 files, 269 tests (adds `heavyHaul.test.ts`: strongest engine, coal train at the mine, load builds up over seconds, 1,760 t up the 2.7% grade faster with sand, AC creep never slips, slack run-out on starting, dynamic brake slows the train with a run-in and negative amps, dynamic ignored with throttle open or on engines without it, adhesion and DB curves, determinism, v2→v3 migration, bad engine state rejected) |
| `npm run build` | Pass |
| Headless Chromium 412×900: Big Iron + 16 coal cars from a stand at N8 up the east grade (5 mph at 9 s, 11 mph later, SLIP CTRL lit, 1,760 t shown), dynamic brake at DB3 (load meter switches to DB), orbit, cab and mine views | Pass by screenshot, no console or page errors |
| Diesel recordings: all 10 `diesel-*.mp3` fetched (HTTP 200) when Big Iron is picked; start clip, all four notch loops, throttle-up and shutdown buffers started | Pass (instrumented `AudioBufferSourceNode.start`) |
| How it sounds, real phone | NOT TESTED |
| Simple controls: `npm test` 16 files / 275 tests (adds `simpleDrive.test.ts`); headless Chromium fresh storage: chooser shows (lever tutorial hidden), Simple → help card → hold GAS 8 s = 23 mph (power 8/8), direction change refused while moving, hold BRAKE stops the train and it stays held, direction then flips to REV, "Use cab levers" shows the levers with REV set, choice persists after leaving and re-entering | Pass, no console or page errors |

## 2026-12-19 (session 8): ambience, weather, tutorial tips; deployed 704081d, all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | Pass / Pass (0 problems) |
| `npm test` | Pass: 17 files, 279 tests (new: lazy sound sets kept out of the up-front download, weather preference, dynamic-brake tip, Simple-controls steps) |
| `npm run build` | Pass; precache 36 entries, no diesel-* or amb-* files in it |
| Loop seams (diesel and amb loops, 4 decoder offsets) | Wrap step below each clip's 99.9th-percentile sample step |
| Deploy | Hostinger job 01a28bae… succeeded 00:23:47Z; live bundle `index-DggTrenq.js` matches the build; `amb-rain`, `diesel-idle`, `wind` served 200 audio/mpeg |
| Live, iPhone 13 emulation | Mode chooser → Simple: gas and brake pedals coached, tips advance, flag set; weather Rain then Storm (rain overlay, pref saved); cab levers → dynamic-brake tip pulses the throttle and the A meter, Got it sets its flag; all 11 amb-* files fetched 200; no diesel files fetched for the Road; no console errors |
| Live audio, storm preset, 15 s | Recorded rain loop, compressor loop and a thunderclap (10 s clip) started; NOT judged by ear |

## 2026-12-19 (session 8): laptop sound glitch fix, all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | Pass / Pass (0 problems) |
| `npm test` | Pass: 18 files, 288 tests (new: `audioSteer.test.ts`) |
| `npm run build` | Pass |
| Headless Chromium 1280x800, Simple mode, hold gas 40 s (0 → 57 mph), instrumented AudioContext | setTargetAtTime calls per second, before → after: 541 → 165 (first 5 s), 614 → 56 (15 s), 667 → 40 (25 s), 687 → 8 (40 s). One-shot voices peak 5 both times. No console or page errors |
| Deploy | Hostinger job 01a28cce… succeeded 05:38:11Z; live `index-CS2qw66V.js` matches the build; same 15 s drive on the live site: 169 → 56 calls/s, no console errors |
| Glitches by ear on a real laptop | NOT TESTED (owner to confirm) |


## 2026-12-19 (session 8): meters counter and title, deployed 9c4c6eb, all observed in this session

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` / `npm test` / `npm run build` | Pass / Pass / 19 files, 292 tests (new `meters.test.ts`) / Pass |
| `meters.php` under `php -S` 8.3 | GET total; first post 2,500 accepted; post within 15 s → 429; m ≤ 0 or junk → 400; foreign Origin → 403; post 5,000 after 18 s → 1,440 added (80 m/s cap) |
| Whole loop, headless Chromium against `php -S` | 30 s drive posted 356 m; title (iPhone 13) showed 0000356, no errors |
| Deploy | Hostinger job 01a28cd8… succeeded 05:48:49Z; live `index-c3FQTnX2.js` matches the build |
| Live endpoint | GET → `{"total":0}` with `Cache-Control: no-store`; POST m = -1 → 400; foreign Origin → 403 (no test meters were added to the live total) |
| Live title, iPhone 13 emulation | "🚂 Play now", odometer 0000000, Saves & settings; story buttons hidden; no errors |
| Host facts | PHP 8.3.38; deploys don't delete files they don't contain; `loco-data/` beside public_html is writable by PHP |

## 2026-12-19 (session 8): share preview, deployed ce2b7e9

| Check | Result |
|---|---|
| GitHub search for the owner's phone-made Open Graph change | Not found on any branch or PR; added fresh |
| Live HTML fetched as `facebookexternalhit/1.1` | og:title, og:description, og:url, og:type, og:image (absolute https, 1200x630, jpeg), twitter:card summary_large_image all present |
| Live `/art/og-image.jpg` | 200 image/jpeg, 1200x630 |
| Facebook's own scrape | NOT TESTED (owner to press Scrape Again in the Sharing Debugger) |

## 2026-12-19 06:04Z: meters counter seeded

| Check | Result |
|---|---|
| Owner asked to seed the total to 1,420 m | Live total was 0; a one-shot self-deleting script added 1,420 under the same lock (`"seeded":1420` recorded in meters.json). GET now `{"total":1420}`; title shows 0001420; script gone |
