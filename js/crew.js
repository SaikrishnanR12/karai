/**
 * The crew at work: a board over the sea that shows every agent while it works. Each step comes from the runtime's own
 * trace events, so nothing here is acted. A recorded run plays the same events back for visitors with no AI account.
 */
import { Bench } from "./bench.js";
import { judge, look } from "./duties.js";
import { broken } from "./heard.js";
import { Reads } from "./reads.js";

const RECORDED = new URL("../data/crew-murasu.json", import.meta.url);
/** Who is on the crew. `reads` is the page result that belongs to a lookout, so the board can show its level. */
export const CREW = [
  { id: "karai_guide", part: "lead", en: "Guide", ta: "வழிகாட்டி", job: ["Talks with you", "உங்களுடன் பேசும்"] },
  { id: "crew_chief", part: "lead", en: "Crew chief", ta: "குழுத் தலைவர்", job: ["Sends the lookouts", "காவலர்களை அனுப்பும்"] },
  { id: "wind_watcher", part: "look", reads: "wind", en: "Wind", ta: "காற்று", job: ["Strength, gusts, turns", "வேகம், திசை"] },
  { id: "wave_watcher", part: "look", reads: "waves", en: "Waves", ta: "அலை", job: ["Height and steepness", "உயரம்"] },
  { id: "sky_watcher", part: "look", reads: "sky", en: "Sky", ta: "வானம்", job: ["Cyclones, thunder, mist", "புயல், இடி, மூடுபனி"] },
  { id: "light_keeper", part: "look", reads: "light", en: "Light", ta: "வெளிச்சம்", job: ["Dark hours, the moon", "இருட்டு, நிலா"] },
  { id: "boat_checker", part: "look", reads: "boat", en: "Boat", ta: "படகு", job: ["Your boat against the waves", "படகும் அலையும்"] },
  { id: "drift_watcher", part: "look", reads: "drift", en: "Drift", ta: "மிதவை", job: ["If the engine stops", "இயந்திரம் நின்றால்"] },
  { id: "kit_packer", part: "look", reads: "kit", en: "Kit", ta: "பொருட்கள்", job: ["What to carry", "எடுத்துச் செல்ல வேண்டியவை"] },
  { id: "border_keeper", part: "look", reads: "border", en: "Border", ta: "எல்லை", job: ["The line with Sri Lanka", "இலங்கைக் கடல் எல்லை"] },
  { id: "record_keeper", part: "look", reads: "record", en: "Truth", ta: "உண்மை", job: ["How wrong forecasts were", "கணிப்பு எவ்வளவு தவறியது"] },
  { id: "heat_keeper", part: "look", reads: "heat", en: "Heat", ta: "வெப்பம்", job: ["How hot, how much water", "வெப்பமும் குடிநீரும்"] },
  { id: "safety_watch", part: "look", reads: "check", en: "Doubter", ta: "சந்தேகிப்பவர்", job: ["Looks for reasons not to go", "போகாமல் இருக்கக் காரணம்"] },
  { id: "sea_forecaster", part: "call", en: "Better times", ta: "நல்ல நேரம்", job: ["When to go instead", "எப்போது போகலாம்"] },
  { id: "harbour_scout", part: "call", en: "Harbours", ta: "துறைமுகங்கள்", job: ["Calmer places nearby", "அருகில் அமைதியான இடம்"] },
  { id: "family_helper", part: "call", en: "Family", ta: "குடும்பம்", job: ["Someone on shore", "கரையில் இருப்பவர்"] },
  { id: "money_keeper", part: "call", en: "Money", ta: "பணம்", job: ["Fuel, and what waiting costs", "எரிபொருள், காத்திருக்கும் செலவு"] },
  { id: "drill_master", part: "call", en: "Drill", ta: "பயிற்சி", job: ["Practise an emergency", "ஆபத்துக்குப் பயிற்சி"] },
  { id: "radio_helper", part: "call", en: "Radio", ta: "ரேடியோ", job: ["What to say in a call", "உதவி கேட்கும் சொற்கள்"] },
];
/** How many lookouts the chief sends. */
const LOOKS = CREW.filter((m) => m.part === "look").length;
const KNOWN = new Set(CREW.map((m) => m.id)), LEVEL = { "you can go": "go", "take care": "care", "don't go": "stay" };
const SAY = {
  en: {
    title: "The crew at work", live: "Live", recorded: "Recorded", close: "Close", ask: "Ask the whole crew", watch: "Watch the crew at work", again: "Play it again",
    idle: "Resting", asked: "Asked", working: "Thinking…", reading: "Reading the forecast…", failed: "Gave no report",
    count: (n, all) => `${n} of ${all} have reported`, asking: "The guide is reading your question…", thinking: "The guide is putting it together…", stopped: "The crew stopped before finishing. Try again in a minute.",
    rules: "The wind and wave limits say", same: "The agents agree.", differ: (x) => `The agents said “${x}”. Follow the limits.`,
    why: "The limits are set numbers, such as wind of 35 km/h or waves of 2 m. They are the same every time, and AI cannot change them.",
    about: (x) => `The crew looked at: ${x}`, moved: "You changed the trip", old: (x) => `These reports are for ${x}. They do not fit the trip on the page now.`, newer: "The forecast has changed since these reports.", re_ask: "Ask the crew about this trip", back: "Show the recorded trip again", stricter: (x) => `The agents are more careful: “${x}”. Read their reasons before you decide.`, none: "The crew gave no verdict of its own.", silent: "No lookout reported, so do not use the guide's words.",
    guard: { silent: "Do not use the answer above. No lookout reported, so it does not come from the forecast.", bolder: "Do not use the answer above. It is less careful than the wind and wave limits.", broken: "The AI's words came out broken, so they were taken away. This is the site's own answer." },
    note: (d, m) => `A real run, recorded on ${d} with the AI model ${m}. The agents looked at the forecasts kept from Cyclone Murasu, 2 November 2026. Long waits are shortened.`,
    yours: "Your trip", by_site: (x) => `The lookouts checked your trip: ${x}.`, no_ai: "No AI is connected here, so these are the lookouts' own checks of the forecast, in the site's words. Connect AI and the agents will talk it over.", needs_ai: "Speaks when AI is connected.", mine: "Back to my trip", own: "All eleven lookouts checked your trip.", press: { sea_forecaster: "Find times", harbour_scout: "Compare", family_helper: "Open", money_keeper: "Work it out", drill_master: "Start", radio_helper: "Show the words" }, no_drift: "Needs a harbour from the list, to know which way the coast faces.", see: "Watch the recorded run", key: "Add my key",
    prompt: (x) => `Call the whole crew now for the trip on the page: ${x}. What do they find?`, no_file: "The recorded run could not be loaded. Check your connection.",
  },
  ta: {
    title: "குழு வேலை செய்கிறது", checked: "உதவியாளர்கள் ஆங்கிலத்தில் பேசினார்கள். தமிழ் வரிகள் கரையின் சரிபார்க்கப்பட்ட சொற்கள்.", live: "நேரலை", recorded: "பதிவு", close: "மூடு", ask: "முழுக் குழுவையும் கேள்", watch: "குழு வேலை செய்வதைப் பாருங்கள்", again: "மீண்டும் காட்டு",
    idle: "ஓய்வு", asked: "கேட்கப்பட்டது", working: "யோசிக்கிறது…", reading: "கணிப்பைப் படிக்கிறது…", failed: "தகவல் தரவில்லை",
    count: (n, all) => `${all}-இல் ${n} பேர் சொல்லிவிட்டார்கள்`, asking: "வழிகாட்டி உங்கள் கேள்வியைப் படிக்கிறது…", thinking: "வழிகாட்டி பதிலைத் தயார் செய்கிறது…", stopped: "குழு முடிக்கும் முன் நின்றுவிட்டது. ஒரு நிமிடம் கழித்து முயலுங்கள்.",
    rules: "காற்று, அலை அளவுகளின்படி", same: "உதவியாளர்களும் அதையே சொல்கிறார்கள்.",
    why: "அளவுகள் என்பவை நிலையான எண்கள்: காற்று 35 கி.மீ/மணி, அலை 2 மீ போன்றவை. அவை எப்போதும் மாறாதவை. AI அவற்றை மாற்ற முடியாது.",
    about: (x) => `குழு பார்த்த பயணம்: ${x}`, moved: "பயணத்தை மாற்றிவிட்டீர்கள்", old: (x) => `இந்தத் தகவல்கள் ${x} பயணத்துக்கானவை. இப்போது பக்கத்தில் உள்ள பயணத்துக்குப் பொருந்தாது.`, newer: "இந்தத் தகவல்களுக்குப் பிறகு கணிப்பு மாறிவிட்டது.", re_ask: "இந்தப் பயணத்தைக் குழுவிடம் கேள்", back: "பதிவான பயணத்தை மீண்டும் காட்டு", differ: (x) => `குழு “${x}” என்றது. அளவுகளைப் பின்பற்றுங்கள்.`, stricter: (x) => `உதவியாளர்கள் அதிகக் கவனமாக இருக்கிறார்கள்: “${x}”. முடிவு செய்யும் முன் காரணங்களைப் படியுங்கள்.`, none: "குழு தனியாக முடிவு சொல்லவில்லை.", silent: "காவலர் யாரும் தகவல் தரவில்லை. வழிகாட்டி சொன்னதைப் பயன்படுத்த வேண்டாம்.",
    guard: { silent: "மேலே உள்ள பதிலைப் பயன்படுத்த வேண்டாம். காவலர் யாரும் தகவல் தரவில்லை. அது கணிப்பிலிருந்து வந்ததல்ல.", bolder: "மேலே உள்ள பதிலைப் பயன்படுத்த வேண்டாம். அது தளத்தின் நிலையான விதிகளைவிடக் கவனக்குறைவானது.", broken: "AI சொன்ன சொற்கள் சிதைந்து வந்ததால் அவை நீக்கப்பட்டன. இது தளத்தின் சொந்தப் பதில்." },
    note: (d, m) => `உண்மையான பதிவு: ${d}, AI மாதிரி ${m}. 2026 நவம்பர் 2, முராசு புயலின் கணிப்புகளைப் பார்த்தார்கள். நீண்ட காத்திருப்புகள் சுருக்கப்பட்டுள்ளன.`,
    yours: "உங்கள் பயணம்", by_site: (x) => `காவலர்கள் உங்கள் பயணத்தைப் பார்த்தார்கள்: ${x}.`, no_ai: "இங்கே AI இணைக்கப்படவில்லை. இவை கணிப்பிலிருந்து காவலர்கள் செய்த சரிபார்ப்புகள், தளத்தின் சொற்களில். AI-ஐ இணைத்தால் உதவியாளர்கள் கலந்து பேசுவார்கள்.", needs_ai: "AI இணைக்கப்பட்டால் பேசும்.", mine: "என் பயணத்துக்குத் திரும்பு", own: "பதினொரு காவலர்களும் உங்கள் பயணத்தைப் பார்த்தார்கள்.", press: { sea_forecaster: "நேரம் தேடு", harbour_scout: "ஒப்பிடு", family_helper: "திற", money_keeper: "கணக்கிடு", drill_master: "தொடங்கு", radio_helper: "சொற்களைக் காட்டு" }, no_drift: "கரை எந்தப் பக்கம் என்று தெரிய, பட்டியலில் உள்ள துறைமுகம் தேவை.", see: "பதிவைப் பாருங்கள்", key: "என் சாவியைச் சேர்",
    prompt: (x) => `பக்கத்தில் உள்ள பயணத்துக்கு இப்போது முழுக் குழுவையும் கேள்: ${x}. அவர்கள் என்ன காண்கிறார்கள்?`, no_file: "பதிவைப் படிக்க முடியவில்லை. இணைய இணைப்பைப் பாருங்கள்.",
  },
};
const NAMES = new RegExp(`\\b(${CREW.map((m) => m.id).join("|")})\\b`, "g");
/** Plain words for the board: no markup, and no code names. */
const plain = (text) => String(text).replace(NAMES, (id) => CREW.find((m) => m.id === id).en).replace(/\*\*|__|^#+\s*|^[-*]\s+/gm, "").replace(/\s+/g, " ").trim();
const make = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; return e; };

