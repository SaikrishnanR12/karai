/**
 * The answers this site gives to anyone: its own agents, and agents on other websites.
 * They take a place and a trip, read the forecast, and return numbers. They never see a page.
 */
import { PLACES, distanceKm, outAt } from "./places.js";
import { Clock } from "./clock.js";
import { loadForecast } from "./forecast.js";
import { checkTrip, findWindows, HIGHEST } from "./checks.js";
import { Words } from "./words.js";
import { searchAreas } from "./drift.js";

export const RANGES = Object.freeze({
  boat_length: { min: 3, max: 15, text: "Boat length in metres." },
  boat_width: { min: 0.8, max: 5, text: "Boat width at its widest, in metres." },
  distance: { min: 0.5, max: 40, text: "How far out the boat goes, in kilometres." },
  speed: { min: 3, max: 45, text: "How fast the boat travels, in km/h." },
});
export const USUAL = Object.freeze({ boat_length: 7.6, boat_width: 1.98, distance: 15, speed: 11 });

const NOTE = "This is a forecast check, not an official warning. The person must also check their weather service's fishermen's warning.";
const kept = new Map();

/** One forecast per position, read again after 20 minutes. */
export function forecastFor(place, distance) {
  const point = outAt(place, distance), key = `${point.latitude},${point.longitude}`, old = kept.get(key);
  if (old && Date.now() - old.at < 20 * 60000) return old.promise;
  const promise = loadForecast(point);
  kept.set(key, { at: Date.now(), promise });
  promise.then((r) => { if (!r.ok) kept.delete(key); }, () => kept.delete(key));
  return promise;
}

export function placeSchema() {
  return {
    place: { type: "string", enum: Object.keys(PLACES), description: "A listed harbour." },
    latitude: { type: "number", minimum: -75, maximum: 75, description: "Degrees north, at sea. Only without place." },
    longitude: { type: "number", minimum: -180, maximum: 180, description: "Degrees east, at sea. Only without place." },
  };
}
export const rangeSchema = () => Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, { type: "number", minimum: r.min, maximum: r.max, description: `${r.text} Leave it out unless the person said it.` }]));
export const timeSchema = (text) => ({ type: "string", minLength: 1, maxLength: 24, description: `${text} Harbour's local time: "tomorrow 04:00", "today 16:00", "9 am", or a date such as 2026-12-24T04:00.` });

export function placeFrom({ place, latitude, longitude }) {
  if (place !== undefined) return PLACES[place] || null;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  return { id: null, latitude, longitude, name: `${latitude}, ${longitude}`, tamil: `${latitude}, ${longitude}` };
}

const inBoth = (clock, say) => ({ english: say(new Words("en", clock)), tamil: say(new Words("ta", clock)) });

/** Make a checked result easy for an agent to read. `ready_text` is the answer in the site's own words, so a weak model need not write it. */
export function forAgents(result, clock, { place, plan, now, past = false }) {
  if (!result.ok) return result;
  const at = (s) => clock.local(s);
  return {
    ok: true, answer: { go: "you can go", care: "take care", stay: "don't go" }[result.answer],
    ready_text: inBoth(clock, (w) => `${past ? `${w.t.past} ` : ""}${w.spoken(result, plan, now, place)}`),
    checks: result.checks.map(({ score, time, level, ...c }) => ({ ...c, result: { go: "within the limits", care: "take care", stay: "don't go" }[level], ...(time ? { at: at(time) } : {}) })), worst_values: { wind_kmh: result.worst.wind, gust_kmh: result.worst.gust, wave_m: result.worst.wave, highest_wave_m: result.worst.highest },
    hours_in_the_dark: result.dark_hours, hours_to_get_home: result.hours_home,
    // On a day not to go, a time to turn for home would only sound like leave to try.
    ...(result.turn ? { too_rough_from: at(result.turn.bad), ...(result.answer !== "stay" ? { start_for_home_by: at(result.turn.start) } : {}) } : {}),
    ...(result.centres ? { weather_centres: { compared: result.centres.count, lowest_wind_kmh: result.centres.low, highest_wind_kmh: result.centres.high, at: at(result.centres.time), used: "the highest" } } : {}),
    cyclone_list_read: result.storms_known, ...(result.missing.length ? { not_checked_no_data: result.missing } : {}), note: NOTE,
  };
}

