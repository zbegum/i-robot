# I, ROBOT

Typographic artwork by Zeynep Begüm Kara. Designed 2025, animated 2026.

Live: https://zbegum.github.io/i-robot/

Or open `index.html` in a browser. The title appears out of small random letters, then its slashed O blinks (`BLINKING_EYE` picks which one). The eyes follow the cursor. Click or press space to blink. Icons at the top right: follow the cursor on/off, replay, and share.

- `svg/` the title as clean vectors, one named shape per letter
- `data.js` outlines used by the animation
- `animate.js` the animation; timings are in `INTRO`, `ACT`, `BLINK` and `FOLLOW`, title size in `SIZE`, at the top
- `export/` videos. Re-export: `node tools/export.mjs 60` (needs Chrome and ffmpeg)

## Licence

© 2025–2026 Zeynep Begüm Kara. All rights reserved. See [LICENSE](LICENSE).

This is a personal design project, not an official cover or publication of *I, Robot*.
