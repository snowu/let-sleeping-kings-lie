import * as THREE from 'three';

/**
 * From snowu/looting-simulator @ ab71db6f14cdf10bffc6668a82819f97965f1bc9
 * (src/render/ps1.ts). The snapping is gone: it made the distance shimmer. The warp, emissive texels (alpha 250) and post
 * pass are as they were. The lights are new: they read the same baked grid as
 * the guards (src/sim/light.ts), so they stop at walls.
 *
 * On the floor, and on anything standing on it, `L` in the shader is exactly
 * LightField.at(). Walls add a little shading by angle, never more light.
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
  uAmbient: { value: THREE.Color };
  uWarm: { value: THREE.Color };
  uMoon: { value: THREE.Color };
  uAffine: { value: number };
  /** 1 paints it as an illuminated page: see docs/PLAN.md. */
  uLook: { value: number };
  /** 1 draws the light value itself, in grey: what the guards use. */
  uShowLight: { value: number };
}

export function createShared(): Shared {
  return {
    uLight: { value: null },
    uFloors: { value: 1 },
    uGrid: { value: new THREE.Vector2(1, 1) },
    uHand: { value: new THREE.Vector4(0, 0, 1, 0) },
    uHandY: { value: 0 },
    uAmbient: { value: new THREE.Color(0.15, 0.18, 0.28) },
    uWarm: { value: new THREE.Color(1.75, 1.3, 0.85) },
    uMoon: { value: new THREE.Color(0.8, 1.15, 1.75) },
    uAffine: { value: 0.1 },
    uLook: { value: 0 },
    uShowLight: { value: 0 },
  };
}

