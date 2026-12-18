# Architecture

```
src/
  content/   Typed, data-only definitions: locomotives, drivers, stories, route (depots, legs, prices), pace, events
  sim/       Pure, deterministic simulation. No React, DOM or Three.
    rng.ts       mulberry32 with serializable state
    run.ts       The Line: newRun, depart, travelTick, resolveEvent, resolveCrisis, buy/repair/rest, scoring, failure predicates
    grade.ts     Switchback grade mini-game physics (+ autoDrive bot)
    drive.ts     Legacy single-track drive physics (still used by tests and the grade climb helpers)
    sandbox/network.ts  Track graph: Bézier edges, arc-length lookup, walk() through switches, switchAhead()
    sandbox/physics.ts  Sandbox trains: notches, brakes, adhesion, coupling/uncoupling, switch locking, stepSandbox()
    profile.ts   Permanent profile: unlocks, records, settings (idempotent run recording)
  save/      localStorage slots: validate.ts, storage.ts (load/migrate/write/backup), schemas.ts (keys, versions, validators), transfer.ts (export/import)
  state/     store.ts: the Zustand bridge. Every sim mutation goes through act(), which persists synchronously
  audio/     context.ts (shared graph: master, limiter, outdoor echo, unlock-on-gesture), horns.ts (3 horns + crossing pattern),
             trainAudio.ts (TrainSound: engine, chuffs, wheels, brakes, squeal, clanks, bell; uiDetent for levers)
  render/    Procedural R3F scenes (YardScene, LineScene, GradeScene, TrainModel). Visualize props/refs only; no game rules
  ui/        React screens: Title, Sandbox (+ Minimap), NewRun, Line (depot/travel/event/end), Crisis, Saves, HornButton, Lever, LoadingScreen
  content/sandboxLayout.ts + sandboxSetup.ts: the sandbox railroad (nodes, edges, switch names, starting cuts of cars); rollingStock.ts: vehicle lengths, masses, loco drive data
tests/       Vitest unit tests + economy simulator (strategy.ts, economy.sim.test.ts)
public/      icons, .htaccess (copied to dist/)
```

## Data flow

UI event → `useGame().act(fn)` → `fn(run)` returns a new `RunState` (pure) → store `set` + `writeSlot(localStorage)` → React re-renders → render components read props.

The sandbox (`src/ui/Sandbox.tsx`) runs a rAF loop that steps `stepSandbox` into a ref, feeds `TrainSound.update` every frame, refreshes a HUD snapshot at 10 Hz and saves `loco-sandbox-v1` every 3 s and on hide. The scene (`render/SandboxScene.tsx`) reads the ref each frame and poses pooled car meshes.

The loading screen lives in `index.html` (inline CSS, so it paints before the JS) and is reused by `ui/LoadingScreen.tsx` for lazy 3D chunks.

The grade climb runs a real-time loop in the UI component (requestAnimationFrame), stepping pure functions (`stepDrive`, `stepGrade`) and writing refs that the scene reads each frame. Only the climb's final result enters the run state.

## Determinism

`RunState.rng` holds the generator state, so all randomness (random events, outcome rolls) consumes it. The same seed plus the same player actions give the same state; there are tests for this, including a JSON round-trip after every step. Grade wet patches derive from the run seed.

## Local saves

- Keys: `loco-run-v1`, `loco-profile-v1`. Backups: `<key>.backup` = `{savedAt, schemaVersion, data}`, written before every write. Quarantine: `<key>.unreadable`.
- Load: parse, check the version (future means blocked), run `migrations[v]` up to the current version, then validate. Problems surface in UI banners; nothing is overwritten until the player chooses.
- Export: `{format:'loco-save', exportVersion, exportedAt, profileSchemaVersion, runSchemaVersion, profile, run}`. Import validates and migrates, shows a summary, asks for confirmation, then backs up and writes.
- To bump a schema: increment `RUN_SCHEMA_VERSION`/`PROFILE_SCHEMA_VERSION`, add `migrations[old]`, update the validator, and add a test.

## Rendering budget

Scenery is merged into a few vertex-coloured meshes. There's one directional light with a 1024² shadow map that follows the train, DPR [1, 2], and no post-processing. The bundle is about 1.23 MB raw / 343 kB gzip (mostly three.js).
