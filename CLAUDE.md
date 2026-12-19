# Loco: notes for Claude

Single-player, phone-first railroad adventure. The Line is the campaign; The Yard is free drive. A static Vite site hosted on Hostinger at loco.consult-matt.com.

## Hard rules

- No backend beyond the meters-driven counter: no Supabase, Firebase, accounts, analytics, ads, cloud saves or credentials. Game data stays in localStorage. The one exception, asked for by the owner (D-34), is `public/api/meters.php`: a shared total of meters driven, stored in `domains/consult-matt.com/loco-data/` outside the web root. It receives a number of meters and nothing else; keep it that way, and keep the game working when it can't be reached.
- Never silently replace corrupt or future-version saves. Bump schema versions with an explicit migration plus a test.
- The simulation (`src/sim`) is pure and deterministic, with randomness only from `run.rng`. React (`src/ui`, `src/state`) and Three (`src/render`) never own game rules.
- Don't overwrite or publish the owner's portraits or key art (`design/portraits/` on their PC). Exception: the owner asked for `design/key-art/` to be the loading screen (served from `public/art/`).
- Only the active locomotive is mounted. Use procedural fallbacks and document them in docs/ASSET_MANIFEST.md.
- Ask before pushing to any branch other than the dev branch, deploying anywhere other than loco.consult-matt.com, or touching DNS or hosting beyond the `loco` subdomain.

## Commands

`npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run sim:economy` (`ECONOMY_DOC=1` rewrites the tables in docs/ECONOMY_BALANCING.md) · `npm run dev`

## Where things are

See docs/ARCHITECTURE.md. Status and the exact next task are in docs/DEVELOPMENT_STATUS.md. Decisions are in docs/DECISIONS.md.

## Session hygiene

At the end of every session, update DEVELOPMENT_STATUS, DEVELOPMENT_LOG, TEST_RESULTS and KNOWN_ISSUES, commit, and push the dev branch. Never claim a result you didn't observe.
