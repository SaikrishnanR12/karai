/** The sky: air, sun, moon, stars and clouds, for a real place and time. */
import * as THREE from "../../vendor/three/three.module.min.js";
import { Pass } from "./waves.js";
import { almanac } from "./almanac.js";

const RAD = Math.PI / 180;

const RAYLEIGH = [5.8e-6, 13.5e-6, 33.1e-6], OZONE = [0.65e-6, 1.88e-6, 0.085e-6], MIE = 6e-6;

/** Colour of sunlight after its path through the air. */
export function through(height, haze = 1) {
  const y = Math.max(height, -0.02);
  const mass = 1 / (y + 0.15 * (Math.asin(y) / RAD + 3.885) ** -1.253 || 1e-3);
  const air = Math.min(mass, 38);
  return new THREE.Color(...RAYLEIGH.map((r, i) => Math.exp(-air * (r * 8000 + OZONE[i] * 15000 + MIE * haze * 1200 * 1.1))));
}

export const SKY_UV = /* glsl */ `
vec2 skyUv(vec3 d) { return vec2(atan(d.z, d.x) * 0.159154943 + 0.5, sqrt(clamp(asin(clamp(d.y, 0.0, 1.0)) * 0.636619772, 0.0, 1.0))); }
vec3 skyDir(vec2 uv) { float e = uv.y * uv.y * 1.57079632679, a = (uv.x - 0.5) * 6.28318530718; return vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); }`;

const NOISE = /* glsl */ `
out vec4 color; uniform float uSize;
uvec3 mixUp(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(ivec2 p, int period, int seed) { p = ((p % period) + period) % period; return vec3(mixUp(uvec3(p, seed))) / 4294967295.0; }
float perlin(vec2 p, int period, int seed) {
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f*f*f*(f*(f*6.0-15.0)+10.0); float v[4];
  for (int n = 0; n < 4; n++) { ivec2 o = ivec2(n & 1, n >> 1); float a = rnd(i + o, period, seed).x * 6.2831853; v[n] = dot(vec2(cos(a), sin(a)), f - vec2(o)); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
vec2 worley(vec2 p, int period, int seed) {
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 o = ivec2(x, y); vec2 q = vec2(o) + rnd(i + o, period, seed).xy - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(vec2(a, b));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize; float base = 0.0, w = 0.5, detail = 0.0, dw = 0.5; int f = 4;
  for (int o = 0; o < 6; o++) { base += w * perlin(uv * float(f), f, o); w *= 0.52; f *= 2; }
  float cell = 1.0 - worley(uv * 6.0, 6, 21).x * 0.62 - worley(uv * 13.0, 13, 22).x * 0.3;
  f = 9; for (int o = 0; o < 4; o++) { detail += dw * (1.0 - worley(uv * float(f), f, 30 + o).x); dw *= 0.5; f *= 2; }
  // Foam: a net of thin walls at three sizes, like bubbles on water.
  vec2 bend = vec2(perlin(uv * 8.0, 8, 50), perlin(uv * 8.0, 8, 51)) * 0.10;
  float net = 0.0, nw = 0.55; f = 7;
  for (int o = 0; o < 4; o++) { vec2 c = worley((uv + bend) * float(f), f, 40 + o); net += nw * (1.0 - smoothstep(0.0, 0.34, c.y - c.x)); nw *= 0.62; f = f * 2 + 1; }
  color = vec4(clamp(base * 0.95 + 0.5, 0.0, 1.0) * 0.62 + cell * 0.38, detail, clamp(net, 0.0, 1.0), clamp(base + 0.5, 0.0, 1.0));
}`;

