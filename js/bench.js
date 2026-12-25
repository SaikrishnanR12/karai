/**
 * The place on the crew board where the helpers that need something from you do their work: the money keeper, the radio
 * helper and the drill master. Buttons and agents use the same functions, and all of it works with no AI.
 */
import { MONEY, cost } from "./extras.js";
import { DRILL_KINDS, Drill, TROUBLES, drillName, radio } from "./drill.js";
import { Reads } from "./reads.js";
import { speak } from "./voice.js";

const SAY = {
  en: {
    money: "What does this trip cost?", money_note: "Your numbers stay on this device unless you use AI.", litres_per_hour: "Litres your engine burns in an hour", price_per_litre: "Price of one litre, ₹", usual_income: "What a usual trip brings in, ₹", work: "Work it out", not_counted: "Not counted: fuel burned over the nets, ice, food, wages and repairs.",
    radio: "What to say on the radio", trouble: "What is wrong?", boat_name: "Boat's name", people: "People on board", aloud: "Read it aloud", practice: "Practice", practice_only: "This is practice. Nobody is called. If this is really happening, press SOS.",
    drill: "Practise an emergency", pick: "Which one?", again: "Practise another", close: "Close", need: "Put a checked trip on the page first.", score: (n, all) => `${n} of ${all}`, fix: (r) => `Use a number from ${r.min} to ${r.max}.`,
  },
  ta: {
    money: "இந்தப் பயணத்துக்கு எவ்வளவு செலவு?", money_note: "AI-ஐப் பயன்படுத்தாவிட்டால் உங்கள் எண்கள் இந்தக் கருவியிலேயே இருக்கும்.", litres_per_hour: "இயந்திரம் ஒரு மணி நேரத்தில் எரிக்கும் லிட்டர்", price_per_litre: "ஒரு லிட்டர் விலை, ₹", usual_income: "வழக்கமான பயண வருமானம், ₹", work: "கணக்கிடு", not_counted: "சேர்க்காதவை: வலை வீசும்போது எரியும் எரிபொருள், ஐஸ், உணவு, கூலி, பழுது.",
    radio: "ரேடியோவில் என்ன சொல்வது", trouble: "என்ன ஆபத்து?", boat_name: "படகின் பெயர்", people: "படகில் எத்தனை பேர்", aloud: "வாசித்துக் காட்டு", practice: "பயிற்சி", practice_only: "இது பயிற்சி மட்டும். யாரையும் அழைக்கவில்லை. உண்மையாக நடந்தால் SOS-ஐ அழுத்துங்கள்.",
    drill: "ஆபத்துப் பயிற்சி", pick: "எது?", again: "வேறொன்று பயிற்சி செய்", close: "மூடு", need: "முதலில் ஒரு பயணத்தைப் பக்கத்தில் சேருங்கள்.", score: (n, all) => `${all}-இல் ${n}`, fix: (r) => `${r.min} முதல் ${r.max} வரை ஓர் எண்ணைத் தாருங்கள்.`,
  },
};
const make = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = name; if (text !== undefined && text !== "") e.textContent = text; return e; };
const press = (text, run, name = "") => { const b = make("button", name, text); b.type = "button"; b.addEventListener("click", run); return b; };

export class Bench {
  constructor(page) {
    this.page = page; this.kind = null; this.drill = null; this.root = make("section", "bench"); this.root.hidden = true;
    try { this.money = JSON.parse(page.saved("money") || "{}"); } catch { this.money = {}; }
    this.call = { kind: "sinking", boat_name: "", people: null };
  }
  get ta() { return this.page.words.language === "ta"; }
  get t() { return SAY[this.ta ? "ta" : "en"]; }
  get ready() { return !this.page.asking && Boolean(this.page.trip.result?.ok); }
  refuse() { return { ok: false, reason: "There is no checked trip on the page yet. Put one there with website_set_trip first." }; }
  /** The visitor's language only, so an agent has nothing to choose or translate. */
  said(r) { return r.ready_text ? { ...r, language: this.ta ? "Tamil" : "English", ready_text: r.ready_text[this.ta ? "tamil" : "english"] } : r; }

