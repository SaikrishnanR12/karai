import assert from "node:assert/strict";
import test from "node:test";
import { LINE, border, crosses, toLine } from "../js/border.js";
import { cost, heat, record } from "../js/extras.js";
import { Drill, DRILL_KINDS, TROUBLES, radio } from "../js/drill.js";
import { PLACES, outAt } from "../js/places.js";
import { Clock } from "../js/clock.js";
import { inDanger } from "../js/helper.js";
import { broken, heard, numbersIn } from "../js/heard.js";
import { offsetAt } from "../js/forecast.js";

const clock = new Clock(19800), leave = clock.midnight(Date.now() / 1000, 1) + 5 * 3600, plan = { leave, back: leave + 7 * 3600, boat_width: 1.98, distance: 15, speed: 11 };
/** A sea with one wind and one current for four days. */
const sea = (wind, from, current = 0, to = 0) => ({ hours: Array.from({ length: 96 }, (_, i) => ({ time: leave - 5 * 3600 + i * 3600, wind, windFrom: from, winds: [{ speed: wind }], current, currentTo: to, wave: 0.8 })) });
const trip = (distance = 15) => ({ leave, back: plan.back, distance, speed: 11 });

test("the sea border is the one in the treaties, and every listed harbour is on India's side", () => {
  assert.equal(LINE.length, 25);
  assert.deepEqual(LINE[7], { latitude: 10 + 5 / 60, longitude: 80 + 3 / 60 }); // Position 1 of 1974 and 1 b of 1976.
  const inland = { latitude: 11, longitude: 78 }, jaffna = { latitude: 9.67, longitude: 80.0 }, colombo = { latitude: 6.93, longitude: 79.85 };
  for (const p of Object.values(PLACES)) assert.equal(crosses(inland, p), false, p.id);
  assert.equal(crosses(inland, jaffna), true); assert.equal(crosses(inland, colombo), true);
  const near = toLine(PLACES.rameswaram); assert.ok(near > 18 && near < 26, String(near));
});

test("the border lookout sees a crossing, a drift across, and a trip that is far away", () => {
  const over = border({ place: PLACES.rameswaram, trip: trip(35), forecast: sea(10, 90), clock });
  assert.equal(over.trip_crosses, true); assert.equal(over.level, "care");
  // A strong west wind and current push a dead boat toward Sri Lanka. An east wind brings it home.
  const away = border({ place: PLACES.rameswaram, trip: trip(), forecast: sea(28, 250, 0.4, 70), clock }), home = border({ place: PLACES.rameswaram, trip: trip(), forecast: sea(28, 60), clock });
  assert.ok(away.drift_may_cross_within_hours <= 6); assert.match(away.ready_text.english, /could carry you over it/); assert.equal(home.drift_may_cross_within_hours, null);
  const kochi = border({ place: PLACES.kochi, trip: trip(), forecast: sea(28, 250), clock }); assert.equal(kochi.level, "go"); assert.match(kochi.ready_text.english, /nowhere near/);
});

test("the truth lookout measures the misses and says when one would break the limit", async (t) => {
  const now = Date.now() / 1000, time = Array.from({ length: 200 }, (_, i) => Math.floor(now / 3600) * 3600 - i * 3600), asked = [];
  t.mock.method(globalThis, "fetch", async (url) => { asked.push(url); const n = /previous_day(\d)/.exec(url)[1]; return { ok: true, json: async () => ({ hourly: { time, wind_speed_10m: time.map((_, i) => (i === 30 ? 29 : 22)), [`wind_speed_10m_previous_day${n}`]: time.map(() => 20) } }) }; });
  const facts = { point: { latitude: 9.3, longitude: 79.4 }, plan, clock, now }, close = await record({ ...facts, result: { worst: { wind: 28 } } }), calm = await record({ ...facts, result: { worst: { wind: 12 } } });
  assert.deepEqual([close.usual_miss_kmh, close.worst_miss_kmh, close.wind_if_it_misses_like_that_kmh, close.level], [2, 9, 37, "care"]);
  assert.match(close.ready_text.english, /over the limit of 35/); assert.equal(calm.level, "go"); assert.match(calm.ready_text.english, /21 km\/h\. That is still under the limit of 35/);
  assert.equal(asked.length, 1); assert.match(asked[0], /start_date=.*end_date=/); assert.doesNotMatch(asked[0], /boat|name/);
});

