import * as THREE from 'three';
import { LIGHT_GLSL, Shared } from './light';
import { KINDS } from './solid';

/** The picture has as many lines as the console sent to the television. */
export const LINES = 448;

/** The grain of cloth, metal, wood and so on, one layer each, from one tall picture. */
export function kindsTexture(image: HTMLImageElement): THREE.DataArrayTexture {
  const size = image.width, layers = image.height / size, c = document.createElement('canvas');
  c.width = size; c.height = image.height;
  const g = c.getContext('2d')!;
  g.drawImage(image, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, size, image.height).data.buffer), size, size, layers);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}

export interface Skin { uKinds: { value: THREE.Texture }; uCards: { value: THREE.Texture }; uKind: { value: number[] } }
export const skin = (kinds: THREE.Texture, cards: THREE.Texture): Skin => ({ uKinds: { value: kinds }, uCards: { value: cards }, uKind: { value: KINDS } });

/**
 * What a surface is made of. Papered ones use their picture. Models take a colour
 * from the palette and its grain from the way each face lies. A uv beyond 2 is a
 * cut-out card. Alpha is the palette's own mark; metal says how much it reflects.
 */
export const SKIN_GLSL = /* glsl */ `
  uniform sampler2DArray uKinds; uniform sampler2D uCards; uniform float uKind[${KINDS.length}]; uniform float uPalette; uniform float uWet;
  varying vec3 vObj; varying vec3 vObjN;
  vec4 skin(vec3 a, out float metal) {
    metal = 0.0;
    if (vUv.x > 1.5) {
      vec4 t = texture2D(uCards, vec2((vUv.x - 2.0) / 3.0, vUv.y), -0.5);
      if (t.a < 0.42) discard;
      return vec4(t.rgb, 1.0);
    }
    if (uPalette < 0.5) {
      metal = uWet;
      vec2 flat2 = a.y > max(a.x, a.z) ? vWorld.xz : a.x > a.z ? vWorld.zy : vWorld.xy;
      return vec4(texture2D(map, uMetres > 0.0 ? flat2 / uMetres : vUv).rgb, 1.0);
    }
    vec4 c = texture2D(map, vUv);
    float kind = uKind[int(vUv.x * ${KINDS.length}.0)];
    vec3 o = abs(vObjN);
    vec2 at = o.y > max(o.x, o.z) ? vObj.xz : o.x > o.z ? vObj.zy : vObj.xy;
    // Bark runs up the tree; planks run along.
    if (kind == 2.5) { at = at.yx; kind = 2.0; }
    float size = kind == 3.0 ? 1.1 : kind == 2.0 ? 0.6 : kind == 5.0 ? 0.22 : 0.42;
    metal = kind == 1.0 ? 1.0 : kind == 5.0 ? 0.35 : 0.0;
    return vec4(c.rgb * texture(uKinds, vec3(at / size, kind)).r * 1.7, c.a);
  }
`;

export const VERT_PS2 = (vert: string): string => vert.replace('void main() {', 'varying vec3 vObj; varying vec3 vObjN;\n  void main() {\n    vObj = position; vObjN = normal;');

