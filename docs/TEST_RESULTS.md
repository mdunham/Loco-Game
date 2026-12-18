# Test results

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
- Live site at loco.consult-matt.com: not deployed yet (see DEPLOYMENT.md).