/** Mostly Tamil script, so a Tamil reader can use it. */
const isTamil = (text) => { if (broken(text)) return false; const letters = text.match(/\p{L}/gu) || []; return letters.filter((c) => /[\u0B80-\u0BFF]/.test(c)).length > letters.length * 0.8; };

/** Turns the runtime's trace into the few steps the board shows. No page needed, so it can be tested. */
export class Steps {
  constructor(tell) { this.tell = tell; this.results = new Map(); this.agents = new Map(); }
  /** The page's own result for a lookout, taken when its tool ends. */
  heard(reads, result) { this.results.set(reads, result); }

  event(e) {
    if (e.kind === "run") {
      if (e.phase === "start") this.tell({ do: "begin" });
      if (e.phase === "end") this.tell(e.status === "error" ? { do: "stopped" } : { do: "end", text: e.answerPreview || "" });
    } else if (e.kind === "agent" && KNOWN.has(e.agent)) {
      if (e.phase === "start") { this.agents.set(e.id, e.agent); this.tell({ do: "working", who: e.agent }); }
    } else if (e.kind === "tool") {
      const by = this.agents.get(e.parent);
      if (KNOWN.has(e.tool)) {
        if (e.phase === "start") this.tell({ do: "asked", who: e.tool, by });
        if (e.phase === "end") this.tell(e.status === "error" ? { do: "failed", who: e.tool } : { do: "spoke", who: e.tool, text: Steps.words(e.resultPreview) });
      } else if (by && e.phase === "start") this.tell({ do: "reading", who: by });
      else if (by && e.phase === "end") {
        const reads = CREW.find((m) => m.id === by).reads, result = reads && this.results.get(reads);
        const level = result ? (reads === "check" ? LEVEL[result.answer] : result.level) : null;
        this.tell({ do: "read", who: by, level: level || null });
      }
    }
  }
  /** A preview may be plain text, or the start of the runtime's JSON envelope. */
  static words(preview = "") {
    const m = /^\{"cruse":\d+,"text":"((?:[^"\\]|\\.)*)/.exec(preview);
    const cut = preview.length >= 240 && !(m && /^"/.test(preview.slice(m[0].length))) ? "…" : "";
    if (!m) return plain(preview) + cut;
    try { return plain(JSON.parse(`"${m[1].replace(/\\(u[0-9a-f]{0,3})?$/i, "")}"`)) + cut; } catch { return plain(m[1]) + cut; }
  }
}

