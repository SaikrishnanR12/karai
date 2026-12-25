/** The page: draws the trip, and passes what people do to trip.js. */
import { PLACES } from "./places.js";
import { hourAt } from "./forecast.js";
import { HIGHEST, checkHour, lightAt } from "./checks.js";
import { Words } from "./words.js";
import { Trip } from "./trip.js";
import { Timeline } from "./timeline.js";
import { SeaView } from "./sea-view.js";
import { readQuestion } from "./ask.js";
import { canListen, hush, listen, speak } from "./voice.js";
import { Sos, sosWords } from "./sos.js";
import { brief, countPeople, inDanger } from "./helper.js";
import { Crew } from "./crew.js";

/** Values that blink when they change. */
const FIELDS = ["place", "leave-day", "leave-time", "back-time", "boat_length", "boat_width", "distance"], LOOK = ["look-time", "look-wind", "look-wave", "look-light"];

const $ = (id) => document.getElementById(id);
const put = (id, text) => { const node = $(id); if (node && node.textContent !== text) node.textContent = text; };
const el = (tag, text, name) => { const node = document.createElement(tag); if (text) node.textContent = text; if (name) node.className = name; return node; };

export class App {
  /** The page's own instance. Agents reach the page through it. */
  static page = null;

  constructor() {
    this.trip = new Trip((what) => this.render(what));
    this.words = new Words("en", this.trip.clock);
  }

  start() {
    this.words.language = this.saved("language") || (navigator.language?.startsWith("ta") ? "ta" : "en");
    const boat = JSON.parse(this.saved("boat") || "null");
    if (boat) for (const k of ["boat_length", "boat_width", "distance", "speed"]) if (boat[k] > 0) this.trip.plan[k] = boat[k];
    const shore = this.trip.openShore(location.hash);
    document.body.classList.toggle("is-shore", shore);
    // Nothing is assumed. The page first asks for the trip, over a daylight sea.
    this.asking = !shore; this.given = { place: PLACES[this.saved("place")] ? this.saved("place") : null }; document.body.classList.toggle("is-asking", this.asking);
    if (this.asking) { if (this.given.place) this.trip.place = PLACES[this.given.place]; this.trip.look = this.trip.clock.midnight(Date.now() / 1000, 1) + 8 * 3600; }
    this.timeline = new Timeline($("timeline"), { look: (t) => { this.stop(); this.lookFrom ||= this.snapshot(); this.trip.lookAt(t); }, trip: (t) => this.preview(t), done: () => this.commit(), looked: () => this.looked() });
    this.sos = new Sos($("sos-dialog"), this, { read: (k) => this.saved(k), write: (k, v) => this.save(k, v) });
    this.crew = new Crew(this); this.fields(); this.buttons(); this.render();
    put("network-url", new URL("karai", location.href.split("#")[0].replace(/[^/]*$/, "")).href);
    this.view = new SeaView($("sea"));
    this.view.size(this.trip.boat); this.makeRoom();
    // The agents load first (site.js calls startSea). The sea does not wait for ever if they fail.
    setTimeout(() => this.startSea(), 6000);
    this.ready = this.trip.load();
    setInterval(() => { if (this.trip.shore) this.shore(); }, 20000);
    // Read the forecast again while the page is open. forecastFor() keeps it for 20 minutes.
    const refresh = () => { if (!document.hidden) this.trip.refresh(); };
    setInterval(refresh, 5 * 60000);
    // Saving a key reloads the page. Only then does the chat open again by itself.
    addEventListener("pagehide", () => { try { sessionStorage.setItem("karai-panel", document.body.classList.contains("agents-open") && $("who-answers").open ? "open" : ""); } catch { /* It only reopens the chat. */ } });
    document.addEventListener("visibilitychange", refresh); window.addEventListener("online", refresh);
  }

  startSea() {
    if (this.seaStarted) return;
    this.seaStarted = true;
    this.view.start().catch((error) => { console.error("The 3D sea could not start", error); document.body.classList.add("no-sea"); });
  }

  saved(key) { try { return localStorage.getItem(`karai-${key}`); } catch { return null; } }
  save(key, value) { try { localStorage.setItem(`karai-${key}`, value); return true; } catch { return false; /* Private windows may refuse. The page still works. */ } }

  // ---- What people can press ----

  fields() {
    for (const p of Object.values(PLACES)) $("place").append(new Option("", p.id));
    const by = (id, use) => $(id).addEventListener("change", () => { if (this.asking) this.give(id); else this.byHand(use()); });
    by("place", () => ({ place: $("place").value }));
    for (const id of ["leave-day", "leave-time"]) by(id, () => ({ leave: Number($("leave-day").value) + Number($("leave-time").value) }));
    by("back-time", () => ({ back: Number($("back-time").value) }));
    for (const id of ["boat_length", "boat_width", "distance"]) by(id, () => ({ [id]: Number($(id).value) }));
    document.querySelector(".trip").addEventListener("submit", () => { if (this.asking) this.begin(); });
  }

