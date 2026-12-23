import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { combine, hourAt } from "../js/forecast.js";
import { HIGHEST, checkHour, checkTrip, findWindows, lightAt } from "../js/checks.js";
import { PLACES, distanceKm, outAt } from "../js/places.js";
import { Clock } from "../js/clock.js";

const boat = { length: 7.6, beam: 1.98 }, clock = new Clock(19800), start = clock.read("2026-12-24T00:00"), point = outAt(PLACES.chennai, 15);
const part = { height: 0.3, period: 3, from: 60 };
const calm = { wind: 12, gust: 18, windFrom: 60, windCentre: "A", winds: [{ centre: "A", speed: 12 }, { centre: "B", speed: 8 }], wave: 0.6, period: 6, waveFrom: 90, waves: [], windWave: part, swell: part, thunder: 0, code: 1, rain: 0, visibility: 20000, cape: 100, cloud: 0.2, current: 0.1, currentTo: 180 };
const day = (change = () => ({}), hours = 96) => Array.from({ length: hours }, (_, i) => ({ ...calm, time: start + i * 3600, ...change(i) }));
const forecast = (hours, storms = []) => ({ hours, storms, point, read: start });
const trip = (leave = 4, back = 11, more = {}) => ({ leave: start + leave * 3600, back: start + back * 3600, boat, distance: 15, speed: 11, ...more });
const answer = (change, storms) => checkTrip(forecast(day(change), storms), trip());
const found = (r, id) => r.checks.find((c) => c.id === id);

test("a calm sea is a go, and nothing ever says safe", () => {
  const r = answer();
  assert.equal(r.answer, "go");
  assert.ok(!/safe/i.test(JSON.stringify(r)));
});

test("wind and gusts at the limits", () => {
  const level = (wind, gust = wind) => checkHour({ ...calm, wind, gust }, boat).find((c) => c.id === "wind").level;
  assert.deepEqual([level(28.9), level(29), level(34.9), level(35)], ["go", "care", "care", "stay"]);
  assert.deepEqual([level(20, 39.9), level(20, 40), level(20, 50)], ["go", "care", "stay"]);
});

test("the same waves are worse for a narrower boat", () => {
  const level = (beam, wave = 0.9, period = 7) => checkHour({ ...calm, wave, period }, { length: 7, beam }).find((c) => c.id === "waves").level;
  assert.equal(level(1.98), "go");
  assert.equal(level(1.4), "care");
  assert.equal(level(1.4, 0.9, 3.5), "stay"); // steep, so it can break
  assert.equal(level(4, 2), "stay"); // 2 m is too much for any small boat here
  assert.ok(0.9 * HIGHEST > 1.4);
});

test("one bad hour is enough, and only hours during the trip count", () => {
  assert.equal(answer((i) => (i === 9 ? { wind: 40 } : {})).answer, "stay");
  assert.equal(answer((i) => (i === 15 ? { wind: 40 } : {})).answer, "go");
  assert.equal(answer((i) => (i === 2 ? { wind: 40 } : {})).answer, "go");
  // Leaving at 4:30 still meets the sea of 4:00 to 5:00.
  assert.equal(checkTrip(forecast(day((i) => (i === 4 ? { wind: 40 } : {}))), trip(4.5, 11)).answer, "stay");
});

test("when to start for home comes from the first bad hour and the distance", () => {
  const r = answer((i) => (i >= 10 ? { wind: 40 } : {}));
  assert.equal(clock.local(r.turn.bad), "2026-12-24T10:00");
  assert.equal(clock.local(r.turn.start), "2026-12-24T08:30"); // 15 km at 11 km/h is 1 h 22 min
  assert.equal(answer().turn, null);
});

test("thunder, view, current, change and storms", () => {
  assert.equal(answer((i) => (i === 6 ? { thunder: 1 } : {})).answer, "care");
  assert.equal(answer((i) => (i === 6 ? { thunder: 2 } : {})).answer, "stay");
  assert.equal(answer((i) => (i === 6 ? { visibility: 900 } : {})).answer, "stay");
  assert.equal(answer((i) => (i === 6 ? { visibility: null } : {})).answer, "go");
  assert.ok(found(answer(() => ({ wind: 18, current: 0.6, currentTo: 60 })), "against"));
  assert.ok(!found(answer(() => ({ wind: 18, current: 0.6, currentTo: 240 })), "against"));
  assert.equal(found(answer((i) => ({ wind: i < 7 ? 12 : 26 })), "rising").by, 14);
  assert.ok(found(answer((i) => ({ wind: 18, windFrom: i < 7 ? 20 : 200 })), "shift"));
  assert.equal(answer(undefined, [{ name: "X", km: 400 }]).answer, "stay");
  assert.equal(answer(undefined, [{ name: "X", km: 900 }]).answer, "care");
  assert.equal(answer(undefined, [{ name: "X", km: 1500 }]).answer, "go");
  const unread = answer(undefined, null);
  assert.equal(unread.answer, "care"); assert.equal(unread.storms_known, false); assert.ok(found(unread, "storms_unread"));
});

test("a missing hour during the trip means no answer, not a go", () => {
  const without = (i) => forecast(day().filter((_, k) => k !== i));
  for (const i of [4, 7, 11]) assert.deepEqual([checkTrip(without(i), trip()).ok, checkTrip(without(i), trip()).code], [false, "gap"], `hour ${i}`);
  for (const i of [3, 12]) assert.equal(checkTrip(without(i), trip()).answer, "go", `hour ${i}`);
  assert.ok(findWindows(without(20), trip(), { hours: 6 }).times.every((t) => t.back < start + 20 * 3600 || t.leave > start + 20 * 3600));
});