// Cloud shapes: a solid block of noise that repeats, so clouds have real height.
const BLOCK = /* glsl */ `
out vec4 color; uniform float uSlice;
uvec3 mixUp(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(ivec3 p, int period) { p = ((p % period) + period) % period; return vec3(mixUp(uvec3(p) + uvec3(period * 71))) / 4294967295.0; }
float worley(vec3 p, int n) { p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float a = 9.0; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec3 o = ivec3(x, y, z); vec3 q = vec3(o) + rnd(i + o, n) - f; a = min(a, dot(q, q)); } return 1.0 - min(sqrt(a), 1.0); }
float perlin(vec3 p, int n) { p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f*f*f*(f*(f*6.0-15.0)+10.0); float s = 0.0; for (int c = 0; c < 8; c++) { ivec3 o = ivec3(c & 1, (c >> 1) & 1, c >> 2); vec3 w = mix(1.0 - u, u, vec3(o)); s += w.x * w.y * w.z * dot(rnd(i + o, n) * 2.0 - 1.0, f - vec3(o)); } return s; }
void main() {
  vec3 p = vec3(gl_FragCoord.xy / 96.0, uSlice);
  float a = perlin(p, 4) * 0.55 + perlin(p, 8) * 0.28 + perlin(p, 16) * 0.15 + 0.5;
  float w = worley(p, 4) * 0.6 + worley(p, 9) * 0.27 + worley(p, 18) * 0.13;
  color = vec4(clamp(a * 0.45 + w * 0.62, 0.0, 1.0), worley(p, 8) * 0.55 + worley(p, 16) * 0.3 + worley(p, 32) * 0.15, 0.0, 1.0);
}`;

const AIR = /* glsl */ `
${SKY_UV}
uniform vec3 uSun, uMoon; uniform float uHaze, uMoonPower;
out vec4 color;
const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6), BO = vec3(0.65e-6, 1.88e-6, 0.085e-6);
const float R0 = 6371000.0, R1 = 6451000.0;
float toEdge(vec3 p, vec3 d, float r) { float b = dot(p, d), c = dot(p, p) - r * r, h = b * b - c; return h < 0.0 ? -1.0 : -b + sqrt(h); }
bool ground(vec3 p, vec3 d) { float b = dot(p, d), c = dot(p, p) - R0 * R0, h = b * b - c; return h > 0.0 && -b - sqrt(h) > 0.0; }
vec3 loss(vec3 depth) { return exp(-(BR * depth.x + vec3(6.6e-6) * uHaze * depth.y + BO * depth.z)); }
vec3 sampleAir(vec3 p) { float h = length(p) - R0; return vec3(exp(-h / 8000.0), exp(-h / 1200.0), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
vec3 march(vec3 dir, vec3 light) {
  vec3 p = vec3(0.0, R0 + 12.0, 0.0); float end = toEdge(p, dir, R1); vec3 depth = vec3(0.0), sumR = vec3(0.0), sumM = vec3(0.0), many = vec3(0.0);
  float before = 0.0;
  for (int i = 0; i < 22; i++) {
    float t = pow((float(i) + 0.5) / 22.0, 2.2) * end, next = pow((float(i) + 1.0) / 22.0, 2.2) * end, dt = next - before; before = next;
    vec3 q = p + dir * t, a = sampleAir(q); depth += a * dt;
    vec3 seen = loss(depth);
    float dusk = smoothstep(-0.32, 0.12, dot(normalize(q), light));
    many += seen * (BR * a.x + 6e-6 * uHaze * a.y) * dt * dusk * dusk;
    if (!ground(q, light)) {
      vec3 toLight = vec3(0.0); float far = toEdge(q, light, R1) / 7.0;
      for (int j = 0; j < 7; j++) toLight += sampleAir(q + light * (float(j) + 0.5) * far) * far;
      vec3 arrives = seen * loss(toLight); sumR += arrives * a.x * dt; sumM += arrives * a.y * dt;
    }
  }
  float c = dot(dir, light), g = 0.78;
  float phaseR = 0.0596831 * (1.0 + c * c), phaseM = 0.1193662 * ((1.0 - g*g) * (1.0 + c*c)) / ((2.0 + g*g) * pow(1.0 + g*g - 2.0*g*c, 1.5));
  return sumR * BR * phaseR + sumM * 6e-6 * uHaze * phaseM + many * vec3(0.020, 0.026, 0.034) * 1.1;
}
void main() {
  vec3 d = skyDir(gl_FragCoord.xy / vec2(256.0, 128.0));
  vec3 c = march(d, uSun) * 20.0;
  if (uMoonPower > 0.0) c += march(d, uMoon) * 20.0 * uMoonPower * vec3(0.75, 0.88, 1.1);
  c += vec3(0.00035, 0.00050, 0.00085) * (0.6 + 0.8 * exp(-d.y * 5.0));
  color = vec4(c, 1.0);
}`;

