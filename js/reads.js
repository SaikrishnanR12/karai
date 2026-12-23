/**
 * The two answers this site gives to anyone: its own agents, and agents on other websites.
 * They take a place and a trip, read the forecast, and return numbers. They never see a page.
 */
import { PLACES, outAt } from "./places.js";
import { Clock } from "./clock.js";
import { loadForecast } from "./forecast.js";
import { checkTrip, findWindows, HIGHEST } from "./checks.js";
import { Words } from "./words.js";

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
export const rangeSchema = () => Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, { type: "number", minimum: r.min, maximum: r.max, description: r.text }]));
export const timeSchema = (text) => ({ type: "string", minLength: 16, maxLength: 16, description: `${text} Harbour's local time, such as 2026-12-24T04:00.` });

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
    ...(result.turn ? { too_rough_from: at(result.turn.bad), start_for_home_by: at(result.turn.start) } : {}),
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

export const Reads = {
  async check(args) {
    const o = await open(args);
    if (!o.ok) return o;
    const leave = o.clock.read(args.leave), back = o.clock.read(args.back);
    if (leave === null || back === null) return { ok: false, field: leave === null ? "leave" : "back", reason: "Give both times as YYYY-MM-DDTHH:MM in the harbour's local time." };
    if (leave < Date.now() / 1000 - 3600) return { ok: false, field: "leave", reason: `That time has passed. It is now ${o.clock.local(Date.now() / 1000)} there.` };
    return { values_used: { ...o.used, leave: args.leave, back: args.back }, ...forAgents(checkTrip(o.forecast, { ...o.trip, leave, back }), o.clock, { place: o.place, plan: { leave, back }, now: Date.now() / 1000 }) };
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
};

export function timesForAgents(r, clock, used) {
  return {
    ok: true, values_used: used, best_answer: r.best ? { go: "you can go", care: "take care", stay: "don't go" }[r.best] : "nothing in range", start_times_checked: r.searched,
    times: r.times.map((t) => ({ ready_text: inBoth(clock, (w) => `${w.day(t.leave, Date.now() / 1000)}, ${w.hour(t.leave)}: ${w.t[r.best]}. ${w.sea(t.wind, t.wave)}`), leave: clock.local(t.leave), back: clock.local(t.back), highest_wind_kmh: t.wind, forecast_wave_height_m: t.wave, highest_single_wave_m: Math.round(t.wave * HIGHEST * 10) / 10, hours_in_the_dark: t.dark_hours })), note: NOTE,
  };
}
