import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { cleanPhone, seaPosition, smsLink, sosText, sosWords } from "../js/sos.js";
import { countPeople, helperWords, inDanger, reply } from "../js/helper.js";
import { Words } from "../js/words.js";
import { Clock } from "../js/clock.js";

test("phone numbers become ready to dial, and bad ones are refused", () => {
  for (const x of ["98400 00000", "+91 98400-00000", "09840000000", "919840000000", "00919840000000"]) assert.equal(cleanPhone(x), "+919840000000");
  assert.equal(cleanPhone("+94 77 123 4567"), "+94771234567");
  for (const x of ["", "12345", "98400", "call me", "98400000001234", null]) assert.equal(cleanPhone(x), null);
});

test("one message goes to everyone, on both kinds of phone", () => {
  const two = ["+919840000000", "+919840000001"];
  assert.equal(smsLink(two, "a & b"), "sms:+919840000000,+919840000001?body=a%20%26%20b");
  assert.equal(smsLink(two, "x", true), "sms:/open?addresses=+919840000000,+919840000001&body=x");
  assert.equal(smsLink(two.slice(0, 1), "x", true), "sms:+919840000000&body=x");
});

test("a position is said the way a boat's GPS says it", () => {
  assert.equal(seaPosition(13.1234, 80.4321), "13°07.404′N 080°25.926′E");
  assert.equal(seaPosition(-0.5, -9.99999999), "00°30.000′S 010°00.000′W");
});

test("the SOS message says only what is known", () => {
  const position = { latitude: 13.1234, longitude: 80.4321, metres: 12 };
  const full = sosText({ language: "en", me: { name: "Murugan", boat: "TN-02", people: 5 }, position, at: "2:05 pm", sailing: { place: "Chennai", leave: "today 4:00 am", back: "today 11:00 am" } });
  for (const part of ["Murugan, boat TN-02, 5 on board", "13.12340, 80.43210", "within 12 m", "2:05 pm", "q=13.12340,80.43210", "left Chennai", "1554"]) assert.ok(full.includes(part), part);
  const bare = sosText({ language: "en", me: {}, position: null, sailing: null, coastGuard: false });
  assert.equal(bare, "SOS! I am in danger at sea and need help. My phone has not found my position. Call 112 now and tell them this.");
  assert.ok(sosText({ language: "ta", me: {}, position, at: "x" }).includes("1554"));
});

test("SOS and the helper say the same things in both languages", () => {
  for (const say of [sosWords, helperWords]) assert.deepEqual(Object.keys(say.ta).sort(), Object.keys(say.en).sort());
});

test("danger is noticed, and ordinary questions are not danger", () => {
  for (const x of ["SOS", "we are sinking!", "engine stopped", "my engine has failed", "help!", "Help me", "man overboard", "படகு மூழ்குகிறது", "காப்பாற்றுங்கள்"]) assert.ok(inDanger(x), x);
  for (const x of ["can i go with 4 people with me? at 12 am?", "help me find a time", "is my engine big enough", "நாளை போகலாமா", ""]) assert.ok(!inDanger(x), x);
});

test("people on board are counted", () => {
  for (const [x, n] of [["can i go with 4 people with me? at 12 am?", 5], ["we are 4 people", 4], ["with 3 friends", 4], ["4 பேர் போகலாமா", 4], ["leave at 4", null]]) assert.equal(countPeople(x), n, x);
});

test("the helper answers with the page's own answer, never its own", () => {
  const words = new Words("en", new Clock(19800)), at = 1798065000;
  const checks = [{ id: "wind", level: "stay", time: at, wind: 38, gust: 51, from: 45 }, { id: "waves", level: "go", time: at, wave: 1, highest: 1.9, beam: 1.98 }];
  const trip = { now: () => at - 7200, storm: null, place: { name: "Chennai" }, plan: { leave: at, back: at + 25200 }, result: { ok: true, answer: "stay", checks, centres: null, missing: [] }, times: () => ({ times: [{ leave: at + 86400, answer: "care", wind: 30, wave: 1.1 }] }) };
  const text = reply({ kind: "trip" }, { words, trip, people: 5 });
  assert.match(text, /^Don't go\./); assert.match(text, /38 km\/h/); assert.match(text, /Better times:/); assert.match(text, /For 5 people/); assert.doesNotMatch(text, /\bsafe/i);
  assert.match(reply({ kind: "refused", answer: { code: "passed" } }, { words, trip }), /passed/);
});

test("everything the offline copy needs is there", () => {
  const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8"), core = JSON.parse(/const CORE = (\[.*?\]);/s.exec(source)[1]);
  for (const path of core) assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  for (const path of ["js/app.js", "js/sos.js", "js/helper.js"]) for (const [, name] of readFileSync(new URL(`../${path}`, import.meta.url), "utf8").matchAll(/^import .* from "\.\/(.+?)";/gm)) assert.ok(core.includes(`js/${name}`), name);
});
