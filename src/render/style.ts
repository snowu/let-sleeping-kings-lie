import * as THREE from 'three';
import { LIGHT_GLSL, Shared } from './ps1';

/** The art directions on trial. `old` is the pixel look the game still ships with. */
export type Style = 'old' | 'mist' | 'paint';

/** Which painted surface stands in for each of the old pictures, and how many metres one covers. 0: it keeps its own place. */
const SURFACES: Record<string, [string, number]> = {
  wall_crypt: ['stone', 3], wall_crypt_b: ['stone', 3], wall_throne: ['panel', 0], floor_throne: ['flags', 4], ceil_throne: ['boards', 3],
  floor_crypt: ['flags', 4], ceil_crypt: ['stone', 4], floor_cave_moss: ['moss', 3], floor_cave: ['grass', 4], floor_mine: ['gravel', 3], floor_boards: ['boards', 2.5],
  door_wood: ['door', 0], door_locked: ['door', 0], wall_mine: ['timber', 0], wall_mine_set: ['timber', 0], wall_emberworks: ['slates', 3], lead: ['slates', 3],
  wall_catacombs: ['plaster', 5], wall_crypt_cracked: ['cracked', 0], wall_crypt_sealed: ['sealed', 0], wall_throne_split: ['sealed', 0], sealed: ['sealed', 0],
  chapel_out: ['ashlar', 3], chapel_ceil: ['ceiling', 4],
  drape: ['drape', 0], column: ['ashlar', 3], mural: ['mural', 0], glass: ['glass', 0], rose: ['rose', 0], palette: ['', 0],
};

