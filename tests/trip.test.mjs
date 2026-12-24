import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Trip } from "../js/trip.js";
import { Reads } from "../js/reads.js";
import { AIR, SEA } from "../js/forecast.js";
import { registerActions as registerPage } from "../site-actions.js";
import { registerActions as registerBridge } from "../bridge/bridge-actions.js";
import { checkSchema } from "../runtime/actions.js";

const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), "utf8"));
const collect = (register) => { const all = {}; register({ register: (d) => { all[d.name] = d; } }); return all; };
const day = Math.floor((Date.now() / 1000 + 19800) / 86400) * 86400 - 19800;

/** A made-up forecast service: calm, except where `wind` says otherwise. */
function service(t, wind = () => 12) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    asked.push(String(url));
    if (String(url).startsWith("file:")) return { ok: true, json: async () => read("data/murasu.json") };
    if (String(url).includes("gdacs")) return { ok: true, json: async () => ({ features: [] }) };
    const q = new URL(url).searchParams, time = Array.from({ length: 144 }, (_, i) => day - 86400 + i * 3600), hourly = { time };
    const fill = (names, models, value) => names.split(",").forEach((n) => models.forEach((m) => { hourly[`${n}_${m}`] = time.map((x) => value(n, x)); }));
    if (String(url).includes("marine")) fill(q.get("hourly"), Object.keys(SEA), (n) => (/height/.test(n) ? 0.5 : /period/.test(n) ? 6 : 90));
    else fill(q.get("hourly"), Object.keys(AIR), (n, x) => (/wind_(speed|gusts)/.test(n) ? wind(x, Number(q.get("latitude"))) : /visib/.test(n) ? 20000 : /code|cape|prec/.test(n) ? 0 : 50));
    return { ok: true, json: async () => ({ latitude: Number(q.get("latitude")), longitude: Number(q.get("longitude")), utc_offset_seconds: 19800, hourly }) };
  });
  return asked;
}

test("changing, refusing and undoing a trip", async (t) => {
  service(t); const trip = new Trip(); await trip.load();
  const before = trip.asArguments();
  assert.equal(trip.report().check.answer, "you can go");
  for (const bad of [{ boat_length: 99 }, { boat_width: "wide" }, { leave: "tomorrow" }, { back: before.leave }, { leave: "2020-01-01T04:00" }, { place: "atlantis" }, { boat_length: 3, boat_width: 3 }]) {
    const r = await trip.set(bad); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); assert.deepEqual(trip.asArguments(), before);
  }
  const r = await trip.set({ place: "kochi", leave: before.leave.replace("T04", "T06") });
  assert.equal(r.trip.back.slice(11), "13:00"); // the trip keeps its length
  assert.equal(r.place, "Kochi");
  await trip.undo(); assert.deepEqual(trip.asArguments(), before);
  assert.equal(trip.report().better_times, undefined);
  assert.equal((await trip.undo()).ok, false);
});

test("the newest of two requests wins", async (t) => {
  service(t); const trip = new Trip(); await trip.load();
  const [first, second] = await Promise.all([trip.set({ place: "puri" }), trip.set({ place: "kakinada" })]);
  assert.equal(first.ok, false); assert.equal(second.ok, true); assert.equal(trip.place.id, "kakinada");
});

test("a don't go always comes with better times", async (t) => {
  service(t, (time) => (time < day + 86400 + 15 * 3600 ? 45 : 12)); const trip = new Trip(); const place = { ...trip.place, latitude: 13.4 }; await trip.load(place);
  const r = trip.report(); assert.equal(r.check.answer, "don't go"); assert.equal(r.better_times.length, 3); assert.match(r.better_times[0].english, /^Tomorrow, 3:00 pm: You can go/);
});

test("no forecast means no answer", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  const trip = new Trip(); const r = await trip.load({ ...trip.place, latitude: 13.2 });
  assert.equal(r.ok, false); assert.equal(trip.state, "failed"); assert.equal(trip.result, null); assert.equal(trip.report().check, null);
});

