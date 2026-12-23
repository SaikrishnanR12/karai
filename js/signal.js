/** What still works with no network at all: the phone's GPS, its screen and its light. */
import { PLACES } from "./places.js";
import { wayTo } from "./drift.js";
import qrcode from "./lib/qrcode.js";

/** The nearest listed harbour, how far, and which way. */
export function wayHome(position) {
  return Object.values(PLACES).map((place) => ({ place, ...wayTo(position, place) })).reduce((a, b) => (b.km < a.km ? b : a));
}

/** A code another phone's camera can read with no network. */
export function qrPicture(text) {
  const code = qrcode(0, "L"); code.addData(text); code.make();
  const n = code.getModuleCount(); let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", `-4 -4 ${n + 8} ${n + 8}`); svg.setAttribute("shape-rendering", "crispEdges");
  svg.innerHTML = `<rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#fff"/><path d="${path}" fill="#000"/>`;
  return svg;
}

/** SOS in Morse: three short, three long, three short. Each pair is [light on, how long]. */
export const MORSE = (() => { const dot = 260, out = []; for (const [i, letter] of [[1, 1, 1], [3, 3, 3], [1, 1, 1]].entries()) { for (const [j, long] of letter.entries()) { out.push([true, dot * long]); if (j < 2) out.push([false, dot]); } out.push([false, dot * (i < 2 ? 3 : 7)]); } return out; })();

/** Flash the whole screen, and the camera's light where the browser allows it, until the screen is touched. */
export async function flash(label) {
  const screen = Object.assign(document.createElement("dialog"), { className: "flash" }), note = Object.assign(document.createElement("p"), { textContent: label }); let on = true, track = null, lock = null;
  screen.append(note); document.body.append(screen); screen.showModal();
  const stop = () => { on = false; screen.close(); screen.remove(); track?.stop(); lock?.release?.(); }; screen.addEventListener("click", stop); screen.addEventListener("cancel", stop);
  screen.requestFullscreen?.().catch(() => {}); navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
  navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } }).then((s) => { const [t] = s.getVideoTracks(); if (on && t.getCapabilities?.().torch) track = t; else t.stop(); }).catch(() => {});
  while (on) for (const [light, ms] of MORSE) { if (!on) break; screen.dataset.on = light; track?.applyConstraints({ advanced: [{ torch: light }] }).catch(() => {}); await new Promise((r) => setTimeout(r, ms)); }
}