const VERT = /* glsl */ `
  uniform float uSprite;
  varying vec2 vUv;
  varying vec3 vUvw;
  varying vec3 vLitAt;
  // 1 where the wall goes on up into the open storey above.
  attribute float aTall;
  varying float vTall;
  varying vec3 vNormalW;
  void main() {
    vTall = aTall;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec4 view = viewMatrix * world;
    vec4 clip = projectionMatrix * view;
    gl_Position = clip;
    float w = max(clip.w, 0.05);
    vUv = uv;
    vUvw = vec3(uv * w, w);
    // A sprite is lit as one thing, by the floor it stands on.
    vLitAt = uSprite > 0.5 ? vec3(modelMatrix[3].x, floor((modelMatrix[3].y + 0.1) / 3.0) * 3.0, modelMatrix[3].z) : world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform sampler2D uLight;
  uniform float uFloors;
  uniform vec2 uGrid;
  uniform vec4 uHand;
  uniform float uHandY;
  uniform vec3 uAmbient;
  uniform vec3 uWarm;
  uniform vec3 uMoon;
  uniform float uAffine;
  uniform float uSprite;
  uniform float uFixed;
  uniform float uShowLight;
  uniform float uLook;
  uniform float uModel;
  varying vec2 vUv;
  varying vec3 vUvw;
  varying vec3 vLitAt;
  varying vec3 vNormalW;
  varying float vTall;

  vec2 grid(vec2 at, float storey) {
    vec2 cell = at / uGrid;
    // Never blend one storey into the next.
    float edge = 0.125 / uGrid.y;
    cell.y = (clamp(cell.y, edge, 1.0 - edge) + clamp(storey, 0.0, uFloors - 1.0)) / uFloors;
    return texture2D(uLight, cell).rg;
  }

  // The illuminated page: flat paint in a few tones, night blue up to gold leaf.
  // It only ever gets brighter as the light does.
  vec3 look(vec3 tex, float L, float cool, float emissive, vec3 n) {
    float lum = dot(tex, vec3(0.35, 0.5, 0.15)), moon = L > 0.0 ? cool / L : 0.0;
    float s = L * 3.0, band = (floor(s) + smoothstep(0.3, 0.7, fract(s))) / 3.0;
    vec3 night = vec3(0.075, 0.085, 0.21), wine = vec3(0.46, 0.19, 0.22), ember = vec3(0.88, 0.5, 0.24), leaf = vec3(1.0, 0.86, 0.55);
    vec3 warm = band < 0.34 ? mix(night, wine, band * 3.0) : band < 0.67 ? mix(wine, ember, band * 3.0 - 1.0) : mix(ember, leaf, band * 3.0 - 2.0);
    vec3 paint = mix(warm, mix(night, vec3(0.3, 0.55, 0.74), min(1.0, band * 1.35)), moon);
    // Paint keeps its own colour better the more light there is.
    vec3 own = tex / max(max(tex.r, max(tex.g, tex.b)), 0.05);
    vec3 c = paint * mix(vec3(1.0), own, 0.5 + 0.35 * band) * (0.35 + 1.15 * smoothstep(0.0, 1.0, lum));
    // Faces turned from the moon are a little darker, so that edges show.
    if (uSprite < 0.5) c *= 0.9 + 0.1 * dot(n, vec3(0.6, 0.5, 0.62));
    // Modelled things need a lit side and a dark one.
    if (uModel > 0.5) c *= 0.78 + 0.22 * dot(n, normalize(vec3(0.5, 0.7, 0.35))) + 0.1 * n.y;
    return mix(c, tex * 1.1, max(emissive, step(0.99, uFixed) * uSprite));
  }

  // LightField's falloff(), line for line.
  float falloff(float d, float radius) {
    float a = clamp(1.0 - d / radius, 0.0, 1.0);
    return a * a;
  }

  void main() {
    vec2 uv = mix(vUv, vUvw.xy / vUvw.z, uAffine);
    // A little softer far off than strictly needed: distant bricks should sit still.
    vec4 tex = texture2D(map, uv, 1.0);
    if (tex.a < 0.5) discard;
    // Only sprites may glow. The throne room's mortar would shine in a dark hall.
    float emissive = (uSprite > 0.5 && tex.a > 0.96 && tex.a < 0.99) ? 1.0 : 0.0;
    vec3 n = normalize(vNormalW);
    // Floors and sprites take the light as it is; walls and ceilings lose some by angle.
    float shaped = uSprite > 0.5 || n.y > 0.5 ? 0.0 : 0.45;
    // Read the grid just in front of a wall, not inside it.
    vec2 at = vLitAt.xz + (uSprite > 0.5 ? vec2(0.0) : n.xz * 0.14);
    float height = (vLitAt.y - (n.y < -0.5 ? 0.2 : 0.0) + 0.05) / 3.0;
    // Under a roof, the light on top of it does not count.
    if (vTall > 1.5) height = min(height, 0.999);
    float storey = floor(height);
    vec2 lit = grid(at, storey);
    if (vTall > 0.5) lit = mix(lit, grid(at, storey + 1.0), clamp(height - storey, 0.0, 1.0));
    // Walls lose a little by the way they face, and away from the height of the lamps.
    float up = vTall > 0.5 ? 0.0 : fract(height) * 3.0 - 1.45;
    float lam = 1.0 - shaped * (0.25 + 0.3 * abs(n.x) + 0.3 * abs(up));
    float L = lit.r * lam;
    // How much of it is the moon's: that decides its colour, not its strength.
    float cool = lit.r > 0.0 ? clamp(lit.g / lit.r, 0.0, 1.0) * lit.r * lam : 0.0;
    vec2 h = uHand.xy - vLitAt.xz;
    float hd = length(h);
    // LightField's handDrop(), line for line.
    float drop = max(0.0, max(uHandY - vLitAt.y, vLitAt.y - uHandY - 2.4));
    L += falloff(length(vec2(hd, drop)), uHand.z) * uHand.w * (1.0 - shaped * (1.0 - max(dot(n.xz, h / max(hd, 0.001)), 0.0)));
    L = min(L, 1.0);
    // From 2 up it is a pane of glass: a set brightness, whatever the light.
    if (uFixed >= 0.0) L = min(uFixed, 1.0);
    if (uShowLight > 0.5) { gl_FragColor = vec4(vec3(L), 1.0); return; }
    if (uFixed >= 2.0) { gl_FragColor = vec4(tex.rgb * (uFixed - 2.0), 1.0); return; }
    if (uLook > 0.5) { gl_FragColor = vec4(look(tex.rgb, L, min(cool, L), emissive, n), 1.0); return; }
    vec3 glow = uWarm * max(L - cool, 0.0) + uMoon * min(cool, L);
    vec3 light = uAmbient + glow;
    // Sprites are painted brighter than walls, so they need less.
    if (uSprite > 0.5) light = uAmbient * 1.15 + glow * 0.66;
    gl_FragColor = vec4(tex.rgb * mix(light, vec3(1.0), emissive), 1.0);
  }
`;

