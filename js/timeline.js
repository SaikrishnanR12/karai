/**
 * The next days as one picture: how close each hour comes to this boat's limits.
 * One scale, three bands. Drag anywhere to look at an hour, or drag the two flags to move the trip.
 */
import { hourScore, lightAt } from "./checks.js";

const SVG = "http://www.w3.org/2000/svg";
const make = (name, attributes = {}, text) => {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};

export class Timeline {
  /** `hooks` has look(time), trip({leave, back}) while dragging, and done() at the end. */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks;
    this.svg = make("svg", { role: "group" });
    this.tip = Object.assign(document.createElement("p"), { className: "tip", hidden: true });
    root.append(this.svg, this.tip);
    new ResizeObserver(() => this.data && this.draw(this.data)).observe(root);
    this.svg.addEventListener("pointerdown", (e) => this.press(e));
    this.svg.addEventListener("pointermove", (e) => this.move(e));
    for (const end of ["pointerup", "pointercancel"]) this.svg.addEventListener(end, () => this.release());
    this.svg.addEventListener("pointerleave", () => { this.tip.hidden = true; });
    this.svg.addEventListener("keydown", (e) => this.key(e));
  }

  x(time) { return ((time - this.start) / (this.end - this.start)) * this.width; }
  time(x) { return this.start + (Math.max(0, Math.min(this.width, x)) / this.width) * (this.end - this.start); }
  y(score) { return this.floor - (Math.min(score, 3) / 3) * (this.floor - this.top); }

  draw(data) {
    this.data = data;
    const { hours, boat, point, words, trip, from } = data, focus = document.activeElement?.dataset?.part;
    this.width = this.root.clientWidth; this.height = this.root.clientHeight;
    if (this.width < 50 || !hours.length) return;
    this.top = 26; this.floor = this.height - 24;
    this.start = Math.max(hours[0].time, from ?? 0); this.end = hours.at(-1).time;
    const { svg } = this, used = hours.filter((h) => h.time >= this.start - 3600), clock = words.clock;
    svg.replaceChildren(); svg.setAttribute("viewBox", `0 0 ${this.width} ${this.height}`); svg.setAttribute("aria-label", words.t.timeline);
    // Night, from the same sun that lights the sea.
    const night = make("g", { class: "night" });
    let began = null;
    for (let t = this.start; t <= this.end + 900; t += 900) {
      const dark = t <= this.end && lightAt(t, point).dark;
      if (dark && began === null) began = t;
      if (!dark && began !== null) { night.append(make("rect", { x: this.x(began), y: 0, width: this.x(t) - this.x(began), height: this.floor })); began = null; }
    }
    svg.append(night);
    const line = used.map((h) => `${this.x(h.time).toFixed(1)},${this.y(hourScore(h, boat)).toFixed(1)}`), area = `M${this.x(used[0].time)},${this.floor} L${line.join(" L")} L${this.x(this.end)},${this.floor} Z`;
    ["go", "care", "stay"].forEach((level, i) => {
      const clip = make("clipPath", { id: `band-${level}` });
      clip.append(make("rect", { x: 0, y: this.y(i + 1), width: this.width, height: this.y(i) - this.y(i + 1) }));
      svg.append(clip, make("path", { d: area, class: `area is-${level}`, "clip-path": `url(#band-${level})` }));
      if (i) svg.append(make("line", { class: `limit is-${level}`, x1: 0, x2: this.width, y1: this.y(i), y2: this.y(i) }), make("text", { class: "limit-name", x: this.width - 6, y: this.y(i) - 5, "text-anchor": "end" }, words.t[level]));
    });
    svg.append(make("path", { d: `M${line.join(" L")}`, class: "line" }));
    for (let t = clock.midnight(this.start), i = 0; t < this.end; t += 21600, i++) {
      const x = this.x(t), midnight = clock.parts(t).hour === 0;
      if (t >= this.start) svg.append(make("line", { class: midnight ? "tick is-day" : "tick", x1: x, x2: x, y1: midnight ? 0 : this.floor, y2: this.floor + 5 }));
      if (midnight && this.x(t + 86400) - Math.max(x, 0) > 64) svg.append(make("text", { class: "day", x: Math.max(x, 0) + 7, y: 17 }, words.day(t + 43200, data.now)));
      if (!midnight && t > this.start && this.width > 560) svg.append(make("text", { class: "hour", x, y: this.height - 5, "text-anchor": "middle" }, words.hour(t).replace(":00", "")));
    }
    this.span = make("rect", { class: "span", y: 24 }); svg.append(this.span);
    this.parts = {};
    for (const part of ["leave", "back", "look"]) {
      const g = make("g", { class: `flag is-${part}`, tabindex: 0, role: "slider", "data-part": part, "aria-label": part === "look" ? words.t.now : words.t[part], "aria-valuemin": Math.round(this.start), "aria-valuemax": Math.round(this.end) });
      g.append(make("rect", { class: "grab", x: -13, y: 0, width: 26, height: this.height }));
      if (part === "look") g.append(make("line", { y1: 24, y2: this.floor }), make("circle", { cy: this.floor, r: 7 }));
      else g.append(make("path", { d: part === "leave" ? "M0,24 h15 l-5,7 l5,7 h-15 z" : "M0,24 h-15 l5,7 l-5,7 h15 z" }), make("line", { y1: 24, y2: this.floor }));
      svg.append(g); this.parts[part] = g;
    }
    // A plate behind each limit's name keeps it readable over the coloured hours.
    for (const name of svg.querySelectorAll(".limit-name")) { const b = name.getBBox(); name.before(make("rect", { class: "plate", x: b.x - 5, y: b.y - 1, width: b.width + 12, height: b.height + 1 })); svg.append(name.previousSibling, name); }
    this.place(trip, data.look);
    if (focus && this.parts[focus]) this.parts[focus].focus({ preventScroll: true });
  }

  /** Move the flags without drawing the rest again. */
  place(trip, look) {
    if (!this.parts) return;
    Object.assign(this.data, { trip, look });
    const at = { leave: trip.leave, back: trip.back, look };
    for (const [part, g] of Object.entries(this.parts)) {
      g.setAttribute("transform", `translate(${this.x(at[part]).toFixed(1)},0)`);
      g.setAttribute("aria-valuenow", Math.round(at[part]));
      g.setAttribute("aria-valuetext", `${this.data.words.day(at[part], this.data.now)} ${this.data.words.hour(at[part])}`);
    }
    const size = Math.max(Math.min(1, (this.x(trip.back) - this.x(trip.leave)) / 40), 0.3);
    for (const part of ["leave", "back"]) this.parts[part].querySelector("path").setAttribute("transform", `translate(0,24) scale(${size}) translate(0,-24)`);
    this.span.setAttribute("x", this.x(trip.leave)); this.span.setAttribute("width", Math.max(this.x(trip.back) - this.x(trip.leave), 2)); this.span.setAttribute("height", this.floor - 24);
  }

  local(e) { return e.clientX - this.svg.getBoundingClientRect().left; }

  press(e) {
    if (!this.data || e.button) return;
    this.held = e.target.closest?.("[data-part]")?.dataset.part || "look";
    this.svg.setPointerCapture(e.pointerId);
    this.set(this.held, this.time(this.local(e)));
    this.parts[this.held]?.focus({ preventScroll: true });
    e.preventDefault();
  }

  move(e) {
    if (!this.data) return;
    const time = this.time(this.local(e));
    if (this.held) this.set(this.held, time);
    if (e.pointerType === "mouse") {
      this.tip.textContent = this.data.describe(time); this.tip.hidden = false;
      const half = this.tip.offsetWidth / 2; this.tip.style.left = `${Math.max(half + 4, Math.min(this.width - half - 4, this.local(e)))}px`;
    }
  }

  release() { if (this.held) (this.held === "look" ? this.hooks.looked : this.hooks.done)(); this.held = null; }

  set(part, time) {
    const { trip } = this.data;
    if (part === "look") return this.hooks.look(time);
    const t = Math.round(time / 900) * 900, next = { leave: trip.leave, back: trip.back };
    if (part === "leave") { next.leave = Math.max(t, this.data.earliest ?? 0); next.back = Math.max(next.back, next.leave + 3600); } else next.back = Math.max(t, trip.leave + 3600);
    this.hooks.trip(next);
  }

  key(e) {
    const part = e.target.dataset?.part, step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -6, PageUp: 6 }[e.key];
    if (!part || !step) return;
    e.preventDefault();
    const now = part === "look" ? this.data.look : this.data.trip[part];
    this.set(part, Math.max(this.start, Math.min(this.end, now + step * (part === "look" ? 3600 : 1800))));
    clearTimeout(this.wait); this.wait = setTimeout(part === "look" ? this.hooks.looked : this.hooks.done, 350);
  }
}
