# Spec audit and critique

Source: the master prompt (2026-12-18). `design/LOCO_DESIGN_BRIEF.md` exists on the owner's PC, but it couldn't be transferred
into the build environment because file staging from that computer was refused. The owner then said the prompt
is "just the base design idea": critique it and build it out, with Claude controlling all design aspects. Everything
below that the prompt doesn't state is a design decision recorded in `DECISIONS.md`. If the brief later
lands in the repo, diff it against `DECISIONS.md` and reconcile.

## What the prompt fixes (treated as binding)

- Static Vite + React + TS + Zustand + Three/R3F/Drei site, installable PWA, hosted on Hostinger at `loco.consult-matt.com`.
- No backend, accounts, analytics, ads, cloud saves or credentials. All data stays on the device.
- Saves: `loco-run-v1` and `loco-profile-v1`, versioned, migrated, validated, with a last-known-good backup and JSON export/import.
- The Line (campaign) and The Yard (free drive). Six depots and five legs. Stories: Frontier, Silver, Homestead, plus Midnight, which is locked until a successful run.
- Drivers Patrick and Matthew. Kettle, Road and Bullet, each with a distinct synthesized horn that sustains while held.
- First depot Ember Tank, a cattle card on the first leg, and the Switchback grade crisis.
- Deterministic seeded sim that is persisted so refreshes can't reroll, plus 10,000+ economy simulations.

## Contradictions and gaps found

| # | Issue | Resolution |
|---|---|---|
| 1 | "Six depots" but only Ember Tank and Switchback are named | Named the other four (D-03) |
| 2 | "Fourteen target locomotives" but only three named, and the Kenney archive is absent | Ship 3; list the other 11 as planned and hide them from the UI until playable (D-05) |
| 3 | Prompt requires portraits, but they can't be copied in | Initial-letter badge fallback, one flag to switch to the real files (D-07) |
| 4 | "Oregon Trail-inspired" economy has no numbers | Full resource model designed and tuned by simulation (D-04, ECONOMY_BALANCING.md) |
| 5 | Is the grade crisis a card or a mini-game? | Both: three options, one of which is a short skill climb (D-06) |
| 6 | Driver selection: are the drivers just cosmetic? | Each has a perk; simulated within 6% completion of each other |
| 7 | Midnight "locked until a successful run": whose success? | Any story's success, recorded idempotently by runId |
| 8 | Capacitor in the stack vs "later milestone" | Not installed yet (Phase 7) |
| 9 | Hostinger deploy rules say "user uploads", but the owner later asked Claude to deploy | Claude deploys via the Hostinger connector once the cloud environment allows the upload host (DEPLOYMENT.md) |
| 10 | Prompt asks for an `.htaccess` fallback, but the subdomain's docroot sits inside the main site's `public_html` | Our `.htaccess` sets its own `RewriteEngine On`, so the parent's rules don't apply. Verify after the first deploy |

## Critique of the base design

- **Strong:** the save requirements are excellent and specific. The determinism requirement prevents a whole class of exploits.
- **Risk, scope:** 14 locomotives, 5 legs of hand-built scenery and Android packaging are a lot for v1. The phased roadmap is right; I kept v1 to 3 engines and procedural scenery.
- **Risk, Oregon Trail pacing:** auto-ticking travel with random cards gets repetitive. Mitigations: pace choice, terrain changes per leg, scripted beats per leg (only leg 1 has them so far), and a skill crisis. Each later leg needs its own scripted beat (Phase 3).
- **Risk, mobile WebGL:** solved by procedural, vertex-coloured, merged geometry (about 4 draw calls for scenery), one shadow map and DPR capped at 2. Not yet measured on a real phone.
- **Gap:** there's no "lose state" UX beyond failure. Failure causes are explicit (stranded, breakdown, mutiny, deadline), and each is surfaced with its reason.
- **Gap:** no audio besides horns. Ambient chuff and wind are worth adding in Phase 4.
- **Gap:** no accessibility requirements. Added keyboard controls, focus rings, a reduced-motion setting and 48px touch targets.