test("the heat lookout gives water for the hours, and more when it is very hot", async (t) => {
  let feels = 30; t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => ({ hourly: { time: Array.from({ length: 12 }, (_, i) => leave + i * 3600), apparent_temperature: Array(12).fill(feels) } }) }));
  const mild = await heat({ point: { latitude: 1, longitude: 1 }, plan, clock }); feels = 41; const hot = await heat({ point: { latitude: 2, longitude: 2 }, plan, clock });
  assert.deepEqual([mild.litres_per_person, mild.level, hot.litres_per_person, hot.level], [5.5, "go", 7, "care"]);
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); }); assert.equal((await heat({ point: { latitude: 3, longitude: 3 }, plan, clock })).ok, false);
});

test("the money keeper uses only the person's numbers and never argues with the answer", () => {
  const facts = { trip: trip(), plan, answer: "stay", clock, now: leave - 86400, next: { leave: leave + 24 * 3600 } }, mine = { litres_per_hour: 6, price_per_litre: 100, usual_income: 4000 };
  const r = cost(mine, facts); assert.deepEqual([r.fuel_litres_burned, r.fuel_litres_to_carry, r.fuel_cost_rupees, r.left_after_fuel_rupees, r.hours_to_wait], [16.4, 25, 1636, 2364, 24]);
  assert.match(r.ready_text.english, /Money does not change it/);
  assert.equal(cost({ litres_per_hour: 6 }, facts).field, "price_per_litre"); assert.equal(cost({ ...mine, litres_per_hour: 900 }, facts).ok, false);
  assert.doesNotMatch(cost({ litres_per_hour: 6, price_per_litre: 100 }, facts).ready_text.english, /usual catch|this one trip/);
  assert.equal(cost(mine, { ...facts, answer: "go" }).hours_to_wait, 0);
  const early = cost(mine, { ...facts, answer: "care", next: { leave: leave - 5 * 3600 } }); assert.equal(early.hours_to_wait, 0); assert.match(early.ready_text.english, /Leaving earlier/);
});

test("a radio call follows the coastguard's order, and Mayday is only for danger to life", () => {
  const facts = { place: PLACES.chennai, trip: trip() };
  for (const [kind, t] of Object.entries(TROUBLES)) {
    const r = radio({ kind, boat_name: "Annai<b>", people: 4 }, facts), en = r.lines.map((l) => l[0]);
    assert.equal(r.call, t.life ? "MAYDAY" : "PAN-PAN"); assert.equal(en[0], `${r.call}, ${r.call}, ${r.call}.`); assert.equal(en.at(-1), "Over."); assert.equal(en.at(-2), "4 people on board.");
    assert.ok(en.findIndex((x) => x.startsWith("My position")) < en.indexOf(t.en)); assert.ok(r.lines.every((l) => /[\u0B80-\u0BFF]/.test(l[1]))); assert.equal(r.sent, false); assert.ok(!en.join().includes("<"));
  }
  assert.equal(radio({ kind: "party" }, facts).ok, false);
});

test("a practice has three questions, moves its right answer about, and scores fairly", () => {
  const facts = { place: PLACES.chennai, trip: trip(), clock, hour: { wind: 20, wave: 0.9 }, highest: 1.7 };
  for (const kind of DRILL_KINDS) {
    const best = new Drill(kind, facts), worst = new Drill(kind, facts), letters = [];
    assert.match(best.tell(false).story, /^Practice\./);
    while (!best.done) { const i = best.choices().findIndex((c) => c === best.script.steps[best.at].right); assert.ok(!("right" in best.tell(false))); letters.push(i); best.answer("ABC"[i]); worst.answer("ABC"[(i + 1) % 3]); }
    assert.equal(best.score, 3); assert.equal(worst.score, 0); assert.ok(new Set(letters).size > 1, kind); assert.match(worst.tell(false).last.verdict, /^No\./); assert.equal(best.answer("A").ok, false);
    assert.match(best.tell(true).end, /[\u0B80-\u0BFF]/); assert.equal(new Drill(kind, facts).answer("D").ok, false);
  }
});

