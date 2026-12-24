# Art to paint

The whole look is a placeholder for the artist to refine. `scripts/style-art.py` never overwrites a file, so paint over its pictures freely.

Shadow and mist uses 19 surfaces in `public/art/style/`, 512 px or so, painted by `scripts/style-art.py`. Those that cover walls and floors must tile: `stone`, `ashlar`, `flags`, `slates`, `plaster`, `grass`, `moss`, `gravel`, `boards`, `timber`, `ceiling`, `drape`, `brush`. Shown once each: `door`, `sealed`, `cracked`, `glass`, `rose`, `mural`.

Guards are models with no picture: `src/render/warden.ts`. So are trees, brush, barrels and the thrown knife: `src/render/models.ts`. So are your hands, the bow, the arrows and your torch: `src/render/arms.ts`. So are the chapel's arches and spire (`chapel.ts`), the trim on walls (`dress.ts`) and the towers, the chimneys, the steeple and the great bell (`landmarks.ts`). The stairs and the scaffolding are in `dress.ts`.

The three paintings in the king's gallery are `public/art/paintings/vault-01.webp`, `estate.webp` and `tower.webp`, 900 by 1200 px. `scripts/paintings/paint.cpp` painted them; it only writes where you tell it to. They should stay serious and sharp: true perspective, one hard light, deep colour. Their frames, the cloths, the king and his bed are models: `src/render/gallery.ts`. The three crowns are in `src/render/crowns.ts`.

`noon.webp` hangs with them. It is a picture of the dream level itself, worked over by `scripts/dream-painting.cjs` and `.py`, so it is the weakest of the four and the first to repaint. The orchard, the dreamers and the crown of blossom are models: `src/render/orchard.ts` and `crowns.ts`.

The PS2 look on trial has its own 22 small pictures in `public/art/ps2`, painted by `scripts/ps2-art.py`. `mural`, `drape`, `glass` and `rose` are the old ones made small, so they still look too much like a children's book.

The app icon is `scripts/icon.svg`, drawn at three sizes in `public/icons/`.
