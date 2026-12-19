# Asset manifest

| Asset | Source | Status | Fallback |
|---|---|---|---|
| Engine models: Kettle, Road, Bullet (`trainRig.ts`); Mogul, Switcher, Streamliner, Freight Hauler, Electric, Big Iron (`engineModels.ts`; Big Iron has spinning radiator and dynamic-brake fans, load-driven exhaust, bright headlights and ditch lights) | Procedural, original | In use | n/a (no Kenney archive supplied) |
| Kenney train/nature kits | Not supplied | Missing | Procedural geometry |
| Yard and Line scenery (track, ties, trees, rocks, buildings, mesas, trestle, river) | Procedural (`src/render/*World.ts`, `geom.ts`) | In use | n/a |
| Recorded train sounds (18 clips, `public/audio/*.mp3`, 605 KB) | CC0 recordings from freesound.org, credits below; cut and encoded by `tools/audio/build_samples.py` | In use | The synthesized versions below, per clip, until it has decoded or if it fails to load |
| Horns (3) | Synthesized, Web Audio (`src/audio/horns.ts`) | Fallback | Silent if Web Audio is unavailable |
| Train sounds (engine, chuffs, wheels, brakes, squeal, clanks, bell, lever clicks) | Synthesized, Web Audio (`src/audio/trainAudio.ts`) | Fallback, and still used for the turbo, exhaust roar, traction motors, inverter, rolling rumble, air pump and lever clicks | Silent if Web Audio is unavailable |
| Freight cars (boxcar, hopper, tank, flat, caboose, loaded coal hopper) | Procedural (`src/render/sandboxWorld.ts`) | In use | n/a |
| Sandbox scenery: Black Ridge mine (flood loader, conveyor, silos, headframe, coal piles), Coldwater town and team track, grain elevator, oil dock, lookout shelter, crossing roads, crossbucks and lamps | Procedural (`src/render/sandboxWorld.ts`, `SandboxScene.tsx`) | In use | n/a |
| Engine shed drawings | Original SVG (`src/ui/EngineShed.tsx`) | In use | n/a |
| Ambience: crickets, bird chirps, wind, crossing bell | Synthesized (`src/audio/ambience.ts`) | Fallback for wind, birds and bell until the recordings decode; crickets are always synthesized | Silent |
| Key art: engineers and baby at sunset (loading screen) | Owner-supplied 2026-12-18; original `design/key-art/loco-key-art-original.jpg`, WebP copies `public/art/key-art-{960,1600}.webp`, blur `key-art-blur.jpg` | In use, at the owner's request | Brown background |
| Portraits: patrick-engineer, matthew-mechanic, emmy-lookout, party-platform | Owner-supplied; on the owner's PC only (`design/portraits/`) | Not in repo | Initial-letter badges (`src/ui/Portrait.tsx`) |
| Prairie key art (from the original brief) | Owner-supplied; owner's PC only | Not in repo | CSS gradient on the title screen |
| App icon (svg, 192, 512) | Original, drawn for this project (`public/icon.svg`) | In use | n/a |

## Recorded sounds (all CC0 1.0, public domain dedication)

Downloaded 2026-12-18 as freesound's high-quality MP3 previews, then trimmed, filtered, loop-crossfaded, normalised and re-encoded as mono MP3 (64 kbps, 80 kbps for horns and bell). CC0 needs no attribution; the credits are kept here anyway. Licence checked on each sound's page (link to creativecommons.org/publicdomain/zero/1.0/).

