# Let Sleeping Kings Lie: the plan

## Decided by the owner

- The name is **Let Sleeping Kings Lie**. A web search in December 2026 found no game with it; trademarks and domains were not checked.
- The bell (below) goes in the full game.
- A separate game, not a Looting Simulator mode. It gets its own repository.
- It is a sneaking game in the spirit of Thief, Dishonored and the stealth parts of Deus Ex.
- The owner also loves Shadow Tactics: Blades of the Shogun.
- It reuses Looting Simulator's assets to move fast, with much smoother mechanics.
- **Handmade heists first.** Random fortresses can wait.
- The first build is a prototype of one vault.

Everything else here is a proposal. Change it when playing says so.

## The game

The Ashen King is asleep. You are a burglar in his fortress. Pick a job, case the place, take the prize, get out. Killing is possible, but messy.

**What it must feel like**

1. **Light and sound are the whole game.** You can always tell how visible and how loud you are, and why.
2. **Movement is smooth and quick.** Being spotted starts a scramble, not a reload.
3. **Every vault has at least three ways in.** None of them is the "right" one.
4. **Guards are fair.** They tell you what they know, by voice and by posture, before they act on it.

**What to take from Shadow Tactics**

- **Guards cover each other.** Each one stands in another's view, so the puzzle is who to deal with first, and when.
- **You can read what a guard sees.** It draws vision cones from above. In first person, posture, back views and the light gem must do that job.
- **Tight maps you replay.** Knowing the map is the skill, and a cleaner run is the reward. Restarting must be instant.

In the prototype, guard B's route ends inside the hall at (9, 5), so guard A is sometimes watched and sometimes alone. Tune the timing so that both happen.

**Ideas for the full game** (not in the prototype)