export class Crew {
  constructor(page) {
    this.page = page; this.bench = new Bench(page); this.root = document.querySelector("#crew"); this.members = new Map(); this.log = []; this.steps = new Steps((step) => this.step(step));
    if (!this.root) return;
    this.build();
    for (const b of document.querySelectorAll(".crew-open")) b.addEventListener("click", () => this.ask());
    for (const b of document.querySelectorAll(".crew-watch")) b.addEventListener("click", () => this.play());
    addEventListener("resize", () => this.lines());
  }
  get t() { return SAY[this.page.words.language]; }
  heard(reads, result) { this.steps.heard(reads, result); }
  /** The real crew is out: the chief was called and has not answered yet. */
  get sent() { return !this.playing && ["asked", "working"].includes(this.members.get("crew_chief")?.state); }

  /** Follow the real agents. */
  follow(engine) { engine.trace.addEventListener("event", (e) => {
    if (this.playing) return;
    // The trace keeps only the start of an answer. The conversation has all of it.
    const d = e.detail, whole = d.kind === "run" && d.phase === "end" && d.status !== "error" ? engine.history?.at(-1)?.content : null;
    this.steps.event(whole ? { ...d, answerPreview: whole } : d);
  }); }

  build() {
    const head = make("header"); this.title = make("h2"); this.title.id = "crew-title"; this.badge = make("span", "crew-badge"); this.shut = make("button", "quiet"); this.shut.type = "button";
    this.shut.addEventListener("click", () => { if (this.recorded && this.borrowed) this.mine(); else this.open(false); }); head.append(this.title, this.badge, this.shut);
    this.note = make("p", "crew-note"); this.topic = make("p", "crew-topic"); this.now = make("p", "crew-now"); this.now.setAttribute("role", "status");
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); this.svg.setAttribute("class", "crew-lines"); this.svg.setAttribute("aria-hidden", "true");
    this.field = make("div", "crew-field"); this.field.append(this.svg);
    for (const part of ["lead", "look", "call"]) {
      const list = make("ul", `crew-${part}`);
      for (const m of CREW.filter((x) => x.part === part)) {
        const li = make("li"), name = make("strong"), job = make("small"), said = make("p"); li.dataset.state = "idle"; li.append(name, job, said); list.append(li);
        let press = null; if (part === "call") { press = make("button"); press.type = "button"; press.addEventListener("click", () => this.help(m.id)); li.append(press); }
        this.members.set(m.id, { ...m, li, name, job, said, state: "idle", text: "", press });
      }
      this.field.append(list);
    }
    this.verdict = make("p", "crew-verdict"); this.verdict.hidden = true; this.choice = make("div", "crew-choice"); this.choice.hidden = true;
    this.root.append(head, this.note, this.topic, this.choice, this.now, this.bench.root, this.verdict, this.field);
  }

  open(on) {
    if (!on) this.playing?.stop();
    document.body.classList.toggle("crew-on", on); this.root.hidden = !on; this.labels(); if (on) requestAnimationFrame(() => this.lines());
  }

  labels() {
    if (!this.root) return;
    const t = this.t, ta = this.page.words.language === "ta";
    if (this.recorded && this.kept) this.note.textContent = t.note(this.kept.recorded_on, this.kept.model);
    this.title.textContent = t.title; this.shut.textContent = t.close; this.badge.textContent = this.recorded ? t.recorded : this.bySite ? t.yours : t.live; this.badge.dataset.kind = this.recorded ? "recorded" : "live";
    for (const b of document.querySelectorAll(".crew-open")) b.textContent = t.ask;
    for (const b of document.querySelectorAll(".crew-watch")) b.textContent = t.watch;
    for (const m of this.members.values()) { m.name.textContent = ta ? m.ta : m.en; m.job.textContent = CREW.find((x) => x.id === m.id).job[ta ? 1 : 0]; if (m.press) m.press.textContent = t.press[m.id]; m.said.textContent = m.text || (m.state === "spoke" ? "" : t[m.state]); }
  }

  clear() {
    this.bySite = false; this.root.classList.remove("by-site");
    this.subject = null; this.last = null; this.root.classList.remove("is-old"); this.topic.textContent = "";
    this.log = []; this.began = performance.now(); this.links = []; this.verdict.hidden = true; this.choice.hidden = true; this.field.hidden = false; this.steps.results.clear();
    for (const m of this.members.values()) { m.state = "idle"; m.text = ""; m.li.dataset.state = "idle"; delete m.li.dataset.level; m.li.removeAttribute("data-refused"); }
    this.lines(); this.labels();
  }

  /** One step of the work, live or recorded. */
  step(s) {
    if (s.do === "begin") { this.recorded = Boolean(this.playing); if (!this.playing) this.note.textContent = ""; this.clear(); this.say(this.t.asking); }
    if (!this.playing) this.log.push({ at: Math.round(performance.now() - this.began), ...s });
    const m = this.members.get(s.who);
    if (m) {
      if (s.do === "read") { if (s.level) m.li.dataset.level = s.level; m.state = "working"; } else if (!(s.do === "working" && m.state === "spoke")) m.state = s.do;
      if (s.do === "asked") { this.links.push([s.by || "karai_guide", s.who]); m.text = ""; if (s.who === "crew_chief") this.about(); if (!this.playing && this.root.hidden && matchMedia("(min-width: 1100px)").matches) this.open(true); }
      if (s.do === "spoke") { m.text = this.inTamil(m, s.text); if (!this.playing) this.log.at(-1).text = m.text; }
      m.li.dataset.state = m.state; this.labels(); this.lines();
    }
    const looks = [...this.members.values()].filter((x) => x.part === "look" && x.state !== "idle"), told = looks.filter((x) => x.state === "spoke").length;
    if (s.do === "spoke" || s.do === "asked") this.say(looks.length > 1 ? this.t.count(told, this.links.some(([, to]) => to === "crew_chief") ? LOOKS : looks.length) : this.t.thinking);
    if (s.do === "spoke" && s.who === "crew_chief") this.say(this.t.thinking);
    if (s.do === "end") this.finish(s);
    if (s.do === "stopped") { this.wanted = false; this.say(this.t.stopped); }
  }
  say(text) { this.now.textContent = text; }

  /** AI models are often weak in Tamil. When a lookout did not speak it, show the site's own checked sentence, and say so. */
  inTamil(m, text) {
    const trip = this.page.trip;
    if (this.page.words.language !== "ta" || isTamil(text) || this.page.asking || !trip.result?.ok) return text;
    // The lookout's own checked report, as the page gave it.
    const kept = this.steps.results.get(m.reads)?.ready_text, own = typeof kept === "string" ? kept : kept?.tamil, words = own && isTamil(own) ? own : null;
    if (words && !this.note.textContent.includes(this.t.checked)) this.note.textContent = `${this.note.textContent} ${this.t.checked}`.trim();
    return words || text;
  }

  /** The rules have the last word: compare the crew's words with the page's answer. */
  finish(s) {
    const bad = !this.playing && broken(s.text);
    if (bad) { const own = this.page.asking ? "" : this.page.getState().check?.ready_text?.[this.page.words.language === "ta" ? "tamil" : "english"] || ""; s.text = own; this.log.at(-1).text = own; this.log.at(-1).broken = true; this.replace(`${this.t.guard.broken}${own ? `\n\n${own}` : ""}`); }
    const guide = this.members.get("karai_guide"); guide.state = "spoke"; guide.text = plain(s.text); guide.li.dataset.state = "spoke"; this.labels(); this.lines(); this.say("");
    if (!this.subject) this.about();
    const rule = s.rule || this.subject?.rule;
    if (!rule) return;
    if (!this.playing) this.log.at(-1).rule = rule;
    const asked = (id) => this.links.some(([, to]) => to === id);
    const { kind, said } = judge({ rule, text: s.text, crew: asked("crew_chief") || this.wanted, reported: [...this.members.values()].filter((m) => m.part === "look" && m.state === "spoke").length, elsewhere: asked("harbour_scout") || asked("sea_forecaster") });
    this.wanted = false; this.last = { rule, kind, said };
    const refused = Boolean(this.t.guard[kind]); guide.li.toggleAttribute("data-refused", refused);
    if (refused && !this.playing) this.guard(`${this.t.guard[kind]} ${this.t.rules}: ${this.page.words.t[rule]}.`);
    this.compare();
  }

  /** The trip on the page now: what it is, and the answer of the limits. */
  present() {
    const trip = this.page.trip, w = this.page.words;
    if (this.page.asking || !trip.result?.ok) return null;
    return { trip: JSON.stringify([trip.place.id || [trip.place.latitude, trip.place.longitude], trip.plan, Boolean(trip.storm)]), rule: trip.result.answer, place: trip.place, plan: { ...trip.plan }, today: trip.storm ? 0 : trip.now() };
  }
  /** A trip in the visitor's words. */
  tell({ place, plan, today }) {
    const w = this.page.words, ta = w.language === "ta";
    return `${ta ? place.tamil || place.name : place.name}, ${w.day(plan.leave, today)}, ${w.hour(plan.leave)} – ${w.hour(plan.back)}, ${ta ? `${plan.boat_length} × ${plan.boat_width} மீ படகு` : `a boat of ${plan.boat_length} × ${plan.boat_width} m`}`;
  }
  /** Remember which trip the crew was asked about. */
  about() { this.subject = this.present(); if (this.subject) this.topic.textContent = this.t.about(this.tell(this.subject)); }

  /** The page changed. Reports about another trip must never look like an answer to this one. */
  compare() {
    if (!this.root) return;
    this.bench.draw();
    if (!this.subject) return;
    if (this.page.asking) { this.open(false); this.clear(); return; }
    const now = this.present(), t = this.t, words = this.page.words.t;
    if (!now) return;
    if (this.bySite) { if (!this.root.hidden) this.checks(); return; }
    const moved = now.trip !== this.subject.trip, old = moved || now.rule !== this.subject.rule;
    if (old) this.playing?.stop();
    this.root.classList.toggle("is-old", old); this.topic.textContent = old ? "" : t.about(this.tell(this.subject));
    const button = (text, run) => { const b = make("button", "", text); b.type = "button"; b.addEventListener("click", run); return b; };
    if (old) {
      this.verdict.replaceChildren(make("strong", "", moved ? t.moved : t.newer), make("span", "", moved ? t.old(this.tell(this.subject)) : ""), button(t.re_ask, () => this.ask()), this.recorded ? button(t.back, () => this.play()) : "");
      this.verdict.dataset.level = "old"; this.verdict.hidden = false; this.say("");
    } else if (this.last) {
      const { rule, kind, said } = this.last;
      this.verdict.replaceChildren(make("span", "", t.rules), make("strong", "", words[rule]), make("span", "", { same: t.same, none: t.none, silent: t.silent, stricter: t.stricter(words[said]) }[kind] || t.differ(words[said])), this.recorded && !this.playing ? button(this.borrowed ? t.mine : t.again, () => (this.borrowed ? this.mine() : this.play())) : kind === "silent" ? button(t.re_ask, () => this.ask()) : "", make("small", "", t.why));
      this.verdict.dataset.level = rule; this.verdict.hidden = false;
    } else this.verdict.hidden = true;
  }

  /** The site's own warning in the chat, under an answer that must not be used. */
  /** Take a broken answer out of the chat and put the site's own words in its place. */
  replace(text) { setTimeout(() => { const last = [...document.querySelectorAll("#ns-msgs .ns-msg.bot")].at(-1); if (last) { last.textContent = text; last.setAttribute("role", "alert"); } }, 400); }
  guard(text) {
    setTimeout(() => {
      const list = document.querySelector("#ns-msgs"); if (!list) return;
      const last = [...list.querySelectorAll(".ns-msg.bot")].at(-1), note = make("p", "guard", text); last?.classList.add("refused"); note.setAttribute("role", "alert"); list.append(note); list.scrollTop = list.scrollHeight;
    }, 400);
  }

  /** Lines from whoever asked to whoever was asked. */
  lines() {
    if (!this.svg || this.root.hidden) return;
    const box = this.field.getBoundingClientRect(), at = (id) => { const r = this.members.get(id).li.getBoundingClientRect(); return { left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top, mid: r.left + r.width / 2 - box.left }; };
    this.svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    this.svg.replaceChildren(...(this.links || []).map(([from, to]) => {
      const a = at(from), b = at(to), path = document.createElementNS("http://www.w3.org/2000/svg", "path"), below = a.bottom + 11, first = b.top - a.bottom < 40, gutter = b.left - 5;
      // Beside each other, straight down, or down the gap between the cards to a lower row.
      path.setAttribute("d", b.top < a.bottom ? `M${a.right} ${a.top + 40}H${b.left}` : first ? `M${a.mid} ${a.bottom}V${below}H${b.mid}V${b.top}` : `M${a.mid} ${a.bottom}V${below}H${gutter}V${b.top + 18}H${b.left}`);
      path.dataset.state = this.members.get(to).state; return path;
    }));
  }

  /** The whole crew on the trip on the page: the real agents when AI is connected, or else the lookouts' own checks. */
  async ask() {
    this.playing?.stop();
    if (this.page.asking || !this.page.trip.result?.ok) return this.play();
    this.recorded = false; this.note.textContent = ""; this.open(true); this.clear();
    if (!this.page.helper || this.page.helper.needsKey) { this.checks(); return; }
    this.say(this.t.asking); this.wanted = true; this.page.helper.send(this.t.prompt(this.tell(this.present())));
  }

  /** Every lookout's own check of this trip, with no AI. It says so, and the two who only talk stay silent. */
  async checks() {
    const { trip, words } = this.page, t = this.t, language = words.language === "ta" ? "tamil" : "english";
    this.clear(); this.recorded = false; this.bySite = true; this.root.classList.add("by-site"); this.subject = this.present();
    const facts = trip.facts(), mine = this.subject, reports = new Map();
    for (const m of this.members.values()) { if (m.part === "lead") m.text = t.needs_ai; if (m.part === "look") { m.state = "reading"; m.li.dataset.state = "reading"; } }
    this.topic.textContent = t.by_site(this.tell(this.subject)); this.note.textContent = t.no_ai;
    const looks = [...this.members.values()].filter((m) => m.part === "look"), rule = this.subject.rule;
    const verdict = () => {
      const told = looks.filter((m) => m.state === "spoke").length, see = make("button", "quiet", t.see), key = make("button", "", t.key); see.type = key.type = "button";
      see.addEventListener("click", () => this.play()); key.addEventListener("click", () => this.connect());
      this.verdict.replaceChildren(make("span", "", t.rules), make("strong", "", words.t[rule]), make("span", "", told === looks.length ? t.own : t.count(told, looks.length)), key, see, make("small", "", t.why));
      this.verdict.dataset.level = rule; this.verdict.hidden = false; this.say(""); this.labels(); this.lines();
    };
    verdict();
    // Most answer at once. Two read something more first.
    await Promise.all(looks.map(async (m) => {
      const check = m.reads === "check" ? this.page.getState().check : null;
      const r = check || (m.reads === "drift" ? Reads.drift({ ok: true, ...facts }) : await look(m.reads, facts).catch(() => ({ ok: false })));
      // The trip changed, or the board now shows something else.
      if (this.subject !== mine || !this.bySite) return;
      m.state = r.ok ? "spoke" : "failed"; m.text = r.ready_text?.[language] || (m.reads === "drift" && r.field === "place" ? t.no_drift : ""); m.li.dataset.state = m.state;
      const level = check ? LEVEL[check.answer] : r.level; if (level) m.li.dataset.level = level;
      verdict();
    }));
  }

  /** A helper's own button. It works with no AI, and does what the agent would do. */
  async help(id) {
    const m = this.members.get(id), trip = this.page.trip, w = this.page.words, ta = w.language === "ta";
    if (id === "money_keeper") { this.bench.show("money"); return; }
    if (id === "radio_helper") { this.bench.show("radio"); return; }
    if (id === "drill_master") { this.bench.drill = null; this.bench.show("drill"); return; }
    if (id === "family_helper") { const r = this.page.openShoreWatch(); if (!r.ok) this.tellHelp(m, trip.storm ? w.t.replay : r.reason, false); return; }
    if (trip.storm) { this.tellHelp(m, w.t.replay, false); return; }
    m.state = "reading"; m.li.dataset.state = "reading"; this.labels();
    const { leave, back, ...rest } = trip.asArguments(), before = this.present()?.trip, l = ta ? "tamil" : "english";
    const r = await (id === "sea_forecaster" ? Reads.times({ trip_hours: (trip.plan.back - trip.plan.leave) / 3600, ...rest }) : Reads.harbours({ leave, back, ...rest })).catch(() => ({ ok: false }));
    if (this.present()?.trip !== before) return;
    if (!r.ok) this.tellHelp(m, "", false);
    else this.tellHelp(m, id === "sea_forecaster" ? (r.times.length ? r.times.map((x) => x.ready_text[l]).join(" ") : w.t.none) : [r.result_text[l], ...r.harbours.filter((h) => h.ready_text).map((h) => `${h.ready_text[l]}`)].join(" "), true);
  }
  tellHelp(m, text, ok) { m.state = ok ? "spoke" : "failed"; m.text = text; m.li.dataset.state = m.state; this.labels(); this.lines(); }

  /** Open the place in the chat where a visitor adds an AI key. */
  connect() {
    this.open(false); this.page.agents(true, { typing: false });
    const who = document.querySelector("#who-answers"); if (who) { who.open = true; document.querySelector('[name="helper"][value="agents"]')?.click(); who.scrollIntoView(); }
  }
  /** Leave the recording and give the visitor their own trip back. */
  async mine() { this.playing?.stop(); this.borrowed = false; this.open(false); this.recorded = false; this.clear(); if (this.page.trip.storm) await this.page.replay(false); }

  /** Play the recorded run, on the sea of that day. */
  async play() {
    this.playing?.stop();
    this.bench.close(); let on = true; const run = { stop: () => { on = false; if (this.playing === run) this.playing = null; } }; this.playing = run; this.recorded = true; this.open(true); this.clear(); this.say(this.page.words.t.loading);
    let kept; try { const answer = await fetch(RECORDED); if (!answer.ok) throw new Error(answer.status); kept = await answer.json(); } catch { if (on) { this.say(this.t.no_file); run.stop(); } return; }
    if (!on) return;
    this.kept = kept; this.labels();
    // The visitor's own trip is only put aside, and comes back when they close this.
    if (!this.page.trip.storm) { this.borrowed = !this.page.asking; await this.page.replay(true); }
    // The recorded words fit one trip and one boat, so put exactly those on the page.
    await this.page.trip.set(kept.trip);
    if (!on) return;
    let last = 0;
    for (const s of kept[this.page.words.language] || kept.en) {
      await new Promise((r) => setTimeout(r, Math.min(Math.max(s.at - last, 0), 1100))); last = s.at;
      if (!on) return;
      this.step(s);
    }
    this.playing = null; this.labels(); this.compare();
  }
}
