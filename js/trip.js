/**
 * The trip this page is about, and what can be done to it. Buttons, the timeline, voice and the
 * agents all go through here, so everyone follows the same rules. It knows nothing of the page.
 */
import { PLACES } from "./places.js";
import { Clock } from "./clock.js";
import { combine } from "./forecast.js";
import { checkTrip, findWindows } from "./checks.js";
import { RANGES, USUAL, forAgents, forecastFor, placeFrom, timesForAgents } from "./reads.js";

const STORM = { url: new URL("../data/murasu.json", import.meta.url), leave: "2026-11-02T04:00", back: "2026-11-02T11:00" };
const nowSeconds = () => Date.now() / 1000;

export class Trip {
  constructor(changed = () => {}) {
    this.changed = changed; this.past = []; this.turn = 0; this.storm = null; this.shore = null;
    this.place = PLACES.chennai; this.clock = new Clock(19800);
    const day = this.clock.midnight(nowSeconds(), 1);
    this.plan = { leave: day + 4 * 3600, back: day + 11 * 3600, ...USUAL };
    this.look = this.plan.leave; this.forecast = null; this.result = null; this.state = "loading";
  }

  now() { return this.storm ? this.forecast.hours[0].time : nowSeconds(); }
  get boat() { return { length: this.plan.boat_length, beam: this.plan.boat_width }; }
  full(plan = this.plan) { return { leave: plan.leave, back: plan.back, boat: { length: plan.boat_length, beam: plan.boat_width }, distance: plan.distance, speed: plan.speed }; }

  /** Read the forecast for the place and check the trip. The newest request wins. */
  async load(place = this.place, plan = this.plan, { clear = true } = {}) {
    const turn = ++this.turn; this.waiting = true;
    if (clear) { this.state = "loading"; this.changed(); }
    const forecast = await forecastFor(place, place.out === undefined ? 0 : plan.distance);
    if (turn !== this.turn) return { ok: false, code: "replaced", reason: "A newer request replaced this one." };
    this.waiting = false;
    if (!forecast.ok) {
      this.state = this.forecast && place !== this.place ? "ready" : "failed"; this.problem = forecast; this.changed();
      return forecast;
    }
    const moved = forecast.offset !== this.clock.offset;
    this.place = place; this.plan = plan; this.forecast = forecast; this.clock = new Clock(forecast.offset); this.state = "ready"; this.problem = null;
    if (moved && !this.storm) { const day = this.clock.midnight(nowSeconds(), 1); if (plan.leave < day) this.plan = { ...plan, leave: day + 4 * 3600, back: day + 11 * 3600 }; }
    return this.check();
  }

  /** Read a newer forecast while the page stays open. It never gets in the way of a change. */
  refresh() { return this.storm || this.waiting ? null : this.load(undefined, undefined, { clear: this.state === "failed" }); }

  passed() { return { ok: false, code: "passed", field: "leave", reason: `That time has passed. It is now ${this.clock.local(this.now())} there.` }; }

  check() {
    // Someone on shore still needs the trip after it began. For anyone else the answer has expired.
    const over = !this.storm && !this.shore && this.plan.leave < nowSeconds() - 3600;
    this.result = !this.forecast ? null : over ? this.passed() : checkTrip(this.forecast, this.full());
    this.look = Math.max(this.forecast.hours[0].time, Math.min(this.forecast.hours.at(-1).time, this.look));
    this.changed();
    return this.result;
  }

  remember() { const step = { place: this.place, plan: { ...this.plan } }; this.past.push(step); if (this.past.length > 40) this.past.shift(); return step; }

