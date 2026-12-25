# Let Sleeping Kings Lie

A first-person stealth game about robbing the Ashen King while he sleeps. His monsters are the night watch, and your torch is your worst enemy.

Handmade heists, replayed for a cleaner run. It borrows light and sound from Thief, fluid movement from Dishonored, many ways into every vault from Deus Ex, and guards who cover each other from Shadow Tactics. It shares its world with [Looting Simulator](https://github.com/snowu/looting-simulator).

**Status:** a playable prototype: one vault on two floors, three guards, one crown, four ways in and two secret rooms. The second heist, the King's Estate, is twelve times the size, with eighteen guards. The third, the Bell Tower, is seven storeys tall, with guards who use the stairs. The fourth, the Kings Below, is a crypt where the dead walk: they are blind, they hear everything, and they fear light. You choose between them in the king's gallery, by climbing into a painting. It asks one question: **is creeping past a guard in the dark tense?**

## Play it

You need [Node.js](https://nodejs.org) 22.12 or newer, a mouse and a keyboard.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

On a phone, open the same page and hold it sideways: left thumb moves, right thumb looks. To install it, use the button on the title screen, or on an iPhone tap Share, then Add to Home Screen.

| Key | Does |
|---|---|
| W A S D | Move |
| Shift | Run. It is loud, and stands you up if you were creeping |
| C | Creep, or stand up |
| Q, E | Lean |
| F | Use: doors, crown, key, snuff a torch, break the cracked wall, take down a guard from behind, drag a body |
| T | Your torch, on or off |
| Click | Hold to draw the bow, let go to shoot |
| Right click while drawing | Ease the bow without shooting |
| 1 – 5, or the wheel | Choose an arrow |
| Right click, or G | Grappling hook: climb a ledge, hang from anything else, or go down over an edge |
| Space | Roll the way you are moving |
| W, S, Space | While you hang: up, down, let go |
| Tab | Hold to look at your map |
| R | Start again at once |
| M | Sound on or off |
| Esc | Pause |

The lamp at the bottom shows how lit you are, and the line beside it how much noise you just made. If a place looks dark to you, it is dark to the guards.

| Arrow | Does |
|---|---|
| Water ×2 | Puts out a torch or a fire |
| Moss ×1 | Grows a quiet patch of floor |
| Noise ×1 | Rattles where it lands and draws guards. You can pick it up again |
| Sleep | Hidden somewhere. Its smoke puts guards under for a while |
| Fire ×1 | Takes a guard down, lights a torch, or burns on the floor. It is loud, and it lights you up while you draw it |

## Work on it

- `npm test` runs the rules without a browser, including a whole unseen heist by each way in.
- `npm run find-ways` searches for an unseen way through after you change the guards.
- `src/sim/config.ts` holds every number worth tuning.
- [docs/PLAN.md](docs/PLAN.md) is the plan and what building this taught us. [docs/art-todo.md](docs/art-todo.md) lists the placeholder art, and [docs/credits.md](docs/credits.md) says where the sounds come from.
