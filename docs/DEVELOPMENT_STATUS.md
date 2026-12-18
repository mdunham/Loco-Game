# Development status

_Last updated: 2026-12-18, session 1 (branch `claude/project-thread-8tepix`)_

## Done

- Phase 0, foundation: scaffold, scripts, lint/typecheck/test/build, PWA, `.htaccess`, docs.
- Phase 1, first playable: title; The Yard with 3 drivable engines and 3 synthesized press-and-hold horns; new run (story, driver, loco; Midnight locked); Ember Tank depot shop; leg 1 travel; cattle card; random events; Switchback grade crisis (climb mini-game, double, or helper); arrival and delivery pay; all six depots and five legs simulated; scoring; win/lose screens; Midnight unlock; local saves with backup, recovery, and export/import with confirmation.
- Economy: 10,080-run simulator with balance assertions; first tuning pass.

## Not done yet

- Scripted beats for legs 2-5 (each needs a signature event and possibly a crisis).
- Real portraits and key art (files are on the owner's PC; see ASSET_MANIFEST).
- Bundle code-splitting, ambient audio, Phase 4 visual polish.
- Deploy to loco.consult-matt.com (needs a thread on the "Loco-Game" cloud environment).
- Real-device checks, Capacitor Android (Phase 7).

## Exact next task

1. Deploy: from a thread on the Loco-Game environment, follow docs/DEPLOYMENT.md Option A, then run the browser acceptance flow against the live URL and record the result in TEST_RESULTS.md.
2. Phase 3 content: add one scripted beat per leg 2-5 in `src/content/route.ts` with matching events in `src/content/events.ts`, then rerun `ECONOMY_DOC=1 npm run sim:economy` and update tests.

## How to resume

`git fetch origin claude/project-thread-8tepix && git checkout claude/project-thread-8tepix && npm ci && npm test`. Read CLAUDE.md, then this file.
