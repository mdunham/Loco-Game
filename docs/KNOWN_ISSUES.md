# Known issues

- Legs 2-5 have no scripted beats yet (random events only). Only leg 1 has the cattle card and the Switchback crisis.
- Portraits and key art are fallbacks until the owner's files are added to `public/portraits/` (see ASSET_MANIFEST).
- The JS bundle is 1.23 MB raw (343 kB gzip), mostly three.js. Code-splitting the 3D scenes is a Phase 4 task.
- Climb mini-game: the full Climb component re-renders every frame (setState per rAF). Fine on desktop; measure on phones.
- `bestScores` counts failed runs' scores too (possibly intended; revisit with scoring in Phase 3).
- `recordRunEnded` idempotency only covers the last 20 history entries.
- `parseImport` size limit counts characters, not bytes.
- `validateRun` doesn't flag a non-null `pendingEvent`/`crisis` in the wrong phase (harmless; resolvers check the phase).
- Mobile frame rate: NOT TESTED on real hardware.
- Sounds are synthesized, not recorded; quality is subjective and NOT TESTED by ear in this environment (headless only checks the code runs without errors).
- Sandbox: switch stands/levers aren't drawn in 3D yet (switches are thrown from the HUD pill or the minimap).
- Sandbox save isn't included in JSON export/import yet (export covers profile and run).
- Haptics (`navigator.vibrate`) don't exist on iPhone Safari; levers still click audibly.