  /** Change any part of the trip. Nothing changes when a value is not allowed. */
  async set(changes) {
    const plan = { ...this.plan }, asked = changes.place !== undefined || changes.latitude !== undefined || changes.longitude !== undefined;
    if (this.storm && asked) return { ok: false, field: "place", reason: "The page is replaying a past cyclone off Chennai. Go back to today's sea first." };
    const place = asked ? placeFrom(changes) : this.place;
    if (!place) return { ok: false, field: "place", reason: "Give a listed place, or both a latitude and a longitude at sea." };
    for (const [name, r] of Object.entries(RANGES)) {
      if (changes[name] === undefined) continue;
      const value = Number(changes[name]);
      if (!(value >= r.min && value <= r.max)) return { ok: false, code: "range", min: r.min, max: r.max, field: name, reason: `${r.text} It must be from ${r.min} to ${r.max}.` };
      plan[name] = Math.round(value * 100) / 100;
    }
    if (plan.boat_width > plan.boat_length * 0.6) return { ok: false, code: "too_wide", field: "boat_width", reason: "The boat is too wide for its length. Check both numbers." };
    const read = (v) => (typeof v === "number" ? v : this.clock.read(v)), long = plan.back - plan.leave;
    if (changes.leave !== undefined) { plan.leave = read(changes.leave); if (plan.leave === null) return { ok: false, field: "leave", reason: "Give the time as today HH:MM, tomorrow HH:MM or YYYY-MM-DDTHH:MM." }; plan.back = plan.leave + long; }
    if (changes.back !== undefined) { plan.back = typeof changes.back === "number" ? changes.back : this.clock.readAfter(plan.leave, changes.back); if (plan.back === null) return { ok: false, field: "back", reason: "Give the time as today HH:MM, tomorrow HH:MM or YYYY-MM-DDTHH:MM." }; }
    if (plan.back <= plan.leave) return { ok: false, code: "order", field: "back", reason: "The time back must be after the time out." };
    if (plan.back - plan.leave > 48 * 3600) return { ok: false, code: "too_long", field: "back", reason: "Karai checks trips of up to two days." };
    if (changes.leave !== undefined && plan.leave < this.now() - 3600) return this.passed();
    const step = this.remember();
    if (plan.leave !== this.plan.leave || this.look < plan.leave || this.look > plan.back) this.look = plan.leave;
    if (this.storm) { this.plan = plan; return this.report(this.check()); }
    const answer = await this.load(place, plan, { clear: place !== this.place });
    // The change did not happen, so there is nothing to undo.
    if (["replaced", "no_connection", "no_sea"].includes(answer.code)) this.past = this.past.filter((p) => p !== step);
    return this.report(answer);
  }

  async undo() {
    const last = this.past.pop();
    if (!last) return { ok: false, reason: "There is nothing to undo." };
    this.look = last.plan.leave;
    if (this.storm) { this.plan = last.plan; return this.report(this.check()); }
    return this.report(await this.load(last.place, last.plan));
  }

  /** Look at one hour of the sea. */
  lookAt(time) {
    const seconds = typeof time === "number" ? time : this.clock.read(time);
    if (!this.forecast || seconds === null || seconds < this.forecast.hours[0].time || seconds > this.forecast.hours.at(-1).time) return { ok: false, reason: "The forecast does not cover that time." };
    this.look = seconds; this.changed("look");
    return { ok: true, showing: this.clock.local(seconds) };
  }

  times(options = {}) {
    if (!this.forecast) return { ok: false, reason: "The forecast is not loaded yet." };
    const length = options.trip_hours ?? (this.plan.back - this.plan.leave) / 3600;
    return findWindows(this.forecast, this.full(), { hours: length, from: this.now(), ...options });
  }

  /** Swap today's sea for the kept forecasts of a cyclone that is over, or swap back. */
  async replay(on) {
    if (on === Boolean(this.storm)) return this.report();
    if (!on) {
      const { place, plan, past } = this.storm;
      this.storm = null; this.past = past; this.forecast = null; this.look = plan.leave;
      return this.report(await this.load(place, plan));
    }
    const turn = ++this.turn; this.waiting = false;
    let file;
    try { file = await (await fetch(STORM.url)).json(); } catch { return { ok: false, reason: "The cyclone's data could not be read." }; }
    if (turn !== this.turn) return { ok: false, code: "replaced", reason: "A newer request replaced this one." };
    this.storm = { place: this.place, plan: this.plan, past: this.past }; this.past = [];
    this.place = PLACES.chennai; this.clock = new Clock(file.air.utc_offset_seconds);
    this.forecast = { ok: true, point: file.point, offset: file.air.utc_offset_seconds, hours: combine(file.air, file.sea), storms: [], read: file.air.hourly.time[0] };
    this.plan = { ...this.plan, distance: USUAL.distance, leave: this.clock.read(STORM.leave), back: this.clock.read(STORM.back) };
    this.look = this.plan.leave + 3 * 3600; this.state = "ready";
    return this.report(this.check());
  }