  show(kind) {
    this.kind = kind; this.page.crew.open(true); this.draw(); this.root.hidden = false;
    this.root.scrollIntoView({ block: "nearest" });
  }
  close() { this.kind = null; this.root.hidden = true; }

  /** Work out the money with the person's own numbers, and show it. */
  cost(given = {}) {
    if (!this.ready) return this.refuse();
    for (const k of Object.keys(MONEY)) if (given[k] !== undefined) this.money[k] = given[k];
    const r = this.reckon(), old = !Object.keys(given).length; if (r.ok) this.page.save("money", JSON.stringify(this.money));
    if (r.ok && old) r.ready_text = { english: `With the numbers you gave before: ${r.ready_text.english}`, tamil: `நீங்கள் முன்பு கொடுத்த எண்களின்படி: ${r.ready_text.tamil}` };
    this.show("money");
    return r.ok ? this.said(r) : { ...r, form_open_on_page: true };
  }
  reckon() {
    const f = this.page.trip.facts(), rank = { go: 0, care: 1, stay: 2 }, better = this.page.trip.times();
    const next = better.times?.length && rank[better.best] < rank[f.result.answer] ? [...better.times].sort((a, b) => a.leave - b.leave)[0] : null;
    return cost(this.money, { ...f, answer: f.result.answer, next });
  }