  buttons() {
    $("language").addEventListener("click", () => this.setLanguage(this.words.language === "en" ? "ta" : "en"));
    $("find").addEventListener("click", () => this.showTimes());
    $("undo").addEventListener("click", async () => { this.clearQuestion(); const before = this.snapshot(); await this.trip.undo(); this.blink(before); });
    $("new-trip").addEventListener("click", () => this.askAgain());
    $("report").addEventListener("click", () => this.report());
    $("play").addEventListener("click", () => (this.playing ? this.stop() : this.play()));
    $("storm").addEventListener("click", () => { this.clearQuestion(); this.replay(!this.trip.storm); });
    $("read-out").addEventListener("click", () => this.readOut());
    $("share").addEventListener("click", () => this.openShare());
    $("share-form").addEventListener("submit", (e) => { e.preventDefault(); this.makeShoreLink({ name: $("share-name").value }); });
    $("copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("share-link").value); this.say(this.words.language === "ta" ? "நகலெடுக்கப்பட்டது." : "Copied."); } catch { $("share-link").select(); } });
    $("send-link").addEventListener("click", () => navigator.share?.({ text: this.shareText(), url: $("share-link").value }).catch(() => {}));
    $("share-close").addEventListener("click", () => $("share-dialog").close());
    $("ask-form").addEventListener("submit", (e) => { e.preventDefault(); this.ask($("question").value); });
    $("listen").addEventListener("click", () => this.hear());
    $("agents-open").addEventListener("click", () => this.agents(true));
    $("agents-close").addEventListener("click", () => this.agents(false));
    for (const b of document.querySelectorAll(".sos-open")) b.addEventListener("click", () => this.openSos());
    $("sos-setup").addEventListener("click", () => this.sos.open({ setup: true }));
    $("watch-offer").querySelector("button").addEventListener("click", () => { this.stop(); this.sos.open(this.sos.me.family.length ? { mode: "watch" } : { setup: true }); });
    $("own-trip").addEventListener("click", () => { location.hash = ""; location.reload(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("agents-open") && !document.querySelector("dialog[open]")) this.agents(false); });
  }

  // ---- First, ask about the trip ----

  /** A choice on the first screen. Nothing is checked until the person presses the button. */
  give(id) {
    const value = $(id).value;
    if (id === "place") this.given.place = value;
    else if (id === "leave-day") this.given.day = Number(value);
    else if (id === "leave-time") this.given.time = Number(value);
    else if (id === "back-time") this.given.back = Number(value);
    else this.given[id] = Number(value);
    if (id === "leave-day" || id === "leave-time") delete this.given.back;
    this.say(""); this.form();
  }

  async begin() {
    const g = this.given, missing = [["place", g.place], ["leave-day", g.day], ["leave-time", g.time], ["back-time", g.back]].filter(([, v]) => v === undefined || v === null).map(([id]) => id);
    if (missing.length) { this.say(this.words.t.begin_missing); for (const id of missing) App.blinkNode($(id)); $(missing[0]).focus(); return; }
    const boat = Object.fromEntries(["boat_length", "boat_width", "distance"].map((id) => [id, Number($(id).value)]));
    await this.change({ place: g.place, leave: g.day + g.time, back: g.back, ...boat });
  }

  /** Keep the boat out from under the first screen or the chat. */
  makeRoom() { const wide = innerWidth > 760, chat = document.body.classList.contains("agents-open"); this.view?.makeRoom(!wide ? 0 : chat ? $("assistant").offsetWidth / 2 / Math.max($("sea").clientWidth, 1) : this.asking ? -0.21 : 0); }

  /** There is a trip now, so show the answer. */
  begun() {
    if (!this.asking) return;
    this.asking = false; document.body.classList.remove("is-asking"); this.trip.past = []; this.say(""); this.makeRoom(); this.render();
    if (innerWidth <= 760) scrollTo({ top: 0 });
  }

  askAgain() {
    this.stop(); this.clearQuestion(); $("times").replaceChildren(); this.agents(false);
    this.asking = true; this.given = { place: this.trip.place.id || null }; document.body.classList.add("is-asking"); this.say(""); this.makeRoom(); this.render(); scrollTo({ top: 0 });
  }

  /** The person moved something themselves, so the old question no longer matches the page. */
  byHand(changes) { this.clearQuestion(); return this.change(changes); }
  clearQuestion() { $("question").value = ""; put("ask-reply", ""); }

  // ---- What changed blinks ----

  /** What each value shows now, to compare with later. */
  snapshot() {
    const seen = Object.fromEntries(FIELDS.map((id) => [id, $(id).value]));
    for (const id of LOOK) seen[id] = $(id).textContent;
    return { ...seen, answer: $("answer-word").textContent + $("answer-line").textContent, reasons: [...$("reasons").children].map((li) => li.textContent), trip: `${this.trip.plan.leave} ${this.trip.plan.back}` };
  }

  /** Blink each value that is different now. Nothing disappears: the colours swap. */
  blink(before, always = []) {
    // On a phone the chat covers the page. Blink once it is closed and can be seen.
    if (innerWidth <= 760 && document.body.classList.contains("agents-open")) { this.later ||= { before, always }; return; }
    const now = this.snapshot();
    for (const id of [...FIELDS, "answer", ...LOOK]) if (always.includes(id) || now[id] !== before[id]) App.blinkNode($(id));
    for (const li of $("reasons").children) if (!before.reasons.includes(li.textContent)) App.blinkNode(li);
    if (now.trip !== before.trip && this.timeline.span) App.blinkNode(this.timeline.span);
  }

  static blinkNode(node) {
    clearTimeout(node.blinking); node.classList.remove("blink"); void node.getBoundingClientRect(); node.classList.add("blink");
    node.blinking = setTimeout(() => node.classList.remove("blink"), 3300);
  }

  /** The person let go of the time bar. */
  looked() { if (!this.lookFrom) return; const before = this.lookFrom; this.lookFrom = null; this.clearQuestion(); this.blink(before); }

  agents(open, { typing = open } = {}) {
    document.body.classList.toggle("agents-open", open); $("assistant").inert = !open; $("agents-open").setAttribute("aria-expanded", String(open));
    this.makeRoom();
    // Focus in the message box opens a phone's keyboard, so only do that for someone about to type.
    (open ? (typing && document.querySelector("#ns-input")) || $("agents-close") : $("agents-open")).focus({ preventScroll: true });
    if (!open && this.later) { const { before, always } = this.later; this.later = null; $("answer").scrollIntoView({ block: "center" }); this.blink(before, always); }
  }

  async change(changes) {
    this.stop();
    const before = this.snapshot(), answer = await this.trip.set(changes);
    if (!answer.ok) { this.say(this.words.refusal(answer)); this.render(); } else { this.say(""); this.save("boat", JSON.stringify((({ boat_length, boat_width, distance, speed }) => ({ boat_length, boat_width, distance, speed }))(this.trip.plan))); if (this.trip.place.id) this.save("place", this.trip.place.id); this.begun(); }
    if (!this.asking) this.blink(before);
    return answer;
  }

  preview(times) { this.stop(); this.draft = { ...times }; this.timeline.place({ ...this.trip.full(), ...times }, this.trip.look); }
  commit() { if (this.draft) { const d = this.draft; this.draft = null; this.byHand({ leave: d.leave, back: d.back }); } }

  /** Open the SOS sheet. It calls and sends nothing: the person does that on their phone. */
  openSos() { this.stop(); hush(); this.sos.open(); return { ok: true, opened_on_page: true, called: false, sent: false, tell_the_visitor: this.trip.place.country === "IN" ? "Call the Coast Guard on 1554 now. The SOS sheet is open on the page. Nobody has been told yet: you must press call and send." : "Call 112 or the local emergency number now. The SOS sheet is open on the page. Nobody has been told yet: you must press call and send." }; }

  /** Open Shore Watch, or the family form when nobody is set up. The person switches it on. */
  openShoreWatch() {
    if (this.asking || this.trip.shore || this.trip.storm || !this.trip.result?.ok) return { ok: false, reason: "Shore Watch needs a checked trip on the page first." };
    const ready = this.sos.me.family.length > 0; this.stop(); this.sos.open(ready ? { mode: "watch" } : { setup: true });
    return { ok: true, opened_on_page: ready ? "Shore Watch" : "the form for the family's names and numbers", switched_on: false, sent: false, tell_the_visitor: ready ? "Shore Watch is open on the page. Choose how long to wait, then press Start now while you still have a signal." : "First fill in who should be told, on the page. Then open Shore Watch and start it while you still have a signal." };
  }

  setPeople(people) { if (people > 0 && people <= 60) { this.sos.me.people = people; this.save("sos", JSON.stringify(this.sos.me)); } }

  /** What the visitor has typed in the chat, oldest first. */
  get messages() { return [...document.querySelectorAll("#ns-msgs .ns-msg.user")].map((m) => m.textContent); }

  /** Read a question without any AI and do what it asks. Says what kind of question it was. */
  async understand(text) {
    if (/[\u0B80-\u0BFF]/.test(text) && this.words.language !== "ta") this.setLanguage("ta");
    if (inDanger(text)) { this.openSos(); return { kind: "sos" }; }
    const q = readQuestion(text), t = this.trip, changes = {}, asking = this.asking;
    if (q.wants === "storm") { await this.replay(true); return { kind: "storm" }; }
    if (!Object.keys(q).length) return { kind: /\bwhy\b|reason|ஏன்|காரண|\byen\b/i.test(text) ? "why" : /\b(can|should|may) ?(i|we) ?go\b|போகலாமா|pogalama/i.test(text) ? (asking ? "need" : "trip") : "lost" };
    if (t.storm) await this.replay(false);
    if (asking && q.leave === undefined && q.wants !== "times") {
      // The time is still missing. Keep what was said, and ask for the rest.
      for (const [from, to] of [["place", "place"], ["length", "boat_length"], ["distance", "distance"]]) if (q[from]) this.given[to] = q[from];
      if (q.day !== undefined) this.given.day = t.clock.midnight(t.now(), q.day);
      this.form(); App.blinkNode($("leave-time"));
      return { kind: "need" };
    }
    if (asking) { if (this.given.place && !q.place) q.place = this.given.place; for (const k of ["boat_length", "boat_width", "distance"]) if (this.given[k] || $(k).value) changes[k] = this.given[k] || Number($(k).value); }
    if (q.place) changes.place = q.place;
    if (q.length) changes.boat_length = q.length;
    if (q.distance) changes.distance = q.distance;
    if (q.leave !== undefined || q.day !== undefined || q.weekday !== undefined) {
      const clock = t.clock, now = t.now(), minutes = q.leave ?? (t.plan.leave - clock.midnight(t.plan.leave)) / 60;
      let day = q.day ?? 0;
      if (q.weekday !== undefined) day = (q.weekday - clock.parts(now).weekday + 7) % 7;
      let leave = clock.midnight(now, day) + minutes * 60;
      // "Today at 4", asked at noon, means the afternoon.
      if (q.vague && leave < now - 1800 && leave + 43200 > now && (q.day !== undefined || q.weekday !== undefined)) leave += 43200;
      if (leave < now - 1800 && q.day === undefined) leave += 86400;
      changes.leave = leave;
      if (q.back !== undefined) changes.back = clock.midnight(leave) + q.back * 60; while (changes.back !== undefined && changes.back <= leave) changes.back += 43200;
    }
    if (q.hours && changes.back === undefined && q.hours <= 48) changes.back = (changes.leave ?? t.plan.leave) + q.hours * 3600;
    const before = this.snapshot(), assumed = changes.leave !== undefined && changes.back === undefined;
    if (Object.keys(changes).length) { const answer = await this.change(changes); if (!answer.ok) return { kind: "refused", answer }; }
    if (asking && q.wants === "times") { const first = t.times().times?.[0]; if (first) await this.change({ leave: first.leave, back: first.back }); }
    // Even when the answer stays the same, show where it is.
    this.blink(before, ["answer", ...LOOK]);
    return { kind: q.wants === "times" ? "times" : "trip", assumed };
  }

  /** The question box. The page itself changes, blinks where it changed, and the question stays in the box. */
  async ask(text) {
    if (!text.trim() || this.answering) return $("question").focus();
    const aloud = this.spoke; this.spoke = false; this.answering = true; $("question").value = text;
    try {
      const done = await this.understand(text), people = countPeople(text);
      if (people) this.setPeople(people);
      if (done.kind === "times") this.showTimes(); else $("times").replaceChildren();
      if (done.kind === "why") for (const li of $("reasons").children) App.blinkNode(li);
      const said = brief(done, { words: this.words, trip: this.trip, people });
      put("ask-reply", said);
      if (aloud && done.kind !== "sos") this.speakText(said);
    } finally { this.answering = false; }
  }

  /** Everything behind the answer, in the chat. Only this and the chat button open the chat. */
  async report() { if (this.helper?.input) { this.agents(true, { typing: false }); await this.helper.report(); } else $("reasons").scrollIntoView({ block: "center" }); }

  async speakText(text) {
    hush(); this.speaking = true; this.labels();
    const heard = await speak(text.replace(/[•\n]+/g, " "), this.words.language);
    this.speaking = false; this.labels();
    if (!heard) this.say(this.words.t.no_voice);
  }

  async hear() {
    if (!canListen()) return this.say(this.words.t.no_mic);
    if (this.hearing) return;
    this.hearing = true; hush(); $("listen").classList.add("is-on"); $("question").value = ""; $("question").placeholder = this.words.t.listening;
    const heard = await listen(this.words.language, (text) => { $("question").value = text; });
    this.hearing = false; $("listen").classList.remove("is-on"); $("question").placeholder = this.words.t.ask_hint;
    if (heard) { this.spoke = true; await this.ask(heard); } else this.say(this.words.t.heard_nothing);
  }

  async readOut({ quiet = false } = {}) {
    if (this.speaking) { hush(); return; }
    const { result, plan, place } = this.trip;
    if (!result || quiet) return;
    this.speaking = true; this.labels();
    const heard = await speak(this.words.spoken(result, plan, this.trip.now(), place), this.words.language);
    this.speaking = false; this.labels();
    if (!heard) this.say(this.words.t.no_voice);
  }

  play() {
    const { leave, back } = this.trip.plan; let last = performance.now(), at = this.trip.look >= back - 600 || this.trip.look < leave ? leave : this.trip.look;
    this.playing = true; this.labels();
    const step = (now) => {
      if (!this.playing) return;
      at += ((back - leave) * Math.min(now - last, 200)) / 14000; last = now;
      this.trip.lookAt(Math.min(at, back));
      if (at >= back) this.stop(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  stop() { if (this.playing) { this.playing = false; this.labels(); } }

  // ---- What agents can do as well ----

  setLanguage(language) {
    this.words.language = language; this.save("language", language); hush(); this.render();
    return { ok: true, language };
  }

  async replay(on) { this.stop(); $("times").replaceChildren(); this.say(""); const before = this.snapshot(), first = this.asking, answer = await this.trip.replay(on); if (on) { this.begun(); this.neverAsked ||= first; } else if (this.neverAsked) { this.neverAsked = false; this.askAgain(); return answer; } this.blink(before); return answer; }

  showTimes(options = {}) {
    const r = this.trip.times(options), t = this.words.t, box = $("times");
    if (r.ok === false) return this.say(this.words.refusal(r));
    box.replaceChildren(el("h3", r.times.length ? t.better : t.none));
    for (const w of r.times) {
      const b = el("button", null, `time is-${w.answer}`); b.type = "button";
      b.append(el("strong", `${this.words.day(w.leave, this.trip.now())}, ${this.words.hour(w.leave)}`), el("span", `${t[w.answer]} · ${w.wind} ${t.kmh} · ${w.wave} ${this.words.language === "ta" ? "மீ" : "m"}`));
      b.addEventListener("click", () => { box.replaceChildren(); this.byHand({ leave: w.leave, back: w.back }); $("answer").focus({ preventScroll: false }); });
      box.append(b);
    }
  }

  openShare() {
    $("share-result").hidden = true; $("share-form").hidden = false;
    if (this.trip.storm) return this.say(this.words.t.replay);
    $("share-dialog").showModal();
  }

  shareText() {
    const w = this.words, { plan, place } = this.trip, name = $("share-name").value.trim();
    return w.language === "ta"
      ? `${name || "நான்"} ${place.tamil || place.name} கரையிலிருந்து ${w.day(plan.leave, this.trip.now())} ${w.hour(plan.leave)} கடலுக்குப் போகிறேன். ${w.day(plan.back, this.trip.now())} ${w.hour(plan.back)} மணிக்குள் திரும்ப வேண்டும்.`
      : `${name || "I am"} ${name ? "is " : ""}going to sea from ${place.name}, ${w.day(plan.leave, this.trip.now()).replace(/^To/, "to")} at ${w.hour(plan.leave)}. Due back ${w.day(plan.back, this.trip.now()).replace(/^To/, "to")} at ${w.hour(plan.back)}.`;
  }

  makeShoreLink({ name }) {
    const made = this.trip.shoreLink(location.href.split("#")[0], name);
    if (!made.ok) { this.say(this.words.refusal(made)); return made; }
    $("share-name").value = made.name || ""; $("share-link").value = made.link; put("share-text", this.shareText());
    $("share-form").hidden = true; $("share-result").hidden = false; $("send-link").hidden = !navigator.share;
    $("whatsapp").href = `https://wa.me/?text=${encodeURIComponent(`${this.shareText()} ${made.link}`)}`;
    if (!$("share-dialog").open) $("share-dialog").showModal();
    return { ok: true, shown_on_page: true, sent: false, note: "The link is on the page. The visitor sends it themselves." };
  }

  getState() { if (this.asking) return { ok: true, page_language: this.words.language === "ta" ? "Tamil" : "English", time_now: this.trip.clock.local(Date.now() / 1000), trip: null, check: null, note: "The visitor has not given a trip yet. Ask where they leave from and at what time, then call set_trip. Do not choose for them." }; return { page_language: this.words.language === "ta" ? "Tamil" : "English", ...this.trip.report() }; }

  say(text) { put("message", text); }

  // ---- Drawing ----

  render(what) {
    const t = this.trip; this.words.clock = t.clock;
    if (what === "look") { this.lookChanged(); return; }
    document.documentElement.lang = this.words.language;
    document.body.classList.toggle("is-storm", Boolean(t.storm));
    document.body.dataset.state = t.state;
    this.labels(); this.form(); this.answer(); this.shore(); this.crew?.compare();
    if (t.forecast) {
      this.timeline.draw({ hours: t.forecast.hours, boat: t.boat, point: t.forecast.point, words: this.words, trip: t.full(), look: t.look, now: t.storm ? 0 : t.now(), earliest: t.now(), from: t.storm ? 0 : Math.floor(t.now() / 3600) * 3600, describe: (time) => this.describe(time) });
      this.view?.size(t.boat); this.table(); this.lookChanged();
    }
  }

  lookChanged() {
    const { forecast, look, place } = this.trip;
    if (!forecast) return;
    this.timeline.place(this.draft ? { ...this.trip.full(), ...this.draft } : this.trip.full(), look);
    this.view?.show(forecast, look, place);
    const hour = hourAt(forecast.hours, look), w = this.words, ta = w.language === "ta", light = lightAt(look, forecast.point);
    put("look-time", `${w.day(look, this.dayNow())}, ${w.hour(look)}`);
    put("look-wind", ta ? `காற்று ${Math.round(hour.wind)} கி.மீ/மணி, ${w.direction(hour.windFrom)}` : `Wind ${Math.round(hour.wind)} km/h from the ${w.direction(hour.windFrom)}`);
    put("look-wave", ta ? `அலை ${hour.wave.toFixed(1)}\u00a0மீ, மிக உயரம் ${(hour.wave * HIGHEST).toFixed(1)}\u00a0மீ` : `Waves ${hour.wave.toFixed(1)}\u00a0m, highest about ${(hour.wave * HIGHEST).toFixed(1)}\u00a0m`);
    put("look-light", light.dark ? (light.moon && hour.cloud < 0.8 ? w.t.moonlight : w.t.dark) : w.t.day);
  }

  dayNow() { return this.trip.storm ? 0 : this.trip.now(); }

  describe(time) {
    const h = hourAt(this.trip.forecast.hours, time), w = this.words, ta = w.language === "ta";
    return `${w.day(time, this.dayNow())} ${w.hour(Math.round(time / 1800) * 1800)} · ${Math.round(h.wind)} ${w.t.kmh} · ${h.wave.toFixed(1)} ${ta ? "மீ" : "m"}`;
  }

  labels() {
    this.crew?.labels();
    const t = this.words.t;
    for (const node of document.querySelectorAll("[data-t]")) if (node.textContent !== t[node.dataset.t]) node.textContent = t[node.dataset.t];
    for (const node of document.querySelectorAll("[data-label]")) node.setAttribute("aria-label", t[node.dataset.label]);
    put("sos-setup", sosWords[this.words.language][this.sos?.me.family.length ? "change" : "setup"]);
    this.helper?.show(); this.sos?.strip();
    put("language", t.other); $("language").lang = this.words.language === "en" ? "ta" : "en";
    if (!this.hearing) $("question").placeholder = t.ask_hint;
    put("play", this.playing ? t.pause : t.play); put("read-out", this.speaking ? t.stop : t.read_out); put("storm", this.trip.storm ? t.today_sea : t.storm_button);
    $("undo").disabled = !this.trip.past.length;
  }

  form() {
    this.tripForm();
    if (this.asking) this.beginForm();
  }

  /** The same fields, empty until the person fills them. */
  beginForm() {
    const g = this.given, w = this.words, c = this.trip.clock, blank = (id) => { $(id).prepend(new Option(w.t.choose, "", true, true)); $(id).options[0].disabled = true; };
    $("place").querySelector('[value=""]')?.remove();
    if (g.place) $("place").value = g.place; else blank("place");
    if (g.day !== undefined) $("leave-day").value = g.day; else blank("leave-day");
    if (g.time !== undefined) $("leave-time").value = g.time; else blank("leave-time");
    const known = g.day !== undefined && g.time !== undefined, leave = g.day + g.time;
    if (known) $("back-time").replaceChildren(...Array.from({ length: 47 }, (_, i) => leave + (i + 2) * 1800).map((v) => new Option(`${w.hour(v)}${c.midnight(v) > c.midnight(leave) ? `, ${w.day(v, this.dayNow())}` : ""}`, v)));
    if (known && g.back !== undefined) $("back-time").value = g.back; else blank("back-time");
    $("back-time").disabled = !known;
    for (const id of ["boat_length", "boat_width", "distance"]) if (g[id]) $(id).value = g[id];
  }

  tripForm() {
    $("back-time").disabled = false; if (!this.asking) $("place").querySelector('[value=""]')?.remove();
    const { trip: t, words: w } = this, p = t.plan, c = t.clock;
    for (const option of $("place").options) if (PLACES[option.value]) option.textContent = w.language === "ta" ? PLACES[option.value].tamil : PLACES[option.value].name;
    const custom = $("place").querySelector('[value="custom"]');
    if (!t.place.id) { const o = custom || $("place").appendChild(new Option("", "custom")); o.textContent = t.place.name; o.disabled = true; o.selected = true; } else { custom?.remove(); $("place").value = t.place.id; }
    $("place").disabled = Boolean(t.storm);
    const fill = (id, list, value) => { if (!list.some(([v]) => v === value)) list.push([value, null]); list.sort((a, b) => a[0] - b[0]); $(id).replaceChildren(...list.map(([v, text]) => new Option(text ?? w.hour(v), v, false, v === value))); };
    const first = c.midnight(t.now()), days = t.storm ? 3 : 4;
    fill("leave-day", Array.from({ length: days }, (_, i) => [first + i * 86400, w.day(first + i * 86400 + 43200, this.dayNow())]), c.midnight(p.leave));
    $("leave-day").querySelectorAll("option").forEach((o) => { o.textContent = w.day(Number(o.value) + 43200, this.dayNow()); });
    fill("leave-time", Array.from({ length: 48 }, (_, i) => [i * 1800, w.hour(first + i * 1800)]), p.leave - c.midnight(p.leave));
    $("leave-time").querySelectorAll("option").forEach((o) => { o.textContent = w.hour(first + Number(o.value)); });
    fill("back-time", Array.from({ length: 47 }, (_, i) => [p.leave + (i + 2) * 1800, null]), p.back);
    $("back-time").querySelectorAll("option").forEach((o) => { const v = Number(o.value); o.textContent = `${w.hour(v)}${c.midnight(v) > c.midnight(p.leave) ? `, ${w.day(v, this.dayNow())}` : ""}`; });
    for (const id of ["boat_length", "boat_width", "distance"]) if (document.activeElement !== $(id) || !$(id).matches(":focus")) $(id).value = p[id];
  }

  answer() {
    const { trip: { result, state, plan, problem }, words: w } = this, t = w.t, ok = state === "ready" && result?.ok;
    const level = ok ? result.answer : "unknown";
    $("answer").dataset.level = state === "loading" ? "loading" : level;
    put("answer-word", state === "loading" ? t.loading : ok && this.trip.shore ? t[`shore_${level}`] : t[level]);
    put("answer-line", ok ? (this.trip.shore ? t.shore_note : t[`${level}_line`]) : state === "loading" ? "" : this.words.refusal(state === "failed" ? problem : result) || "");
    const reasons = $("reasons"); reasons.replaceChildren();
    $("figure").hidden = !ok;
    if (!ok) return;
    for (const c of result.checks) {
      const [title, text] = w.check(c, plan), item = el("li", null, `is-${c.level}`), head = el("strong", title);
      if (c.level !== "go" && !this.trip.shore) head.append(" ", el("em", t[c.level]));
      item.append(head, el("span", text)); reasons.append(item);
    }
    for (const note of w.notes(result, plan)) reasons.append(el("li", note, "note"));
    this.figure(result);
  }

  /** The boat from behind next to the highest wave, at the same scale. */
  figure({ worst }) {
    const beam = this.trip.plan.boat_width, height = worst.highest, W = 340, H = 118, scale = Math.min(34, 78 / Math.max(height, 0.8)), base = H - 14, r = (n) => n.toFixed(1);
    const b = beam * scale, x = 70, d = beam * 0.36 * scale, wave = height * scale, cx = 226, half = Math.max(wave * 1.5, 34);
    const unit = this.words.language === "ta" ? "மீ" : "m";
    $("figure").querySelector("svg").innerHTML = `<path class="sea" d="M0,${base} H${r(cx - half)} C${r(cx - half * 0.45)},${base} ${r(cx - half * 0.3)},${r(base - wave)} ${cx},${r(base - wave)} C${r(cx + half * 0.3)},${r(base - wave)} ${r(cx + half * 0.45)},${base} ${r(cx + half)},${base} H${W} V${H} H0 Z"/>
      <path class="hull" d="M${r(x - b / 2)},${r(base - d * 0.72)} C${r(x - b * 0.46)},${r(base + d * 0.12)} ${r(x - b * 0.2)},${r(base + d * 0.26)} ${x},${r(base + d * 0.3)} C${r(x + b * 0.2)},${r(base + d * 0.26)} ${r(x + b * 0.46)},${r(base + d * 0.12)} ${r(x + b / 2)},${r(base - d * 0.72)} Z"/>
      <path class="rule" d="M${r(x - b / 2)},${r(base - d * 0.72 - 9)} v-6 v3 h${r(b)} v-3 v6"/><text x="${x}" y="${r(base - d * 0.72 - 20)}" text-anchor="middle">${beam} ${unit}</text>
      <path class="rule" d="M${r(cx + half * 0.62 + 8)},${base} h6 h-3 V${r(base - wave)} h3 h-6"/><text x="${r(cx + half * 0.62 + 20)}" y="${r(base - wave / 2 + 4)}">${height} ${unit}</text>`;
  }

  table() {
    const { forecast, plan, boat } = this.trip, w = this.words, body = $("hours"); body.replaceChildren();
    for (const h of forecast.hours.filter((x) => x.time > plan.leave - 3600 && x.time <= plan.back)) {
      const level = checkHour(h, boat).reduce((a, c) => (c.score > a.score ? c : a)).level, row = el("tr");
      for (const text of [w.hour(h.time), `${Math.round(h.wind)}`, `${Math.round(h.gust)}`, h.wave.toFixed(1), (h.wave * HIGHEST).toFixed(1), h.winds.map((x) => Math.round(x.speed)).join(" / "), w.t[level]]) row.append(el("td", text));
      body.append(row);
    }
  }

  shore() {
    const t = this.trip;
    if (!t.shore) return;
    const { stage, minutes, worse } = t.shoreStatus(), ta = this.words.language === "ta", w = this.words, name = t.shore.name || (ta ? "படகு" : "The boat");
    const long = ta ? `${minutes >= 60 ? `${Math.floor(minutes / 60)} மணி ` : ""}${minutes % 60} நிமிடம்` : minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
    const help = t.place.country === "IN" ? (ta ? "பதில் இல்லை என்றால் இந்தியக் கடலோரக் காவல்படையை 1554-ல் அழையுங்கள்." : "If there is no answer, call the Indian Coast Guard on 1554.") : (ta ? "பதில் இல்லை என்றால் கடலோரக் காவல்படையை அழையுங்கள்." : "If there is no answer, call your coast guard.");
    $("shore").dataset.stage = stage;
    put("shore-title", ta ? { before: `${name} ${w.hour(t.plan.leave)} புறப்படும்`, out: `${name} கடலில்`, late: `${name} திரும்பியிருக்க வேண்டும்` }[stage] : { before: `${name} leaves ${w.day(t.plan.leave, t.now()).replace(/^To/, "to")} at ${w.hour(t.plan.leave)}`, out: `${name} should be at sea`, late: `${name} should be back` }[stage]);
    put("shore-line", stage === "late" ? `${ta ? `${long} தாமதம். அழைத்துப் பாருங்கள். ` : `${long} late. Call them first. `}${help}` : ta ? `${w.day(t.plan.back, t.now())} ${w.hour(t.plan.back)} மணிக்குள் திரும்ப வேண்டும்${stage === "out" ? `. இன்னும் ${long}.` : "."}` : `Due back ${w.day(t.plan.back, t.now()).replace(/^To/, "to")} at ${w.hour(t.plan.back)}${stage === "out" ? `, in ${long}.` : "."}`);
    const now = t.result?.ok ? t.result.worst : null;
    put("shore-change", !now ? "" : worse ? (ta ? `வானிலை மோசமாகியுள்ளது: காற்று ${t.shore.wind} என்றிருந்தது, இப்போது ${now.wind} கி.மீ/மணி. அலை ${t.shore.wave} என்றிருந்தது, இப்போது ${now.wave} மீ. அவர்களை அழையுங்கள்.` : `The forecast is worse than when this link was made: wind ${t.shore.wind}, now ${now.wind} km/h. Waves ${t.shore.wave}, now ${now.wave} m. Call them.`) : (ta ? "இணைப்பு உருவாக்கியதிலிருந்து வானிலை மோசமாகவில்லை." : "The forecast has not got worse since this link was made."));
    $("shore-change").classList.toggle("is-worse", worse);
  }
}

if (typeof document !== "undefined") {
  App.page = new App();
  App.page.start();
  // Keep the page on the phone, so SOS opens with no internet.
  if ("serviceWorker" in navigator && window.isSecureContext) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((error) => console.warn("The page could not be kept for use offline", error)));
}
