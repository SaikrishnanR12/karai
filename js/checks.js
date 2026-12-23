/**
 * The rules. Plain numbers in, plain numbers out: no page, no network and no AI.
 * The words for people are in words.js. Where a limit comes from is in SOURCES.
 */
import { almanac } from "./sea/almanac.js";

/** Limits for a small open boat. Each has a "take care" value and a "don't go" value. */
export const LIMITS = Object.freeze({
  wind: { care: 29, stay: 35, unit: "km/h" }, // force 5 begins; IMD's lowest fishermen's warning band begins
  gust: { care: 40, stay: 50, unit: "km/h" }, // below, and at the top of, force 6
  wave: { stay: 2, unit: "m" },
  steep: { care: 0.04 },
  visibility: { care: 4000, stay: 1000, unit: "m" },
  cape: { care: 2500, unit: "J/kg" },
  storm: { care: 1000, stay: 500, unit: "km" },
  current: { care: 0.5, unit: "m/s" },
  rise: { care: 12, hours: 3, unit: "km/h" },
});

export const SOURCES = Object.freeze({
  mca: { name: "UK Maritime and Coastguard Agency, stability guidance for small commercial vessels", url: "https://assets.publishing.service.gov.uk/media/6697d3ba0808eaf43b50d15f/197-070_MCA_Stability_PV.pdf" },
  imd: { name: "India Meteorological Department, fishermen's warnings", url: "https://rsmcnewdelhi.imd.gov.in/fishermen-warning.php" },
  own: { name: "Karai's own cautious choice" },
});

const LEVELS = ["go", "care", "stay"];
const G = 9.81;
/** The highest single wave to expect among about a thousand, from the forecast height. */
export const HIGHEST = 1.86;
/** How steep the sea is: height over the length a wave of this period has in deep water. */
export const steepness = (height, period) => (2 * Math.PI * height) / (G * Math.max(period, 1) ** 2);
const apart = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const round = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;

/** 0 to 1 is fine, 1 to 2 asks for care, and 2 or more means don't go. */
function score(value, care, stay) {
  if (value < care) return Math.max(value / care, 0);
  return stay === undefined ? 1 + Math.min((value - care) / care, 0.9) : value < stay ? 1 + (value - care) / (stay - care) : 1 + value / stay;
}

/** Every check that can be made from one forecast hour. */
export function checkHour(hour, boat) {
  const L = LIMITS, highest = hour.wave * HIGHEST, seas = hour.waves?.length ? hour.waves : [{ height: hour.wave, period: hour.period }];
  // One centre may forecast lower waves that are steeper, so each centre's sea is tried.
  const steep = seas.filter((s) => steepness(s.height, s.period) >= L.steep.care), breaker = Math.max(0, ...steep.map((s) => s.height * HIGHEST)), breaking = breaker >= boat.beam;
  const list = [
    { id: "wind", score: Math.max(score(hour.wind, L.wind.care, L.wind.stay), score(hour.gust, L.gust.care, L.gust.stay)), wind: round(hour.wind, 0), gust: round(hour.gust, 0), from: round(hour.windFrom, 0) },
    { id: "waves", score: 0, wave: round(hour.wave), highest: round(highest), beam: boat.beam, breaking },
  ];
  const w = list[1];
  // A wave taller than the boat is wide can roll her over if it breaks on her side.
  const care = Math.min(boat.beam / HIGHEST, L.wave.stay * 0.8);
  w.score = score(hour.wave, care, L.wave.stay);
  if (breaking) w.score = Math.max(w.score, 1 + breaker / boat.beam);
  if (hour.thunder > 1) list.push({ id: "thunder", score: 2.4, centres: hour.thunder });
  else if (hour.thunder === 1 || (hour.cape ?? 0) >= L.cape.care) list.push({ id: "thunder", score: 1.4, centres: hour.thunder });
  if (hour.visibility !== null && hour.visibility < L.visibility.care) list.push({ id: "visibility", score: hour.visibility < L.visibility.stay ? 2.2 : 1.3, km: round(hour.visibility / 1000) });
  if (hour.current >= L.current.care && hour.wind >= 15 && apart(hour.windFrom, hour.currentTo) < 50) list.push({ id: "against", score: 1.3, current: round(hour.current * 3.6) });
  return list.map((c) => ({ ...c, level: LEVELS[Math.min(Math.floor(c.score), 2)] }));
}

export const hourScore = (hour, boat) => Math.max(...checkHour(hour, boat).map((c) => c.score));

/** Is it dark, and is there a moon? */
export function lightAt(time, { latitude, longitude }) {
  const sky = almanac(new Date(time * 1000), latitude, longitude);
  return { dark: sky.sun.y < -0.105, sun: sky.sun.y, moon: sky.moon.y > 0.05 && sky.moonLit > 0.25, lit: sky.moonLit };
}

