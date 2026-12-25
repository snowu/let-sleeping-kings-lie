# Art to paint

The whole look is a placeholder for the artist to refine. `scripts/ps2-art.py` never overwrites a file, so paint over its pictures freely.

There are 23 small pictures in `public/art/ps2/`. Those that cover walls and floors must tile: `stone`, `ashlar`, `flags`, `slates`, `plaster`, `grass`, `moss`, `water`, `gravel`, `boards`, `timber`, `ceiling`, `drape`, `brush`, `hedge`. Shown once each: `door`, `sealed`, `cracked`, `glass`, `rose`, `mural`. `cards` holds the cut-out leaves and grass, and `kinds` the grain of cloth, metal, wood, stone, leather and mail. First to repaint: `drape`, the painted curtain on the chapel's lower walls, which is left from an older look.

The chapel's `mural`, `glass` and `rose` come from `scripts/chapel-art.py`. The wall painting shows the king asleep on his tomb under three guards; `scripts/paintings/paint.cpp` builds the scene and the script ages it. `glass` holds two windows side by side, the king on the left and a guard on the right, and the windows take turns.

Guards are models with no picture: `src/render/warden.ts`. So are trees, brush, barrels and the thrown knife: `src/render/models.ts`. So are the kings' dead and the First King: `src/render/shroud.ts`. So are your hands, the bow, the arrows and your torch: `src/render/arms.ts`. So are the chapel's arches and spire (`chapel.ts`), the trim on walls (`dress.ts`) and the towers, the chimneys, the steeple and the great bell (`landmarks.ts`). The stairs and the scaffolding are in `dress.ts`.

Four paintings in the king's gallery are `public/art/paintings/vault-01.webp`, `estate.webp`, `tower.webp` and `crypt.webp`, 900 by 1200 px. `scripts/paintings/paint.cpp` painted them; it only writes where you tell it to. They should stay serious and sharp: true perspective, one hard light, deep colour. Their frames, the cloths, the king and his bed are models: `src/render/gallery.ts`. The crowns are in `src/render/crowns.ts`.

`noon.webp` hangs with them. It is a picture of the dream level itself, worked over by `scripts/dream-painting.cjs` and `.py`, so it is the weakest of the five and the first to repaint. The orchard, the dreamers and the crown of blossom are models: `src/render/orchard.ts` and `crowns.ts`.

The app icon is `scripts/icon.svg`, drawn at three sizes in `public/icons/`.