const VERT = /* glsl */ `
  attribute float aTall;
  uniform float uModel;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLitAt;
  varying vec2 vUv;
  varying float vTall;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vUv = uv;
    vTall = aTall;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    // Something that moves or stands alone is lit as one, by the floor under it.
    vLitAt = uModel > 0.5 ? vec3(modelMatrix[3].x, floor((modelMatrix[3].y + 0.1) / 3.0) * 3.0, modelMatrix[3].z) : world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform sampler2D uBrush;
  uniform float uModel;
  uniform float uMetres;
  uniform float uPane;
  uniform float uFixed;
  uniform float uMist;
  uniform float uShowLight;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLitAt;
  varying vec2 vUv;
  varying float vTall;
  ${LIGHT_GLSL}

  void main() {
    vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0), a = abs(n);
    vec2 flat2 = a.y > max(a.x, a.z) ? vWorld.xz : a.x > a.z ? vWorld.zy : vWorld.xy;
    vec4 tex = texture2D(map, uMetres > 0.0 ? flat2 / uMetres : vUv, 0.7);
    vec2 lit = seen(vLitAt, n, uModel, vTall);
    float L = uFixed >= 0.0 ? uFixed : lit.x, moon = uFixed >= 0.0 ? 0.0 : lit.x > 0.0 ? min(lit.y / lit.x, 1.0) : 0.0;
    if (uShowLight > 0.5) { gl_FragColor = vec4(vec3(L), 1.0); return; }
    bool glow = uModel > 0.5 && tex.a > 0.96 && tex.a < 0.99;

    // Which way the light comes from: up the slope of the light itself.
    vec2 at = vLitAt.xz;
    float st = clamp(floor((vLitAt.y + 0.05) / 3.0), 0.0, uFloors - 1.0), e = uModel > 0.5 ? 0.45 : 0.6;
    vec2 slope = vec2(grid(at + vec2(e, 0.0), st).r - grid(at - vec2(e, 0.0), st).r, grid(at + vec2(0.0, e), st).r - grid(at - vec2(0.0, e), st).r);
    vec3 from = normalize(vec3(slope.x * 5.0, 0.55, slope.y * 5.0) + vec3(0.25, 0.3, 0.2) * moon);
    // Paint has a surface: lift it a little out of the flat.
    float lum = dot(tex.rgb, vec3(0.35, 0.5, 0.15));
    vec3 px = dFdx(vWorld), py = dFdy(vWorld);
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    float det = dot(px, r1);
    vec3 lift = (dFdx(lum) * r1 + dFdy(lum) * r2) * sign(det) / max(abs(det), 1e-6);
    n = normalize(n - clamp(lift * 0.03, -0.5, 0.5) * smoothstep(9.0, 2.0, length(cameraPosition - vWorld)));
    float facing = dot(n, from);
    vec3 view = normalize(cameraPosition - vWorld);
    float rim = pow(1.0 - max(dot(normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0), view), 0.0), 3.0);

    vec3 c;
    if (uMist > 0.5) {
      // Shadow and mist: things are nearly black. What you see of them is the light on their edges.
      float paint = 0.45 + 0.8 * lum;
      vec3 amber = vec3(0.96, 0.8, 0.58), steel = vec3(0.4, 0.5, 0.56);
      vec3 light = mix(amber, steel, moon) * L * (0.32 + 0.4 * max(facing, 0.0));
      c = paint * (vec3(0.018, 0.023, 0.03) + light * (uModel > 0.5 ? 0.16 : 0.62));
      if (uModel > 0.5) c += rim * mix(amber, steel, moon) * L * 0.4;
      if (uPane > 0.5) c = tex.rgb * vec3(0.16, 0.2, 0.23);
    } else {
      // Painterly: warm light, cool shadow, and brushwork where one meets the other.
      float stroke = texture2D(uBrush, flat2 / 2.6).r - 0.5, wide = texture2D(uBrush, flat2 / 9.0 + 0.3).r - 0.5;
      float s = clamp(L * (0.62 + 0.5 * facing) * (1.0 + stroke * 0.7 + wide * 0.3), 0.0, 1.0);
      vec3 shadow = vec3(0.105, 0.13, 0.215), mid = mix(vec3(0.72, 0.36, 0.24), vec3(0.28, 0.44, 0.6), moon), high = mix(vec3(1.3, 0.98, 0.62), vec3(0.62, 0.86, 1.02), moon);
      vec3 light = s < 0.35 ? mix(shadow, mid, s / 0.35) : mix(mid, high, (s - 0.35) / 0.65);
      vec3 own = tex.rgb * (1.0 + wide * 0.4);
      c = own * light * 1.45;
      // The turned edge of a shape catches a little of the sky.
      if (uModel > 0.5) c += rim * (mix(vec3(0.9, 0.55, 0.3), vec3(0.35, 0.55, 0.75), moon) * L * 0.5 + vec3(0.03, 0.045, 0.075));
      if (uPane > 0.5) c = tex.rgb * vec3(0.3, 0.36, 0.5);
    }
    if (glow) c = tex.rgb * 1.15;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const FLAME = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uShowLight;
  varying vec2 vUv;
  void main() {
    if (uShowLight > 0.5) discard;
    vec2 p = vec2(vUv.x - 0.5, vUv.y);
    float t = uTime * 1.6 + uSeed;
    // A slow lick, not a flicker.
    p.x += (sin(p.y * 7.0 - t * 2.2) * 0.05 + sin(p.y * 12.0 - t * 3.1) * 0.02) * p.y;
    float w = 0.2 * smoothstep(0.0, 0.22, p.y) * pow(max(1.0 - p.y / 0.92, 0.0), 0.75);
    float body = smoothstep(w, w * 0.35, abs(p.x)) * step(0.001, w), core = smoothstep(w * 0.6, 0.0, abs(p.x)) * smoothstep(0.75, 0.1, p.y);
    if (body < 0.04) discard;
    gl_FragColor = vec4(mix(vec3(0.95, 0.36, 0.1), vec3(1.0, 0.9, 0.62), core), body);
  }
`;

export class Stylist {
  readonly uMist = { value: 0 };
  readonly uTime = { value: 0 };
  constructor(private readonly shared: Shared, private readonly get: (name: string) => THREE.Texture) {}

  /** The surface that takes the place of one of the old pictures. */
  surface(tex: string): THREE.ShaderMaterial {
    const [name, metres] = SURFACES[tex] ?? ['stone', 3];
    return this.make(name ? this.get(`style/${name}`) : this.get('palette'), { metres, pane: tex === 'glass' || tex === 'rose' });
  }

  /** For models, which take their colours from the palette. */
  model(fixed = -1): THREE.ShaderMaterial { return this.make(this.get('palette'), { model: true, fixed }); }