| File | Used for | Source (freesound id, author, title) | Cut |
|---|---|---|---|
| `engine-idle.mp3` | Road prime mover, idle to notch 3 (pitched with rpm) | [545406](https://freesound.org/people/herkamur/sounds/545406/), herkamur, "CP 3126-CP 4429" (Canadian Pacific GP38-2s idling, bell, accelerating) | 4.6–9.7 s, loop |
| `engine-run.mp3` | Road prime mover, notch 3–8 | same recording | 11.2–17.4 s, loop |
| `bell.mp3` | Locomotive bell, one strike, retriggered every 0.64 s | same recording | 3.265–4.6 s, high-passed 480 Hz |
| `chuff.mp3` | Kettle exhaust beat | [623817](https://freesound.org/people/birdOfTheNorth/sounds/623817/), birdOfTheNorth, "single steam train chuff" (cut from keithpeter's CC0 recording [125211](https://freesound.org/people/keithpeter/sounds/125211/)) | whole |
| `horn-kettle.mp3` | Kettle steam whistle | [71778](https://freesound.org/people/Bidone/sounds/71778/), Bidone, "Steam Whistle.mp3" | 0.25–2.35 s + release 2.35–3.19 s |
| `horn-road.mp3` | Road air horn (Nathan K5LA) | [455015](https://freesound.org/people/Jack_Carsons_RV/sounds/455015/), Jack_Carsons_RV, "K5LA.ogg" | 6.72–10.85 s, loop |
| `horn-bullet.mp3` | Bullet horn | [647668](https://freesound.org/people/JotrainG/sounds/647668/), JotrainG, "Train Horn passenger - long blast (InterCity Express)" | 0.10–1.95 s + release 1.95–2.47 s |
| `flange.mp3` | Flange squeal on curves | [700035](https://freesound.org/people/JotrainG/sounds/700035/), JotrainG, "Train Wheels Ringing Around Bend" | 2.0–7.6 s, high-passed 900 Hz, loop |
| `brake-squeal.mp3` | Brake shoe squeal stopping | [449912](https://freesound.org/people/jonsept/sounds/449912/), jonsept, "Braking Train.WAV" | 28.6–34.2 s, high-passed 1.5 kHz, loop |
| `air-release.mp3` | Train brake release "pssh" | [388568](https://freesound.org/people/totalcult/sounds/388568/), totalcult, "Train Air Brake 01.wav" | whole |
| `clack-1.mp3`, `clack-2.mp3` | Rail-joint clacks, per axle | [455775](https://freesound.org/people/kyles/sounds/455775/), kyles, "freight train pass fast short heavy rail track clacks.flac" | 9.80 s and 11.58 s, 0.36 s each |
| `couple-hard.mp3` | Hard coupling, buffer stop | [723528](https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/723528/), serøutōnin--deprivəd, "A freight train violently shunting cars" | 0.22–3.0 s |
| `couple-soft.mp3` | Gentle coupling, slack run-in | [675302](https://freesound.org/people/craigsmith/sounds/675302/), craigsmith, "S33-10 Freight train car bumps & couples; steam & bell noise.wav" | 3.7–5.6 s |
| `crossing-bell.mp3` | Grade-crossing signal bell, loop of 7 strikes | [457125](https://freesound.org/people/mycompasstv/sounds/457125/), mycompasstv, "Railway Crossing Warning Bell / Signal" (Toronto, CP) | 1.963–5.2 s, high-passed 500 Hz, loop 2.363–5.037 s |
| `wind.mp3` | Prairie wind ambience | [675711](https://freesound.org/people/craigsmith/sounds/675711/), craigsmith, "S21-18 Jim Cook's wind; bluster; prairie wind.wav" | 30.0–42.6 s, loop, 48 kbps |
| `birds.mp3` | Birdsong ambience | [456122](https://freesound.org/people/BurghRecords/sounds/456122/), BurghRecords, "Birds Outdoors" | 2.0–14.6 s, high-passed 250 Hz, loop, 48 kbps |
| `steam-idle.mp3` | Steam engine standing: hiss and simmer | [686062](https://freesound.org/people/relwin/sounds/686062/), relwin, "d_s480_idle.wav" (steam locomotive 480 idling) | 4.0–15.6 s, loop, 48 kbps |

### Diesel set (Big Iron's engine sound; loaded on demand)

In use since 2026-12-18 by Big Iron (`trainAudio.ts`): the four notch loops crossfade along engine rpm, throttle-up/down and settle-idle play on big throttle moves, start plays when the engine is picked and shutdown when it leaves (both at 0.87 rate). `diesel-pass` is not used yet. The dynamic-brake blower stays synthesized.

Marked `lazy` in `src/audio/sampleManifest.ts`: `preloadSamples()` skips them and the service worker doesn't precache them (`vite.config.ts` `globIgnores`), so they cost nothing until an engine calls `loadSamples(samplesWithPrefix('diesel-'))`. Once fetched they are cached for offline play (`loco-diesel-audio`). All 10 files: 576 KB on disk, mono 56 kbps (shutdown 48 kbps), high-passed 25 Hz.

The notch clips all come from one take, so they share the same engine, microphone and room. They keep the recording's own relative loudness (a fixed +6.8 dB, not per-clip normalisation), so a mixer can crossfade between them without level jumps. Firing frequency measured from the spectrum; for an EMD 645 at 2 strokes and 16 cylinders that roughly maps to the notches below.

| File | Used for | Source | Cut |
|---|---|---|---|
| `diesel-idle.mp3` | Idle (firing ~47 Hz) | [233344](https://freesound.org/people/Ornery/sounds/233344/), Ornery, "TrainIdle2.WAV" ("Diesel Locomotive cranking it up in the Oakland Rail Yards") | 56.0–66.4 s, loop |
| `diesel-notch-low.mp3` | Notch 1–3 (~73 Hz) | same | 34.6–46.0 s, loop |
| `diesel-notch-mid.mp3` | Notch 4–6 (~87 Hz) | same | 29.2–32.6 s, loop |
| `diesel-notch-high.mp3` | Notch 7–8 (~120 Hz, turbo whine audible) | same | 7.9–12.3 s, loop |
| `diesel-throttle-up.mp3` | Load-up from idle to full, turbo spooling | same | 0.0–8.0 s |
| `diesel-throttle-down.mp3` | Unload from full, turbo whine falling (~3.4 to 2.8 kHz) | same | 24.4–34.6 s |
| `diesel-settle-idle.mp3` | Last step down into idle | same | 51.0–56.6 s |
| `diesel-start.mp3` | Engine start (crank, catch, run up) | [169940](https://freesound.org/people/JeffWojo/sounds/169940/), JeffWojo, "Generator StartUp, Run, Shutdown.wav" (400 kW Generac diesel generator) | 0.0–7.0 s |
| `diesel-shutdown.mp3` | Shutdown and run-down | same | 56.5–68.0 s, 48 kbps |
| `diesel-pass.mp3` | Heavy lead units roaring past (camera or lineside) | [399932](https://freesound.org/people/hvance513/sounds/399932/), hvance513, "BNSF_coal_train_2017-07-22.WAV" | 12.0–22.0 s |

Stand-ins, stated plainly: freesound has no CC0 recording of a locomotive starting or shutting down, so start and shutdown use a large diesel generator. It is a smaller engine than a 3,000 hp prime mover, so the build can pitch it down a little (0.85–0.9 playbackRate) to fit. Not found under CC0: a clean dynamic-brake whine (keep the synthesized blower) and a notch-by-notch stationary test of a single loco.

Rejected: freesound uploads described as synthesized (beepbox) or ripped from YouTube compilations, even where marked CC0. Wikimedia Commons search was rate-limiting during this session and wasn't needed.

Licensing: all shipped assets are original procedural code, owner-supplied, or CC0 recordings listed above. The owner's portraits and key art must stay within this project and not be published elsewhere.
