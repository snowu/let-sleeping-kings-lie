import * as THREE from 'three';
import { PS2 } from '../look';
import { SKIN_GLSL, skin } from './ps2';
import { LIGHT_GLSL, Shared } from './light';

/** Towards the sun of the dreams. High, but far enough over to throw a shadow. */
export const SUN = new THREE.Vector3(0.5, 1, 0.34).normalize();
/** What each surface is made of by day. The painted pictures only lend it their grain. */
const DAY: Record<string, [number, number, number]> = {
  grass: [0.115, 0.12, 0.036], gravel: [0.3, 0.225, 0.14], stone: [0.014, 0.019, 0.007], slates: [0.02, 0.027, 0.01], moss: [0.1, 0.2, 0.05],
};
/** Moving things cast on a layer of their own, so that the orchard's shadows are only drawn once. */
export const MOVING = 1;

const SKY_GLSL = /* glsl */ `
  uniform vec3 uSun;
  vec3 haze(vec3 dir) { return mix(vec3(0.74, 0.68, 0.52), vec3(1.25, 0.95, 0.56), pow(max(dot(dir, uSun), 0.0), 3.0)); }
  // From light to the screen: a shoulder, so that nothing glares.
  vec3 film(vec3 c) { c *= 0.92; return pow(clamp((c * (2.4 * c + 0.05)) / (c * (2.3 * c + 0.62) + 0.13), 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

const FRAG = /* glsl */ `
  uniform sampler2D map; uniform vec3 uTint; uniform float uMetres; uniform float uShowLight; uniform float uModel;
  uniform sampler2D tStill; uniform sampler2D tMoving; uniform mat4 uFrom;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vLitAt; varying vec2 vUv; varying float vTall;
  ${LIGHT_GLSL}
  ${SKY_GLSL}
  ${PS2 ? SKIN_GLSL : ''}
  float open(sampler2D depth, vec3 at, float px, float bias) {
    float sum = 0.0, turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 9; i++) {
      float a = turn + float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 9.0) * px;
      sum += step(at.z - bias, texture2D(depth, at.xy + vec2(cos(a), sin(a)) * r).x);
    }
    return sum / 9.0;
  }
  void main() {
    vec3 n = normalize(vNormalW), view = cameraPosition - vWorld;
    bool leaf = vTall > 2.5;
    if (!gl_FrontFacing && !leaf) n = -n;
    if (uShowLight > 0.5) { gl_FragColor = vec4(vec3(seen(vLitAt, n, 1.0, 0.0).x), 1.0); return; }
    float far = length(view);
    view /= far;
    vec3 a = abs(n);
    ${PS2 ? `float metal; vec4 tex = skin(a, metal);
    leaf = leaf || vUv.x > 1.5;
    vec3 paint = pow(tex.rgb, vec3(2.0)) * (leaf ? 1.05 : uMetres > 0.0 ? 1.1 : 0.62);
    if (metal > 0.5) tex.a = 0.88;` : `vec2 flat2 = a.y > max(a.x, a.z) ? vWorld.xz : a.x > a.z ? vWorld.zy : vWorld.xy;
    vec4 tex = texture2D(map, uMetres > 0.0 ? flat2 / uMetres : vUv);
    vec3 paint = pow(tex.rgb, vec3(2.2));
    if (uMetres > 0.0) {
      float lum = dot(tex.rgb, vec3(0.35, 0.5, 0.15)), broad = texture2D(map, flat2 / (uMetres * 5.3)).g;
      paint = uTint * (0.45 + 1.1 * lum) * (0.65 + 0.7 * broad);
    } else {
      // An old summer: nothing is as bright as paint out of the pot.
      float grey = dot(paint, vec3(0.3, 0.55, 0.15));
      paint = leaf ? mix(vec3(grey), paint, 0.55) * vec3(1.0, 0.82, 0.42) * 0.85 : mix(vec3(grey), paint, 0.9) * 0.72;
    }`}
    vec4 s = uFrom * vec4(vWorld + n * 0.05, 1.0);
    vec3 at = s.xyz * 0.5 + 0.5;
    float sun = min(open(tStill, at, 0.0011, 0.0009), open(tMoving, at, 0.0013, 0.0022)), dotted = dot(n, uSun);
    vec3 warm = vec3(4.6, 3.6, 2.2), light = warm * max(dotted, 0.0) * sun;
    // Leaves let some of it through.
    if (leaf) light = warm * sun * (0.2 + 0.75 * max(dotted, 0.0)) + vec3(1.7, 1.5, 0.3) * sun * pow(max(-dot(view, uSun), 0.0), 2.0) * 0.8;
    // Shade is blue from the sky and warm from the grass. It is never dark: there is nothing to hide in.
    light += mix(vec3(0.42, 0.4, 0.2), vec3(0.6, 0.76, 1.08), n.y * 0.5 + 0.5) * 0.7;
    vec3 c = paint * light;
    if (tex.a > 0.86 && tex.a < 0.9) c += warm * sun * pow(max(dot(reflect(-view, n), uSun), 0.0), 30.0) * mix(vec3(0.3), paint * 2.0, 0.7);
    if (uModel > 0.5 && tex.a > 0.93 && tex.a < 0.955) c = vec3(0.004, 0.005, 0.009);
    c = mix(c, haze(-view), 1.0 - exp(-max(far - 6.0, 0.0) * 0.0075));
    gl_FragColor = vec4(film(c), 1.0);
  }
