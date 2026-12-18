# Decisions

| ID | Date | Decision | Why |
|---|---|---|---|
| D-01 | 2026-12-18 | Build from the master prompt; the owner told Claude to design everything else | The brief couldn't be transferred; owner: "brand new project so control all aspects" |
| D-02 | 2026-12-18 | No schema library (zod etc.); hand-written validators in `src/save/validate.ts` | Small dependency list; validators are ~100 lines and fully tested |
| D-03 | 2026-12-18 | Depots: Ember Tank → Switchback → Silver Bend → Coldwater Junction → Dust Hollow → Golden Terminus. Legs: The Open Prairie (170 mi), High Trestles (190), Silver River Run (200), The Long Flats (210), The Badlands (230) | Six depots, five legs as required. Switchback sits at the top of leg 1, so the grade crisis is the leg 1 climax |
| D-04 | 2026-12-18 | Resources: cash, fuel, water (steam only), food, spare parts, sand, engine condition, crew morale. Pace: easy/steady/hard. Failure: stranded, breakdown, mutiny, deadline (Midnight), abandoned | Classic trail loop with a train flavour; every resource has a failure or a use |
| D-05 | 2026-12-18 | Only Kettle, Road and Bullet are implemented. The other 11 roster names live in `PLANNED_ROSTER` and are hidden from the UI | "Don't fake unimplemented screens"; no Kenney archive available |
| D-06 | 2026-12-18 | Switchback crisis offers three options: climb it yourself (a deterministic skill mini-game with wet patches, wheelslip hysteresis and sand), double the hill, or hire a helper. A stall keeps the crisis open | Gives a real driving moment in the campaign, and an out for players who don't want it |
| D-07 | 2026-12-18 | Portrait fallback: initial-letter badge; `USE_PORTRAIT_FILES` in `src/ui/Portrait.tsx` switches to `public/portraits/*.jpg` | User assets aren't in the repo; they must not be published elsewhere |
| D-08 | 2026-12-18 | All 3D is procedural, merged vertex-coloured geometry (`src/render/`). Only the active locomotive is mounted | No asset archive; keeps draw calls tiny on phones |
| D-09 | 2026-12-18 | Determinism: `mulberry32` with the state in the save. Event outcomes are drawn at resolve time from the saved state, so a refresh before choosing gives the same result. `resolveEvent` rejects stale instance ids, and `recordRunEnded` is idempotent by runId | Required "refresh cannot reroll or duplicate rewards" |
| D-10 | 2026-12-18 | Climb mini-game runs locally and only its final result is committed. Refreshing mid-climb restarts the climb with no reward or penalty | Saving 60 Hz state is pointless; the outcome is still applied exactly once |
| D-11 | 2026-12-18 | Corrupt, invalid or future saves block writes to that slot until the player picks download raw, restore backup, or discard (with confirm). Discard keeps the bytes under `<key>.unreadable` | "Never silently replace corrupt or future-version data" |
| D-12 | 2026-12-18 | PWA `registerType: 'prompt'` with a `navigateFallback` to index.html; no runtime caching of third-party origins (there are none) | Offline play after the first visit |
| D-13 | 2026-12-18 | Drei stays in package.json (named in the stack) but is currently unused, so tree-shaking keeps it out of the bundle | Will likely be used for text or labels in Phase 4 |
| D-14 | 2026-12-18 | Deploy target folder `public_html/loco` (subdomain created via the Hostinger API) | Keeps the main site's document root untouched |
