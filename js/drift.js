/**
 * Where a boat with a dead engine may have drifted. It launches a few hundred imagined boats, each
 * failing at a different moment of the planned trip, and lets the forecast wind and current carry them.
 * The area that holds nine in ten of them is where to look first. It is an estimate, never a position.
 */
import { outAt } from "./places.js";

/** Drift as a part of the wind's speed, from sea trials of small open skiffs: 7.7% with one person, 4.4% with thirteen. */
export const LEEWAY = { empty: 0.0771, full: 0.044 };
const RAD = Math.PI / 180, KM = 111.2;

/** The forecast hour closest to a moment. Forecast hours are one hour apart. */
const hourNear = (hours, time) => hours[Math.max(0, Math.min(hours.length - 1, Math.round((time - hours[0].time) / 3600)))];

/** The same trip always gives the same area. */
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** East and north of a point, in km, and back. */
const flat = (o, p) => [(p.longitude - o.longitude) * KM * Math.cos(o.latitude * RAD), (p.latitude - o.latitude) * KM];
const round = (o, [x, y]) => ({ latitude: o.latitude + y / KM, longitude: o.longitude + x / (KM * Math.cos(o.latitude * RAD)) });

/** Kilometres and compass direction from one point to another. */
export function wayTo(from, to) { const [x, y] = flat(from, to); return { km: Math.hypot(x, y), bearing: (Math.atan2(x, y) / RAD + 360) % 360 }; }

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return p.length < 3 ? p : [...half(p), ...half([...p].reverse())];
}

/**
 * `trip` has place, leave, back, distance and speed. `known` is the last real position, when there is one.
 * Returns the area at each of the `times`.
 */
export function searchAreas({ hours, trip, times, known = null, people = null, count = 300 }) {
  const { place, leave, back, distance, speed } = trip, home = { latitude: place.latitude, longitude: place.longitude }, next = dice(Math.round(leave / 60) + count);
  const out = typeof place.out === "number" ? [Math.sin(place.out * RAD), Math.cos(place.out * RAD)] : null;
  const usual = people ? LEEWAY.empty + (LEEWAY.full - LEEWAY.empty) * Math.min((people - 1) / 12, 1) : null;
  const boats = Array.from({ length: count }, () => {
    const boat = { rate: usual ? usual + (next() - 0.5) * 0.015 : LEEWAY.full + next() * (LEEWAY.empty - LEEWAY.full), turn: (next() - 0.5) * 50, centre: next(), flow: 0.7 + next() * 0.6, ashore: false };
    if (known) { const a = next() * 2 * Math.PI, r = Math.sqrt(next()) * Math.max(known.metres || 50, 50) / 1000, [x, y] = flat(home, known); return { ...boat, from: known.time, at: [x + r * Math.sin(a), y + r * Math.cos(a)] }; }
    // The engine can stop at any moment: on the way out, over the nets, or on the way home.
    const stops = leave + next() * (back - leave), ride = Math.min((distance / speed) * 3600, (back - leave) / 2), far = distance * Math.min((stops - leave) / ride, (back - stops) / ride, 1);
    const spot = out ? outAt({ ...home, out: place.out + (next() - 0.5) * 50 }, far) : home;
    return { ...boat, from: stops, at: flat(home, spot) };
  });
  const start = Math.min(...boats.map((b) => b.from)), wanted = [...times].sort((a, b) => a - b), areas = [];
  let time = start;
  const step = (to) => {
    const h = hourNear(hours, (time + to) / 2);
    for (const b of boats) {
      const lasts = Math.max(0, to - Math.max(time, b.from)) / 3600;
      if (!lasts || b.ashore) continue;
      const wind = h.winds?.length ? h.winds[Math.floor(b.centre * h.winds.length)].speed : h.wind, away = (h.windFrom + 180 + b.turn) * RAD, blown = wind * b.rate * lasts;
      const flow = (h.current || 0) * 3.6 * b.flow * lasts, to2 = (h.currentTo || 0) * RAD;
      b.at = [b.at[0] + blown * Math.sin(away) + flow * Math.sin(to2), b.at[1] + blown * Math.cos(away) + flow * Math.cos(to2)];
      // The shore is taken as a straight line through the harbour.
      if (out && b.at[0] * out[0] + b.at[1] * out[1] < 0) b.ashore = true;
    }
    time = to;
  };
  for (const at of wanted) {
    while (time < at) step(Math.min(time + 1800, at));
    const live = boats.filter((b) => b.from <= at).map((b) => b.at);
    if (!live.length) continue;
    const mid = [0, 1].map((i) => live.reduce((s, p) => s + p[i], 0) / live.length), near = live.map((p) => [Math.hypot(p[0] - mid[0], p[1] - mid[1]), p]).sort((a, b) => a[0] - b[0]), most = near.slice(0, Math.max(3, Math.ceil(near.length * 0.9)));
    const centre = round(home, mid);
    areas.push({ at, centre, within: Math.max(1, most.at(-1)[0]), edge: hull(most.map(([, p]) => p)).map((p) => round(home, p)), ashore: boats.filter((b) => b.ashore).length / boats.length, ...wayTo(home, centre), beyond: at > hours.at(-1).time });
  }
  return areas;
}
