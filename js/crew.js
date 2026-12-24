/**
 * The crew at work: a board over the sea that shows every agent while it works. Each step comes from the runtime's own
 * trace events, so nothing here is acted. A recorded run plays the same events back for visitors with no AI account.
 */
import { DUTIES, judge, report } from "./duties.js";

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
  { id: "safety_watch", part: "look", reads: "check", en: "Doubter", ta: "சந்தேகிப்பவர்", job: ["Looks for reasons not to go", "போகாமல் இருக்கக் காரணம்"] },
  { id: "sea_forecaster", part: "call", en: "Better times", ta: "நல்ல நேரம்", job: ["When to go instead", "எப்போது போகலாம்"] },
  { id: "harbour_scout", part: "call", en: "Harbours", ta: "துறைமுகங்கள்", job: ["Calmer places nearby", "அருகில் அமைதியான இடம்"] },
  { id: "family_helper", part: "call", en: "Family", ta: "குடும்பம்", job: ["Someone on shore", "கரையில் இருப்பவர்"] },
];
const KNOWN = new Set(CREW.map((m) => m.id)), LEVEL = { "you can go": "go", "take care": "care", "don't go": "stay" };
const SAY = {
  en: {
    title: "The crew at work", live: "Live", recorded: "Recorded", close: "Close", ask: "Ask the whole crew", watch: "Watch the crew at work", again: "Play it again",
    idle: "Resting", asked: "Asked", working: "Thinking…", reading: "Reading the forecast…", failed: "Gave no report",
    count: (n, all) => `${n} of ${all} have reported`, asking: "The guide is reading your question…", thinking: "The guide is putting it together…", stopped: "The crew stopped before finishing. Try again in a minute.",
    rules: "The fixed rules say", same: "The crew's words match.", differ: (x) => `The crew said “${x}”. Follow the rules.`, none: "The crew gave no verdict of its own.", silent: "No lookout reported, so do not use the guide's words.",
    guard: { silent: "Do not use the answer above. No lookout reported, so it does not come from the forecast.", bolder: "Do not use the answer above. It is less careful than the site's fixed rules." },
    note: (d, m) => `A real run, recorded on ${d} with the AI model ${m}. The agents looked at the forecasts kept from Cyclone Murasu, 2 November 2026. Long waits are shortened.`,
    no_key: "The agents need an AI account to look at your own trip. You can watch a recorded run now, or add your key in the chat.", see: "Watch the recorded run", key: "Add my key",
    prompt: "Call the whole crew for the trip on the page. What did they find?", no_file: "The recorded run could not be loaded. Check your connection.",
  },
  ta: {
    title: "குழு வேலை செய்கிறது", checked: "உதவியாளர்கள் ஆங்கிலத்தில் பேசினார்கள். தமிழ் வரிகள் கரையின் சரிபார்க்கப்பட்ட சொற்கள்.", live: "நேரலை", recorded: "பதிவு", close: "மூடு", ask: "முழுக் குழுவையும் கேள்", watch: "குழு வேலை செய்வதைப் பாருங்கள்", again: "மீண்டும் காட்டு",
    idle: "ஓய்வு", asked: "கேட்கப்பட்டது", working: "யோசிக்கிறது…", reading: "கணிப்பைப் படிக்கிறது…", failed: "தகவல் தரவில்லை",
    count: (n, all) => `${all}-இல் ${n} பேர் சொல்லிவிட்டார்கள்`, asking: "வழிகாட்டி உங்கள் கேள்வியைப் படிக்கிறது…", thinking: "வழிகாட்டி பதிலைத் தயார் செய்கிறது…", stopped: "குழு முடிக்கும் முன் நின்றுவிட்டது. ஒரு நிமிடம் கழித்து முயலுங்கள்.",
    rules: "நிலையான விதிகளின் பதில்", same: "குழுவின் பதிலும் அதுவே.", differ: (x) => `குழு “${x}” என்றது. விதிகளைப் பின்பற்றுங்கள்.`, none: "குழு தனியாக முடிவு சொல்லவில்லை.", silent: "காவலர் யாரும் தகவல் தரவில்லை. வழிகாட்டி சொன்னதைப் பயன்படுத்த வேண்டாம்.",
    guard: { silent: "மேலே உள்ள பதிலைப் பயன்படுத்த வேண்டாம். காவலர் யாரும் தகவல் தரவில்லை. அது கணிப்பிலிருந்து வந்ததல்ல.", bolder: "மேலே உள்ள பதிலைப் பயன்படுத்த வேண்டாம். அது தளத்தின் நிலையான விதிகளைவிடக் கவனக்குறைவானது." },
    note: (d, m) => `உண்மையான பதிவு: ${d}, AI மாதிரி ${m}. 2026 நவம்பர் 2, முராசு புயலின் கணிப்புகளைப் பார்த்தார்கள். நீண்ட காத்திருப்புகள் சுருக்கப்பட்டுள்ளன.`,
    no_key: "உங்கள் பயணத்தைப் பார்க்க உதவியாளர்களுக்கு AI கணக்கு தேவை. இப்போது ஒரு பதிவைப் பார்க்கலாம், அல்லது உரையாடலில் உங்கள் சாவியைச் சேர்க்கலாம்.", see: "பதிவைப் பாருங்கள்", key: "என் சாவியைச் சேர்",
    prompt: "பக்கத்தில் உள்ள பயணத்துக்கு முழுக் குழுவையும் கேள். அவர்கள் என்ன கண்டார்கள்?", no_file: "பதிவைப் படிக்க முடியவில்லை. இணைய இணைப்பைப் பாருங்கள்.",
  },
};
const NAMES = new RegExp(`\\b(${CREW.map((m) => m.id).join("|")})\\b`, "g");
/** Plain words for the board: no markup, and no code names. */
const plain = (text) => String(text).replace(NAMES, (id) => CREW.find((m) => m.id === id).en).replace(/\*\*|__|^#+\s*|^[-*]\s+/gm, "").replace(/\s+/g, " ").trim();
const make = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; return e; };