export const CLOUDS = /* glsl */ `
uniform sampler2D uNoise, uAir; uniform sampler3D uBlock; uniform vec3 uSun, uMoon, uKey, uKeyColor, uZenith, uGrey; uniform float uCloud, uStorm, uTime, uStars, uMoonLit; uniform vec2 uDrift; uniform int uSteps;
float cloudAt(vec3 p, float detail) {
  vec3 q = p; q.xz += uDrift * uTime;
  float h = clamp((p.y - 900.0) / mix(1300.0, 2600.0, uStorm), 0.0, 1.0);
  float large = textureLod(uNoise, q.xz / 26000.0, 0.0).a;
  float shape = textureLod(uBlock, q / 5200.0, 0.0).r;
  float cover = mix(0.86, 0.34, uCloud) - (large - 0.5) * 0.55;
  // Flat bases, rounded tops.
  float body = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.25, 1.0, h) * 0.9);
  float d = shape * body - cover * mix(0.72, 1.0, h);
  if (d <= 0.0) return 0.0;
  if (detail > 0.0) d -= (1.0 - textureLod(uBlock, q / 1150.0 + vec3(0.0, uTime * 0.002, 0.0), 0.0).g) * 0.17 * detail;
  return clamp(d * 6.0, 0.0, 1.0);
}
vec4 clouds(vec3 dir, float jitter) {
  if (uCloud < 0.02 || dir.y < 0.004) return vec4(0.0, 0.0, 0.0, 1.0);
  float top = 900.0 + mix(1300.0, 2600.0, uStorm), curve = 0.5 / 6371000.0;
  float near = 900.0 / (dir.y + 0.018), far = min(top / (dir.y + 0.018), near + 7000.0), stepSize = (far - near) / float(uSteps);
  vec3 light = vec3(0.0); float seen = 1.0; float mu = dot(dir, uKey);
  float phase = mix(0.0796 * 0.75 / pow(1.5625 - 1.5 * mu * 0.98, 1.5) * 1.6, 0.0796, 0.45) * 12.5663706;
  for (int i = 0; i < uSteps; i++) {
    float t = near + (float(i) + jitter) * stepSize; vec3 p = dir * t; p.y = 900.0 + (p.y + t * 0.018 - 900.0);
    float d = cloudAt(p, 1.0);
    if (d > 0.001) {
      float shade = cloudAt(p + uKey * 160.0, 0.0) * 160.0 + cloudAt(p + uKey * 460.0, 0.0) * 420.0 + cloudAt(p + uKey * 1100.0, 0.0) * 700.0;
      float density = d * mix(0.0045, 0.0085, uStorm);
      float beer = exp(-shade * 0.0058) * 0.72 + exp(-shade * 0.0011) * 0.24;
      float h = clamp((p.y - 900.0) / (top - 900.0), 0.0, 1.0);
      vec3 lit = uKeyColor * beer * phase * 0.115 * (1.0 - exp(-density * 420.0) * 0.45) + uZenith * mix(0.45, 1.15, h) * mix(1.0, 0.42, uStorm);
      float keep = exp(-density * stepSize);
      light += seen * lit * (1.0 - keep); seen *= keep;
      if (seen < 0.02) break;
    }
  }
  // Far clouds sink into the haze.
  float fade = exp(-near * 0.000021);
  return vec4(light * fade, mix(1.0, seen, fade));
}
float starField(vec3 d) {
  vec3 p = d * 190.0, c = floor(p); uvec3 v = uvec3(ivec3(c) + 4096); v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z;
  float r = float(v.x) / 4294967295.0; if (r < 0.9965) return 0.0;
  vec3 at = c + 0.5 + (vec3(float(v.y >> 8u), float(v.z >> 8u), 0.0) / 16777216.0 - 0.5) * 0.5; return smoothstep(0.42, 0.0, length(p - at)) * pow((r - 0.9965) / 0.0035, 4.0);
}
vec3 skyColor(vec3 dir, float jitter, bool discs) {
  vec3 d = normalize(vec3(dir.x, max(dir.y, 0.0), dir.z));
  vec3 c = textureLod(uAir, skyUv(d), 0.0).rgb;
  if (discs) {
    c += uStars * starField(d) * 0.05 * smoothstep(0.0, 0.25, d.y);
    float s = dot(d, uSun); c += uKeyColor * step(0.0, uSun.y + 0.01) * smoothstep(0.999955, 0.999985, s) * 60.0;
    float m = dot(d, uMoon);
    if (m > 0.99994 && uMoonLit > 0.02) {
      vec3 right = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))), up = cross(right, uMoon); vec2 q = vec2(dot(d, right), dot(d, up)) / 0.0105; float r2 = dot(q, q);
      if (r2 < 1.0) { vec3 n = normalize(right * q.x + up * q.y - uMoon * sqrt(1.0 - r2)); c += vec3(1.0, 0.96, 0.88) * 0.30 * smoothstep(-0.05, 0.25, dot(n, uSun)) * (0.75 + 0.5 * textureLod(uNoise, q * 0.12, 0.0).r); }
    }
  }
  // Under heavy cloud the low sky is grey haze, not clear air.
  float veil = smoothstep(0.55, 1.0, uCloud) * exp(-d.y * mix(9.0, 4.0, uStorm));
  vec4 k = clouds(d, jitter);
  // Storm cloud hangs in dark and light folds.
  vec2 fold = d.xz / (d.y + 0.16) * 0.055 + uDrift * uTime * 0.000006;
  float heavy = textureLod(uNoise, fold, 0.0).a * 0.65 + textureLod(uNoise, fold * 3.1, 0.0).a * 0.35;
  vec3 sky = mix(c * k.a + k.rgb, uGrey * mix(0.42, 1.55, smoothstep(0.32, 0.68, heavy)), uStorm * 0.78);
  return mix(sky, uGrey, clamp(veil, 0.0, 1.0));
}`;