  private make(map: THREE.Texture, o: { metres?: number; pane?: boolean; model?: boolean; fixed?: number }): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...this.shared, uMist: this.uMist, map: { value: map }, uBrush: { value: this.get('style/brush') },
        uModel: { value: +!!o.model }, uMetres: { value: o.metres ?? 0 }, uPane: { value: +!!o.pane }, uFixed: { value: o.fixed ?? -1 },
      },
      vertexShader: VERT, fragmentShader: FRAG, side: o.model ? THREE.DoubleSide : THREE.FrontSide,
    });
  }

  flame(seed: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uSeed: { value: seed }, uShowLight: this.shared.uShowLight, map: { value: null }, uFixed: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: FLAME, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
  }

  /** The night: brighter low down, so that roofs and trees stand out against it. */
  sky(moonAt: THREE.Vector3): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { uMist: this.uMist, uMoonAt: { value: moonAt.clone().normalize() }, uBrush: { value: this.get('style/brush') } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uMist; uniform vec3 uMoonAt; uniform sampler2D uBrush; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.0), m = dot(d, uMoonAt), disc = smoothstep(0.99845, 0.9988, m);
          vec2 q = d.xz / (up + 0.22);
          float cloud = texture2D(uBrush, q * 0.11).r * 0.65 + texture2D(uBrush, q * 0.29 + 0.4).r * 0.35;
          vec3 c;
          if (uMist > 0.5) {
            c = mix(vec3(0.36, 0.42, 0.44), vec3(0.06, 0.075, 0.088), smoothstep(-0.02, 0.55, up));
            c += vec3(0.5, 0.56, 0.58) * (pow(max(m, 0.0), 26.0) * 0.32 + pow(max(m, 0.0), 220.0) * 0.4);
            c *= 0.82 + 0.4 * smoothstep(0.3, 0.7, cloud);
            c = mix(c, vec3(0.86, 0.89, 0.87), disc);
          } else {
            c = mix(vec3(0.235, 0.3, 0.38), vec3(0.055, 0.075, 0.17), smoothstep(0.0, 0.6, up));
            c = mix(c, vec3(0.34, 0.34, 0.43), smoothstep(0.47, 0.68, cloud) * (0.75 - up * 0.5));
            c += vec3(0.5, 0.46, 0.34) * pow(max(m, 0.0), 40.0) * 0.5;
            c = mix(c, vec3(0.98, 0.93, 0.76) * (0.85 + 0.3 * texture2D(uBrush, d.xy * 3.0).r), disc);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide, depthWrite: false,
    });
  }

  /** The far towers, sunk in the haze at their feet. */
  far(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { uMist: this.uMist },
      vertexShader: 'varying float vY; varying float vN; void main() { vY = position.y; vN = normal.x * 0.6 + normal.z * 0.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uMist; varying float vY; varying float vN;
        void main() {
          float t = smoothstep(2.0, 48.0, vY);
          vec3 c = uMist > 0.5 ? mix(vec3(0.33, 0.385, 0.405), vec3(0.12, 0.145, 0.16), t) : mix(vec3(0.21, 0.27, 0.35), vec3(0.085, 0.11, 0.19), t) * (1.0 + 0.3 * vN);
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
  }
}

const PASS_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Light in the air. It walks from your eye to whatever you see through the
 * guards' own light grid, and gathers what it finds: a torch glows because the
 * floor round it is lit, and a guard in the way stands black against it.
 */