test("a failed read is tried again, and a refresh never cancels a change", async (t) => {
  service(t); const trip = new Trip(); await trip.load();
  const change = trip.set({ place: "puri", boat_length: 6 });
  assert.equal(trip.refresh(), null);
  assert.equal((await change).ok, true); assert.equal(trip.place.id, "puri"); assert.equal(trip.plan.boat_length, 6);
  trip.state = "failed"; await trip.refresh(); assert.equal(trip.state, "ready");
});

test("an answer expires once its leaving time has passed, except on shore", async (t) => {
  service(t); const trip = new Trip(); await trip.load();
  trip.plan = { ...trip.plan, leave: Date.now() / 1000 - 7200, back: Date.now() / 1000 + 7200 };
  assert.equal(trip.check().code, "passed"); assert.equal(trip.shoreLink("https://x.example/", "A").ok, false);
  trip.shore = { name: "", answer: "go", wind: 12, wave: 0.5 }; assert.equal(trip.check().ok, true);
});

test("the cyclone replay keeps the visitor's trip", async (t) => {
  service(t); const trip = new Trip(); await trip.load(); await trip.set({ place: "kochi", boat_length: 9 });
  const mine = trip.asArguments(), storm = await trip.replay(true);
  assert.match(storm.replay, /not today/); assert.equal(storm.check.answer, "don't go");
  assert.equal((await trip.set({ place: "puri" })).ok, false);
  assert.equal(trip.shoreLink("https://x.example/", "A").ok, false);
  assert.equal((await trip.set({ leave: "2026-11-01T04:00" })).ok, true);
  await trip.replay(false); assert.deepEqual(trip.asArguments(), mine); assert.equal(trip.storm, null);
});

test("a shore link carries the trip, and damaged ones are refused", async (t) => {
  service(t); const trip = new Trip(); await trip.load();
  const { link } = trip.shoreLink("https://x.example/", "முருகன் <b>");
  const hash = link.slice(link.indexOf("#")), there = new Trip();
  assert.ok(!link.split("#")[0].includes("?")); // nothing about the trip before the #
  assert.equal(there.openShore(hash), true); assert.deepEqual(there.plan, trip.plan); assert.equal(there.shore.name, "முருகன் b");
  await there.load();
  const { leave, back } = there.plan;
  assert.deepEqual([leave - 600, leave + 600, back + 600].map((now) => there.shoreStatus(now).stage), ["before", "out", "late"]);
  assert.equal(there.shoreStatus(back + 600).minutes, 10); assert.equal(there.shoreStatus().worse, false);
  there.result = { ...there.result, worst: { ...there.result.worst, wind: 30 } }; assert.equal(there.shoreStatus().worse, true);
  for (const bad of ["", "#shore?", hash.replace("chennai", "atlantis"), hash.replace(/back=\d+/, "back=1"), hash.replace(/boat=[^&]+/, "boat=900,2"), hash.replace("then=go", "then=safe")]) assert.equal(new Trip().openShore(bad), false, bad);
});

