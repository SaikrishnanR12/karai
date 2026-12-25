/**
 * How close a trip comes to the sea border between India and Sri Lanka, and whether a dead engine could carry the boat over it.
 * The points are the ones both governments signed: Agreement of 26/28 June 1974 (positions 1 to 6), and of 23 March 1976
 * (1 m to 13 m, and 1 b to 6 b). Checked against Marine Regions' boundary database. A guide for planning, never for steering.
 */
import { outAt } from "./places.js";
import { searchAreas } from "./drift.js";
import { Words } from "./words.js";

const d = (deg, min) => deg + min / 60;
/** From the Bay of Bengal, through the Palk Strait, to the Gulf of Mannar. */
export const LINE = Object.freeze([
  [d(11, 26.6), d(83, 22)], [d(11, 16), d(82, 24.4)], [d(11, 2.7), d(81, 56)], [d(10, 41.7), d(81, 2.5)], [d(10, 33), d(80, 46)], [d(10, 8.4), d(80, 9.5)], [d(10, 5.8), d(80, 5)],
  [d(10, 5), d(80, 3)], [d(9, 57), d(79, 35)], [d(9, 40.15), d(79, 22.6)], [d(9, 21.8), d(79, 30.7)], [d(9, 13), d(79, 32)],
  [d(9, 6), d(79, 32)], [d(9, 0), d(79, 31.3)], [d(8, 53.8), d(79, 29.3)], [d(8, 40), d(79, 18.2)], [d(8, 37.2), d(79, 13)], [d(8, 31.2), d(79, 4.7)], [d(8, 22.2), d(78, 55.4)], [d(8, 12.2), d(78, 53.7)],
  [d(7, 35.3), d(78, 45.7)], [d(7, 21), d(78, 38.8)], [d(6, 30.8), d(78, 12.2)], [d(5, 53.9), d(77, 50.7)], [d(5, 0), d(77, 10.6)],
].map(([latitude, longitude]) => Object.freeze({ latitude, longitude })));
const KM = 111.2, NEAR = 100, CLOSE = 10;

/** Kilometres from a point to the nearest part of the line. */
export function toLine(p) {
  const wide = KM * Math.cos((p.latitude * Math.PI) / 180), flat = (q) => [(q.longitude - p.longitude) * wide, (q.latitude - p.latitude) * KM];
  let least = Infinity;
  for (let i = 1; i < LINE.length; i++) {
    const [ax, ay] = flat(LINE[i - 1]), [bx, by] = flat(LINE[i]), dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
    least = Math.min(least, Math.hypot(ax + f * dx, ay + f * dy));
  }
  return least;
}

/** Whether the straight way from one point to another goes over the line. */
export function crosses(a, b) {
  const side = (p, q, r) => (q.longitude - p.longitude) * (r.latitude - p.latitude) - (q.latitude - p.latitude) * (r.longitude - p.longitude);
  let times = 0;
  for (let i = 1; i < LINE.length; i++) { const p = LINE[i - 1], q = LINE[i]; if (side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0) times++; }
  return times % 2 === 1;
}

/** The report of the border lookout. `trip` has leave, back, distance and speed. */
export function border({ place, trip, forecast, clock }) {
  const home = { latitude: place.latitude, longitude: place.longitude }, far = outAt(place, trip.distance), listed = typeof place.out === "number";
  const from = toLine(home), closest = Math.min(from, toLine(far)), over = listed && crosses(home, far), near = Math.min(from, closest) <= NEAR;
  let drift = null;
  if (near && listed && !over) {
    const time = (trip.leave + trip.back) / 2, ride = Math.min((trip.distance / trip.speed) * 3600, (trip.back - trip.leave) / 2), out = trip.distance * Math.min((time - trip.leave) / ride, 1);
    const areas = searchAreas({ hours: forecast.hours, trip: { place, leave: trip.leave, back: trip.back, distance: trip.distance, speed: trip.speed }, known: { ...outAt(place, out), metres: 500, time }, times: [3, 6, 12].map((h) => time + h * 3600).filter((t) => t <= forecast.hours.at(-1).time) });
    const hit = areas.find((a) => crosses(home, a.centre) || a.edge.some((p) => crosses(home, p)));
    if (hit) drift = { stops: time, hours: Math.round((hit.at - time) / 3600) };
  }
  const reach = near && from <= trip.distance, level = over || drift || reach || (near && closest <= CLOSE) ? "care" : "go", km = (x) => (x < 1 ? "1" : String(Math.round(x)));
  const words = (language) => {
    const ta = language === "ta", w = new Words(language, clock);
    if (!near) return ta ? `இலங்கையுடனான கடல் எல்லை சுமார் ${km(from)} கி.மீ தொலைவில் உள்ளது. இந்தப் பயணம் அதற்கு அருகில் போகாது.` : `The sea border with Sri Lanka is about ${km(from)} km away. This trip goes nowhere near it.`;
    const a = over ? (ta ? `நேராக ${trip.distance} கி.மீ போனால் இலங்கைக் கடல் எல்லையைத் தாண்டிவிடுவீர்கள்.` : `Straight out for ${trip.distance} km takes you over the sea border with Sri Lanka.`)
      : ta ? `இலங்கைக் கடல் எல்லை இந்தப் பயணத்திலிருந்து சுமார் ${km(closest)} கி.மீ தொலைவில் உள்ளது.` : `The sea border with Sri Lanka is about ${km(closest)} km from this trip at its closest.`;
    const b = reach && !over ? (ta ? `${trip.distance} கி.மீ போனால் சில திசைகளில் எல்லையை அடையலாம்.` : `In some directions, ${trip.distance} km is enough to reach it.`) : "";
    const c = drift ? (ta ? `${w.hour(drift.stops)} மணிக்கு இயந்திரம் நின்றால், ${drift.hours} மணி நேரத்துக்குள் கடல் உங்களை எல்லைக்கு அப்பால் கொண்டு போகலாம்.` : `If the engine stops at ${w.hour(drift.stops)}, the sea could carry you over it within ${drift.hours} hours.`) : "";
    return [a, b, c, ta ? "இது திட்டமிட மட்டும். கடலில் GPS-ஐப் பாருங்கள்." : "This is for planning only. At sea, watch your GPS."].filter(Boolean).join(" ");
  };
  return { ok: true, duty: "border", level, km_from_harbour: Math.round(from), closest_km: over ? 0 : Math.round(closest), trip_crosses: over, drift_may_cross_within_hours: drift?.hours ?? null, ready_text: { english: words("en"), tamil: words("ta") } };
}
