/**
 * Another boat's SOS, handed over by its screen. This phone shows where they are, so its owner can help or
 * call, and passes the sealed alarm to their family as soon as this phone has a signal.
 */
import { dropKept, keepForSignal, settings } from "./alarm.js";
import { seaPosition } from "./sos.js";

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.hash.slice(1)), [latitude, longitude] = (q.get("p") || "").split(",").map(Number), text = (k) => (q.get(k) || "").slice(0, 40);
const carried = { id: q.get("i"), kind: "alarm", box: q.get("s") }, sealed = /^[0-9a-f]{32}$/.test(carried.id || "") && (carried.box || "").length > 20 && Boolean(settings().relay), at = Number(q.get("t")), placed = q.has("p") && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
const ta = q.get("l") === "ta", time = at ? new Intl.DateTimeFormat(ta ? "ta-IN" : "en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" }).format(at * 1000) : "";
const t = ta ? {
  title: "மற்றொரு படகுக்கு உதவி தேவை", who: [text("w"), text("b"), text("n") && `படகில் ${text("n")} பேர்`], at: `${time} இருந்த இடம்`, none: "இருப்பிடம் இல்லை.", help: "உங்களால் ஆபத்தின்றி உதவ முடிந்தால் உதவுங்கள். சிக்னல் கிடைத்தவுடன் காவல்படையை அழைத்து இந்த இடத்தைச் சொல்லுங்கள்.",
  guard: "கடலோரக் காவல்படையை அழை", map: "வரைபடம்", wait: "இந்தப் பக்கத்தைத் திறந்தே வைத்திருங்கள். சிக்னல் கிடைத்தவுடன் அவர்களின் குடும்பத்துக்கு எச்சரிக்கை தானாகச் செல்லும்.", sent: "அவர்களின் குடும்பத்துக்கு எச்சரிக்கை சென்றுவிட்டது. காவல்படைக்கு இன்னும் தெரியாது: அழையுங்கள்.", manual: "இந்தத் தொலைபேசியால் குடும்பத்துக்குச் சொல்ல முடியாது. காவல்படையை அழையுங்கள்.",
} : {
  title: "Another boat needs help", who: [text("w"), text("b"), text("n") && `${text("n")} people on board`], at: `Position at ${time}`, none: "No position.", help: "Help if you can do it without danger to yourself. As soon as you have a signal, call the Coast Guard and read them this position.",
  guard: "Call the Coast Guard", map: "Open the map", wait: "Keep this page open. When this phone has a signal, the alarm goes to their family by itself.", sent: "Their family has been alarmed. The Coast Guard does not know yet: call them.", manual: "This phone cannot tell their family. Call the Coast Guard.",
};
document.documentElement.lang = ta ? "ta" : "en"; document.title = t.title;
$("title").textContent = t.title; $("who").textContent = t.who.filter(Boolean).join(" · "); $("place").textContent = placed ? seaPosition(latitude, longitude) : t.none; $("place-note").textContent = placed ? t.at : ""; $("help").textContent = t.help; $("guard-name").textContent = t.guard;
$("map").hidden = !placed; if (placed) { $("map").textContent = t.map; $("map").href = `https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`; }
$("state").textContent = sealed ? t.wait : t.manual;

async function send() {
  const answer = await fetch(`${settings().relay}/family/${carried.id}/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "alarm", box: carried.box }), signal: AbortSignal.timeout(12000) });
  if (!answer.ok) throw new Error(`The alarm relay answered ${answer.status}`);
}
if (sealed) {
  const done = `karai-carried-${carried.box.slice(0, 24)}`, finish = () => { $("state").textContent = t.sent; $("state").dataset.sent = "yes"; };
  if (sessionStorage.getItem(done)) finish(); else {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    keepForSignal(carried);
    for (;;) { try { await send(); await dropKept("alarm"); sessionStorage.setItem(done, "yes"); finish(); break; } catch { await new Promise((r) => { const go = () => { clearTimeout(timer); removeEventListener("online", go); r(); }, timer = setTimeout(go, 8000); addEventListener("online", go); }); } }
  }
}