test("shared checks answer other sites with numbers and a warning", async (t) => {
  service(t, (time, latitude) => (latitude < 9 && time > day + 86400 + 8 * 3600 ? 45 : 12));
  const date = new Date((day + 86400 + 19800) * 1000).toISOString().slice(0, 10);
  const r = await Reads.check({ place: "kanyakumari", leave: `${date}T04:00`, back: `${date}T11:00` });
  assert.equal(r.answer, "don't go"); assert.equal(r.values_used.boat_length, 7.6); assert.match(r.note, /not an official warning/); assert.equal(r.too_rough_from, `${date}T09:00`);
  assert.match(r.ready_text.english, /^Kanyakumari.*Don't go.*official warning/); assert.match(r.ready_text.tamil, /போக வேண்டாம்/); assert.ok(!/undefined|NaN|null/.test(JSON.stringify(r.ready_text)));
  const { times } = await Reads.times({ place: "chennai", trip_hours: 6 });
  assert.equal(times.length, 3); assert.match(times[0].ready_text.english, /You can go\. Wind up to 12 km\/h, waves up to 0\.5 m\.$/);
  assert.equal((await Reads.check({ leave: `${date}T04:00`, back: `${date}T11:00` })).ok, false);
  assert.equal((await Reads.check({ place: "chennai", leave: "2020-01-01T04:00", back: "2020-01-01T09:00" })).ok, false);
});

test("an agent may say tomorrow, and the site works out the date", () => {
  const c = new Trip().clock, now = c.read("2026-12-24T23:30");
  assert.equal(c.local(c.read("tomorrow 04:00", now)), "2026-12-25T04:00"); assert.equal(c.local(c.read("Today 23:45", now)), "2026-12-24T23:45");
  for (const [said, is] of [["tomorrow 4am", "2026-12-25T04:00"], ["tomorrow at 4:30 p.m.", "2026-12-25T16:30"], ["9 am", "2026-12-25T09:00"], ["23:45", "2026-12-24T23:45"], ["12 am", "2026-12-25T00:00"], ["tomorrow noon", "2026-12-25T12:00"]]) assert.equal(c.local(c.read(said, now)), is, said);
  for (const bad of ["tomorrow", "tomorrow 25:00", "9", "13 pm", "0 am", "9:75", "someday 04:00", ""]) assert.equal(c.read(bad, now), null, bad);
});

test("back at noon means the noon after the boat leaves", async (t) => {
  const c = new Trip().clock, now = c.read("2026-12-24T18:45"), leave = c.read("tomorrow 05:00", now), back = (x) => c.local(c.readAfter(leave, x, now));
  assert.equal(back("today 12:00"), "2026-12-25T12:00"); assert.equal(back("12:00"), "2026-12-25T12:00"); assert.equal(back("tomorrow 12:00"), "2026-12-25T12:00");
  assert.equal(back("today 03:00"), "2026-12-26T03:00"); assert.equal(back("2026-12-24T12:00"), "2026-12-24T12:00", "a full date is never changed");
  assert.equal(back("noon"), "2026-12-25T12:00"); assert.equal(back("4 am"), "2026-12-26T04:00");
  for (const bad of ["today 25:00", "later", ""]) assert.equal(c.readAfter(leave, bad, now), null, bad);
  service(t); const trip = new Trip(); await trip.load?.(trip.place, trip.plan);
  const set = await trip.set({ place: "chennai", leave: "tomorrow 05:00", back: "today 12:00" });
  assert.equal(set.ok, true, set.reason); assert.equal(trip.plan.back - trip.plan.leave, 7 * 3600);
  const drift = await Reads.engineStops({ place: "chennai", leave: "tomorrow 05:00", back: "today 12:00", time: "9 am" });
  assert.equal(drift.ok, true, drift.reason); assert.equal(drift.engine_stops_at.slice(11), "09:00");
  for (const time of ["tomorrow 05:00", "12:00", undefined]) { const d = await Reads.engineStops({ place: "chennai", leave: "tomorrow 05:00", back: "12:00", time }); assert.equal(d.engine_stops_at.slice(11), "08:30"); assert.ok(d.km_from_shore_then > 1); }
});

test("the harbour scout checks the same trip next door", async (t) => {
  service(t, (time, latitude) => (latitude < 9 ? 45 : 12));
  const date = new Date((day + 86400 + 19800) * 1000).toISOString().slice(0, 10), at = { leave: `${date}T04:00`, back: `${date}T11:00` };
  const r = await Reads.harbours({ place: "kanyakumari", ...at });
  assert.equal(r.harbours[0].answer, "don't go"); assert.deepEqual(r.harbours.slice(1).map((h) => h.name), ["Colachel", "Vizhinjam", "Thoothukudi"]);
  assert.deepEqual(r.harbours_with_a_better_answer, r.harbours.slice(1).filter((h) => h.answer !== "don't go").map((h) => h.name)); assert.match(r.result_text.english, r.harbours_with_a_better_answer.length ? /^Better at these hours/ : /^No nearby/);
  const { harbours } = await Reads.harbours({ place: "rameswaram", ...at });
  assert.equal(harbours[0].answer, "you can go"); assert.equal(harbours[1].straight_line_km > 0, true); assert.match(harbours[0].ready_text.tamil, /^ராமேஸ்வரம்/); assert.ok(!/undefined|NaN/.test(JSON.stringify(harbours)));
  assert.equal((await Reads.harbours({ place: "kanyakumari", ...at, within_km: 20 })).harbours.length, 1);
  assert.equal((await Reads.harbours(at)).ok, false);
});

test("the drift watcher says which way the sea would carry a dead engine", async (t) => {
  let from = 270;
  const real = service(t, () => 25), fetched = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url) => { const a = await fetched(url); return { ...a, json: async () => { const j = await a.json(); for (const k of Object.keys(j.hourly || {})) if (k.startsWith("wind_direction")) j.hourly[k] = j.hourly[k].map(() => from); return j; } }; });
  const date = new Date((day + 86400 + 19800) * 1000).toISOString().slice(0, 10), at = { leave: `${date}T04:00`, back: `${date}T11:00` };
  const out = await Reads.engineStops({ place: "mahabalipuram", ...at });
  assert.equal(out.sea_carries_the_boat, "farther out to sea"); assert.equal(out.km_from_shore_then, 15); assert.equal(out.engine_stops_at, `${date}T07:30`);
  assert.deepEqual(out.after.map((a) => a.hours), [3, 6, 12]); assert.ok(out.after[2].about_km_from_shore > out.after[0].about_km_from_shore);
  from = 95; const home = await Reads.engineStops({ place: "cuddalore", ...at });
  assert.equal(home.sea_carries_the_boat, "toward the shore"); assert.match(home.ready_text.tamil, /கரையை நோக்கி/); assert.ok(!/undefined|NaN/.test(JSON.stringify(home)));
  assert.equal((await Reads.engineStops({ place: "cuddalore", ...at, time: `${date}T20:00` })).field, "time");
  assert.equal((await Reads.engineStops({ latitude: 12, longitude: 81, ...at })).ok, false); assert.ok(real.length);
});

