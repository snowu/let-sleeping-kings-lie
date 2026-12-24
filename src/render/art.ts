import * as THREE from 'three';
import { PS2 } from '../look';
import { kindsTexture } from './ps2';
import { paletteTexture } from './solid';

/** Painted surfaces, from public/art/style. Everything else is a model. */
const STYLE = ['stone', 'ashlar', 'flags', 'slates', 'plaster', 'grass', 'moss', 'gravel', 'boards', 'timber', 'ceiling', 'door', 'sealed', 'cracked', 'drape', 'glass', 'rose', 'mural', 'brush', ...(PS2 ? ['hedge', 'cards', 'kinds'] : [])];

/** The pictures in the king's gallery, from public/art/paintings. Named as the heists they open. */
const PAINTINGS = ['vault-01', 'estate', 'tower', 'noon'];
export const paintingUrl = (id: string): string => `${import.meta.env.BASE_URL}art/paintings/${id}.webp`;

export class Art {
  private readonly textures = new Map<string, THREE.Texture>();

  static async load(): Promise<Art> {
    const art = new Art(), loader = new THREE.TextureLoader();
    await Promise.all(STYLE.map(async (name) => {
      const t = await loader.loadAsync(`${import.meta.env.BASE_URL}art/${PS2 ? 'ps2' : 'style'}/${name}.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = PS2 ? 2 : 8;
      t.colorSpace = THREE.NoColorSpace;
      if (name === 'cards') t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      art.textures.set(name, name === 'kinds' ? kindsTexture(t.image as HTMLImageElement) : t);
    }));
    await Promise.all(PAINTINGS.map(async (id) => {
      const t = await loader.loadAsync(paintingUrl(id));
      t.anisotropy = 8;
      t.colorSpace = THREE.NoColorSpace;
      art.textures.set(id, t);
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
