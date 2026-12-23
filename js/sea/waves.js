/** Runs the wave spectrum on the graphics card and returns textures of the moving sea surface. */
import * as THREE from "../../vendor/three/three.module.min.js";
import { N, PATCHES, BANDS, SPECTRUM_GLSL } from "./spectrum.js";

const VERTEX = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;`;

/** Draws one full-screen triangle into a target. */
export class Pass {
  constructor(fragment, uniforms) {
    this.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: `${HEAD}\n${VERTEX}`, fragmentShader: `${HEAD}\n${fragment}`, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.camera = new THREE.Camera();
  }
  render(renderer, target) {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }
}

const target = (width, height, options) => new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, ...options });

export class Waves {
  constructor(renderer, spectrum) {
    this.renderer = renderer;
    this.spectrum = spectrum;
    const width = N * PATCHES.length;
    this.phases = new THREE.DataTexture(spectrum.phases, width, N, THREE.RGBAFormat, THREE.FloatType);
    this.phases.needsUpdate = true;
    this.start = target(width, N);
    this.work = [target(width, N, { count: 2 }), target(width, N, { count: 2 })];
    const filtered = { count: 2, type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 };
    this.result = PATCHES.map(() => [target(N, N, filtered), target(N, N, filtered)]);
    this.flip = 0;
    this.choppy = 1.0;

    const common = `
      const int N = ${N};
      const float PATCH[3] = float[3](${PATCHES.map((p) => p.toFixed(1)).join(",")});
      const float BAND[4] = float[4](${BANDS.map((b) => b.toFixed(5)).join(",")});
      vec2 waveNumber(ivec2 cell, int tile) { ivec2 n = ivec2(cell.x < N/2 ? cell.x : cell.x - N, cell.y < N/2 ? cell.y : cell.y - N); return vec2(n) * 6.28318530718 / PATCH[tile]; }`;

    this.startPass = new Pass(/* glsl */ `
      ${SPECTRUM_GLSL} ${common}
      uniform sampler2D uPhases; out vec4 color;
      vec2 amplitude(vec2 k2, int tile, ivec2 cell) {
        float k = length(k2);
        if (k < BAND[tile] || k >= BAND[tile + 1]) return vec2(0.0);
        float dk = 6.28318530718 / PATCH[tile];
        float a = sqrt((energyOf(uSystems[0], k2) + energyOf(uSystems[1], k2)) * dk * dk * 0.5);
        float p = 6.28318530718 * texelFetch(uPhases, ivec2(cell.x + tile * N, cell.y), 0).r;
        return a * vec2(cos(p), sin(p));
      }
      void main() {
        ivec2 at = ivec2(gl_FragCoord.xy); int tile = at.x / N; ivec2 cell = ivec2(at.x % N, at.y);
        vec2 k2 = waveNumber(cell, tile);
        ivec2 other = ivec2((N - cell.x) % N, (N - cell.y) % N);
        color = vec4(amplitude(k2, tile, cell), amplitude(-k2, tile, other));
      }`, { uPhases: { value: this.phases }, uSystems: { value: [] } });

    this.movePass = new Pass(/* glsl */ `
      ${common}
      uniform sampler2D uStart; uniform float uTime;
      layout(location=0) out vec4 a; layout(location=1) out vec4 b;
      vec2 mul(vec2 p, vec2 q) { return vec2(p.x*q.x - p.y*q.y, p.x*q.y + p.y*q.x); }
      vec2 I(vec2 v) { return vec2(-v.y, v.x); }
      void main() {
        ivec2 at = ivec2(gl_FragCoord.xy); int tile = at.x / N; ivec2 cell = ivec2(at.x % N, at.y);
        vec2 k2 = waveNumber(cell, tile); float k = max(length(k2), 1e-5);
        vec4 s = texelFetch(uStart, at, 0);
        float w = mod(sqrt(9.81 * k) * uTime, 6.28318530718); vec2 e = vec2(cos(w), sin(w));
        vec2 h = mul(s.xy, vec2(e.x, -e.y)) + mul(vec2(s.z, -s.w), e);
        vec2 ih = I(h);
        vec2 dx = ih * k2.x / k, dz = ih * k2.y / k;
        vec2 sx = ih * k2.x, sz = ih * k2.y;
        vec2 dxx = -h * k2.x * k2.x / k, dzz = -h * k2.y * k2.y / k, dxz = -h * k2.x * k2.y / k;
        a = vec4(dx + I(dz), h + I(dxz));
        b = vec4(sx + I(sz), dxx + I(dzz));
      }`, { uStart: { value: this.start.texture }, uTime: { value: 0 } });

    this.fftPass = new Pass(/* glsl */ `
      const int N = ${N};
      uniform sampler2D uA, uB; uniform int uSize; uniform bool uAcross;
      layout(location=0) out vec4 a; layout(location=1) out vec4 b;
      vec4 mul(vec2 w, vec4 v) { return vec4(w.x*v.x - w.y*v.y, w.x*v.y + w.y*v.x, w.x*v.z - w.y*v.w, w.x*v.w + w.y*v.z); }
      void main() {
        ivec2 at = ivec2(gl_FragCoord.xy); int tile = at.x / N; int i = uAcross ? at.x % N : at.y;
        int r = i % (2 * uSize), k = r % uSize, j = (i / (2 * uSize)) * uSize + k;
        float angle = 3.14159265359 * float(k) / float(uSize);
        vec2 w = vec2(cos(angle), sin(angle)) * (r < uSize ? 1.0 : -1.0);
        ivec2 p = uAcross ? ivec2(tile * N + j, at.y) : ivec2(at.x, j);
        ivec2 q = uAcross ? ivec2(tile * N + j + N / 2, at.y) : ivec2(at.x, j + N / 2);
        a = texelFetch(uA, p, 0) + mul(w, texelFetch(uA, q, 0));
        b = texelFetch(uB, p, 0) + mul(w, texelFetch(uB, q, 0));
      }`, { uA: { value: null }, uB: { value: null }, uSize: { value: 1 }, uAcross: { value: true } });

    // Result A: sideways x, height, sideways z, foam. Result B: slope x, slope z, squeeze x, squeeze z.
    this.finishPass = new Pass(/* glsl */ `
      const int N = ${N};
      uniform sampler2D uA, uB, uBefore; uniform int uTile; uniform float uChoppy, uFoamAt, uFade, uGain;
      layout(location=0) out vec4 a; layout(location=1) out vec4 b;
      void main() {
        ivec2 cell = ivec2(gl_FragCoord.xy), at = ivec2(cell.x + uTile * N, cell.y);
        vec4 p = texelFetch(uA, at, 0), q = texelFetch(uB, at, 0);
        float fold = (1.0 + uChoppy * q.z) * (1.0 + uChoppy * q.w) - uChoppy * uChoppy * p.w * p.w;
        float before = texelFetch(uBefore, cell, 0).a;
        float foam = max(before * uFade, clamp((uFoamAt - fold) * uGain, 0.0, 1.0));
        a = vec4(p.x * uChoppy, p.z, p.y * uChoppy, foam);
        b = q;
      }`, { uA: { value: null }, uB: { value: null }, uBefore: { value: null }, uTile: { value: 0 }, uChoppy: { value: 1 }, uFoamAt: { value: 0 }, uFade: { value: 1 }, uGain: { value: 4 } });
    this.apply();
  }

  /** Copy a changed spectrum to the graphics card. */
  apply() {
    this.startPass.material.uniforms.uSystems.value = this.spectrum.systems.map((s) => ({ peak: s.peak, gamma: s.gamma, spread: s.spread, scale: s.scale, dir: new THREE.Vector2(s.dx, s.dz) }));
    this.startPass.render(this.renderer, this.start);
    this.renderer.setRenderTarget(null);
    // Share of the sea covered by white water, from Monahan and O'Muircheartaigh (1980).
    const cover = Math.min(3.84e-6 * this.spectrum.windSpeed ** 3.41, 0.3);
    this.cover = cover;
    const t = Math.sqrt(-2 * Math.log(Math.max(cover * 0.45, 1e-7)));
    this.tail = t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
  }

  update(time, dt) {
    const r = this.renderer, u = this.fftPass.material.uniforms;
    this.movePass.material.uniforms.uTime.value = time;
    this.movePass.render(r, this.work[0]);
    let from = 0;
    for (const across of [true, false]) for (let size = 1; size < N; size *= 2) {
      u.uA.value = this.work[from].textures[0];
      u.uB.value = this.work[from].textures[1];
      u.uSize.value = size;
      u.uAcross.value = across;
      this.fftPass.render(r, this.work[1 - from]);
      from = 1 - from;
    }
    const next = 1 - this.flip, f = this.finishPass.material.uniforms;
    f.uA.value = this.work[from].textures[0];
    f.uB.value = this.work[from].textures[1];
    f.uChoppy.value = this.choppy;
    PATCHES.forEach((_, tile) => {
      f.uTile.value = tile;
      f.uBefore.value = this.result[tile][this.flip].textures[0];
      const sigma = Math.sqrt(this.spectrum.squeeze[tile]) * this.choppy;
      f.uFoamAt.value = 1 - this.tail * sigma;
      f.uGain.value = 1.6 / Math.max(sigma, 0.02);
      f.uFade.value = Math.exp(-dt / [3.2, 1.6, 0.5][tile]);
      this.finishPass.render(r, this.result[tile][next]);
    });
    this.flip = next;
    r.setRenderTarget(null);
  }

  textures(tile) { return this.result[tile][this.flip].textures; }
}