const AIR = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 uBack;
  uniform vec3 uEye;
  uniform float uMist;
  uniform float uOpen;
  uniform float uTime;
  varying vec2 vUv;
  ${LIGHT_GLSL}
  void main() {
    float z = texture2D(tDepth, vUv).x;
    vec4 w = uBack * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    vec3 to = w.xyz / w.w - uEye;
    float far = length(to), len = min(far, 58.0);
    vec3 dir = to / max(far, 0.001), sum = vec3(0.0);
    float through = 1.0, last = 0.0;
    // Offset by a fixed pattern, so that the steps never show as bands or crawl.
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float thick = uMist > 0.5 ? 0.085 : 0.016;
    for (int i = 0; i < 36; i++) {
      float t = pow((float(i) + jitter) / 36.0, 1.6) * len, dt = pow((float(i) + 1.0) / 36.0, 1.6) * len - last;
      last += dt;
      vec3 p = uEye + dir * t;
      // Beyond the walls the night goes on as it is above them.
      bool inside = p.x > 0.0 && p.z > 0.0 && p.x < uGrid.x && p.z < uGrid.y;
      vec2 lit = grid(clamp(p.xz, vec2(0.3), uGrid - 0.3), inside ? floor((max(p.y, 0.0) + 0.05) / 3.0) : uFloors - 1.0);
      // Your own torch lights the air less than it should, or you would see nothing else.
      lit.r += (uMist > 0.5 ? 0.16 : 0.5) * falloff(length(vec2(length(uHand.xy - p.xz), max(0.0, max(uHandY - p.y, p.y - uHandY - 2.4)))), uHand.z) * uHand.w;
      float roll = 0.75 + 0.35 * sin(p.x * 0.31 + uTime * 0.11) * sin(p.z * 0.27 - uTime * 0.08) + 0.2 * sin(p.x * 0.13 - p.z * 0.17 + uTime * 0.05);
      float low = exp(-max(p.y - 0.4, 0.0) * 0.2), dens = thick * low * roll;
      float warm = max(lit.r - lit.g, 0.0);
      vec3 glow = uMist > 0.5
        ? vec3(0.038, 0.046, 0.052) + uOpen * vec3(0.085, 0.105, 0.115) + vec3(1.0, 0.8, 0.55) * (1.0 - exp(-warm * 1.1)) * 2.1 + vec3(0.46, 0.55, 0.58) * lit.g * 1.7
        : vec3(0.02, 0.028, 0.05) + uOpen * vec3(0.05, 0.075, 0.12) + vec3(1.25, 0.72, 0.36) * warm * 1.3 + vec3(0.3, 0.46, 0.64) * lit.g;
      float keep = exp(-dens * dt);
      sum += through * (1.0 - keep) * glow;
      through *= keep;
    }
    // The sky has its own haze already.
    if (z > 0.99999) through = mix(through, 1.0, 0.6);
    gl_FragColor = vec4(sum, through);
  }
`;

/** The air is worked out at half size, so each pixel only listens to neighbours at its own distance. */
const MERGE = /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tAir; uniform sampler2D tDepth; uniform vec2 uHalf; varying vec2 vUv;
  float away(vec2 uv) { return 0.1 / max(1.0 - texture2D(tDepth, uv).x, 1e-5); }
  void main() {
    vec2 at = vUv / uHalf - 0.5, base = floor(at), f = at - base;
    float here = away(vUv), sum = 0.0;
    vec4 air = vec4(0.0);
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec2 o = vec2(float(i), float(j)), uv = (base + o + 0.5) * uHalf, k = mix(1.0 - f, f, o);
      float w = (k.x * k.y + 0.02) / (0.02 + abs(away(uv) - here) / here);
      air += texture2D(tAir, uv) * w; sum += w;
    }
    air /= sum;
    gl_FragColor = vec4(texture2D(tScene, vUv).rgb * air.a + air.rgb, 1.0);
  }
`;

const BLUR = /* glsl */ `
  uniform sampler2D tMap; uniform vec2 uStep; uniform float uFloor; varying vec2 vUv;
  vec3 tap(vec2 o) { vec3 c = texture2D(tMap, vUv + o).rgb; return max(c - uFloor, 0.0); }
  void main() {
    gl_FragColor = vec4(tap(vec2(0.0)) * 0.227 + (tap(uStep * 1.385) + tap(-uStep * 1.385)) * 0.316 + (tap(uStep * 3.23) + tap(-uStep * 3.23)) * 0.0703, 1.0);
  }
`;