export interface PS1MaterialOptions {
  /** Stands on the floor and faces the camera. */
  sprite?: boolean;
  /** A solid shape, lit as one thing as a sprite is. */
  model?: boolean;
  /** A set light value instead of the one where it stands: things in your hand, and flames. */
  fixed?: number;
  side?: THREE.Side;
}

export type PS1Material = THREE.ShaderMaterial & {
  uniforms: { map: { value: THREE.Texture }; uFixed: { value: number } };
};

export function ps1Material(shared: Shared, map: THREE.Texture, opts: PS1MaterialOptions = {}): PS1Material {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      map: { value: map },
      uSprite: { value: opts.sprite ? 1 : 0 },
      uFixed: { value: opts.fixed ?? -1 },
      uModel: { value: opts.model ? 1 : 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: opts.side ?? THREE.FrontSide,
  }) as PS1Material;
}

// ---------------------------------------------------------------------------
// Post pass: 15-bit colour, ordered dither, flash, fade, vignette.
// ---------------------------------------------------------------------------

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uRes;
  uniform float uDither;
  uniform vec4 uFlash;
  uniform float uFade;
  uniform float uVignette;
  uniform float uBrightness;
  uniform sampler2D tDepth;
  uniform float uLook;
  varying vec2 vUv;
  float near(vec2 p) { return 1.0 - texture2D(tDepth, p / uRes).x; }
  float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  void main() {
    vec2 px = floor(vUv * uRes);
    vec3 c = texture2D(tDiffuse, (px + 0.5) / uRes).rgb;
    if (uLook > 0.5) {
      // Outlines. Depth runs straight along any flat thing, so whatever bends it is an edge.
      vec2 m = px + 0.5;
      float o = near(m), e = max(abs(near(m + vec2(1, 0)) + near(m - vec2(1, 0)) - 2.0 * o), abs(near(m + vec2(0, 1)) + near(m - vec2(0, 1)) - 2.0 * o)) / max(o, 0.0004);
      float line = smoothstep(0.05, 0.16, e) * smoothstep(0.0006, 0.003, o);
      c = mix(c, vec3(0.03, 0.025, 0.05), line * 0.9);
    } else c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / uBrightness));
    c = mix(c, uFlash.rgb, uFlash.a);
    vec2 q = vUv - 0.5;
    c *= 1.0 - dot(q, q) * uVignette;
    // The 16 Bayer thresholds average 7.5 / 16. Center on that mean
    // so the grain adds texture without biasing the scene darker.
    float b = bayer4(px) - 0.46875;
    c = floor(c * 31.0 + 0.5 + b * uDither) / 31.0;
    c *= 1.0 - uFade;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }
`;

export class PostPass {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uRes: { value: new THREE.Vector2(320, 240) },
        uDither: { value: 0.65 },
        uFlash: { value: new THREE.Vector4(0, 0, 0, 0) },
        uFade: { value: 0 },
        uVignette: { value: 0.25 },
        uBrightness: { value: 1.25 },
        tDepth: { value: null },
        uLook: { value: 0 },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, fine = 1): void {
    this.material.uniforms.tDiffuse.value = target.texture;
    this.material.uniforms.tDepth.value = target.depthTexture;
    this.material.uniforms.uRes.value.set(target.width / fine, target.height / fine);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
}

export function createLowResTarget(w: number, h: number): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(w, h, {
    // The post pass reads where four texels meet, which gives their mean.
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearFilter,
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
    generateMipmaps: false,
  });
  t.texture.colorSpace = THREE.NoColorSpace;
  return t;
}