/** Mostly Tamil script, so a Tamil reader can use it. */
const isTamil = (text) => { const letters = text.match(/\p{L}/gu) || []; return letters.filter((c) => /[\u0B80-\u0BFF]/.test(c)).length > letters.length * 0.8; };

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
    this.page = page; this.root = document.querySelector("#crew"); this.members = new Map(); this.log = []; this.steps = new Steps((step) => this.step(step));
    if (!this.root) return;
    this.build();
    for (const b of document.querySelectorAll(".crew-open")) b.addEventListener("click", () => this.ask());
    for (const b of document.querySelectorAll(".crew-watch")) b.addEventListener("click", () => this.play());
    addEventListener("resize", () => this.lines());
  }
  get t() { return SAY[this.page.words.language]; }
  heard(reads, result) { this.steps.heard(reads, result); }

  /** Follow the real agents. */
  follow(engine) { engine.trace.addEventListener("event", (e) => {
    if (this.playing) return;
    // The trace keeps only the start of an answer. The conversation has all of it.
    const d = e.detail, whole = d.kind === "run" && d.phase === "end" && d.status !== "error" ? engine.history?.at(-1)?.content : null;
    this.steps.event(whole ? { ...d, answerPreview: whole } : d);
  }); }

  build() {
    const head = make("header"); this.title = make("h2"); this.title.id = "crew-title"; this.badge = make("span", "crew-badge"); this.shut = make("button", "quiet"); this.shut.type = "button";
    this.shut.addEventListener("click", () => this.open(false)); head.append(this.title, this.badge, this.shut);
    this.note = make("p", "crew-note"); this.now = make("p", "crew-now"); this.now.setAttribute("role", "status");
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); this.svg.setAttribute("class", "crew-lines"); this.svg.setAttribute("aria-hidden", "true");
    this.field = make("div", "crew-field"); this.field.append(this.svg);
    for (const part of ["lead", "look", "call"]) {
      const list = make("ul", `crew-${part}`);
      for (const m of CREW.filter((x) => x.part === part)) {
        const li = make("li"), name = make("strong"), job = make("small"), said = make("p"); li.dataset.state = "idle"; li.append(name, job, said); list.append(li);
        this.members.set(m.id, { ...m, li, name, job, said, state: "idle", text: "" });
      }
      this.field.append(list);
    }
    this.verdict = make("p", "crew-verdict"); this.verdict.hidden = true; this.choice = make("div", "crew-choice"); this.choice.hidden = true;
    this.root.append(head, this.note, this.choice, this.now, this.verdict, this.field);
  }

  open(on) {
    if (!on) this.playing?.stop();
    document.body.classList.toggle("crew-on", on); this.root.hidden = !on; this.labels(); if (on) requestAnimationFrame(() => this.lines());
  }

  labels() {
    if (!this.root) return;
    const t = this.t, ta = this.page.words.language === "ta";
    this.title.textContent = t.title; this.shut.textContent = t.close; this.badge.textContent = this.recorded ? t.recorded : t.live; this.badge.dataset.kind = this.recorded ? "recorded" : "live";
    for (const b of document.querySelectorAll(".crew-open")) b.textContent = t.ask;
    for (const b of document.querySelectorAll(".crew-watch")) b.textContent = t.watch;
    for (const m of this.members.values()) { m.name.textContent = ta ? m.ta : m.en; m.job.textContent = CREW.find((x) => x.id === m.id).job[ta ? 1 : 0]; m.said.textContent = m.text || (m.state === "spoke" ? "" : t[m.state]); }
  }

  clear() {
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
      if (s.do === "asked") { this.links.push([s.by || "karai_guide", s.who]); m.text = ""; if (!this.playing && this.root.hidden && matchMedia("(min-width: 1100px)").matches) this.open(true); }
      if (s.do === "spoke") m.text = this.inTamil(m, s.text);
      m.li.dataset.state = m.state; this.labels(); this.lines();
    }
    const looks = [...this.members.values()].filter((x) => x.part === "look" && x.state !== "idle"), told = looks.filter((x) => x.state === "spoke").length;
    if (s.do === "spoke" || s.do === "asked") this.say(looks.length > 1 ? this.t.count(told, this.links.some(([, to]) => to === "crew_chief") ? 8 : looks.length) : this.t.thinking);
    if (s.do === "spoke" && s.who === "crew_chief") this.say(this.t.thinking);
    if (s.do === "end") this.finish(s);
    if (s.do === "stopped") this.say(this.t.stopped);
  }
  say(text) { this.now.textContent = text; }

  /** AI models are often weak in Tamil. When a lookout did not speak it, show the site's own checked sentence, and say so. */
  inTamil(m, text) {
    const trip = this.page.trip;
    if (this.page.words.language !== "ta" || isTamil(text) || this.page.asking || !trip.result?.ok) return text;
    const words = DUTIES.includes(m.reads) ? report(m.reads, { result: trip.result, plan: trip.plan, point: trip.forecast.point, clock: trip.clock }).ready_text.tamil : m.reads === "check" ? this.page.getState().check?.ready_text?.tamil : null;
    if (words && !this.note.textContent.includes(this.t.checked)) this.note.textContent = `${this.note.textContent} ${this.t.checked}`.trim();
    return words || text;
  }

  /** The rules have the last word: compare the crew's words with the page's answer. */
  finish(s) {
    const guide = this.members.get("karai_guide"); guide.state = "spoke"; guide.text = plain(s.text); guide.li.dataset.state = "spoke"; this.labels(); this.lines(); this.say("");
    const rule = s.rule || (this.page.asking ? null : this.page.trip.result?.answer);
    if (!rule) return;
    if (!this.playing) this.log.at(-1).rule = rule;
    const asked = (id) => this.links.some(([, to]) => to === id), t = this.t, words = this.page.words.t;
    const { kind, said } = judge({ rule, text: s.text, crew: asked("crew_chief"), reported: [...this.members.values()].filter((m) => m.part === "look" && m.state === "spoke").length, elsewhere: asked("harbour_scout") || asked("sea_forecaster") });
    this.verdict.replaceChildren(make("span", "", t.rules), make("strong", "", words[rule]), make("span", "", { same: t.same, none: t.none, silent: t.silent }[kind] || t.differ(words[said])));
    this.verdict.dataset.level = rule; this.verdict.hidden = false;
    const refused = Boolean(t.guard[kind]); guide.li.toggleAttribute("data-refused", refused);
    if (refused && !this.playing) this.guard(`${t.guard[kind]} ${t.rules}: ${words[rule]}.`);
  }

  /** The site's own warning in the chat, under an answer that must not be used. */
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

  /** Ask the real agents about the trip on the page, or offer the recording when there is no key. */
  async ask() {
    this.playing?.stop();
    if (this.page.asking || !this.page.trip.result?.ok) return this.play();
    this.recorded = false; this.note.textContent = ""; this.open(true); this.clear();
    if (!this.page.helper || this.page.helper.needsKey) {
      const see = make("button", "", this.t.see), key = make("button", "quiet", this.t.key); see.type = key.type = "button";
      see.addEventListener("click", () => this.play()); key.addEventListener("click", () => { this.open(false); this.page.agents(true, { typing: false }); const who = document.querySelector("#who-answers"); if (who) { who.open = true; document.querySelector('[name="helper"][value="agents"]')?.click(); who.scrollIntoView(); } });
      this.badge.textContent = ""; this.badge.dataset.kind = ""; this.field.hidden = true; this.choice.replaceChildren(make("p", "", this.t.no_key), see, key); this.choice.hidden = false; this.say("");
      return;
    }
    this.say(this.t.asking); this.page.helper.send(this.t.prompt);
  }

  /** Play the recorded run, on the sea of that day. */
  async play() {
    this.playing?.stop();
    let on = true; const run = { stop: () => { on = false; if (this.playing === run) this.playing = null; } }; this.playing = run; this.recorded = true; this.open(true); this.clear(); this.say(this.page.words.t.loading);
    let kept; try { const answer = await fetch(RECORDED); if (!answer.ok) throw new Error(answer.status); kept = await answer.json(); } catch { if (on) { this.say(this.t.no_file); run.stop(); } return; }
    if (!on) return;
    this.note.textContent = this.t.note(kept.recorded_on, kept.model);
    if (!this.page.trip.storm) await this.page.replay(true);
    let last = 0;
    for (const s of kept[this.page.words.language] || kept.en) {
      await new Promise((r) => setTimeout(r, Math.min(Math.max(s.at - last, 0), 1100))); last = s.at;
      if (!on) return;
      this.step(s);
    }
    this.playing = null; this.recorded = true; this.labels();
    const again = make("button", "", this.t.again); again.type = "button"; again.addEventListener("click", () => this.play()); this.verdict.append(again);
  }
}
