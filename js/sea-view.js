/** Shows the 3D sea for a moment in the forecast. The page works without it. */
import { hourAt } from "./forecast.js";

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** What the scene needs, from one forecast hour. */
export function sceneHour(hour, point) {
  const cloud = clamp(Math.max(hour.cloud, hour.rain > 1 ? 0.9 : 0)), storm = clamp(Math.max((hour.wind - 30) / 35, hour.thunder ? 0.45 : 0, hour.rain > 4 ? 0.4 : 0)) * cloud;
  return { date: new Date(hour.time * 1000), latitude: point.latitude, longitude: point.longitude, cloud, storm, visibility: hour.visibility ?? 16000, rain: hour.rain, windSpeed: hour.wind / 3.6, windFrom: hour.windFrom, wind: hour.windWave, swell: hour.swell };
}

export class SeaView {
  constructor(canvas) { this.canvas = canvas; this.still = matchMedia("(prefers-reduced-motion: reduce)").matches; this.seen = true; }

  async start() {
    const [{ SeaScene }, { loadBoat }] = await Promise.all([import("./sea/scene.js"), import("./sea/boat.js")]);
    this.sea = new SeaScene(this.canvas);
    this.sea.scale = 0.8; this.turn = 1.95;
    // With no graphics card the processor draws the sea. A still picture leaves it free for the rest of the page.
    if (SeaView.drawnByProcessor(this.sea.renderer.getContext())) this.rest();
    this.sea.view = { yaw: 0, up: 0.17, distance: 13, look: 1.0, shift: [0, -0.03] };
    this.handle();
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(this.canvas);
    document.addEventListener("visibilitychange", () => this.wake());
    this.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.failed = true; document.body.classList.add("no-sea"); });
    if (this.wanted) this.apply(this.wanted);
    loadBoat(this.sea).then(() => { this.size(this.boat); this.still && this.paint(); }).catch((error) => console.error("The boat could not load", error)).then(() => { this.loaded = true; if (this.still) this.appear(); });
    this.wake();
  }

  /** The first good picture is on the canvas, so it can take over from the photograph. */
  appear() { if (!this.shown && this.sea?.hour) { this.shown = true; document.body.classList.add("sea-on"); } }

  static drawnByProcessor(gl) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "");
  }

  /** Stop the moving sea. From here on it is drawn only when something changes. */
  rest() { this.still = true; this.running = false; this.sea.scale = 0.4; }

  /** Show a forecast at a moment. Calls close together are joined, so dragging stays smooth. */
  show(forecast, time, place) {
    this.wanted = { forecast, time, place };
    if (!this.sea) return;
    const since = performance.now() - (this.applied || 0);
    clearTimeout(this.later);
    if (since > 110) this.apply(this.wanted); else this.later = setTimeout(() => this.apply(this.wanted), 110 - since);
  }

  apply({ forecast, time, place }) {
    this.applied = performance.now();
    const out = ((place.out ?? 90) * Math.PI) / 180;
    this.sea.heading = Math.atan2(-Math.cos(out), Math.sin(out));
    const before = this.sea.hour, next = sceneHour(hourAt(forecast.hours, time), forecast.point);
    this.sea.set(next);
    // After a jump to a very different sea, let the boat find the new water before anyone looks.
    if (!before || Math.abs(Math.hypot(next.wind.height, next.swell.height) - Math.hypot(before.wind.height, before.swell.height)) > 0.35) this.settle();
    if (this.still) this.paint();
  }

  settle() { const end = this.sea.time; for (let i = 90; i >= 0; i--) { this.sea.time = end - i / 45; this.sea.stepBoat(1 / 45); } }

  /** Make room for a panel on the right, as a share of the picture's width. */
  makeRoom(share) { this.room = share; if (this.still) this.paint(); }

  size(boat) { this.boat = boat; if (this.sea && boat) { this.sea.setBoatSize(boat.length, boat.beam); this.reach = clamp(4.2 + boat.length, 7.5, 18); } }

  paint() { if (this.sea?.hour) { this.aim(); this.sea.draw(1 / 60); } }
  aim() {
    const v = this.sea.view, goal = this.still ? this.room || 0 : v.shift[0] + ((this.room || 0) - v.shift[0]) * 0.08;
    // A narrow picture needs a step back to hold the whole boat.
    v.distance = (this.reach || 12) * Math.max(1, 1.35 / Math.max((this.canvas.clientWidth * (1 - 2 * (this.room || 0))) / Math.max(this.canvas.clientHeight, 1), 0.4));
    v.yaw = this.sea.heading + this.turn; v.shift = [goal, v.shift[1]];
  }

  wake() {
    const run = this.seen && !document.hidden && !this.still && !this.failed;
    if (run && !this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this.loop(t)); }
    if (!run) this.running = false;
  }

  loop(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this.loop(t));
    const gap = now - this.last; this.last = now;
    if (!this.held) this.turn += Math.min(gap, 50) * 0.000012;
    this.aim(); this.sea.draw(Math.min(gap / 1000, 0.1)); if (this.loaded) this.appear();
    // Too slow even so: a page that answers matters more than one that moves.
    this.crawl = gap > 220 && !document.hidden ? (this.crawl || 0) + 1 : 0;
    if (this.crawl >= 8) { this.rest(); return; }
    this.keepSmooth(gap);
  }

  /** Draw fewer pixels on slower devices. */
  keepSmooth(gap) {
    if (gap > 400) { this.gaps = []; return; }
    (this.gaps ||= []).push(gap);
    if (this.gaps.length < 45) return;
    const usual = this.gaps.sort((a, b) => a - b)[22]; this.gaps = [];
    const scale = this.sea.scale, next = usual > 27 ? Math.max(scale * Math.max(24 / usual, 0.7) ** 0.7, 0.32) : usual < 17.5 ? Math.min(scale * 1.08, 1) : scale;
    // Going up again and again would make the picture flicker between two sizes.
    if (next > scale && (this.ups = (this.ups || 0) + 1) > 6) return;
    this.sea.scale = next;
  }

  handle() {
    let x = 0, y = 0;
    this.canvas.addEventListener("pointerdown", (e) => { this.held = true; x = e.clientX; y = e.clientY; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.held) return;
      this.turn -= (e.clientX - x) * 0.006; this.sea.view.up = clamp(this.sea.view.up + (e.clientY - y) * 0.003, 0.03, 0.9);
      x = e.clientX; y = e.clientY; if (this.still) this.paint();
    });
    for (const end of ["pointerup", "pointercancel"]) this.canvas.addEventListener(end, () => { this.held = false; });
  }
}