  /** Show the words for a distress call. Nothing is sent. */
  radio(given = {}) {
    if (!this.ready) return this.refuse();
    const said = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)), r = radio({ kind: said.kind || this.call.kind, boat_name: said.boat_name, people: said.people }, this.page.trip.facts());
    if (!r.ok) return r;
    this.call = { ...this.call, ...said }; this.show("radio");
    // An agent gets back only what it was told. The boat's name saved for SOS stays on the page.
    const { lines, notes, ...rest } = r; return this.said(rest);
  }
  /** What the page shows: the words typed here, or else the ones saved for SOS. */
  get mine() { const me = this.page.sos?.me; return { ...this.call, boat_name: this.call.boat_name || me?.boat || "", people: this.call.people ?? me?.people ?? null }; }

  /** The visitor's letter, from a button or typed in the chat. In a test, agents made up questions of their own, so the page asks and marks them. */
  mark(choice) {
    if (!this.drill || this.drill.done) return null;
    const r = this.drill.answer(choice); if (!r.ok) return null;
    this.show("drill"); return this.asked();
  }
  /** The practice as lines for the chat: what was right, then the next question. */
  asked() {
    const d = this.drill.tell(this.ta), last = d.last && `${d.last.verdict} ${d.last.why}`;
    return [last, d.story, d.question, d.choices?.map((c) => `${c.letter}. ${c.text}`).join("\n"), d.end].filter(Boolean).join("\n\n");
  }
  /** Start a practice. */
  practise({ kind } = {}) {
    if (!this.ready) return this.refuse();
    const f = this.page.trip.facts(), highest = f.result.worst.highest, pick = kind || (highest >= f.plan.boat_width ? "capsized" : "engine");
    if (!DRILL_KINDS.includes(pick)) return { ok: false, field: "kind", reason: `Give one of: ${DRILL_KINDS.join(", ")}.` };
    const middle = (f.plan.leave + f.plan.back) / 2, hour = f.forecast.hours.reduce((a, b) => (Math.abs(b.time - middle) < Math.abs(a.time - middle) ? b : a));
    this.drill = new Drill(pick, { ...f, hour, highest, drift: Reads.drift({ ok: true, ...f }) }); this.show("drill");
    const name = drillName(pick, this.ta);
    return { ok: true, kind: pick, language: this.ta ? "Tamil" : "English", ready_text: this.ta ? `பயிற்சி தொடங்கியது: ${name}. கேள்வி பக்கத்தில் உள்ளது. A, B அல்லது C என்று அழுத்துங்கள், அல்லது இங்கே எழுதுங்கள்.` : `Practice has started: ${name}. The question is on the page. Press A, B or C, or type the letter here.` };
  }

  draw() {
    if (!this.kind) return;
    if (!this.ready) { this.close(); return; }
    const t = this.t, head = make("header"); head.append(make("h3", "", t[this.kind]));
    if (this.kind === "drill") head.append(make("span", "crew-badge practice", t.practice));
    head.append(press(t.close, () => this.close(), "quiet")); this.root.replaceChildren(head); this[`draw_${this.kind}`](t);
  }

  field(name, label, value, type = "number") {
    const l = make("label", "", label), i = make("input"); i.name = name; i.type = type; i.value = value ?? ""; if (type === "number") { i.inputMode = "decimal"; i.step = "any"; } else i.maxLength = 40;
    l.append(i); return l;
  }
  draw_money(t) {
    const form = make("form"), r = Object.keys(this.money).length ? this.reckon() : null, go = make("button", "", t.work); go.type = "submit"; form.noValidate = true;
    form.append(...Object.keys(MONEY).map((k) => { const f = this.field(k, t[k], this.money[k]); if (r && !r.ok && r.field === k) f.append(make("em", "", t.fix(MONEY[k]))); return f; }), go);
    form.addEventListener("submit", (e) => { e.preventDefault(); for (const i of form.querySelectorAll("input")) { if (i.value === "") delete this.money[i.name]; else this.money[i.name] = Number(i.value); } this.cost(this.money); });
    this.root.append(form); if (r?.ok) this.root.append(make("p", "bench-answer", r.ready_text[this.ta ? "tamil" : "english"]), make("p", "bench-note", t.not_counted)); this.root.append(make("p", "bench-note", t.money_note));
  }
  draw_radio(t) {
    const f = this.page.trip.facts(), call = this.mine, r = radio(call, f), kinds = make("div", "bench-kinds"), form = make("form"), list = make("ol", "bench-call"), i = this.ta ? 1 : 0;
    for (const [k, x] of Object.entries(TROUBLES)) { const b = press(x.name[i], () => this.radio({ kind: k })); b.setAttribute("aria-pressed", String(k === call.kind)); kinds.append(b); }
    form.append(this.field("boat_name", t.boat_name, call.boat_name, "text"), this.field("people", t.people, call.people)); form.addEventListener("submit", (e) => e.preventDefault());
    form.addEventListener("change", (e) => this.radio({ [e.target.name]: e.target.name === "people" ? Number(e.target.value) || null : e.target.value }));
    for (const [en, ta] of r.lines) { const li = make("li"), a = make("span", "", en), b = make("small", "", ta); a.lang = "en"; b.lang = "ta"; li.append(a, b); list.append(li); }
    this.root.append(kinds, form, list, press(t.aloud, () => speak(r.lines.map((l) => l[i]).join(" "), this.page.words.language).then((heard) => { if (!heard) this.page.say(this.page.words.t.no_voice); })), make("p", "bench-note", r.notes[i]));
  }
  draw_drill(t) {
    const kinds = make("div", "bench-kinds"), start = (k) => this.practise({ kind: k });
    if (!this.drill) { this.root.append(make("p", "", t.pick)); for (const k of DRILL_KINDS) kinds.append(press(drillName(k, this.ta), () => start(k))); this.root.append(kinds, make("p", "bench-note", t.practice_only)); return; }
    const d = this.drill.tell(this.ta), box = make("div", "bench-drill"); box.setAttribute("aria-live", "polite");
    box.append(make("p", "bench-name", `${d.name} · ${t.score(Math.min(d.step, d.of), d.of)}`)); if (d.story) box.append(make("p", "", d.story));
    if (d.last) { const p = make("p", "bench-last"); p.dataset.right = String(d.last.right); p.append(make("b", "", d.last.verdict), ` ${d.last.why}`); box.append(p); }
    if (d.done) { box.append(make("p", "bench-answer", d.end)); for (const k of DRILL_KINDS) kinds.append(press(drillName(k, this.ta), () => start(k))); box.append(make("p", "", t.again), kinds); }
    else { box.append(make("p", "bench-question", d.question)); const options = make("div", "bench-options"); for (const c of d.choices) options.append(press(`${c.letter}. ${c.text}`, () => this.mark(c.letter))); box.append(options); }
    this.root.append(box, make("p", "bench-note", t.practice_only));
  }
}