test("missing current and view are named, not counted as fine", () => {
  assert.deepEqual(answer((i) => (i === 6 ? { current: null, visibility: null } : {})).missing, ["current", "visibility"]);
  assert.deepEqual(answer().missing, []);
});

test("lower but steeper waves from another centre count", () => {
  const waves = [{ height: 1.4, period: 11 }, { height: 1.2, period: 4 }], one = { ...calm, wave: 1.4, period: 11 };
  const level = (more) => checkHour({ ...one, ...more }, boat).find((c) => c.id === "waves").level;
  assert.deepEqual([level({}), level({ waves })], ["care", "stay"]);
});

test("no advice to turn for home after the trip is over", () => {
  assert.equal(answer((i) => (i >= 16 ? { wind: 40 } : {})).turn, null);
  assert.equal(clock.local(answer((i) => (i >= 12 ? { wind: 40 } : {})).turn.start), "2026-12-24T10:30");
});

test("a trip outside the forecast gets no answer", () => {
  assert.equal(checkTrip(forecast(day()), trip(90, 110)).ok, false);
  assert.equal(checkTrip(forecast(day()), trip(-9, 3)).ok, false);
  assert.equal(checkTrip(forecast(day()), trip(11, 4)).ok, false);
  assert.equal(checkTrip(forecast([]), trip()).ok, false);
});

test("better times are the soonest that pass, and none when none pass", () => {
  const r = findWindows(forecast(day((i) => (i < 20 ? { wind: 40 } : {}))), trip(), { hours: 6 });
  assert.equal(clock.local(r.times[0].leave), "2026-12-24T20:00");
  assert.equal(r.best, "go");
  assert.deepEqual(findWindows(forecast(day(() => ({ wind: 40 }))), trip(), { hours: 6 }), { searched: 90, best: "stay", times: [] });
  assert.ok(findWindows(forecast(day()), trip(), { hours: 5, daylight: true }).times.every((t) => t.dark_hours === 0));
});

test("the worst weather centre is used, and missing ones are skipped", () => {
  const air = { hourly: { time: [0, 3600], wind_speed_10m_best_match: [10, null], wind_speed_10m_gfs_seamless: [30, 12], wind_gusts_10m_gfs_seamless: [20, 15], weather_code_gfs_seamless: [95, 1] } };
  const sea = { hourly: { time: [0, 3600], wave_height_meteofrance_wave: [1, 1], wind_wave_height_meteofrance_wave: [0.6, 0], swell_wave_height_meteofrance_wave: [0.8, 0], wave_height_ecmwf_wam025: [2, 1], wave_period_ecmwf_wam025: [8, 7] } };
  const [a, b] = combine(air, sea);
  assert.equal(a.wind, 30); assert.equal(a.gust, 30); // a gust is never less than the wind
  assert.equal(a.current, null); assert.equal(a.wave, 2); assert.equal(a.thunder, 1); assert.equal(b.wind, 12);
  assert.ok(Math.abs(Math.hypot(a.windWave.height, a.swell.height) - 2) < 1e-9); // the drawn sea is as high as the worst one
  assert.ok(Math.abs(b.swell.height - 1) < 1e-9);
  assert.deepEqual(combine({ hourly: { time: [0] } }, sea), []);
});

test("moments between hours are blended, also across north", () => {
  const hours = [{ ...calm, time: 0, windFrom: 350, wind: 10 }, { ...calm, time: 3600, windFrom: 10, wind: 20 }];
  const h = hourAt(hours, 1800);
  assert.equal(h.wind, 15); assert.equal(h.windFrom, 0);
  assert.equal(hourAt(hours, 3600).wind, 20); assert.equal(hourAt(hours, 9999).wind, 20); assert.equal(hourAt(hours, -5).wind, 10);
});

test("the kept cyclone forecast says don't go on 2 November", async () => {
  const file = JSON.parse(await readFile(new URL("../data/murasu.json", import.meta.url), "utf8")), hours = combine(file.air, file.sea);
  assert.equal(hours.length, 96);
  const at = (a, b) => checkTrip({ hours, storms: [], point: file.point }, { ...trip(), leave: clock.read(a), back: clock.read(b) });
  const bad = at("2026-11-02T04:00", "2026-11-02T11:00");
  assert.equal(bad.answer, "stay"); assert.ok(bad.centres.gap >= 15);
  assert.notEqual(at("2026-11-01T04:00", "2026-11-01T11:00").answer, "stay");
});

test("sunrise matches the forecast service to a few minutes", () => {
  // Open-Meteo gave 06:27 and 17:49 for Chennai on 24 December 2026.
  const up = (t) => lightAt(clock.read(`2026-12-24T${t}`), PLACES.chennai).sun > -0.0145;
  assert.deepEqual([up("06:23"), up("06:31"), up("17:45"), up("17:53")], [false, true, true, false]);
  assert.equal(lightAt(clock.read("2026-12-24T05:00"), PLACES.chennai).dark, true);
});

test("every harbour's point is 15 km out", () => {
  for (const p of Object.values(PLACES)) assert.ok(Math.abs(distanceKm(p, outAt(p, 15)) - 15) < 0.4, p.id);
});

test("times belong to the harbour, not the device", () => {
  assert.equal(clock.local(clock.read("2026-12-24T04:00")), "2026-12-24T04:00");
  assert.equal(clock.read("2026-02-30T04:00"), null); assert.equal(clock.read("tomorrow"), null);
  assert.equal(clock.local(clock.midnight(clock.read("2026-12-24T01:00"), 1)), "2026-12-25T00:00");
});
