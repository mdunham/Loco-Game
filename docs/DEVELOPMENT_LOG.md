# Development log

## 2026-12-18, session 1

- Repo was empty except `.gitattributes`. The design brief and portraits exist only on the owner's PC; transfer failed. Owner said to treat the master prompt as a base idea and design the rest.
- Scaffolded Vite 8 / React 19 / TS 6 / Zustand 5 / three r187 / R3F 9 / vite-plugin-pwa 2 / Vitest 5 / ESLint 10.
- Wrote the deterministic sim (run, grade, drive, profile), the save layer and synthesized horns.
- Created the Hostinger subdomain `loco.consult-matt.com` (docroot `public_html/loco`) and a personal cloud environment allowing the upload host and the site.
- Parallel helpers wrote the procedural render kit, 186 unit tests (found 2 bugs, both fixed) and the economy simulator. Two of the helpers were cut off by the usage limit; their partial work was recovered and finished.
- Balance pass. Built all UI screens. Headless browser flow passed end to end (Yard → run → cattle → refresh → grade → refresh).
- Fixed: canvas not filling flex viewports.