export const FRAG_PS2 = (tone: string): string => /* glsl */ `
  uniform sampler2D map;
  uniform float uModel; uniform float uMetres; uniform float uPane; uniform float uShine; uniform float uFixed; uniform float uShowLight;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vLitAt; varying vec2 vUv; varying float vTall;
  ${LIGHT_GLSL}
  ${tone}
  ${SKIN_GLSL}
  void main() {
    vec3 n = normalize(vNormalW);
    bool card = vUv.x > 1.5;
    if (!gl_FrontFacing && !card) n = -n;
    float metal;
    vec4 own = skin(abs(n), metal);
    vec2 lit = seen(vLitAt, n, uModel, vTall);
    float L = uFixed >= 0.0 ? uFixed : lit.x, moon = uFixed >= 0.0 ? 0.0 : lit.x > 0.0 ? min(lit.y / lit.x, 1.0) : 0.0;
    if (uShowLight > 0.5) { gl_FragColor = vec4(vec3(L), 1.0); return; }
    vec2 at = vLitAt.xz;
    float st = clamp(floor((vLitAt.y + 0.05) / 3.0), 0.0, uFloors - 1.0), e = uModel > 0.5 ? 0.45 : 0.6;
    vec2 slope = vec2(grid(at + vec2(e, 0.0), st).r - grid(at - vec2(e, 0.0), st).r, grid(at + vec2(0.0, e), st).r - grid(at - vec2(0.0, e), st).r);
    vec3 from = normalize(vec3(slope.x * 5.0, 0.6, slope.y * 5.0) + vec3(0.25, 0.3, 0.2) * moon);
    vec3 view = normalize(cameraPosition - vWorld);
    float off = length(cameraPosition - vWorld), facing = card ? 0.55 + 0.3 * n.y : max(dot(n, from), 0.0);
    vec3 lamp = mix(mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.72, 0.42), smoothstep(0.1, 0.9, L)), vec3(0.42, 0.56, 0.78), moon);
    if (uHued > 0.5) lamp = mix(lamp, warmth(L, vLitAt.xz), 0.85);
    vec3 light = lamp * tone(L) * (0.42 + 0.72 * facing);
    // The same everywhere, so it says nothing about how well you are hidden.
    vec3 dim = vec3(0.09, 0.112, 0.145) * (0.8 + 0.3 * n.y + 0.12 * abs(n.x)) * (0.35 + 0.85 * exp(-off / 9.0));
    vec3 c = own.rgb * (dim + light * (uFixed >= 0.0 ? 0.75 : 1.0)) * 1.75;
    // Metal: a smeared picture of nowhere in particular, slid over it by the way it faces.
    if (metal > 0.0) {
      vec3 r = reflect(-view, n);
      float env = 0.5 + 0.5 * sin(r.y * 5.0 + r.x * 2.2 + sin(r.z * 4.0));
      c = c * mix(1.0, 0.55, metal) + own.rgb * (dim * 1.2 + light * 1.7) * pow(env, 3.0) * metal * (uShine > 0.5 ? 2.2 : 1.5);
    }
    float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0);
    if (uModel > 0.5 && !card) c += rim * lamp * tone(L) * 0.16;
    if (uPane > 0.5) c = own.rgb * vec3(0.6, 0.64, 0.7);
    if (own.a > 0.96 && own.a < 0.99) c = own.rgb * 1.6;
    if (own.a > 0.93 && own.a < 0.955) c = vec3(0.004);
    gl_FragColor = vec4(c, 1.0);
  }
`;

/** Out to the television: blooming highlights, 16-bit colour, and each line leaning on the next so that it does not flicker. */
export const FINAL_PS2 = /* glsl */ `
  uniform sampler2D tMap; uniform sampler2D tBloom; uniform vec4 uFlash; uniform float uDay; varying vec2 vUv;
  void main() {
    vec2 px = 1.0 / vec2(textureSize(tMap, 0));
    vec3 c = texture2D(tMap, vUv).rgb * 0.6 + (texture2D(tMap, vUv + vec2(0.0, px.y)).rgb + texture2D(tMap, vUv - vec2(0.0, px.y)).rgb) * 0.2;
    c += texture2D(tBloom, vUv).rgb * mix(0.75, 0.4, uDay);
    c = c / (1.0 + max(c - 0.65, 0.0) * 0.8);
    float grey = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(vec3(grey), c, 0.88) * vec3(1.03, 1.0, 0.94);
    vec2 q = vUv - 0.5;
    c *= 1.0 - dot(q, q) * 0.4;
    c = mix(c, uFlash.rgb, uFlash.a);
    ivec2 i = ivec2(gl_FragCoord.xy) & 3;
    int b = i.x ^ i.y;
    float bayer = float(((b & 1) << 3) | ((i.y & 1) << 2) | (b & 2) | ((i.y & 2) >> 1)) / 16.0;
    gl_FragColor = vec4(floor(c * 63.0 + bayer) / 63.0, 1.0);
  }
`;

/** A round smudge under everyone's feet. */
export function blob(shared: Shared): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uShowLight: shared.uShowLight }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uShowLight; varying vec2 vUv; void main() { if (uShowLight > 0.5) discard; float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.0, 0.0, 0.0, 0.6 * smoothstep(1.0, 0.25, d)); }',
  }));
  m.position.y = 0.03;
  m.userData.own = true;
  return m;
}
