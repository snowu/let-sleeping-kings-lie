# Credits

**Sounds.** The recordings in `public/sound/` are in the public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). They were taken, already trimmed and levelled, from the npm package [`game-sound-effects`](https://www.npmjs.com/package/game-sound-effects) 0.2.2, which gives their licence and origin:

- Most are from [Kenney](https://kenney.nl): every file whose name starts with `footstep_`, `impact`, `door`, `cloth`, `creak`, `handle`, `metal` or `knife`, and `chop`.
- The rest are by authors on [OpenGameArt](https://opengameart.org): `campfire`, `chain`, `crickets`, `heartbeat`, `leaves`, `splash`, `unlock`, `whoosh`, `wind` and `zombie`. The package does not say who made which. CC0 asks for no credit, but look them up before a full release if you want to thank them.

`src/audio/sound.ts` makes a few more from noise: the bowstring, a flame going out or catching, and grinding stone. `scripts/breath.py` made the breath of the dead, `breath-*` and `gasp-*`, the same way.

**The guards' voices.** `public/sound/say/` is synthetic speech, not recordings of actors. The words come from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0) with its voices `bm_george`, `bm_lewis`, `bm_daniel` and `bm_fable`, with some `am_fenrir` and `am_michael` mixed in for raised voices, taken from the npm packages `kokoro-fp32a-shards`, `-fp32b-`, `-fp32c-` and `kokoro-js`. `scripts/voices.py` picks the best of six readings of each line and sets its tone and level. The model itself is not in this project.

**Lettering.** Grenze Gotisch and Spectral, under the SIL Open Font License, through Fontsource.
