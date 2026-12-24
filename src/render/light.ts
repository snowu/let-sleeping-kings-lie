import * as THREE from 'three';

/**
 * The guards' own light (src/sim/light.ts), for the shaders to read. On the floor,
 * and on anything standing on it, seen() is exactly LightField.at(). Walls add a
 * little shading by angle, never more light.
 */
export interface Shared {
  /** LightField.total in red, and the moon's share of it in green. One storey after another. */
  uLight: { value: THREE.Texture | null };
  uFloors: { value: number };
  /** Size of the grid in metres. */
  uGrid: { value: THREE.Vector2 };
  /** The torch in your hand: x, z, radius, power. What you can see, it can reach. */
  uHand: { value: THREE.Vector4 };
  uHandY: { value: number };
  /** Coloured light, from the pictures in the king's gallery: x, z and reach of each, and its colour. It never changes how bright a spot is. */
  uHued: { value: number };
  /** 1 in the king's dreams, where it is always noon. */
  uDay: { value: number };
  uHues: { value: THREE.Vector3[] };
  uHueOf: { value: THREE.Vector3[] };
  /** 1 draws the light value itself, in grey: what the guards use. */
  uShowLight: { value: number };
}

/** The most pictures that can light a room. */
export const HUES = 4;

export function createShared(): Shared {
  return {
    uLight: { value: null },
    uFloors: { value: 1 },
    uGrid: { value: new THREE.Vector2(1, 1) },
    uHand: { value: new THREE.Vector4(0, 0, 1, 0) },
    uHandY: { value: 0 },
    uHued: { value: 0 },
    uDay: { value: 0 },
    uHues: { value: Array.from({ length: HUES }, () => new THREE.Vector3(0, 0, 1)) },
    uHueOf: { value: Array.from({ length: HUES }, () => new THREE.Vector3()) },
    uShowLight: { value: 0 },
  };
}

/**
 * How lit a point is, read from the guards' own light grid: x is the light, y how
 * much of it is the moon's. Whatever draws the game uses this and no other.
 */
export const LIGHT_GLSL = /* glsl */ `
  uniform sampler2D uLight;
  uniform float uFloors;
  uniform vec2 uGrid;
  uniform vec4 uHand;
  uniform float uHandY;

  vec2 grid(vec2 at, float storey) {
    vec2 cell = at / uGrid;
    // Never blend one storey into the next.
    float edge = 0.125 / uGrid.y;
    cell.y = (clamp(cell.y, edge, 1.0 - edge) + clamp(storey, 0.0, uFloors - 1.0)) / uFloors;
    return texture2D(uLight, cell).rg;
  }

  // LightField's falloff(), line for line.
  float falloff(float d, float radius) {
    float a = clamp(1.0 - d / radius, 0.0, 1.0);
    return a * a;
  }

  // solid is 1 for a thing lit as one. tall is 1 where storeys open into each
  // other, and 2 where they do under a roof.
  vec2 seen(vec3 p, vec3 n, float solid, float tall) {
    // Floors and models take the light as it is; walls and ceilings lose some by angle.
    float shaped = solid > 0.5 || n.y > 0.5 ? 0.0 : 0.45;
    // Read the grid just in front of a wall, not inside it.
    vec2 at = p.xz + (solid > 0.5 ? vec2(0.0) : n.xz * 0.14);
    float height = (p.y - (n.y < -0.5 ? 0.2 : 0.0) + 0.05) / 3.0;
    // Under a roof, the light on top of it does not count.
    if (tall > 1.5) height = min(height, 0.999);
    float storey = floor(height);
    vec2 lit = grid(at, storey);
    if (tall > 0.5) lit = mix(lit, grid(at, storey + 1.0), clamp(height - storey, 0.0, 1.0));
    // Walls lose a little by the way they face, and away from the height of the lamps.
    float up = tall > 0.5 ? 0.0 : fract(height) * 3.0 - 1.45;
    float lam = 1.0 - shaped * (0.25 + 0.3 * abs(n.x) + 0.3 * abs(up));
    float L = lit.r * lam;
    // How much of it is the moon's: that decides its colour, not its strength.
    float cool = lit.r > 0.0 ? clamp(lit.g / lit.r, 0.0, 1.0) * lit.r * lam : 0.0;
    vec2 h = uHand.xy - p.xz;
    float hd = length(h);
    // LightField's handDrop(), line for line.
    float drop = max(0.0, max(uHandY - p.y, p.y - uHandY - 2.4));
    L += falloff(length(vec2(hd, drop)), uHand.z) * uHand.w * (1.0 - shaped * (1.0 - max(dot(n.xz, h / max(hd, 0.001)), 0.0)));
    return vec2(min(L, 1.0), cool);
  }
`;