- **Your torch:** lit, you see everything and so do they. Out, you are nearly invisible and nearly blind.
- **Senses by monster:** rats smell, bats hear, skeletons only see, wisps are moving lights.
- **Guards notice changes:** a snuffed torch, an open door, a missing crown. They relight, search and call for help.
- **Loot has weight and noise:** a full sack clinks, so greed makes the way out harder.
- **Bodies stay:** a takedown is silent, but the body must be hidden.
- **The King stirs:** each alarm wakes him a little. Fully awake, he hunts you himself.
- **The bell** (decided): a bell hangs by the way out, and a full sack may brush it. If it rings, the King murmurs "Is it day?" and you get one chance to answer. The right answer is "No, sleep on." It comes from the [Welsh legend of Craig-y-Ddinas](https://d.lib.rochester.edu/camelot/text/morganwg-popular-tale-in-glamorgan.html), where a man overloaded with gold bumps the bell in the cave of Arthur's sleeping warriors.
- **The Hand of Glory:** in folklore, a burglar's candle made from a hanged man's hand, and in some versions only its holder sees the light. Here, a light guards can't see, which burns down.
- **Not a Hitman copy** (decided): no disguises, and no guards with daily routines. Large maps with many ways through, yes. The core is light, sound and nerve.
- **Two ways to play** (decided):
  - **The heists:** a few handcrafted levels, magnificent, each with many ways through, played in order. They are the same every time, guards and all, so you can learn one and perfect it. This is the heart of the game, and this vault is the first.
  - **The daily challenge:** one randomly generated vault a day. It comes after the heists. Proposed: the date is the seed, so everyone gets the same one, and nothing is offered until a search proves each way in can be done unseen.
- **Movement tools:** slide, mantle and one short blink.

## The prototype

One question: **is creeping past a guard in the dark tense?** If not, more content won't fix it.

### In

- Smooth first-person movement: walk, run, crouch, lean left and right.
- Your own torch, on or off, and wall torches you can snuff.
- Light that both the player and the guards obey.
- Footstep noise that depends on speed and floor.
- Two skeleton guards who patrol, get suspicious, search, chase and give up.
- A takedown from behind. The body stays, and guards who see it raise the alarm.
- A bow with water, moss, noise and fire arrows (decided after the first play; it replaced the pebbles).
- One vault with three ways in, one crown, and the exit where you started.
- A result screen: time, times seen, takedowns. One key restarts at once.

### Out

Saves, menus, the bell, the Hand of Glory, inventory, shops, other monsters, body carrying, slide, mantle, blink, the King, touch controls, procedural levels, and combat. A guard who reaches you catches you, and the heist restarts.

### The vault

The map is [vault-01.txt](vault-01.txt): 24 × 13 tiles of 2 metres, with x to the right and y down from the top left corner (0, 0).

| Mark | Meaning |
|---|---|
| `#` | Wall |
| `.` | Floor |
| `P` | Pillar: blocks sight, light and movement |
| `+` | Wooden door, closed but not locked. Opening it makes noise |
| `S` | Start and exit |
| `C` | The crown |
| `D` | Locked vault door |
| `K` | The key, on a hook in the guardroom |
| `c` | Cracked wall: three loud blows open it |
| `v` | Crawl tunnel: crouch only, no torch |

The three ways in, each checked to work without the other two:

| Way | Steps from start | What it costs |
|---|---|---|
| Cracked wall | 21 | Loud, in the hall, with a guard near |
| Locked door | 29, after fetching the key (25 to the key) | You must enter the guardroom |
| Crawl tunnel | 41 | Slow and pitch dark. It opens off the corridor at (15, 9), on guard B's route |

**Wall torches**, each on the wall tile named and lighting the side given:

| Tile | Lights | Where |
|---|---|---|
| (8, 0) | South | Hall, west |
| (13, 0) | South | Hall, east |
| (12, 6) | South | Corridor below the hall |
| (18, 9) | North | Guardroom |
| (17, 0) | South | Vault |

**Patrols.** Guards open the doors on their route.

- **Guard A** loops round the hall: (7, 1) → (14, 1) → (14, 5) → (7, 5).
- **Guard B** goes back and forth between guardroom and hall: (18, 5) → (18, 7) → (9, 7) → (9, 5).

Both pause for two seconds at each point and look around. The hall pillars are the cover. The room in the south-west is a storeroom to hide in, and the nook at (11–13, 9–11) is reached only by the tunnel: a good place for a small extra prize. Use moss on part of the hall floor as the quiet path.

### Starting numbers

Where the prototype began. Much has been retuned since: `src/sim/config.ts` holds the numbers in use.

| Thing | Value |
|---|---|
| Crouch, walk, run speed | 1.4, 2.8, 4.6 m/s |
| Time to full speed | 0.12 s |
| Player radius; eye height standing, crouched | 0.3 m; 1.6 m, 0.9 m |
| Lean | 0.45 m, never through a wall |
| Noise radius on stone: crouch, walk, run | 1, 5, 11 m |
| On moss | Halved |
| Noise radius: door, noise arrow, fire arrow, crack blow | 5, 9, 10, 20 m |
| Noise radius carrying the crown: walk, run | 7, 14 m |
| Noise through things | A shut door halves how far it carries, a stone wall cuts it to about a fifth, a pillar takes a little. See "How sound travels" |
| Guard sight | 14 m, in a 110° cone, 60° for full strength |
| Guard speed: patrol, search, chase | 1.3, 2.0, 3.9 m/s |
| Time to be noticed at 4 m, in front | 0.5 s in full light, 4 s in the dark |
| Takedown reach | 1.2 m, from the rear 120°, on a guard who is not chasing |

Running is a little faster than a chasing guard, so escape is possible but loud.

### Guards

Each guard has an awareness from 0 to 1. Sight fills it, by light, distance, angle and stance. Noise adds to it at once.

| State | Enters | Does | Leaves |
|---|---|---|---|
| Patrol | Start | Walks the route | Awareness 0.35 |
| Suspicious | 0.35 | Stops, turns to the cause, speaks | Falls below 0.2, or rises to 0.65 |
| Search | 0.65, or a body, or a snuffed torch | Walks to the last known place, checks nearby corners | 15 s with nothing found |
| Chase | 1.0 | Runs at you, calls the other guard | 4 s without seeing you: back to search |

A guard knows only where they last saw or heard you, never where you are. After a search they relight snuffed torches on their route.

**Show it:** each state has its own sound and posture. A small light gem on the HUD shows how lit you are, as in Thief.

## Technical plan

**Stack:** TypeScript, Vite, three.js and vitest, the same as Looting Simulator.

**Shape:**

```
src/sim/      rules only, no three.js or DOM: map, light, sound, guards, player
src/render/   three.js: level mesh, billboards, shader
src/audio/    what you hear: recordings, placed in space
src/main.ts   input, loop, screens
```

Step the sim at a fixed 60 Hz and interpolate when drawing.

### Solve these first

1. **The old lights shine through walls.** Looting Simulator's shader has no shadows, so a torch lights the next room too. Here that would make the screen lie. Fix: for each wall torch, work out which spots on a fine floor grid (about 0.25 m) it can reach, and store that as a texture. The shader and the guards both read it. Snuffing a torch only turns off its layer. Do the same for the player's torch, or cast rays against the map in the shader.
2. **Guards have no back.** Enemy sprites are front views only, so nobody can tell which way a guard is looking. The skeleton needs back and side views, chosen by the angle between camera and facing. Mirror one side for the other. Draw placeholders and list them in `docs/art-todo.md`.
3. **The distance must sit still** (asked for by the owner). The vertex snapping is gone, far textures are blended, every pixel is the mean of four, and each covers a whole number of the screen's own. Pixels that jump one way and back fell by 72% creeping in the court, 60% on the keep's roof and 51% turning. Near things keep their hard pixels.
4. **Collision is continuous.** Move a circle against the tile grid, one axis at a time, so that you slide along walls.

### What to take from Looting Simulator

How the prototype began. None of the copied art, retro material or sounds are still in use.

Copy from commit `ab71db6f14cdf10bffc6668a82819f97965f1bc9` of `snowu/looting-simulator`, which is public. Record that commit where you copy to.

**Code**

| File | Use | Note |
|---|---|---|
| `src/render/ps1.ts` | The retro material and post pass | Imports only three.js. Twelve lights at most. Texels with alpha 250 glow |
| `src/audio/sfx.ts`, `src/core/math.ts` | Synthesised sound, no audio files | Has `step`, `door`, `locked`, `unlock`, `alert`, `snuff`, `secret`, `pickup`. Rename its two `looting-simulator-*` storage keys |
| `src/render/level-mesh.ts` | Read for reference: tile and door sizes | Tied to the old floor type. Write a new, smaller one |

Leave the old movement, enemy AI, level generator and `art-cache.ts`. They assume tile steps or the old art registry. Load PNGs directly, with nearest filtering.

**Art**, from `public/art/`

| Use | Files |
|---|---|
| Vault and hall | `textures/`: `wall_throne`, `wall_throne_b`, `wall_throne_s`, `wall_throne_arms`, `floor_throne`, `ceil_throne` |
| Corridor, storeroom, tunnel | `textures/`: `wall_crypt`, `wall_crypt_b`, `wall_crypt_cracked`, `floor_crypt`, `ceil_crypt` |
| Quiet floor | `textures/floor_cave_moss` |
| Doors | `textures/`: `door_wood`, `door_locked` |
| Torches | `props/`: `sconce`, `flame_0`, `flame_1`, `flame_2` |
| Clutter | `props/`: `barrel`, `urn`, `chest`, `bones` |
| Guards | `enemies/`: `skeleton_0`, `skeleton_atk` |
| Your hand | `viewmodels/vm_hand` |

Enemy and texture sprites are 32 × 32. The key can use `icons/ic_key`. The crown has no sprite yet: draw a placeholder. The arrows are `props/proj_arrow_*`.

## Build order

Each step ends in something you can run.

1. Project set up, map loaded, walls drawn, smooth movement and collision.
2. Wall torches with real occlusion, snuffing, your torch, the light gem.
3. One guard: patrol, sight, the four states, back and side views.
4. Noise, floors, doors and a distraction.
5. Second guard, takedown, bodies, relighting.
6. Key, crack, tunnel, crown, exit, result screen.
7. Play it, tune the numbers, write down what was learned here.

## What building it taught us

The prototype is built, up to the owner playing it. Tuning so far was done by tests and scripted runs, not by hand.

**Changed from the plan**

- **A crack blow carries 20 m, not 16.** At 16, a guard in the far corner of the hall never heard it, and the loud way in was silent. Now the whole hall hears.
- **The crack is a two-part job.** A search script found no unseen run that goes straight in after the blows. Breaking it, hiding while they search, then slipping back does work.
- **Pillars hide you but hardly muffle you.** Counting them as walls let a guard sleep through three hammer blows.
- **The throne textures no longer glow.** Their mortar is painted to shine, which made a dark hall look lit. Only sprites may glow, so guards' eyes still do.
- **`uAffine` is 0.1 and the vertex grid is twice as fine as the picture.** Judge the wobble by eye when playing.

**Choices the plan left open**

- Noise alone never starts a chase: a guard must see you, or walk into you.
- Guards miss a snuffed torch from up to 8 m, search, then light it again.
- Guards shut the doors they open. A door you leave open stays open, and only the vault's is remarked on.
- The moss is a strip down the middle of the hall, on row 3.
- The nook holds a chest. It is only a line on the result screen.
- Guards do not notice the glow of your torch on a wall, only you. If that feels like a lie, fix it.

**The way out** (built after the owner first played it: "great fun")

Taking the crown used to change nothing, so the way out was the way in, backwards. Now:

- **The pedestal grinds up** for 4 seconds once the crown is off it. Then the nearest guard comes, with a vault key.
- **An empty pedestal raises the alarm.** Both guards change their rounds, a little faster, to cover the way out: A takes the hall and the room you came in by, B the corridor from the guardroom to the storeroom.
- **They reason, but never cheat.** If the wall is whole and the door was still locked, it must have been the tunnel, so one goes to its mouth.
- **An opening is noticed.** A hole in the wall, or a vault door left open, brings a guard to look inside, even before the crown is gone.
- **The crown chinks** when you walk (7 m) or run (14 m). Creeping is silent. Moss does not help.

Blindly walking back from the crown now fails nearly every time by the door or the tunnel, and mostly by the wall. All three can still be done unseen. Scripted runs in `tests/unseen.test.ts` prove it.

**The chase** (asked for by the owner)

- **A shout first.** A guard who spots you stands and shouts for 0.9 s, then takes most of a second to reach full speed.
- **The blow can miss.** They swing at 1.05 m and it lands 0.35 s later. Be out of reach by then and they lose 0.7 s.
- **Doors slow them.** A shut door costs a chasing guard 0.5 s before it starts to open, so shutting one behind you helps.
- **They lose you after 2.5 s out of sight,** not 4, and then search.
- **The tunnel is not a safe spot.** They can reach 1.9 m into its mouth.

`tests/flee.ts` runs away like a slightly slow person who knows the map. Over 80 tries at each distance, the old rules caught it 93 to 99% of the time, and the new ones 48 to 70%. In the first chase alone that fell from 80–95% to 18–31%: most catches now come from being found again.

**The bow** (asked for by the owner; the arrows and their numbers are proposed)

- Water puts out flames. Moss grows a quiet patch 1.6 m round. Noise rattles for 3 s and can be picked up. Fire takes a guard down, lights a torch, or burns on the floor for 14 s.
- They act on each other: water puts out a floor fire, and fire burns moss away.
- Each has a price. A torch put out is still missed by the guards, a floor fire brings them, and a fire arrow on the string lights you up.
- You can't run, or hold your torch, while the bow is drawn.
- The shader reads one texture of light, the same bytes the guards use, so a level can have any number of torches.

**Upstairs, vents and secrets** (asked for by the owner)

- **Two real floors.** `docs/vault-01-upper.txt` lies over the first map: `_` is open to below, `v` is a vent. `VaultMap.hidden` is the one rule for what stands between two points on either floor, and light, sight, sound, arrows and the hook all use it.
- **The hall** is two storeys high, with a balcony at each end and a bridge down the middle. You can walk under the bridge or over it. The boards creak: 1.4 times as loud as stone.
- **Guard C** walks the loft, the east balcony and half the bridge, or all of it once the crown is missed. Guards never change floor. They are half as quick to notice someone on the other one.
- **The hook** reaches 14 m and works anywhere (asked for by the owner). A ledge the throw passes within 1.1 m of: you climb it. Any other wall, ceiling or roof: you hang there, silent, for as long as you like, and can climb, slide down, drop, or throw again. The bite makes a 6 m noise. Letting yourself down over an edge is silent. Creeping, you never step off an edge; walking, you fall, and each storey is louder.
- **Dropping or roping down onto a guard** takes them down.
- **A fourth way in:** through the loft and down a hatch into the vault.
- **Vents:** from the west corridor to the hall, from the guardroom to the old tunnel, from the storeroom up to the west balcony, and from the east balcony to over the guardroom.
- **Two secret rooms** behind false walls that look a little wrong: sleep arrows and an idol off the storeroom, soft boots and a chalice off the west balcony. You start from nothing each run.

Each of the four ways can be done unseen with the alarm raised. The wall and the roof runs both get home by a vent.

**The King's Estate**, the second heist (asked for by the owner: "much much larger, Tenchu, Hitman style")

- 144 by 104 m, twelve times the first vault, drawn in `docs/estate-0.txt` to `estate-2.txt`, one file a storey. `src/sim/estate.ts` says what stands in it. The keep is the first vault, moved in whole.
- **Out of doors:** moonlight is part of the light grid. Buildings and trees cast shadows. Grass is quiet, gravel is loud, and crouching in a bush makes you eight times harder to notice.
- **Eighteen guards**, two of them on the ramparts. A shout brings those who can hear it, so a mistake wakes a quarter, not the estate.
- **Ways into the keep:** the west door, the storeroom door, the broken skylight in its roof, two high windows, and a covered bridge from the kitchens. Tests rob it unseen by three of them.
- **Three ways out:** where you came in, the main gate, and the east postern.
- **Each part has its own problem with light or sound.** The south court: moon shadows and four torches in a ruined hall. The garden: quiet grass and hedges against loud gravel. The chapel: every noise carries 1.6 times as far. The kitchens: two hearths that cannot be put out.
- **Three guards carry lanterns** (court, chapel, stores), which light 7 m around them, rafters included. A water arrow puts one out.
- **Hanging is safe only while you keep still.** The rope creaks to 3.5 m for every 0.8 m you move on it, and a still shape is noticed 0.4 times as fast. Measured in the chapel over 30 s, ten tries each: still in the dark, never seen; still by lantern light, 2; moving, 4 by lantern light and 3 without.
- **Five false walls** and nine treasures, chest included. Hold Tab for a map with no guards on it.

**Art direction** (asked for by the owner: look less like Looting Simulator)

- The illuminated page and its chapel sample were tried and dropped: the owner wants a properly different style, not new shapes drawn the old way.
- **Shadow and mist** is the look, chosen by the owner over a painterly one: near-black shapes against glowing fog, soft light, red kept for guards' eyes and danger. The whole game has it: both heists, the title, the map and the lettering.
- It reads the guards' own light grid, fog included, so what looks dark is still dark. Near things are never quite black, so you can find your way; that faint light is the same everywhere and says nothing about how hidden you are.
- `src/render/style.ts` holds the drawing, `models.ts` the guards and things, `dress.ts` the trim on walls and ceilings, `landmarks.ts` the towers and chimneys.
- **Landmarks:** the keep's great tower can be seen from everywhere. Towers and chimneys are props of the level, so you bump into them. They throw no moon shadow yet, nor do they stop the hook.
- Guards are tall, with a halberd, a crown of thorns and an empty hood with two lit eyes. From behind you see only the cape.
- **It must sit still.** Flicker is measured, and should stay near or below the old look.
- **The old pixel look is gone**, and with it every picture copied from Looting Simulator and the placeholders drawn to match. The originals are in that repository. `src/render/light.ts` keeps the light the shaders read.
- Not settled: how it runs on a real graphics card. The estate draws about 670,000 triangles.

**The roll and the leaves** (asked for by the owner)

- **The roll** (`Space`): 2.5 m in 0.45 s, the way you are moving. It is low, carries 4 m, and costs a quarter second to get up from, so it dodges a blow but is no faster than running. The view dips and slides; it never tumbles, because fast motion bothered the owner.
- **Leaves:** crouched and still, you cannot be seen, however near they are. Moving shows a little. A torch or a fire arrow gives you away, and so does being watched as you go in. A guard who walks into you finds you.
- **Pulling in:** from within the leaves, take down any guard within 2.5 m who has not seen you, whichever way they face. The body stays hidden. For the half second it takes, others can see it.
- Brush now stands along most outdoor rounds.

**Faster and much harder** (asked for by the owner: "a bit less slow but much much harder")

- **You:** creep 1.9, walk 3.3, run 5.2 m/s, with a softer start and stop. The crown takes 3 s to grind up, not 4. Running from a crouch stands you up.
- **They see more:** 20 m in the light, in a 120° cone, and full light gives you away in about 0.3 s at 4 m. In the dark it is still 2.5 s.
- **They look about.** On their rounds their heads turn from side to side, and they see where the head points. So a guard walking away is not blind for good.
- **They chase faster,** 4.3 m/s, shout sooner, and lose you after 3 s, not 2.5. Then they search seven places, bushes first, and poke about in the leaves.
- **They throw knives** at a thief they can see and not reach. They stop and aim for a second first, with a call and a drawn blade, at where you stand then: keep moving. A roof or a rope is no longer the end of a chase.
- **They miss each other.** 35 s after one is gone, body hidden or not, the nearest goes to look along their round. Each fright makes all of them a little quicker to notice, up to four times.
- **Fewer arrows:** two water, one each of moss, noise and fire.
- **An eighteenth guard** walks the ruined hall in the south court.
- Every way in can still be done unseen; the tests rob both heists by all of them. After changing the guards, `npm run find-ways` looks for new timings.
- Measured over 40 chases begun 4 to 6 m away in the vault, on foot and with no tools: 37 caught (it was about 6 in 10). Over 48 on the estate, 5 to 9 m away, using the hook: 20 caught. Before the knives it was 2 of 32.

**Guards, light and sound, redone** (asked for by the owner)

- Guards are now in plate and a long hood, with a void for a face. Their feet stay where they are put, one footfall you hear for each you see, and cape and coat swing. `src/render/warden.ts`.
- Light rolls off softly: a flame is an ember-red pool, not a white flash, and takes a moment to catch and to die. Fire arrows light 7 m and burn for 10 s, not 14, but guards read the same light, so a fire still gives you away.
- The copied arcade sounds are gone. Real recordings, placed in space, with an echo that fits where you stand. See [credits.md](credits.md).

**Dragging bodies** (asked for by the owner)

- `F` beside a body takes hold of it, `F` again leaves it. You go bent double at 1.3 m/s, with no run, bow, torch or hook; reaching for any of them, or rolling, lets go. It scrapes: 3 m for every 0.8 m, more on gravel.
- Left in a bush it is hidden for good. Left in the dark it is only harder to see. Either way the guard is still missed after 35 s.
- A sleeper who wakes in your hands wakes for real. A body can slip from your grip at a corner, but never comes through a wall.
- The first time you hide in leaves, a hint says what they are for. It shows once per device.

**Phones, and installing it** (asked for by the owner)

- `src/touch.ts`: the left thumb moves from wherever it lands, and runs if pushed far; the right looks. Buttons light up when they would do something. The bow button also aims.
- It is a web app: `public/manifest.webmanifest` and `src/sw.js`. Installed, it opens full screen and plays without a connection. The page comes from the network when there is one, so a new version shows at once.
- Installing works as in Hubward, Spritewright and Hex Lab (`src/install.ts`): a banner over the title or pause card, quiet for 30 days after "Not now", with a button on those cards that always stays.
- The manifest `id` must stay `/let-sleeping-kings-lie/`. It counts from the address all the owner's games share, so `./` meant the same app as Looting Simulator, which could make a browser refuse to install both.
- Phones start at 720 lines, computers at 1080. If frames take longer than 1/48 s, the picture gets coarser step by step, to 432 or 720, and stops if that does not help.
- Tested only with a phone emulated in a browser. Whether a real phone keeps up with 670,000 triangles is not known.

**The Bell Tower**, the third heist (asked for by the owner, who approved the map; the numbers are proposed)

- One tower in a churchyard, drawn in `docs/tower-0.txt` to `tower-8.txt`: seven storeys, the air over the bell, and the leads round the steeple. New letters: `r`, `l` and `u` are stairs, rising east, west and north; the storey above is open over them.
- **Four ways up,** each tested to work without the others: the stairs, with a locked last door and its key in the clock-keeper's room; the scaffolding, whose upper half is in moonlight (the moon stands in the north-west here, so that it is); the bell ropes and the clock's weight shaft; and a chimney behind the furnace wall, which must be broken open.
- **The bell** first rings after 75 s, then every 3 minutes, for 12 s. The clock winds itself up for 8 s before. While it rings no guard hears anything. They still see.
- **Eleven guards.** One, with a lantern, walks the stairs from the ground to the fifth floor and back. Two step out onto the scaffolding's landings on their rounds, at the third and fifth floors. One stays in the belfry, between the crown and the balcony where the scaffolding ends. Taking the crown rings the bell: the other eight climb to the belfry, and the two in the yard watch the gates.
- **Stairs are new,** and only here. Guards follow a chase up and down them. If they see you on another storey they throw a knife, then come for you while they get out the next. A shout goes up the stairwell and, fainter, through the boards.
- **Ways out:** the gate you came by, and the postern in the north-east. The quickest way down is the rope from the east balcony.
- Three false walls, seven things to find and the alms chest. The highest find is out on the leads.

**The Kings Below**, the fourth heist: built. The owner played its test room, called it very creepy and the idea they love most, and asked for the full crypt. The details are **proposed**, to be tuned by playing.

- **The idea:** the first three heists teach you that the dark is safe. This one takes that away. Under a ruined chapel lie the kings before this one, and down there the dead walk. Level: `src/sim/crypt.ts`, drawn in `docs/crypt-0.txt` (the bottom) to `docs/crypt-3.txt` (the roofs), 80 by 56 m a storey.
- **The one new rule: light keeps the dead away, and brings the guards.**
- **The dead** (`src/sim/dead.ts`) are blind. They hear you, better than guards do, and walk to the noise. Stand still and they lose you, even an arm's length away. If one touches you, you are caught. They will not step into light, read from the same light grid the screen shows. A takedown does nothing to them. Dry breath and dragging linen: you find them by ear.
- **They reach you on your rope** (the owner found that hanging was safe). Their arms go up 1.8 m, so a rope under a roof is in reach. Up through a hole, out of their storey, is not.
- **Guards** walk the churchyard, the chapel, the cloister and the gallery, and never go to the bottom. Put out a guard's lantern near the dead and he runs, and comes back later with it lit.
- **Cold braziers:** light one with your torch or a fire arrow and it stays lit, a safe place on the way back. A guard who sees one burning comes to look.
- **Black water:** creep in it and it puts your torch out; walk and it splashes, 1.7 times as loud.
- **Running** all but blows your torch out, and no torch burns beside the crown.
- **Four ways down that share hardly a step** (the owner's complaint about the first sketch, where three were mostly one). A test holds any two under 15%; they are at 8% or less. Each comes into the tomb from its own side and has its own way home.
  - *The stair:* key from the guardroom, both stairs, the locked west door. Home the same way.
  - *The bones:* the charnel pit beside the chapel, the hall of bones, the bone house, and down through the tomb's roof. Home by hook.
  - *The robbers:* a hole in the north yard, a crawl, their den, and a cracked wall. Home over the north wall.
  - *The well:* the cloister, the river, and up a drain. Home by the river gate, past the drowned.
- **The First King** (`src/sim/king.ts`) wakes when you lift his crown. He walks at 1.5 m/s, and you creep at 1.9. He always knows where you are, light does not stop him, and flames within 5 m go out. The locks on his storey give way as he wakes, and a shut door holds him 1.3 seconds. He never leaves the bottom.
- **Who is there:** eight guards, three with lanterns, and nine dead. Four false walls, seven things to find.
- **Checked by simulated thieves:** each way can be done unseen, with nobody knocked out, in 52 to 190 seconds. Running never got out by any way in 12 tries each.
- **Looks and sound:** the dead and the First King are in `src/render/shroud.ts`: grave linen, a mantle and a mask of beaten gold. No gore, no jump scares, no flashing. The crown is gold leaf made for a burial. Its painting, by day, is that king's funeral.
- **The test room** stays at `?dead`. It is in no menu and keeps no record.
- **To judge by playing:** whether the First King is frightening or only slow, whether the bottom is too dark to find your way, and whether a torch is too safe once the guards are down.

**Your hands, the bow and the arrows** (redrawn at the owner's request)

- All modelled, in `src/render/arms.ts`: gloved hands with leather bracers, a bow that bends as you draw, and a torch in an iron cage. They take their light from where you stand.
- Each arrow is known by its head: a blue glass drop (water), a clod of moss, a slotted brass whistle (noise), burning cloth in a cage (fire), a violet phial on a needle (sleep). They are the only things that keep some of their own colour in the dark.

**Asked for by the owner, not built yet**

- Bright paintings around the maps, as a dash of colour against the dark, with secrets tied to them: secret levels you enter through a painting, and perhaps paintings as the way from one heist to the next.

**The king's gallery** (the owner asked for it to be built, and for the paintings to be serious and sharp, not childish. The hall and its three heist paintings are **built**: `src/sim/gallery.ts`, `src/render/gallery.ts`, `src/dive.ts`. Drawing: `docs/gallery.txt`. The details are proposed)

- **The idea:** the paintings are the king's dreams. Awake, his fortress is black and cold. Asleep, he dreams the same places in full colour, by day. You climb into a dream, and it turns to night.
- **The room:** one hall, 10 m wide and 28 m long. No guards, no bow, no hook, no map. You start at `S`, facing up the hall. `1` the Old Vault, `2` the King's Estate, `3` the Bell Tower, `4` the next heist, `5` the daily vault, `N` the secret one. The last three hang under cloth. At the far end, behind a rail (`r`), the king sleeps in his bed (`B`), out of reach.
- **The light:** each painting lights the hall in its own colour. The colour is only for the eye: how bright a spot is still comes from the same light grid as on every map.
- **Going in:** walk up and press `F`, or tap. The picture fills your view and the colour drains out of it until you stand in the dark. If the player's device asks for less motion, it only fades.
- **Coming out:** getting out with the crown puts you back in front of the frame. Being caught restarts the heist at once, as before, because walking back each time would wear thin. The pause card leads back to the gallery too.
- **Quick way in:** the title and the pause card keep a plain list for anyone who would rather not walk.
- **The style of the paintings:** old oil paintings with true perspective, one hard light, dark shadows and deep, quiet colour. Guards stand in them tall and gaunt, in dark cloaks. Only the paintings may look like this. `scripts/paintings/paint.cpp` paints them from built scenes (how to run it is at its top).

- **What it remembers** (`src/sim/records.ts`, `src/records.ts`): the crown you steal stands beside its painting. Walk up to it for your best time, the fewest times you were seen, and every treasure and secret room you ever found there. It is saved on the device only, so clearing the browser's data clears it. A run where nobody saw you and you touched nobody earns a white cushion.
- **Three crowns** (`src/render/crowns.ts`): jewelled gold for the vault, gold oak leaves for the estate, iron spires and a bell for the tower. The same one stands in the heist. They shine, but only with the light that falls on them.

- **The first secret:** `N` hangs behind a red curtain, with a torch beside it. Snuff the torch and light shows round the curtain. Draw it, and it stays drawn on that device.

**Noon, the first dream level** (`docs/noon.txt`, `src/sim/noon.ts`, `src/sim/dreamer.ts`). The owner asked for secret levels inside paintings. The rules and numbers below are proposed, and this is a small first version to find out whether it is fun:

- An orchard at midday. The whole light grid is full, so shade hides nothing, and the bow, hook and torch stay behind.
- Dreamers notice **movement**, not you. Stand still in plain view and they see nothing, unless they are within 2 m. Trunks and hedges block their view.
- A white mask means one is looking your way. Each bows its head 0.9 s before it turns. Red ones stand and yellow ones walk.
- At half noticed, a dreamer stirs, and that counts as being seen. Fully noticed, the dream breaks and you start again at the frame.
- The prize is the crown the king made as a boy. Three golden apples lie off the path.
- It is drawn by its own daylight (`src/render/day.ts`, `src/render/orchard.ts`): a sun, real shadows and bright shade.
- A test thief gets out in about 70 seconds. Running straight for the crown always wakes the dream.

**The PS2 look** (decided by the owner, with the mist and darkness of shadow and mist kept). It is the only look.

- Small, dirty textures with the light baked in (`public/art/ps2`, painted by `scripts/ps2-art.py`), and a grain of cloth, metal, wood or stone on every model.
- Few sides on every model, leaves on cut-out cards, a round shadow under each guard, smeared reflections on metal.
- 448 lines, bloom, 16-bit colour (`src/render/ps2.ts`). The mist is nearly as thick as it was before the change.
- What is unlit is nearly black, and blacker farther off. That glow is the same everywhere, so it says nothing about how well you are hidden.

**Sound has a place** (asked for by the owner: it had no direction, and distance hardly mattered).

- `src/sim/hearing.ts` follows sound from its maker to your ear. How it does so was made again later: see "How sound travels" below.
- **Guards speak** (asked for by the owner, instead of monster growls). `src/audio/lines.json` holds every line: the words on the screen are the words you hear. Four men take turns, and how a line is said tells you what the guard thinks: a mutter means nothing is wrong, a challenge means suspicion, a shout means you are seen. A shout cuts a mutter short, and at most three speak at once.
- **On a quiet round** one guard near you speaks to himself every 12 to 24 seconds, or only coughs, sniffs, sighs or yawns (proposed). It is only for your ears: other guards do not react to it.
- Each doubling of the distance takes off more than half. Voices, bells and blows carry farther than steps (`reach`).
- Sounds stay where they are as you turn your head. What is behind you is a little duller.
- What a guard says comes from the guard, on their own storey. No more than three speak at once.
- **A volume slider** (asked for by the owner) is on the title and the pause card. It is kept on the device and starts at 60%, about 12 dB below the first version, which was too loud. `M` still turns the sound off and on.
- The limiter catches only the loudest peaks. Before, it lifted faint sounds until everything seemed near.

**Every sound made again** (asked for by the owner: the voices were poor, and "sound design is key to the experience, more than most things"). What is decided is that; how it is done below is proposed.

- **Voices.** What they mutter on a quiet round is now real people: sentences four Britons read out for a speech corpus, which happened to suit a bored guard. Shouts and challenges come from a model that can raise its voice, copying the same four. A take is kept only if one listener makes out the words and another, which knows real recordings, hears a man. `scripts/voices.py`. To go further still, record actors: the files are `public/sound/say/<man>-<line>-<number>.mp3`.
- **A guard sounds like a guard.** Iron heels and shifting mail, a little different for each. Your own steps are soft leather. You can tell them apart with your eyes shut.
- **Six places have an air of their own:** trees, halls, the chapel, the crypt, the heights and the river. One fades into the next. The nearest walls answer first in the echo, so a passage sounds smaller than a nave.
- **Far off**, now and then: an owl, a dog, a beam, a drop of water. Never anything a guard could make, never close, and never while somebody is on to you.
- **The place holds its breath.** As somebody closes in on you, its air falls away and a low note of slowed cello and voices rises. It follows the same measure as your heartbeat, so it gives away nothing new.
- **Your body.** You pant after a long run, and breathe in fear when somebody is nearly on you. Only you hear it: guards go by your steps, as before.
- **Out of earshot** (a fix: the owner called the sound system "incredibly broken"). Nothing used to fade out completely, so on the estate you heard every guard, half of them from more than 57 m off, through walls. Now a step is gone at 18 m, a door at 24, a shout at 40, and nobody's words are shown from farther than they carry. A long sound moves with whoever makes it. Bass counts when sounds are levelled, and a place lies about 14 dB under your own walk.
- **How sound travels** (asked for by the owner: direction, distance, terrain, what stands between, propagation). `src/sim/hearing.ts`; the numbers are proposed.
  - Sound has two ways to you: straight through whatever is there, and round through every opening. The stronger sets how loud it is, and both pull at its direction, so nothing flips from one side to the other.
  - Stone takes more the thicker it is. A door lets through more as it opens. You hear feet on the boards above you, but hardly through a stone vault. Pillars blunt, hedges swallow, grass softens.
  - Going round costs by how much longer the way is. Far sounds arrive later, and with more echo.
  - Your ears lean when you do. What is to your side is about 9 dB louder in that ear.
  - Taking a 10 cm step used to change a guard by up to 22 dB. Now it is under 5, and hardly ever over 3. A test walks the levels to keep it so.
  - **Guards and the dead hear by the same rules** (decided by the owner), so what you hear of a guard is what he hears of you. A test checks it both ways on all four levels. `src/sim/hearing.ts` serves both.
  - What that changed: about as many guards hear you creep, walk or open a door, and 6 to 19% fewer hear you run or break a wall, since thick stone now stops noise. But noise goes round corners and through open doors, so some hear you who did not. No radius was changed to make up for it.
  - **Shouts too** (asked for by the owner). They go round corners and through things, and the great bell drowns them. By that rule alone a shout on the estate brought 1 guard where it used to bring 4 or 5, too soft for a game meant to be hard. So a shout now carries 55 m in the open, not 40, and while they see you one of the guards calls again every 2.5 s: run past someone and he comes too. In mock chases about as many come as before in the vault and the tower, and a little over half as many on the estate and in the crypt. Where you are caught matters.
  - Once the crown is missed the whole place still knows, whatever is in the way: that is a rule of the heist, not a noise.
- `scripts/foley.py` holds the recipe of every sound. A test checks that every file the game names is there, and no other.

**Nobody leaves the map.** `tests/bounds.test.ts` sends random thieves at every wall with the hook. The edge is a wall you can see, higher than the ramparts.

**Known flaws, in the order to take them**

1. There is no reason to light your torch.
2. With both guards down, nothing is left to fear.

**Not checked**

- Sixty frames a second on an ordinary laptop. The rules take well under 0.1 ms a step, but it was only drawn here without a graphics card.
- How it sounds. The recordings were chosen by title, balanced by measuring and checked by a program that names sounds. No ear has judged them but the owner's.

## Done when

- The crown can be stolen by each of the three ways, without being seen and without a takedown.
- Headless tests cover: a guard can't see through a wall or a closed door; standing in the dark is noticed far slower than in the light; snuffing a torch changes both the light data and what guards see; noise is weaker through walls; a guard never uses your true position after losing you; each way in works alone.
- A screenshot from a dark corner matches the light value the guards use there.
- It holds 60 frames a second on an ordinary laptop.
- The owner has played it and answered the one question.

## Still open

- The first heist's name. Proposed: *The Loose Stone*, after [Herodotus's tale](https://en.wikipedia.org/wiki/Rhampsinit) of the builder who left one removable stone in the king's treasury.
- Should being caught restart the heist, or give one escape first?
- Will the finished game allow killing, and what does it cost?
- Phones: is it fun with two thumbs, or does it need easier rules there?