  /** A link for someone on shore. The details sit after the # and are never sent to a server. */
  shoreLink(base, name) {
    if (this.storm) return { ok: false, code: "replay", reason: "This is a past cyclone. Go back to today's sea first." };
    if (!this.result?.ok) return { ok: false, reason: "There is no checked trip to share yet." };
    const p = this.plan, w = this.result.worst;
    const q = new URLSearchParams({ at: this.place.id || `${this.place.latitude},${this.place.longitude}`, out: p.leave, back: p.back, boat: `${p.boat_length},${p.boat_width}`, trip: `${p.distance},${p.speed}`, then: `${this.result.answer},${w.wind},${w.wave}` });
    const clean = String(name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
    if (clean) q.set("name", clean);
    return { ok: true, link: `${base}#shore?${q}`, name: clean || null };
  }

  /** Read a shore link. Returns false when it is not one or has been damaged. */
  openShore(hash) {
    if (!hash.startsWith("#shore?")) return false;
    const q = new URLSearchParams(hash.slice(7)), at = q.get("at") || "", [latitude, longitude] = at.split(",").map(Number);
    const place = Object.hasOwn(PLACES, at) ? PLACES[at] : at.includes(",") && Math.abs(latitude) <= 75 && Math.abs(longitude) <= 180 ? placeFrom({ latitude, longitude }) : null;
    const leave = Number(q.get("out")), back = Number(q.get("back")), [boat_length, boat_width] = (q.get("boat") || "").split(",").map(Number), [distance, speed] = (q.get("trip") || "").split(",").map(Number);
    const [answer, wind, wave] = (q.get("then") || "").split(",");
    const plan = { leave, back, boat_length, boat_width, distance, speed };
    if (!place || !(back > leave && back - leave <= 172800 && leave > 1.7e9 && leave < 4e9) || !["go", "care", "stay"].includes(answer) || !(Number(wind) >= 0 && Number(wave) >= 0)) return false;
    if (Object.entries(RANGES).some(([k, r]) => !(plan[k] >= r.min && plan[k] <= r.max))) return false;
    this.place = place; this.plan = plan; this.look = Math.max(leave, Math.min(back, nowSeconds()));
    this.shore = { name: (q.get("name") || "").slice(0, 40), answer, wind: Number(wind), wave: Number(wave) };
    return true;
  }

  /** How the person on shore should read the moment. */
  shoreStatus(now = nowSeconds()) {
    const { leave, back } = this.plan, rank = { go: 0, care: 1, stay: 2 };
    const stage = now < leave ? "before" : now <= back ? "out" : "late";
    return { stage, minutes: Math.round((stage === "before" ? leave - now : stage === "out" ? back - now : now - back) / 60), worse: Boolean(this.result?.ok && (rank[this.result.answer] > rank[this.shore.answer] || this.result.worst.wind >= this.shore.wind + 8 || this.result.worst.wave >= this.shore.wave + 0.5)) };
  }

  /** Everything an agent may know. */
  report(result = this.result) {
    if (result && !result.ok) return result;
    const { leave, back, ...boat } = this.plan, c = this.clock;
    return {
      ok: true, time_now: c.local(nowSeconds()), place: this.place.name, ...(this.storm ? { replay: "This is the kept forecast of Cyclone Murasu, November 2026. It is not today's sea." } : {}),
      trip: { leave: c.local(leave), back: c.local(back), ...boat }, showing: c.local(this.look),
      forecast_covers: this.forecast ? { from: c.local(this.forecast.hours[0].time), to: c.local(this.forecast.hours.at(-1).time) } : null,
      ...(this.result ? { check: forAgents(this.result, c, { place: this.place, plan: this.plan, now: this.storm ? 0 : nowSeconds(), past: Boolean(this.storm) }) } : { check: null, reason: this.problem?.reason || "The forecast is still loading." }),
      // Always hand over what to do instead, so no agent has to think of asking.
      ...(this.result?.answer === "stay" && !this.storm ? { better_times: timesForAgents(this.times(), c).times.map((t) => t.ready_text) } : {}),
    };
  }

  /** Everything a lookout needs to work from the trip as it stands. */
  facts() { return { place: this.place, plan: this.plan, trip: this.full(), result: this.result, forecast: this.forecast, point: this.forecast.point, clock: this.clock, now: this.now(), past: Boolean(this.storm) }; }

  /** The current trip as arguments, so "what if" questions only need what is different. */
  asArguments() {
    const { leave, back, ...boat } = this.plan, where = this.place.id ? { place: this.place.id } : { latitude: this.place.latitude, longitude: this.place.longitude };
    return { ...where, leave: this.clock.local(leave), back: this.clock.local(back), ...boat };
  }
}
