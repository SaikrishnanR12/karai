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
import { inDanger } from "./helper.js";

/** Parts of the page that glow when they change. */
const FIELDS = ["place", "leave-day", "leave-time", "back-time", "boat_length", "boat_width", "distance"], AREAS = ["answer", "reasons", "caption", "timeline"];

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
    this.timeline = new Timeline($("timeline"), { look: (t) => { this.stop(); this.trip.lookAt(t); }, trip: (t) => this.preview(t), done: () => this.commit() });
    this.sos = new Sos($("sos-dialog"), this, { read: (k) => this.saved(k), write: (k, v) => this.save(k, v) });
    this.fields(); this.buttons(); this.render();
    put("network-url", new URL("karai", location.href.split("#")[0].replace(/[^/]*$/, "")).href);
    this.view = new SeaView($("sea"));
    this.view.size(this.trip.boat);
    // The agents load first (site.js calls startSea). The sea does not wait for ever if they fail.
    setTimeout(() => this.startSea(), 6000);
    this.ready = this.trip.load();
    setInterval(() => { if (this.trip.shore) this.shore(); }, 20000);
    // Read the forecast again while the page is open. forecastFor() keeps it for 20 minutes.
    const refresh = () => { if (!document.hidden) this.trip.refresh(); };
    setInterval(refresh, 5 * 60000);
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
    $("place").addEventListener("change", () => this.change({ place: $("place").value }));
    for (const id of ["leave-day", "leave-time"]) $(id).addEventListener("change", () => this.change({ leave: Number($("leave-day").value) + Number($("leave-time").value) }));
    $("back-time").addEventListener("change", () => this.change({ back: Number($("back-time").value) }));
    for (const id of ["boat_length", "boat_width", "distance"]) $(id).addEventListener("change", () => this.change({ [id]: Number($(id).value) }));
  }

  buttons() {
    $("language").addEventListener("click", () => this.setLanguage(this.words.language === "en" ? "ta" : "en"));
    $("find").addEventListener("click", () => this.showTimes());
    $("undo").addEventListener("click", async () => { const before = this.snapshot(); await this.trip.undo(); this.glow(before); });
    $("report").addEventListener("click", () => this.report());
    $("play").addEventListener("click", () => (this.playing ? this.stop() : this.play()));
    $("storm").addEventListener("click", () => this.replay(!this.trip.storm));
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
    $("own-trip").addEventListener("click", () => { location.hash = ""; location.reload(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("agents-open") && !document.querySelector("dialog[open]")) this.agents(false); });
  }

  /** What each part shows now, to compare with later. */
  snapshot() {
    const p = this.trip.plan, seen = Object.fromEntries(FIELDS.map((id) => [id, $(id).value]));
    return { ...seen, answer: $("answer-word").textContent + $("answer-line").textContent, reasons: $("reasons").textContent, caption: $("look-wind").textContent + $("look-wave").textContent + $("look-time").textContent, timeline: `${p.leave} ${p.back} ${this.trip.place.name} ${Boolean(this.trip.storm)}` };
  }

  /** Make whatever changed glow up and down, slowly, three times. */
  glow(before, always = []) {
    const now = this.snapshot(), ids = [...FIELDS, ...AREAS].filter((id) => always.includes(id) || now[id] !== before[id]);
    // On a phone the chat covers the page. Glow once it is closed and can be seen.
    if (innerWidth <= 760 && document.body.classList.contains("agents-open")) { this.toGlow = new Set([...(this.toGlow || []), ...ids]); return; }
    for (const id of ids) App.shine($(id));
  }

  static shine(node) {
    clearTimeout(node.shining); node.classList.remove("glow"); void node.offsetWidth; node.classList.add("glow");
    node.shining = setTimeout(() => node.classList.remove("glow"), 3700);
  }

  agents(open, { typing = open } = {}) {
    document.body.classList.toggle("agents-open", open); $("assistant").inert = !open; $("agents-open").setAttribute("aria-expanded", String(open));
    try { sessionStorage.setItem("karai-panel", open ? "open" : ""); } catch { /* It only reopens the panel after a key is saved. */ }
    this.view?.makeRoom(open && innerWidth > 760 ? $("assistant").offsetWidth / 2 / Math.max($("sea").clientWidth, 1) : 0);
    // Focus in the message box opens a phone's keyboard, so only do that for someone about to type.
    (open ? (typing && document.querySelector("#ns-input")) || $("agents-close") : $("agents-open")).focus({ preventScroll: true });
    if (!open && this.toGlow?.size) { const ids = this.toGlow; this.toGlow = null; $("answer").scrollIntoView({ block: "center" }); for (const id of ids) App.shine($(id)); }
  }

  async change(changes) {
    this.stop();
    const before = this.snapshot(), answer = await this.trip.set(changes);
    if (!answer.ok) { this.say(this.words.refusal(answer)); this.render(); } else { this.say(""); this.save("boat", JSON.stringify((({ boat_length, boat_width, distance, speed }) => ({ boat_length, boat_width, distance, speed }))(this.trip.plan))); }
    this.glow(before, answer.ok ? [] : ["answer"]);
    return answer;
  }

  preview(times) { this.stop(); this.draft = { ...times }; this.timeline.place({ ...this.trip.full(), ...times }, this.trip.look); }
  commit() { if (this.draft) { const d = this.draft; this.draft = null; this.change({ leave: d.leave, back: d.back }); } }

  /** Open the SOS sheet. It calls and sends nothing: the person does that on their phone. */
  openSos() { this.stop(); hush(); this.sos.open(); return { ok: true, opened_on_page: true, called: false, sent: false, tell_the_visitor: this.trip.place.country === "IN" ? "Call the Coast Guard on 1554 now. The SOS sheet is open on the page. Nobody has been told yet: you must press call and send." : "Call 112 or the local emergency number now. The SOS sheet is open on the page. Nobody has been told yet: you must press call and send." }; }

  setPeople(people) { if (people > 0 && people <= 60) { this.sos.me.people = people; this.save("sos", JSON.stringify(this.sos.me)); } }

  /** Read a question without any AI and do what it asks. Says what kind of question it was. */
  async understand(text) {
    if (/[\u0B80-\u0BFF]/.test(text) && this.words.language !== "ta") this.setLanguage("ta");
    if (inDanger(text)) { this.openSos(); return { kind: "sos" }; }
    const q = readQuestion(text), t = this.trip, changes = {};
    if (q.wants === "storm") { await this.replay(true); return { kind: "storm" }; }
    if (!Object.keys(q).length) return { kind: /\bwhy\b|reason|ஏன்|காரண|\byen\b/i.test(text) ? "why" : /\b(can|should|may) (i|we) go\b|போகலாமா|pogalama/i.test(text) ? "trip" : "lost" };
    if (t.storm) await this.replay(false);
    if (q.place) changes.place = q.place;
    if (q.length) changes.boat_length = q.length;
    if (q.distance) changes.distance = q.distance;
    if (q.leave !== undefined || q.day !== undefined || q.weekday !== undefined) {
      const clock = t.clock, now = t.now(), minutes = q.leave ?? (t.plan.leave - clock.midnight(t.plan.leave)) / 60;
      let day = q.day ?? 0;
      if (q.weekday !== undefined) day = (q.weekday - clock.parts(now).weekday + 7) % 7;
      let leave = clock.midnight(now, day) + minutes * 60;
      if (leave < now - 1800 && q.day === undefined) leave += 86400;
      changes.leave = leave;
      if (q.back !== undefined) changes.back = leave + (q.back - minutes) * 60;
    }
    if (q.hours && changes.back === undefined && q.hours <= 48) changes.back = (changes.leave ?? t.plan.leave) + q.hours * 3600;
    const before = this.snapshot();
    if (Object.keys(changes).length) { const answer = await this.change(changes); if (!answer.ok) return { kind: "refused", answer }; }
    // Even when the answer stays the same, show where it is.
    this.glow(before, ["answer"]);
    return { kind: q.wants === "times" ? "times" : "trip" };
  }

  /** The question box over the sea. The reply comes in the chat, and the page glows where it changed. */
  async ask(text) {
    if (!text.trim()) return $("question").focus();
    const aloud = this.spoke; this.spoke = false;
    if (!this.helper?.input) {
      // The chat could not load. The page can still answer by itself.
      const { kind } = await this.understand(text);
      if (kind === "lost") return this.say(this.words.t.heard_nothing);
      if (kind === "times") this.showTimes();
      if (aloud && kind === "trip") this.readOut();
      return;
    }
    $("question").value = ""; this.agents(true, { typing: false });
    const said = await this.helper.say(text);
    if (aloud && said) this.speakText(said);
  }

  /** Everything behind the answer, in the chat. */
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

  async replay(on) { this.stop(); $("times").replaceChildren(); this.say(""); const before = this.snapshot(), answer = await this.trip.replay(on); this.glow(before); return answer; }

  showTimes(options = {}) {
    const r = this.trip.times(options), t = this.words.t, box = $("times");
    if (r.ok === false) return this.say(this.words.refusal(r));
    box.replaceChildren(el("h3", r.times.length ? t.better : t.none));
    for (const w of r.times) {
      const b = el("button", null, `time is-${w.answer}`); b.type = "button";
      b.append(el("strong", `${this.words.day(w.leave, this.trip.now())}, ${this.words.hour(w.leave)}`), el("span", `${t[w.answer]} · ${w.wind} ${t.kmh} · ${w.wave} ${this.words.language === "ta" ? "மீ" : "m"}`));
      b.addEventListener("click", () => { box.replaceChildren(); this.change({ leave: w.leave, back: w.back }); $("answer").focus({ preventScroll: false }); });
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

  getState() { return { page_language: this.words.language === "ta" ? "Tamil" : "English", ...this.trip.report() }; }

  say(text) { put("message", text); }

  // ---- Drawing ----

  render(what) {
    const t = this.trip; this.words.clock = t.clock;
    if (what === "look") { this.lookChanged(); return; }
    document.documentElement.lang = this.words.language;
    document.body.classList.toggle("is-storm", Boolean(t.storm));
    document.body.dataset.state = t.state;
    this.labels(); this.form(); this.answer(); this.shore();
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
    const t = this.words.t;
    for (const node of document.querySelectorAll("[data-t]")) if (node.textContent !== t[node.dataset.t]) node.textContent = t[node.dataset.t];
    for (const node of document.querySelectorAll("[data-label]")) node.setAttribute("aria-label", t[node.dataset.label]);
    put("sos-setup", sosWords[this.words.language][this.sos?.me.family.length ? "change" : "setup"]);
    this.helper?.show();
    put("language", t.other); $("language").lang = this.words.language === "en" ? "ta" : "en";
    if (!this.hearing) $("question").placeholder = t.ask_hint;
    put("play", this.playing ? t.pause : t.play); put("read-out", this.speaking ? t.stop : t.read_out); put("storm", this.trip.storm ? t.today_sea : t.storm_button);
    $("undo").disabled = !this.trip.past.length;
  }

  form() {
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
