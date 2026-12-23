# Art to paint

These are placeholders, drawn by `scripts/placeholder-art.py`. The script never overwrites a file, so paint over them freely.

| File in `public/art/` | Size | What it must do |
|---|---|---|
| `enemies/skeleton_back_0` | 32 × 32 | Seen from behind, at a glance: no face, no red eyes. This is the view you creep up on |
| `enemies/skeleton_back_atk` | 32 × 32 | The same with the sword raised: searching or chasing |
| `enemies/skeleton_side_0` | 32 × 32 | Facing right. The game mirrors it for the left |
| `enemies/skeleton_side_atk` | 32 × 32 | The same with the sword raised |
| `props/crown` | 16 × 16 | The prize, on its pedestal |
| `props/proj_arrow_moss` | 16 × 16 | The moss arrow: the frost arrow with a green head, for now. Points up and to the right |
| `viewmodels/vm_torch` | 48 × 48 | Your torch, held on the right. The flame is drawn over its head by the game |
| `textures/floor_boards` | 32 × 32 | The floor upstairs, and the edges of the balconies. Must tile |
| `props/lantern` | 16 × 16 | Carried by some guards. The glass glows (alpha 250) |
| `props/tree` | 64 × 64 | Stands 5 m tall, seen from every side |
| `props/bush` | 24 × 24 | Four to a tile. You hide in them |
| `props/moon` | 32 × 32 | In the sky over the estate |
| `icons/ic_boots` | 16 × 16 | The soft boots from the secret room |
| `viewmodels/vm_bow` | 48 × 48 | Your bow, upright, bulging right. The game turns it to point at the crosshair and draws the string and arrow |

Shadow and mist uses 19 surfaces in `public/art/style/`, 512 px or so, painted by `scripts/style-art.py`. Those that cover walls and floors must tile: `stone`, `ashlar`, `flags`, `slates`, `plaster`, `grass`, `moss`, `gravel`, `boards`, `timber`, `ceiling`, `drape`, `brush`. Shown once each: `door`, `sealed`, `cracked`, `glass`, `rose`, `mural`.

Guards, trees, brush, barrels, the torch and the bow are models with no picture: `src/render/models.ts`. So are the chapel's arches and spire (`chapel.ts`), the trim on walls (`dress.ts`) and the towers and chimneys (`landmarks.ts`).

Pixels with alpha 250 glow in the dark on sprites, such as the guards' eyes. On walls and floors they do not: a glowing floor would look lit when it is not.

Everything else in `public/art/` was copied from `snowu/looting-simulator` at commit `ab71db6f14cdf10bffc6668a82819f97965f1bc9`. Some of it is hand-painted: never overwrite it.
