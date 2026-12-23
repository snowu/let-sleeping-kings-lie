# Working rules for agents

- Read [docs/PLAN.md](docs/PLAN.md) first. **The prototype** is built. Tune and fix it, but add nothing new until the owner has played it.
- The plan marks what the owner decided and what is only proposed. Proposed numbers are starting points: change them when playing says so, and update the plan.
- **The screen never lies.** What looks dark is dark to guards too. The renderer and the guards read the same light data.
- Game rules (light, sound, guards, movement) stay free of three.js and the DOM, so tests can run them headless.
- Copied art keeps its Looting Simulator file name. Some of it is hand-painted: never overwrite or regenerate a copied PNG. New art is a placeholder until the artist paints it; list it in `docs/art-todo.md`.
- Run `npm test` and `npm run typecheck` before you commit. If you touch light or the shader, run `scripts/check-light.cjs` too.