test("practice is not danger, but danger is never taken for practice", () => {
  for (const x of ["Let me practise man overboard", "Start a drill: we are sinking", "மூழ்குகிறோம் பயிற்சி"]) assert.equal(inDanger(x), false, x);
  for (const x of ["man overboard", "This is not a drill, we are sinking", "no practice, this is real, engine stopped", "sinking for real, not practice"]) assert.equal(inDanger(x), true, x);
});

test("the helpers never promise that the sea is safe", () => {
  const said = [border({ place: PLACES.rameswaram, trip: trip(), forecast: sea(12, 90), clock }).ready_text.english, ...DRILL_KINDS.flatMap((k) => { const d = new Drill(k, { place: PLACES.chennai, trip: trip(), clock, hour: { wind: 9, wave: 0.4 }, highest: 1 }); const out = []; while (!d.done) { out.push(JSON.stringify(d.tell(false))); d.answer("A"); } return [...out, JSON.stringify(d.tell(false))]; })];
  for (const s of said) assert.doesNotMatch(s, /\bsafe(r|st|ly)?\b/i);
});

test("a number or name the visitor never said is left out", () => {
  const asked = ["I go from Chennai tomorrow 5 am to 11 am, 20 km out. What will the fuel cost me?"];
  assert.deepEqual(heard({ litres_per_hour: 0.5, price_per_litre: 1, usual_income: 0 }, asked), { kept: {}, unsaid: ["litres_per_hour", "price_per_litre", "usual_income"] });
  assert.deepEqual(heard({ litres_per_hour: 5, price_per_litre: 11, usual_income: 20 }, asked).kept, {}); // times and distances are not money
  assert.deepEqual(heard({ litres_per_hour: 6, price_per_litre: 95.5, usual_income: 4000 }, ["burns six litres an hour", "diesel is 95.5, I earn 4,000"]).unsaid, []);
  assert.deepEqual(numbersIn("4k, 3 thousand, ஆறு லிட்டர், half, 1,20,000"), [4000, 3000, 120000, 6, 0.5]);
  assert.deepEqual(heard({ boat_name: "Karai", people: 1 }, ["Teach me the radio call"]).unsaid, ["boat_name", "people"]);
  assert.deepEqual(heard({ boat_name: "Kadal Rani", people: 4 }, ["my boat is kadal rani, four of us"]).unsaid, []);
  assert.deepEqual(heard({ people: 9 }, []).kept, { people: 9 });
});

test("a trip far out keeps the time of the shore it left", () => {
  assert.equal(offsetAt({ latitude: 13.1, longitude: 80.62 }, { timezone: "Etc/GMT-5", utc_offset_seconds: 18000 }), 19800);
  assert.equal(offsetAt({ latitude: 13.1, longitude: 80.4 }, { timezone: "Asia/Kolkata", utc_offset_seconds: 19800 }), 19800);
  assert.equal(offsetAt({ latitude: 57, longitude: 3 }, { timezone: "Etc/GMT", utc_offset_seconds: 0 }), 0);
});

test("broken Tamil is caught, and good Tamil and English are not", () => {
  for (const x of ["கடலுப் poundingالا க depression-ன் 바람과 பயணிக்கலாம்", "காலை 11:00 Tamil명 vicinity அளவில்", "இருட్டில் இருப்பீர்கள்", "இயantikan்ட் நின்றால்", "You can go 바람"]) assert.equal(broken(x), true, x);
  for (const x of ["போக வேண்டாம். காற்று 37 கி.மீ/மணி வரை. GPS-ஐப் பாருங்கள்.", "SOS-ஐ அழுத்துங்கள்", "Don't go. Météo-France says 5 m — take care.", "Take care", "", "MAYDAY, MAYDAY. நான் இருக்கும் இடம் (GPS-ஐப் பார்த்துச் சொல்லுங்கள்)"]) assert.equal(broken(x), false, x);
});
