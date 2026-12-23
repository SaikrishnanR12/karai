/**
 * The wave spectrum: turns a forecast (wave height, period, direction) into the many small
 * waves that make up a real sea. The same formulas run here and on the graphics card, so
 * the boat rides the waves you see.
 *
 * Axes: x points east, z points south, y points up. Directions are where waves come from.
 */
export const G = 9.81;
export const N = 256;
/** Three tiles of sea, from long swell to ripples. Each covers its own range of wave lengths. */
export const PATCHES = [512, 67, 11];
export const BANDS = [0.0001, 0.6, 3.6, 60]; // wave numbers, rad/m

const RAD = Math.PI / 180;

/** Repeatable random numbers, so the same forecast always gives the same sea. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** JONSWAP energy at one frequency, before scaling. */
function jonswap(omega, peak, gamma) {
  const sigma = omega <= peak ? 0.07 : 0.09;
  const r = Math.exp(-((omega - peak) ** 2) / (2 * sigma * sigma * peak * peak));
  return Math.exp(-1.25 * (peak / omega) ** 4) * gamma ** r / omega ** 5;
}

/** Share of the energy that travels at an angle from the main direction. */
function spread(cosine, omega, peak, s0) {
  const ratio = omega / peak;
  const s = Math.max(s0 * (ratio < 1 ? ratio ** 5 : ratio ** -2.5), 0.4);
  const norm = 0.2820948 * Math.sqrt(s + 0.25 + 0.03125 / (s + 0.5));
  return norm * Math.max((1 + cosine) / 2, 0) ** s;
}

/** Energy per unit area of wave-number space for one wave system, before scaling. */
function energy(system, kx, kz) {
  const k = Math.hypot(kx, kz);
  if (k < 1e-6) return 0;
  const omega = Math.sqrt(G * k);
  const cosine = (kx * system.dx + kz * system.dz) / k;
  return jonswap(omega, system.peak, system.gamma) * spread(cosine, omega, system.peak, system.spread) * (0.5 * G / omega) / k;
}

/** One wave system. `from` is in degrees, `height` is the significant wave height in metres. */
function makeSystem({ height, period, from }, gamma, spreadAtPeak) {
  const peak = (2 * Math.PI) / Math.min(Math.max(period, 1.4), 16);
  const system = { peak, gamma, spread: spreadAtPeak, dx: -Math.sin(from * RAD), dz: Math.cos(from * RAD), scale: 0 };
  // Scale so that the drawn waves have exactly the forecast height: height = 4 * sqrt(energy).
  const dk = (2 * Math.PI) / PATCHES[0];
  let sum = 0;
  const reach = Math.ceil(BANDS[1] / dk);
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    if (Math.hypot(i, j) * dk < BANDS[1]) sum += energy(system, i * dk, j * dk) * dk * dk;
  }
  const start = Math.sqrt(G * BANDS[1]), end = Math.sqrt(G * BANDS[3]), steps = 200;
  const ratio = (end / start) ** (1 / steps);
  for (let i = 0, w = start; i < steps; i++, w *= ratio) sum += jonswap(w * Math.sqrt(ratio), peak, gamma) * w * (ratio - 1);
  system.scale = Math.max(height, 0) ** 2 / 16 / Math.max(sum, 1e-12);
  return system;
}

export class Spectrum {
  constructor(seed = 7) {
    const random = seeded(seed);
    this.phases = new Float32Array(N * PATCHES.length * N * 4);
    for (let i = 0; i < this.phases.length; i++) this.phases[i] = random();
    this.set({ wind: { height: 0.4, period: 3, from: 60 }, swell: { height: 0.6, period: 7, from: 90 }, windSpeed: 5 });
  }

  /** Change the sea. The random phases stay, so the water moves smoothly to its new shape. */
  set({ wind, swell, windSpeed }) {
    this.systems = [makeSystem(wind, 3.3, 9), makeSystem(swell, 5, 34)];
    this.windSpeed = windSpeed;
    this.measure();
    this.chooseModes();
  }

  energy(kx, kz) {
    return this.systems[0].scale * energy(this.systems[0], kx, kz) + this.systems[1].scale * energy(this.systems[1], kx, kz);
  }