const FINAL = /* glsl */ `
  uniform sampler2D tMap; uniform sampler2D tBloom; uniform vec2 uPx; uniform float uMist; uniform vec4 uFlash; varying vec2 vUv;
  // Kuwahara: each spot leans to the calmest patch beside it, as a loaded brush would. It leans
  // rather than picks, because picking flips from one frame to the next.
  vec3 brushed(vec2 uv) {
    vec3 sum = vec3(0.0); float all = 0.0;
    for (int q = 0; q < 4; q++) {
      vec2 way = vec2(q == 0 || q == 3 ? -1.0 : 1.0, q < 2 ? -1.0 : 1.0);
      vec3 m = vec3(0.0), s = vec3(0.0);
      for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { vec3 c = texture2D(tMap, uv + way * vec2(float(i), float(j)) * uPx).rgb; m += c; s += c * c; }
      m /= 16.0; s = abs(s / 16.0 - m * m);
      float w = 0.004 / (0.004 + s.r + s.g + s.b);
      w *= w; sum += m * w; all += w;
    }
    return sum / all;
  }
  void main() {
    vec3 c = uMist > 0.5 ? texture2D(tMap, vUv).rgb : brushed(vUv);
    c += texture2D(tBloom, vUv).rgb * (uMist > 0.5 ? 0.85 : 0.5);
    c = c / (1.0 + max(c - 0.75, 0.0) * 0.6);
    vec2 q = vUv - 0.5;
    c *= 1.0 - dot(q, q) * (uMist > 0.5 ? 0.85 : 0.45);
    c = mix(c, uFlash.rgb, uFlash.a);
    // Just enough grain to keep dark gradients from banding.
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    gl_FragColor = vec4(c, 1.0);
  }
`;

/** Everything between the drawn scene and the screen, for the new styles. */
export class Finish {
  readonly scene: THREE.WebGLRenderTarget;
  private readonly air: THREE.WebGLRenderTarget;
  private readonly full: THREE.WebGLRenderTarget;
  private readonly soft: THREE.WebGLRenderTarget[];
  private readonly quad: THREE.Mesh;
  private readonly stage = new THREE.Scene();
  private readonly flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mats: Record<'air' | 'merge' | 'blur' | 'final', THREE.ShaderMaterial>;

  constructor(shared: Shared, stylist: Stylist, private readonly w: number, private readonly h: number) {
    const target = (tw: number, th: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.ceil(tw)), Math.max(1, Math.ceil(th)), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    const half = { type: THREE.HalfFloatType };
    this.scene = target(w, h, { depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.air = target(w / 2, h / 2, half);
    this.full = target(w, h, half);
    this.soft = [target(w / 4, h / 4, half), target(w / 4, h / 4, half)];
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: PASS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.mats = {
      air: mat(AIR, { ...shared, uMist: stylist.uMist, uTime: stylist.uTime, tDepth: { value: this.scene.depthTexture }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uOpen: { value: 0 } }),
      merge: mat(MERGE, { tScene: { value: this.scene.texture }, tAir: { value: this.air.texture }, tDepth: { value: this.scene.depthTexture }, uHalf: { value: new THREE.Vector2(1 / this.air.width, 1 / this.air.height) } }),
      blur: mat(BLUR, { tMap: { value: null }, uStep: { value: new THREE.Vector2() }, uFloor: { value: 0 } }),
      final: mat(FINAL, { tMap: { value: this.full.texture }, tBloom: { value: this.soft[0].texture }, uPx: { value: new THREE.Vector2(1.15 / w, 1.15 / h) }, uMist: stylist.uMist, uFlash: { value: new THREE.Vector4() } }),
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.air);
    this.stage.add(this.quad);
  }

  private pass(gl: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    gl.setRenderTarget(to);
    gl.render(this.stage, this.flatCam);
  }

  /** `open` is how much of the sky is over you, from 0 to 1. */
  run(gl: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, open: number, flash: number): void {
    const { air, merge, blur, final } = this.mats;
    air.uniforms.uBack.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    air.uniforms.uEye.value.copy(cam.position);
    air.uniforms.uOpen.value = open;
    this.pass(gl, air, this.air);
    this.pass(gl, merge, this.full);
    let from = this.full.texture;
    // Two rounds, the second wider: a soft glow, not a halo.
    for (const [round, wide] of [1, 2.6].entries()) for (const across of [1, 0]) {
      blur.uniforms.tMap.value = from;
      blur.uniforms.uStep.value.set((across * wide * 4) / this.w, ((1 - across) * wide * 4) / this.h);
      blur.uniforms.uFloor.value = round === 0 && across ? 0.42 : 0;
      const to = this.soft[across];
      this.pass(gl, blur, to);
      from = to.texture;
    }
    final.uniforms.uFlash.value.set(0.35, 0.02, 0.02, flash);
    this.pass(gl, final, null);
  }

  dispose(): void {
    for (const t of [this.scene, this.air, this.full, ...this.soft]) { t.depthTexture?.dispose(); t.dispose(); }
    for (const m of Object.values(this.mats)) m.dispose();
    this.quad.geometry.dispose();
  }
}
