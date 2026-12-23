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

The chapel sample has its own, drawn by `scripts/chapel-art.py`. Those that cover walls and floors must tile.

| File in `public/art/chapel/` | Size | What it must do |
|---|---|---|
| `plaster`, `stone` | 64 × 64 | The walls inside and out. Large and calm: pattern belongs elsewhere |
| `sealed` | 64 × 64 | The false wall: plaster with the ghost of an arch, seen if you look |
| `floor` | 64 × 64 | Two by two painted tiles, close in tone: small bright ones flicker when you move |
| `ceiling` | 64 × 64 | Gold stars on blue |
| `lead` | 64 × 64 | The roof you walk on |
| `drape` | 64 × 40 | A curtain painted round the foot of the walls, with a border on top |
| `column` | 32 × 32 | Wraps round the columns |
| `glass` | 32 × 96 | A tall window. The game cuts it to a pointed arch |
| `rose` | 64 × 64 | The round window over each door |
| `door` | 64 × 64 | Both sides of the chapel's doors |
| `mural` | 128 × 144 | The sleeping king, on the north wall |

The new guard is a model with no picture: `src/render/royal.ts`. So are the arches, ribs, buttresses and spire: `src/render/chapel.ts`.

Pixels with alpha 250 glow in the dark on sprites, such as the guards' eyes. On walls and floors they do not: a glowing floor would look lit when it is not.

Everything else in `public/art/` was copied from `snowu/looting-simulator` at commit `ab71db6f14cdf10bffc6668a82819f97965f1bc9`. Some of it is hand-painted: never overwrite it.
