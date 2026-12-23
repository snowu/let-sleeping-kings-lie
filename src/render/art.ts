import * as THREE from 'three';
import { paletteTexture } from './solid';

const FILES = {
  textures: ['wall_throne', 'wall_throne_b', 'wall_throne_s', 'wall_throne_arms', 'floor_throne', 'ceil_throne', 'wall_crypt', 'wall_crypt_b',
    'wall_crypt_cracked', 'floor_crypt', 'ceil_crypt', 'floor_cave_moss', 'door_wood', 'door_locked',
    'floor_boards', 'wall_crypt_sealed', 'wall_throne_split',
    'floor_cave', 'floor_mine', 'wall_mine', 'wall_mine_set', 'wall_catacombs', 'wall_catacombs_b', 'wall_crypt_epitaph', 'wall_emberworks'],
  props: ['sconce', 'flame_0', 'flame_1', 'flame_2', 'barrel', 'urn', 'chest', 'bones', 'crown',
    'proj_arrow_fire', 'proj_arrow_frost', 'proj_arrow_holy', 'proj_arrow_moss', 'proj_arrow_shadow', 'fx_flame_0', 'fx_flame_1',
    'tree', 'bush', 'moon', 'lantern'],
  enemies: ['skeleton_0', 'skeleton_atk', 'skeleton_back_0', 'skeleton_back_atk', 'skeleton_side_0', 'skeleton_side_atk'],
  viewmodels: ['vm_hand', 'vm_torch', 'vm_bow'],
  icons: ['ic_key', 'ic_boots', 'ic_idol', 'ic_chalice', 'ic_ring', 'ic_amulet', 'ic_candelabra', 'ic_tome', 'ic_gold', 'ic_gem'],
};

/** The painted surfaces of the art direction try-outs. */
const STYLE = ['stone', 'ashlar', 'flags', 'slates', 'plaster', 'grass', 'moss', 'gravel', 'boards', 'timber', 'panel', 'ceiling', 'door', 'sealed', 'cracked', 'drape', 'glass', 'rose', 'mural', 'brush'];

/** Every sprite, loaded straight from public/art with hard pixels. */
export class Art {
  private readonly textures = new Map<string, THREE.Texture>();

  static async load(): Promise<Art> {
    const art = new Art(), loader = new THREE.TextureLoader();
    await Promise.all(Object.entries(FILES).flatMap(([dir, names]) => names.map(async (name) => {
      const t = await loader.loadAsync(`${import.meta.env.BASE_URL}art/${dir}/${name}.png`);
      // Hard pixels up close. Far off, smaller copies: without them distant bricks
      // flicker as you move. Sprites with glowing texels must not be blended.
      const far = dir === 'textures' || name === 'tree' || name === 'bush';
      t.magFilter = THREE.NearestFilter;
      t.minFilter = far ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
      t.generateMipmaps = far;
      t.anisotropy = far ? 4 : 1;
      t.colorSpace = THREE.NoColorSpace;
      art.textures.set(name, t);
    })));
    await Promise.all(STYLE.map(async (name) => {
      const t = await loader.loadAsync(`${import.meta.env.BASE_URL}art/style/${name}.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = THREE.NoColorSpace;
      art.textures.set(`style/${name}`, t);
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
