import assert from "node:assert/strict";
import test from "node:test";
import { readQuestion } from "../js/ask.js";
import { TEXT, Words } from "../js/words.js";
import { Clock } from "../js/clock.js";

const cases = [
  ["Can I go out at 4 tomorrow morning in a 7 metre boat?", { day: 1, leave: 240, length: 7 }],
  ["நாளை காலை 4 மணிக்குப் போகலாமா?", { day: 1, leave: 240 }],
  ["நாளை அதிகாலை நாலு மணிக்கு போய் 11 மணிக்கு திரும்பலாமா", { day: 1, leave: 240, back: 660 }],
  ["இன்று மாலை ஐந்து மணிக்கு கடலூரில் இருந்து", { place: "cuddalore", day: 0, leave: 1020 }],
  ["naalai kaalai 4 manikku pogalama", { day: 1, leave: 240 }],
  ["leave at 5 pm today back by 9 pm from kochi 23 foot boat 10 km out", { place: "kochi", day: 0, leave: 1020, back: 1260, length: 7, distance: 10 }],
  ["leave at 11 pm tomorrow, back at 6 am", { day: 1, leave: 1380, back: 1800 }],
  ["from 3:30 am until 10 on friday", { weekday: 5, leave: 210, back: 600 }],
  ["12 noon tomorrow", { day: 1, leave: 720 }], ["midnight at 12 midnight today", { day: 0, leave: 0 }],
  ["tonight at 10", { day: 0, leave: 1320 }], ["tomorrow evening", { day: 1, leave: 1020 }],
  ["when can I go from Rameswaram for 6 hours?", { place: "rameswaram", hours: 6, wants: "times" }],
  ["நாளை பாம்பனில் இருந்து 6 மணி நேரம் போக நல்ல நேரம் எது", { place: "rameswaram", day: 1, hours: 6, wants: "times" }],
  ["ராமேஸ்வரத்தில் நாளை காலை 5 மணிக்கு", { place: "rameswaram", day: 1, leave: 300 }], ["காசிமேட்டில் இருந்து நாளை", { place: "chennai", day: 1 }],
  ["show me cyclone murasu", { wants: "storm" }], ["How is the weather?", {}], ["I have 3 children", {}], ["", {}],
];
for (const [text, want] of cases) test(`reads: ${text || "(nothing)"}`, () => assert.deepEqual(readQuestion(text), want));

test("Tamil and English have the same phrases", () => assert.deepEqual(Object.keys(TEXT.ta).sort(), Object.keys(TEXT.en).sort()));

test("every reason can be said in both languages", () => {
  const c = { time: 1798065000, wind: 20, gust: 30, from: 45, wave: 1, highest: 1.9, beam: 1.98, centres: 2, km: 3, current: 2, by: 13, to: 225, name: "X" };
  for (const language of ["en", "ta"]) for (const id of ["wind", "waves", "thunder", "visibility", "against", "rising", "shift", "storm", "storms_unread"]) {
    const [title, text] = new Words(language, new Clock(19800)).check({ ...c, id }, {});
    assert.ok(title && text && title !== id && !/undefined|NaN|null/.test(title + text), `${language} ${id}`);
    assert.equal(/[\u0B80-\u0BFF]/.test(text), language === "ta");
  }
});

test("refusals and missing data are explained in both languages", () => {
  for (const language of ["en", "ta"]) {
    const w = new Words(language, new Clock(19800));
    for (const code of ["no_connection", "no_sea", "outside", "gap", "passed", "order", "too_long", "too_wide", "replay"]) assert.ok(w.t[code], `${language} ${code}`);
    assert.match(w.refusal({ code: "range", min: 3, max: 15 }), /3.*15/);
    assert.equal(w.notes({ missing: ["current", "visibility"], dark_hours: 0 }, {}).length, 2);
  }
  assert.ok(!/\bsafe/i.test(JSON.stringify(TEXT.en)));
});

test("hours read naturally", () => {
  const at = (l, t) => { const c = new Clock(19800); return new Words(l, c).hour(c.read(`2026-12-24T${t}`)); };
  assert.deepEqual([at("en", "00:30"), at("en", "12:00"), at("en", "16:05")], ["12:30 am", "12:00 pm", "4:05 pm"]);
  assert.deepEqual([at("ta", "04:00"), at("ta", "11:00"), at("ta", "19:30")], ["அதிகாலை 4:00", "காலை 11:00", "இரவு 7:30"]);
});