test("the manifest, the network and the page offer the same actions", async () => {
  const manifest = await read("agent-manifest.json"), network = await read("karai.network.json"), page = collect(registerPage), shared = collect(registerBridge);
  assert.deepEqual(Object.keys(page).sort(), [...manifest.actions.agentTools].sort());
  const used = new Set(network.tools.flatMap((a) => (a.instructions ? a.tools : [])).filter((x) => x.startsWith("website_")));
  assert.deepEqual([...used].sort(), manifest.actions.agentTools.map((n) => `website_${n}`).sort());
  for (const a of [...Object.values(page), ...Object.values(shared)]) checkSchema(a.inputSchema);
  assert.deepEqual(Object.keys(shared).sort(), ["check_trip", "compare_harbours", "find_good_times", "if_engine_stops"]);
  assert.ok(Object.values(shared).every((a) => a.effect === "read"));
  const holds = (name) => network.tools.find((a) => a.name === name).tools;
  for (const name of ["safety_watch", "sea_forecaster", "harbour_scout", "drift_watcher"]) assert.ok(holds(name).every((x) => page[x.replace("website_", "")].effect === "read"), name);
  // Every agent has its own work, and the guide can reach each one.
  const team = network.tools.filter((a) => a.instructions).map((a) => a.name);
  assert.deepEqual(team, ["karai_guide", "sea_forecaster", "safety_watch", "harbour_scout", "drift_watcher", "family_helper"]);
  assert.deepEqual(holds("karai_guide").filter((x) => !x.startsWith("website_")), team.slice(1));
});
