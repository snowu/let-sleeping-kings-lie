import * as THREE from 'three';
import { paletteTexture } from './solid';

/** Painted surfaces, from public/art/style. Everything else is a model. */
const STYLE = ['stone', 'ashlar', 'flags', 'slates', 'plaster', 'grass', 'moss', 'gravel', 'boards', 'timber', 'ceiling', 'door', 'sealed', 'cracked', 'drape', 'glass', 'rose', 'mural', 'brush'];

export class Art {
  private readonly textures = new Map<string, THREE.Texture>();

  static async load(): Promise<Art> {
    const art = new Art(), loader = new THREE.TextureLoader();
    await Promise.all(STYLE.map(async (name) => {
      const t = await loader.loadAsync(`${import.meta.env.BASE_URL}art/style/${name}.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = THREE.NoColorSpace;
      art.textures.set(name, t);
    }));
    art.textures.set('palette', paletteTexture());
    return art;
  }

  get(name: string): THREE.Texture {
    const t = this.textures.get(name);
    if (!t) throw new Error(`No art called ${name}`);
    return t;
  }
}