  /** How steep and how squeezed each tile's waves are. The shader uses it for glitter and foam. */
  measure() {
    this.slope = [0, 0, 0];
    this.squeeze = [0, 0, 0];
    for (const system of this.systems) for (let band = 0; band < 3; band++) {
      const low = Math.max(BANDS[band], 0.004), ratio = (BANDS[band + 1] / low) ** (1 / 80);
      for (let i = 0, k = low; i < 80; i++, k *= ratio) {
        const kc = k * Math.sqrt(ratio), omega = Math.sqrt(G * kc);
        const e = system.scale * jonswap(omega, system.peak, system.gamma) * (0.5 * G / omega) * k * (ratio - 1);
        this.slope[band] += e * kc * kc;
        this.squeeze[band] += e * kc * kc;
      }
    }
  }

  /** The strongest waves, kept on the processor so the boat can feel them. */
  chooseModes(limit = 1100) {
    const modes = [];
    for (let patch = 0; patch < 2; patch++) {
      const dk = (2 * Math.PI) / PATCHES[patch], reach = patch === 0 ? 50 : 38;
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
        const kx = i * dk, kz = j * dk, k = Math.hypot(kx, kz);
        if (k < BANDS[patch] || k >= BANDS[patch + 1]) continue;
        const amplitude = 2 * Math.sqrt(this.energy(kx, kz) * dk * dk / 2);
        if (amplitude > 0.0015) modes.push({ kx, kz, k, amplitude, omega: Math.sqrt(G * k), phase: 2 * Math.PI * this.phaseAt(patch, i, j) });
      }
    }
    modes.sort((a, b) => b.amplitude - a.amplitude);
    // Keep enough of them that what is left out moves the water by only a few centimetres.
    let left = modes.reduce((sum, m) => sum + m.amplitude ** 2 / 2, 0), count = 0;
    while (count < Math.min(limit, modes.length) && left > 0.03 ** 2) left -= modes[count++].amplitude ** 2 / 2;
    this.count = count; this.missed = Math.sqrt(Math.max(left, 0));
    const list = this.list = new Float64Array(count * 6);
    for (let n = 0; n < count; n++) { const m = modes[n]; list.set([m.kx, m.kz, m.omega, m.phase, m.amplitude, 1 / m.k], n * 6); }
  }

  phaseAt(patch, i, j) {
    const x = ((i + N) % N) + patch * N, y = (j + N) % N;
    return this.phases[(y * N * PATCHES.length + x) * 4];
  }

  /** Where the water at rest point (x, z) is at time t. */
  sample(x, z, t, out = { x: 0, y: 0, z: 0 }) {
    let ox = 0, oy = 0, oz = 0; const w = this.list;
    for (let n = 0; n < w.length; n += 6) {
      const angle = w[n] * x + w[n + 1] * z - w[n + 2] * t + w[n + 3], a = w[n + 4], s = Math.sin(angle) * a * w[n + 5];
      oy += Math.cos(angle) * a; ox -= s * w[n]; oz -= s * w[n + 1];
    }
    out.x = ox; out.y = oy; out.z = oz;
    return out;
  }

  /**
   * Water height above a fixed place, allowing for the sideways movement of the water.
   * Pass the same `memory` object each frame for one place, and one look is enough.
   */
  heightAt(x, z, t, memory) {
    const p = memory || { x: 0, y: 0, z: 0 };
    for (let i = memory && memory.warm ? 1 : 4; i > 0; i--) this.sample(x - p.x, z - p.z, t, p);
    p.warm = true;
    return p.y;
  }
}

/** The same spectrum for the graphics card. */
export const SPECTRUM_GLSL = /* glsl */ `
struct WaveSystem { float peak; float gamma; float spread; float scale; vec2 dir; };
uniform WaveSystem uSystems[2];
float energyOf(WaveSystem w, vec2 k2) {
  float k = length(k2);
  float omega = sqrt(9.81 * k);
  float sigma = omega <= w.peak ? 0.07 : 0.09;
  float d = (omega - w.peak) / (sigma * w.peak);
  float q = w.peak / omega;
  float s = exp(-1.25 * q * q * q * q) * pow(w.gamma, exp(-0.5 * d * d)) / pow(omega, 5.0);
  float ratio = omega / w.peak;
  float n = max(w.spread * (ratio < 1.0 ? pow(ratio, 5.0) : pow(ratio, -2.5)), 0.4);
  float norm = 0.2820948 * sqrt(n + 0.25 + 0.03125 / (n + 0.5));
  float c = max((1.0 + dot(k2, w.dir) / k) * 0.5, 0.0);
  return w.scale * s * norm * pow(c, n) * (4.905 / omega) / k;
}`;