async function open(args) {
  const place = placeFrom(args);
  if (!place) return { ok: false, field: "place", reason: "Give a listed place, or both a latitude and a longitude at sea." };
  const boat = { ...USUAL, ...Object.fromEntries(Object.keys(RANGES).filter((k) => args[k] !== undefined).map((k) => [k, args[k]])) };
  const forecast = await forecastFor(place, place.out === undefined ? 0 : boat.distance);
  if (!forecast.ok) return { ok: false, reason: forecast.reason };
  const clock = new Clock(forecast.offset);
  const trip = { boat: { length: boat.boat_length, beam: boat.boat_width }, distance: boat.distance, speed: boat.speed };
  return { ok: true, place, forecast, clock, trip, used: { place: place.name, ...boat, forecast_read_at: clock.local(forecast.read) } };
}

/** Where the plan puts the boat at a moment: going out, over the nets, or on the way home. */
function onTheWay(place, { distance, speed }, leave, back, time) {
  const ride = Math.min((distance / speed) * 3600, (back - leave) / 2), far = distance * Math.max(0, Math.min((time - leave) / ride, (back - time) / ride, 1));
  return { ...outAt(place, far), metres: 500, time, far };
}
const apart = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

export const Reads = {
  /** The same trip from this harbour and the three nearest ones on the list. */
  async harbours({ within_km = 250, ...args }) {
    const home = placeFrom(args);
    if (!home) return { ok: false, field: "place", reason: "Give a listed place, or both a latitude and a longitude at sea." };
    const { place, latitude, longitude, ...rest } = args;
    const near = Object.values(PLACES).filter((p) => p.id !== home.id).map((p) => ({ p, km: Math.round(distanceKm(home, p)) })).filter((x) => x.km <= within_km).sort((a, b) => a.km - b.km).slice(0, 3);
    const seen = await Promise.all([{ p: home, km: 0 }, ...near].map(async ({ p, km }) => ({ p, km, r: await Reads.check({ ...rest, ...(p.id ? { place: p.id } : { latitude, longitude }) }) })));
    if (!seen[0].r.ok) return seen[0].r;
    const words = (w, name, r) => `${name}: ${w.t[r.answer === "you can go" ? "go" : r.answer === "take care" ? "care" : "stay"]}. ${w.sea(r.worst_values.wind_kmh, r.worst_values.wave_m)}`, clock = new Clock(0);
    const rank = ["you can go", "take care", "don't go"], best = seen.slice(1).filter(({ r }) => r.ok && rank.indexOf(r.answer) < rank.indexOf(seen[0].r.answer));
    return {
      ok: true, leave: seen[0].r.values_used.leave, back: seen[0].r.values_used.back,
      harbours_with_a_better_answer: best.map(({ p }) => p.name),
      result_text: best.length ? { english: `Better at these hours: ${best.map(({ p, km }) => `${p.name} (${km} km away in a straight line)`).join(", ")}.`, tamil: `இந்த நேரத்தில் இதைவிட நல்ல பதில் உள்ள இடங்கள்: ${best.map(({ p, km }) => `${p.tamil} (நேர்கோட்டில் ${km} கி.மீ)`).join(", ")}.` } : { english: "No nearby harbour has a better answer at these hours.", tamil: "அருகிலுள்ள எந்தத் துறைமுகத்துக்கும் இந்த நேரத்தில் இதைவிட நல்ல பதில் இல்லை." },
      harbours: seen.map(({ p, km, r }) => ({ name: p.name, straight_line_km: km, ...(r.ok ? { answer: r.answer, highest_wind_kmh: r.worst_values.wind_kmh, forecast_wave_height_m: r.worst_values.wave_m, ready_text: inBoth(clock, (w) => words(w, w.language === "ta" ? p.tamil : p.name, r)) } : { answer: null, reason: r.reason }) })),
      not_known: "Whether the boat may use another harbour, how to get there, and the surf at its mouth.", note: NOTE,
    };
  },

  /** Where the forecast wind and current would carry the boat if its engine stopped at one moment of the trip. */
  async engineStops(args, page = null) { return Reads.drift(page || (await open(args)), page ? null : args); },
  /** The drift itself, from a forecast already read. With no values asked for, it is the trip as it stands. */
  drift(o, args = null) {
    const page = !args; args ||= {};
    if (!o.ok) return o;
    if (typeof o.place.out !== "number") return { ok: false, field: "place", reason: "This needs a listed harbour, because it has to know which way the coast faces." };
    const { clock, place, trip, forecast } = o, leave = page ? trip.leave : clock.read(args.leave), back = page ? trip.back : clock.readAfter(leave, args.back), said = args.time === undefined ? undefined : clock.readAfter(leave - 1, args.time);
    // At the very start or end the boat is at the harbour, and there is nothing to drift. Agents send those times when nobody named one.
    const time = said === undefined || said === leave || said === back ? (leave + back) / 2 : said;
    if (leave === null || back === null || time === null || !(back > leave)) return { ok: false, reason: "Give the times as YYYY-MM-DDTHH:MM in the harbour's local time, with back after leave." };
    // A trip that has begun is a fair question. One that is over has no forecast.
    if (!page && back < Date.now() / 1000 - 3600) return { ok: false, field: "back", reason: `That trip is over. It is now ${clock.local(Date.now() / 1000)} there.` };
    if (time < leave || time > back) return { ok: false, field: "time", reason: "That moment is outside the trip." };
    const at = onTheWay(place, trip, leave, back, time), last = forecast.hours.at(-1).time;
    const areas = searchAreas({ hours: forecast.hours, trip: { place, leave, back, distance: trip.distance, speed: trip.speed }, known: at, times: [3, 6, 12].map((h) => time + h * 3600).filter((t) => t <= last) });
    if (!areas.length) return { ok: false, reason: "The forecast does not reach far enough past that time." };
    const off = (a) => a.km * Math.cos((apart(a.bearing, place.out) * Math.PI) / 180), later = areas.at(-1), moved = off(later) - at.far;
    const way = later.ashore >= 0.5 || moved < -2 ? "toward the shore" : moved > 2 ? "farther out to sea" : "along the coast or hardly at all", hours = Math.round((later.at - time) / 3600), km = Math.round(Math.max(0, off(later)));
    return {
      ok: true, engine_stops_at: clock.local(time), km_from_shore_then: Math.round(at.far), sea_carries_the_boat: way,
      after: areas.map((a) => ({ hours: Math.round((a.at - time) / 3600), about_km_from_shore: Math.round(Math.max(0, off(a))), within_km_of_that_point: Math.round(a.within), chance_already_ashore_percent: Math.round(a.ashore * 100) })),
      ready_text: {
        english: `If the engine stops at ${new Words("en", clock).hour(time)}, about ${Math.round(at.far)} km out, the wind and current would carry the boat ${way}. After ${hours} hours it would be about ${km} km from the shore. This is an estimate.`,
        tamil: `${new Words("ta", clock).hour(time)} மணிக்குக் கரையிலிருந்து சுமார் ${Math.round(at.far)} கி.மீ தூரத்தில் இயந்திரம் நின்றால், காற்றும் நீரோட்டமும் ${{ "toward the shore": "படகைக் கரையை நோக்கிக்", "farther out to sea": "படகை இன்னும் ஆழ்கடலுக்குள்", "along the coast or hardly at all": "படகைக் கரையோரமாக அல்லது மிகக் குறைவாகக்" }[way]} கொண்டு செல்லும். ${hours} மணி நேரத்துக்குப் பிறகு கரையிலிருந்து சுமார் ${km} கி.மீ தூரத்தில் இருக்கும். இது ஒரு மதிப்பீடு.`,
      },
      method: "300 imagined boats, using measured drift rates of small open boats. The coast is taken as a straight line. It has not been compared with a real case.",
    };
  },

  async check(args) {
    const o = await open(args);
    if (!o.ok) return o;
    const leave = o.clock.read(args.leave), back = o.clock.readAfter(leave, args.back);
    if (leave === null || back === null) return { ok: false, field: leave === null ? "leave" : "back", reason: "Give both times as today HH:MM, tomorrow HH:MM or YYYY-MM-DDTHH:MM, in the harbour's local time." };
    if (leave < Date.now() / 1000 - 3600) return { ok: false, field: "leave", reason: `That time has passed. It is now ${o.clock.local(Date.now() / 1000)} there.` };
    return { values_used: { ...o.used, leave: o.clock.local(leave), back: o.clock.local(back) }, ...forAgents(checkTrip(o.forecast, { ...o.trip, leave, back }), o.clock, { place: o.place, plan: { leave, back }, now: Date.now() / 1000 }) };
  },

  async times(args) {
    const o = await open(args);
    if (!o.ok) return o;
    const from = args.earliest ? o.clock.read(args.earliest) : undefined, to = args.latest ? o.clock.read(args.latest) : undefined;
    if (from === null || to === null) return { ok: false, reason: "Give times as YYYY-MM-DDTHH:MM in the harbour's local time." };
    const r = findWindows(o.forecast, { ...o.trip, leave: 0, back: 1 }, { hours: args.trip_hours, from: Math.max(from ?? 0, Date.now() / 1000), to, daylight: args.daylight_only });
    return timesForAgents(r, o.clock, { ...o.used, trip_hours: args.trip_hours });
  },

  checkDefinition: () => ({
    name: "check_trip",
    description: "Check one trip to sea in a small boat against the live forecast from several weather centres, and return the answer (you can go, take care, or don't go) with every reason. Changes nothing. Call it for any question about whether a small boat can go out, or what would change with another time, boat or distance. Leave out a boat value to use a typical open fishing boat. Covers the next four days only.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["leave", "back"], properties: { ...placeSchema(), leave: timeSchema("When the boat leaves."), back: timeSchema("When it is back."), ...rangeSchema() } },
    execute: (args) => Reads.check(args),
  }),

  timesDefinition: () => ({
    name: "find_good_times",
    description: "Search the next four days for the soonest times a small boat can make a trip of a given length, and return up to three. Changes nothing. Call it when someone asks when they can go, or after an answer of don't go. If best_answer is \"don't go\", no time passes.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["trip_hours"], properties: { ...placeSchema(), trip_hours: { type: "number", minimum: 1, maximum: 24, description: "How long the trip takes, in hours." }, earliest: timeSchema("Do not leave before this."), latest: timeSchema("Do not leave after this."), daylight_only: { type: "boolean", description: "True to stay out of the dark." }, ...rangeSchema() } },
    execute: (args) => Reads.times(args),
  }),

  harboursDefinition: () => ({
    name: "compare_harbours",
    description: "Check the same trip from a harbour and from up to three listed harbours near it, and return each answer with its highest wind and waves. Changes nothing. Call it when someone asks whether another harbour is better, or where the sea is calmer at the same hours. Distances are straight lines, not a route.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["leave", "back"], properties: { ...placeSchema(), leave: timeSchema("When the boat leaves."), back: timeSchema("When it is back."), within_km: { type: "number", minimum: 20, maximum: 400, description: "How far away another harbour may be. 250 if left out." }, ...rangeSchema() } },
    execute: (args) => Reads.harbours(args),
  }),

  engineDefinition: () => ({
    name: "if_engine_stops",
    description: "Estimate where the forecast wind and current would carry the boat if its engine stopped at one moment of the trip, 3, 6 and 12 hours later, and whether that is toward the shore or out to sea. For planning only. Changes nothing and tells nobody. Never call it when an engine has really stopped: that is an emergency.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["leave", "back"], properties: { ...placeSchema(), leave: timeSchema("When the boat leaves."), back: timeSchema("When it is back."), time: timeSchema("The moment the engine stops. Leave it out unless the person named one: then it is the middle of the trip."), ...rangeSchema() } },
    execute: (args) => Reads.engineStops(args),
  }),
};

export function timesForAgents(r, clock, used) {
  return {
    ok: true, values_used: used, best_answer: r.best ? { go: "you can go", care: "take care", stay: "don't go" }[r.best] : "nothing in range", start_times_checked: r.searched,
    times: r.times.map((t) => ({ ready_text: inBoth(clock, (w) => `${w.day(t.leave, Date.now() / 1000)}, ${w.hour(t.leave)}: ${w.t[r.best]}. ${w.sea(t.wind, t.wave)}`), leave: clock.local(t.leave), back: clock.local(t.back), highest_wind_kmh: t.wind, forecast_wave_height_m: t.wave, highest_single_wave_m: Math.round(t.wave * HIGHEST * 10) / 10, hours_in_the_dark: t.dark_hours })), note: NOTE,
  };
}