/** Check one trip. Returns the answer, the reasons with the worst first, and when to turn for home. */
export function checkTrip({ hours, storms, point }, trip) {
  const { leave, back, boat, distance, speed } = trip;
  const first = hours[0]?.time, last = hours.at(-1)?.time;
  if (!(back > leave)) return { ok: false, field: "back", reason: "The time back must be after the time out." };
  if (!hours.length || leave < first || back >= last + 3600) return { ok: false, code: "outside", field: "leave", reason: "The forecast does not reach that far. Choose a trip inside the next four days." };
  // Part of an hour counts as the whole hour.
  const used = hours.filter((h) => h.time > leave - 3600 && h.time < back + 1);
  // A missing hour could hide the worst one, so there is no answer without all of them.
  if (used[0].time > leave || used.at(-1).time <= back - 3600 || used.some((h, i) => i && h.time - used[i - 1].time > 3600)) return { ok: false, code: "gap", field: "leave", reason: "Part of the forecast is missing during this trip, so there is no answer." };
  const worst = new Map();
  for (const hour of used) for (const c of checkHour(hour, boat)) if (!worst.has(c.id) || c.score > worst.get(c.id).score) worst.set(c.id, { ...c, time: Math.max(hour.time, leave) });
  const wind = worst.get("wind");
  wind.wind = round(Math.max(...used.map((h) => h.wind)), 0); wind.gust = round(Math.max(...used.map((h) => h.gust)), 0);
  // A sea that changes while you are out is a danger of its own.
  for (let i = 0; i < used.length; i++) for (let j = i + 1; j <= i + LIMITS.rise.hours && j < used.length; j++) {
    const rise = used[j].wind - used[i].wind, turned = apart(used[j].windFrom, used[i].windFrom);
    if (rise >= LIMITS.rise.care && used[j].wind >= 20 && !(worst.get("rising")?.by >= rise)) worst.set("rising", { id: "rising", score: 1.2, level: "care", by: round(rise, 0), wind: round(used[j].wind, 0), time: used[j].time });
    if (turned >= 90 && Math.min(used[i].wind, used[j].wind) >= 15 && !worst.has("shift")) worst.set("shift", { id: "shift", score: 1.2, level: "care", from: round(used[i].windFrom, 0), to: round(used[j].windFrom, 0), time: used[j].time });
  }
  const storm = storms?.[0];
  if (storm && storm.km < LIMITS.storm.care) worst.set("storm", { id: "storm", score: storm.km < LIMITS.storm.stay ? 2.8 : 1.6, level: storm.km < LIMITS.storm.stay ? "stay" : "care", name: storm.name, km: storm.km, time: leave });
  if (!Array.isArray(storms)) worst.set("storms_unread", { id: "storms_unread", score: 1.1, level: "care", time: leave });
  const dark = used.filter((h) => lightAt(Math.max(h.time, leave), point).dark).length;
  const checks = [...worst.values()].sort((a, b) => b.score - a.score);
  const top = Math.max(...checks.map((c) => c.score));
  const answer = checks.some((c) => c.level === "stay") ? "stay" : checks.some((c) => c.level === "care") ? "care" : "go";
  const spread = used.reduce((most, h) => { const v = h.winds.map((w) => w.speed), d = Math.max(...v) - Math.min(...v); return d > most.gap ? { gap: d, low: Math.min(...v), high: Math.max(...v), time: h.time, centre: h.windCentre, count: v.length } : most; }, { gap: -1 });
  const home = distance / speed; // hours
  // The first bad hour, during the trip or in the hours after it.
  const bad = hours.find((h) => h.time > leave && hourScore(h, boat) >= 2);
  const turn = bad && bad.time < back + 6 * 3600 ? { bad: bad.time, start: Math.floor((bad.time - home * 3600) / 900) * 900 } : null;
  return {
    ok: true, answer, score: round(top, 2), checks, dark_hours: dark, hours_home: round(home),
    turn: turn && turn.start > leave && turn.start < back ? turn : null,
    missing: ["current", "visibility"].filter((k) => used.some((h) => h[k] === null)),
    centres: spread.gap >= 0 ? { ...spread, gap: round(spread.gap, 0), low: round(spread.low, 0), high: round(spread.high, 0) } : null,
    storms_known: Array.isArray(storms),
    worst: { wind: round(Math.max(...used.map((h) => h.wind)), 0), gust: round(Math.max(...used.map((h) => h.gust)), 0), wave: round(Math.max(...used.map((h) => h.wave))), highest: round(Math.max(...used.map((h) => h.wave)) * HIGHEST) },
  };
}

/** The best times to leave for a trip of this many hours, best first. */
export function findWindows(forecast, trip, { hours: length, from, to, daylight = false, count = 3 } = {}) {
  const span = (length ?? (trip.back - trip.leave) / 3600) * 3600, found = [];
  for (const hour of forecast.hours) {
    if (hour.time < (from ?? forecast.read) || hour.time > (to ?? Infinity) || hour.time + span > forecast.hours.at(-1).time) continue;
    const r = checkTrip(forecast, { ...trip, leave: hour.time, back: hour.time + span });
    if (!r.ok || (daylight && r.dark_hours)) continue;
    found.push({ leave: hour.time, back: hour.time + span, answer: r.answer, score: r.score, wind: r.worst.wind, wave: r.worst.wave, dark_hours: r.dark_hours, main: r.checks[0].id });
  }
  // The soonest trip matters most, as long as the answer is as good as it gets.
  const rank = { go: 0, care: 1, stay: 2 }, best = Math.min(...found.map((f) => rank[f.answer]));
  const good = found.filter((f) => rank[f.answer] === best && f.answer !== "stay"), chosen = [];
  for (const f of good) if (!chosen.some((c) => Math.abs(c.leave - f.leave) < Math.max(span, 3 * 3600)) && chosen.length < count) chosen.push(f);
  return { searched: found.length, best: found.length ? LEVELS[best] : null, times: chosen };
}