`;

const SKY = /* glsl */ `
  uniform sampler2D uBrush; varying vec3 vDir;
  ${SKY_GLSL}
  void main() {
    vec3 d = normalize(vDir);
    float up = max(d.y, 0.0), m = max(dot(d, uSun), 0.0);
    vec3 c = mix(haze(d), vec3(0.075, 0.16, 0.27), smoothstep(0.0, 0.75, sqrt(up)));
    vec2 q = d.xz / (up + 0.3);
    float cloud = texture2D(uBrush, q * 0.09).r * 0.6 + texture2D(uBrush, q * 0.23 + 0.4).r * 0.4;
    c = mix(c, vec3(1.1, 0.95, 0.76), smoothstep(0.5, 0.78, cloud) * 0.6 * smoothstep(0.04, 0.3, up));
    c += vec3(1.0, 0.8, 0.5) * (pow(m, 40.0) * 0.35 + pow(m, 900.0) * 2.0);
    gl_FragColor = vec4(film(c), 1.0);
  }
`;
const PLACE = 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** Midday, for the king's dreams: a sun, the shadows it throws, and a sky. It reads the same light as the night does, and there it is always full. */
export class Day {
  private readonly shades = [2048, 1024].map((s) => new THREE.WebGLRenderTarget(s, s, { depthTexture: new THREE.DepthTexture(s, s, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  private readonly from = new THREE.OrthographicCamera();
  private readonly plain: THREE.Material;
  private readonly own = { tStill: { value: this.shades[0].depthTexture }, tMoving: { value: this.shades[1].depthTexture }, uFrom: { value: new THREE.Matrix4() }, uSun: { value: SUN } };
  private drawn = false;

  constructor(private readonly shared: Shared, private readonly get: (name: string) => THREE.Texture, private readonly vert: string) {
    this.plain = !PS2 ? new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }) : new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uCards: { value: get('cards') } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D uCards; varying vec2 vUv; void main() { if (vUv.x > 1.5 && texture2D(uCards, vec2((vUv.x - 2.0) / 3.0, vUv.y)).a < 0.42) discard; gl_FragColor = vec4(1.0); }',
    });
  }

  /** For a new dream of this size, in metres. */
  begin(wide: number, deep: number): void {
    const r = Math.hypot(wide, deep) / 2 + 1, c = this.from, mid = new THREE.Vector3(wide / 2, 0, deep / 2);
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 100 });
    c.position.copy(mid).addScaledVector(SUN, 50);
    c.lookAt(mid);
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    this.own.uFrom.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.drawn = false;
  }

  material(map: THREE.Texture, name: string, metres: number, model: boolean): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...this.shared, ...this.own, map: { value: map }, uTint: { value: new THREE.Vector3(...(DAY[name] ?? [0.4, 0.4, 0.4])) }, uMetres: { value: metres }, ...(PS2 ? { ...skin(this.get('kinds'), this.get('cards')), uPalette: { value: +!name } } : {}), uModel: { value: +model }, uFixed: { value: -1 } },
      vertexShader: this.vert, fragmentShader: FRAG, side: metres ? THREE.FrontSide : THREE.DoubleSide,
    });
  }

  sky(): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.SphereGeometry(175, 32, 20), new THREE.ShaderMaterial({ uniforms: { uSun: this.own.uSun, uBrush: { value: this.get('brush') } }, vertexShader: PLACE, fragmentShader: SKY, side: THREE.BackSide, depthWrite: false }));
    m.frustumCulled = false;
    m.renderOrder = -2;
    return m;
  }

  /** Draws the shadows: what stands still only once, and the dreamers every time. */
  cast(gl: THREE.WebGLRenderer, scene: THREE.Scene, sky: THREE.Object3D | null): void {
    const was = scene.background;
    scene.background = null;
    scene.overrideMaterial = this.plain;
    if (sky) sky.visible = false;
    for (const [i, layer] of [0, MOVING].entries()) {
      if (!i && this.drawn) continue;
      this.from.layers.set(layer);
      gl.setRenderTarget(this.shades[i]);
      gl.clear();
      gl.render(scene, this.from);
    }
    this.drawn = true;
    if (sky) sky.visible = true;
    scene.overrideMaterial = null;
    scene.background = was;
  }
}