export class Sky {
  constructor(renderer) {
    this.renderer = renderer;
    const make = (w, h, more) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, ...more });
    this.noise = make(1024, 1024, { type: THREE.UnsignedByteType, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
    new Pass(NOISE, { uSize: { value: 1024 } }).render(renderer, this.noise);
    this.block = new THREE.WebGL3DRenderTarget(96, 96, 96, { depthBuffer: false });
    Object.assign(this.block.texture, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping });
    const slice = new Pass(BLOCK, { uSlice: { value: 0 } });
    for (let z = 0; z < 96; z++) { slice.material.uniforms.uSlice.value = (z + 0.5) / 96; renderer.setRenderTarget(this.block, z); renderer.render(slice.scene, slice.camera); }
    this.air = make(256, 128);
    this.mirror = make(512, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.round = make(256, 128, { wrapT: THREE.ClampToEdgeWrapping });
    this.round.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.uniforms = {
      uNoise: { value: this.noise.texture }, uBlock: { value: this.block.texture }, uAir: { value: this.air.texture }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) },
      uKey: { value: new THREE.Vector3(0, 1, 0) }, uKeyColor: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uGrey: { value: new THREE.Color() }, uCloud: { value: 0.3 }, uStorm: { value: 0 }, uTime: { value: 0 },
      uStars: { value: 0 }, uMoonLit: { value: 1 }, uDrift: { value: new THREE.Vector2(6, 3) }, uSteps: { value: 26 },
    };
    this.airPass = new Pass(AIR, { uSun: this.uniforms.uSun, uMoon: this.uniforms.uMoon, uHaze: { value: 1 }, uMoonPower: { value: 0 } });
    this.mirrorPass = new Pass(`${SKY_UV}\n${CLOUDS}\nout vec4 color; void main() { color = vec4(skyColor(skyDir(gl_FragCoord.xy / vec2(512.0, 256.0)), 0.5, false), 1.0); }`, { ...this.uniforms, uSteps: { value: 14 } });
    this.roundPass = new Pass(`${SKY_UV}\nuniform sampler2D uMirror; uniform vec3 uWater; out vec4 color; void main() { vec2 uv = gl_FragCoord.xy / vec2(256.0, 128.0); float a = (uv.x - 0.5) * 6.28318530718, e = (uv.y - 0.5) * 3.14159265359; vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); vec3 up = textureLod(uMirror, skyUv(vec3(d.x, abs(d.y), d.z)), 2.0).rgb; color = vec4(d.y >= 0.0 ? up : mix(up * 0.35, uWater, smoothstep(0.0, 0.5, -d.y)), 1.0); }`, { uMirror: { value: this.mirror.texture }, uWater: { value: new THREE.Color(0.02, 0.06, 0.08) } });
    const geometry = new THREE.SphereGeometry(1, 48, 24);
    this.dome = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true,
      vertexShader: `out vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `precision highp float; precision highp int; precision highp sampler3D; ${SKY_UV}\n${CLOUDS}\nin vec3 vDir; layout(location=0) out vec4 color; void main() { float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); color = vec4(skyColor(normalize(vDir), j, true), 1.0); }` }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 10;
  }

  /** Set the place, time and weather. */
  set({ date, latitude, longitude, cloud = 0.3, storm = 0, visibility = 16000, windFrom = 60, windSpeed = 5 }) {
    const u = this.uniforms, a = almanac(date, latitude, longitude);
    u.uSun.value.copy(a.sun); u.uMoon.value.copy(a.moon); u.uMoonLit.value = a.moonLit;
    u.uCloud.value = cloud; u.uStorm.value = storm;
    u.uDrift.value.set(Math.sin(windFrom * RAD), -Math.cos(windFrom * RAD)).multiplyScalar(windSpeed * 1.6);
    const haze = 1 + 6000 / Math.max(visibility, 800);
    const day = THREE.MathUtils.smoothstep(a.sun.y, -0.10, 0.02);
    const moonPower = a.moon.y > -0.02 ? 0.0011 * a.moonLit ** 1.4 : 0;
    this.airPass.material.uniforms.uHaze.value = haze;
    this.airPass.material.uniforms.uMoonPower.value = moonPower;
    const byDay = a.sun.y > -0.03 || moonPower === 0;
    this.byDay = byDay;
    u.uKey.value.copy(byDay ? a.sun : a.moon);
    if (byDay && a.sun.y < 0.0) u.uKey.value.setY(0.0).normalize();
    const key = byDay ? through(a.sun.y, haze).multiplyScalar(20 * THREE.MathUtils.smoothstep(a.sun.y, -0.03, 0.015)) : through(a.moon.y, haze).multiplyScalar(20 * moonPower * 1.3).multiply(new THREE.Color(0.78, 0.9, 1.08));
    u.uKeyColor.value.copy(key);
    u.uStars.value = (1 - THREE.MathUtils.smoothstep(a.sun.y, -0.25, -0.08)) * 0.14;
    this.sunHeight = a.sun.y; this.moonHeight = a.moon.y; this.moonLit = a.moonLit;
    // Light that reaches the sea through the cloud.
    const open = 1 - 0.82 * THREE.MathUtils.smoothstep(cloud, 0.35, 0.95) - 0.12 * storm;
    this.direct = key.clone().multiplyScalar(Math.max(open, 0.04));
    this.airPass.render(this.renderer, this.air);
    this.renderer.setRenderTarget(null);
    const up = this.read(0, 0.75), side = this.read(0.25, 0.4);
    u.uZenith.value.copy(up).lerp(side, 0.4);
    const clear = up.clone().lerp(side, 0.5), light = 0.2126 * clear.r + 0.7152 * clear.g + 0.0722 * clear.b;
    const under = Math.max(cloud - 0.35, 0) / 0.65;
    const through_ = 0.030 * Math.max(u.uKey.value.y, 0.05);
    const grey = new THREE.Color(0.80, 0.98, 1.12).multiplyScalar(light).add(key.clone().multiplyScalar(through_)).multiplyScalar(1 - 0.45 * storm);
    u.uGrey.value.copy(grey);
    u.uZenith.value.lerp(grey, under);
    this.ambient = clear.lerp(grey, under);
    this.day = day;
    this.stale = true;
  }

  read(u, v) {
    const pixel = new Uint16Array(4);
    this.renderer.readRenderTargetPixels(this.air, Math.floor(u * 255), Math.floor(v * 127), 1, 1, pixel);
    return new THREE.Color(...[0, 1, 2].map((i) => THREE.DataUtils.fromHalfFloat(pixel[i])));
  }

  /** Refresh the picture of the sky that the water and boat reflect. */
  update(time, frame) {
    this.uniforms.uTime.value = time;
    if (this.stale || frame % 24 === 0) {
      this.mirrorPass.render(this.renderer, this.mirror);
      if (this.stale || frame % 240 === 0) { this.roundPass.render(this.renderer, this.round); this.round.texture.needsPMREMUpdate = true; }
      this.renderer.setRenderTarget(null);
      this.stale = false;
    }
  }
}
