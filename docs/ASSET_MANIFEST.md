# Asset manifest

| Asset | Source | Status | Fallback |
|---|---|---|---|
| Kettle, Road, Bullet models | Procedural (`src/render/trainRig.ts`) | In use | n/a (no Kenney archive supplied) |
| Kenney train/nature kits | Not supplied | Missing | Procedural geometry |
| Yard and Line scenery (track, ties, trees, rocks, buildings, mesas, trestle, river) | Procedural (`src/render/*World.ts`, `geom.ts`) | In use | n/a |
| Horns (3) | Synthesized, Web Audio (`src/audio/horns.ts`) | In use | Silent if Web Audio is unavailable |
| Portraits: patrick-engineer, matthew-mechanic, emmy-lookout, party-platform | Owner-supplied; on the owner's PC only (`design/portraits/`) | Not in repo | Initial-letter badges (`src/ui/Portrait.tsx`) |
| Prairie key art | Owner-supplied; owner's PC only | Not in repo | CSS gradient on the title screen |
| App icon (svg, 192, 512) | Original, drawn for this project (`public/icon.svg`) | In use | n/a |

Licensing: all shipped assets are original procedural code or owner-supplied. The owner's portraits and key art must stay within this project and not be published elsewhere.
