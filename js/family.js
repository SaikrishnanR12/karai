/** The family's page. While it is open it sounds a siren for an alarm. When closed, the phone gets a notification. */
import { Line, appLink, isSecret, settings, siren } from "./alarm.js";
import { seaPosition } from "./sos.js";
import { PLACES } from "./places.js";
import { forecastFor } from "./reads.js";
import { searchAreas } from "./drift.js";
import { Words } from "./words.js";

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.hash.slice(1));
const link = { secret: q.get("k"), from: (q.get("n") || "").slice(0, 40), who: (q.get("w") || "").slice(0, 40), language: q.get("l") === "ta" ? "ta" : "en" };
const SAY = {
  en: {
    title: (n) => `Alarm for ${n}`, boat: "the boat", intro: (n) => `If ${n} is in danger at sea, this phone sounds a siren and shows where they are.`, on: "Turn on the alarm", app: "This phone needs the alarm app", why: "Only the app can open a red screen and sound the siren on a locked phone. Without it, you get just a small notification.", getApp: "1. Download the app", getNote: "Open the downloaded file and press Install. It is not from the Play Store, so Android asks you first.", joinApp: "2. Connect the app", joinNote: "Press this after installing. The app must then say “Connected and listening”.", appElse: "The app did not open? Copy this link, open Karai Alarm, and press “Paste the link I copied”.", copy: "Copy the link", copied: "Copied. Now open Karai Alarm", appOn: "The app is connected", appDone: "This phone opens a red screen and sounds the siren by itself. You can close this page.", without: "Use only this page, without the app", weak: "Only notifications are on", bad: "This link is damaged. Ask for it again.", off: "The alarm service is not switched on yet.",
    ready: "The alarm is on", open: "Keep this page open for the siren.", closed: "If you close it, you still get a notification.", noClosed: "Notifications are not allowed here, so nothing comes when this page is closed. Allow them in the browser's settings, then turn the alarm on again.", iphone: "On an iPhone, first add this page to the Home Screen, and open it from there. Then notifications also come when it is closed.",
    volume: "Turn this phone's volume all the way up now, and take it off silent. A website cannot do that for you.", play: "Hear the siren", stop: "Stop", line: { true: "Connected", false: "No connection. Trying again…" },
    sos: (n) => `SOS from ${n}`, danger: "They are in danger at sea and need help.", tap: "Touch the screen for the siren", guard: "Call the Coast Guard", police: "Police, fire, ambulance", map: "Open the map", position: "Position", at: (t) => `at ${t}`, within: (m) => `within ${m} m`, none: "No position yet.", seen: "I have seen it. Stop the siren", told: (n) => `${n} is told that you have seen it.`, people: (n) => `${n} people on board`,
    test: (n) => `This is a test from ${n}`, fine: "Nobody is in danger.", clear: (n) => `${n} says: I am fine now`, over: "The alarm is over.", first: "Call them. If there is no answer, call the Coast Guard and read them this.",
    late: (n) => `${n} is not back`, silent: "There has been no word from them.", lateLine: (at) => `They should have said they are back by ${at}. There has been no word.`, carried: "Another boat brought this alarm to shore.", home: "They are back. End the alarm", back: (n) => `${n} is back`, watching: (at) => `Shore watch is on. If there is no word by ${at}, this phone sounds the alarm.`,
    facts: (n, x) => `${n} left ${x.place} at ${x.leave}, due back at ${x.back}, going about ${x.distance} km out. The boat is ${x.length} m long.`, look: "Look here first.", area: (km, dir, place, within) => `About ${km} km ${dir} of ${place}, within ${within} km.`, now: "now", hours: (n) => `in ${n} hours`, ashore: (n) => ` ${n} in 10 of the imagined boats reached the shore, so ask along the beaches too.`,
    guess: "An estimate, not their position. It imagines 300 boats like theirs with a dead engine, each stopping at a different moment, and moves them with the forecast wind and current. The coast is drawn as a straight line. The Coast Guard has better tools: give them the facts above.",
  },
  ta: {
    title: (n) => `${n}: ஆபத்து எச்சரிக்கை`, boat: "படகு", intro: (n) => `${n} கடலில் ஆபத்தில் இருந்தால், இந்தத் தொலைபேசி சைரன் ஒலித்து அவர்கள் இருக்கும் இடத்தைக் காட்டும்.`, on: "எச்சரிக்கையை இயக்கு", app: "இந்தத் தொலைபேசிக்கு எச்சரிக்கைச் செயலி (app) தேவை", why: "பூட்டிய தொலைபேசியில் சிவப்புத் திரையைத் திறந்து சைரன் ஒலிக்கச் செயலியால் மட்டுமே முடியும். செயலி இல்லையென்றால் சிறிய அறிவிப்பு மட்டுமே வரும்.", getApp: "1. செயலியைப் பதிவிறக்கு", getNote: "பதிவிறக்கிய கோப்பைத் திறந்து Install அழுத்துங்கள். இது Play Store-இல் இல்லை. அதனால் Android முதலில் அனுமதி கேட்கும்.", joinApp: "2. செயலியை இணை", joinNote: "நிறுவிய பிறகு இதை அழுத்துங்கள். செயலியில் “இணைப்பு உள்ளது” என்று வர வேண்டும்.", appElse: "செயலி திறக்கவில்லையா? இந்த இணைப்பை நகலெடுத்து, Karai Alarm செயலியைத் திறந்து, “நகலெடுத்த இணைப்பை ஒட்டு” என்பதை அழுத்துங்கள்.", copy: "இணைப்பை நகலெடு", copied: "நகலெடுக்கப்பட்டது. Karai Alarm-ஐத் திறங்கள்", appOn: "செயலி இணைந்துவிட்டது", appDone: "இந்தத் தொலைபேசியில் சிவப்புத் திரை தானாகத் திறந்து சைரன் ஒலிக்கும். இந்தப் பக்கத்தை மூடலாம்.", without: "செயலி இல்லாமல் இந்தப் பக்கத்தை மட்டும் பயன்படுத்து", weak: "அறிவிப்புகள் மட்டுமே இயங்குகின்றன", bad: "இந்த இணைப்பு சரியாக இல்லை. மீண்டும் கேளுங்கள்.", off: "எச்சரிக்கைச் சேவை இன்னும் இயக்கப்படவில்லை.",
    ready: "எச்சரிக்கை இயங்குகிறது", open: "சைரன் ஒலிக்க இந்தப் பக்கத்தைத் திறந்தே வைத்திருங்கள்.", closed: "மூடினாலும் அறிவிப்பு வரும்.", noClosed: "அறிவிப்புகளுக்கு அனுமதி இல்லை. அதனால் இந்தப் பக்கம் மூடியிருந்தால் எதுவும் வராது. உலாவி அமைப்புகளில் அனுமதித்து, மீண்டும் இயக்குங்கள்.", iphone: "iPhone-இல், முதலில் இந்தப் பக்கத்தை Home Screen-இல் சேர்த்து, அங்கிருந்து திறக்கவும். அப்போது மூடியிருந்தாலும் அறிவிப்பு வரும்.",
    volume: "இப்போதே தொலைபேசியின் ஒலியை முழுவதும் கூட்டுங்கள். Silent-ஐ நீக்குங்கள். இணையதளத்தால் இதைச் செய்ய முடியாது.", play: "சைரனைக் கேளுங்கள்", stop: "நிறுத்து", line: { true: "இணைப்பு உள்ளது", false: "இணைப்பு இல்லை. மீண்டும் முயல்கிறது…" },
    sos: (n) => `SOS: ${n}`, danger: "கடலில் ஆபத்தில் இருக்கிறார்கள். உதவி தேவை.", tap: "சைரன் ஒலிக்கத் திரையைத் தொடுங்கள்", guard: "கடலோரக் காவல்படையை அழை", police: "காவல், தீயணைப்பு, ஆம்புலன்ஸ்", map: "வரைபடத்தைத் திற", position: "இருப்பிடம்", at: (t) => t, within: (m) => `${m} மீ வரை வேறுபடலாம்`, none: "இருப்பிடம் இன்னும் கிடைக்கவில்லை.", seen: "பார்த்துவிட்டேன். சைரனை நிறுத்து", told: (n) => `நீங்கள் பார்த்தது ${n} அவர்களுக்குத் தெரிவிக்கப்படுகிறது.`, people: (n) => `படகில் ${n} பேர்`,
    test: (n) => `இது ${n} அனுப்பிய சோதனை`, fine: "யாருக்கும் ஆபத்து இல்லை.", clear: (n) => `${n}: நான் இப்போது நலம்`, over: "எச்சரிக்கை முடிந்தது.", first: "அவர்களை அழையுங்கள். பதில் இல்லையென்றால் காவல்படையை அழைத்து இதைச் சொல்லுங்கள்.",
    late: (n) => `${n} திரும்பவில்லை`, silent: "அவர்களிடமிருந்து எந்தத் தகவலும் இல்லை.", lateLine: (at) => `${at}-க்குள் திரும்பியதாகச் சொல்லியிருக்க வேண்டும். தகவல் இல்லை.`, carried: "மற்றொரு படகு இந்த எச்சரிக்கையைக் கரைக்குக் கொண்டுவந்தது.", home: "திரும்பிவிட்டார்கள். எச்சரிக்கையை முடி", back: (n) => `${n} திரும்பிவிட்டார்`, watching: (at) => `கரைக் காவல் இயங்குகிறது. ${at}-க்குள் தகவல் இல்லையென்றால் இந்தத் தொலைபேசி ஒலிக்கும்.`,
    facts: (n, x) => `${n}: ${x.leave} ${x.place} கரையிலிருந்து புறப்பட்டது. ${x.back} திரும்ப வேண்டும். சுமார் ${x.distance} கி.மீ தூரம். படகு ${x.length} மீ நீளம்.`, look: "முதலில் இங்கே தேடுங்கள்.", area: (km, dir, place, within) => `${place}: ${dir} திசையில் சுமார் ${km} கி.மீ, ${within} கி.மீ சுற்றளவில்.`, now: "இப்போது", hours: (n) => `${n} மணி நேரத்தில்`, ashore: (n) => ` கற்பனைப் படகுகளில் 10-இல் ${n} கரையை அடைந்தன. கடற்கரைகளிலும் கேளுங்கள்.`,
    guess: "இது ஒரு மதிப்பீடு. அவர்களின் இருப்பிடம் அல்ல. இயந்திரம் நின்ற 300 கற்பனைப் படகுகளைக் காற்றும் நீரோட்டமும் எங்கே கொண்டுபோகும் என்று கணக்கிடுகிறது. காவல்படையிடம் இதைவிட நல்ல கருவிகள் உள்ளன: மேலே உள்ள விவரங்களை அவர்களிடம் சொல்லுங்கள்.",
  },
};
const t = SAY[link.language], name = link.from || t.boat, clock = (ms) => new Intl.DateTimeFormat(link.language === "ta" ? "ta-IN" : "en-IN", { hour: "numeric", minute: "2-digit" }).format(ms);
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent), store = { get: (k) => { try { return localStorage.getItem(`karai-family-${k}`); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`karai-family-${k}`, v); } catch { /* It only remembers. */ } } };

export class Family {
  constructor() {
    this.sound = new Audio(URL.createObjectURL(siren())); this.sound.loop = true; this.sound.volume = 1;
    this.line = new Line(link.secret, (...m) => this.heard(...m), (on) => { $("line").textContent = t.line[on]; $("line").dataset.on = on; });
    // The phone may refuse sound until someone touches the screen.
    document.addEventListener("pointerdown", () => { if (this.ringing && this.sound.paused) this.ring(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && this.armed) this.stayAwake(); });
    $("arm").addEventListener("click", () => this.arm());
    $("play").addEventListener("click", () => (this.sound.paused ? this.ring() : this.hush()));
    $("seen").addEventListener("click", () => this.seen());
    $("home").addEventListener("click", async () => { $("home").disabled = true; try { await this.line.send("back", { who: link.who }); } finally { $("home").disabled = false; } });
    this.sound.addEventListener("play", () => { $("play").textContent = t.stop; $("tap").hidden = true; }); this.sound.addEventListener("pause", () => { $("play").textContent = t.play; });
  }

  start() {
    document.documentElement.lang = link.language; document.title = t.title(name);
    for (const [id, text] of Object.entries({ title: t.title(name), intro: t.intro(name), arm: t.on, volume: t.volume, play: t.play, seen: t.seen, tap: t.tap, "guard-name": t.guard, "police-name": t.police, map: t.map, "ready-title": t.ready, "open-note": t.open, first: t.first, home: t.home, "drift-title": t.look, "drift-note": t.guess })) $(id).textContent = text;
    if (!isSecret(link.secret) || !settings().relay) { $("intro").textContent = isSecret(link.secret) ? t.off : t.bad; $("arm").hidden = true; return; }
    if (/Android/.test(navigator.userAgent)) {
      document.body.classList.add("needs-app");
      for (const [id, text] of Object.entries({ "app-title": t.app, "app-why": t.why, "app-get": t.getApp, "app-get-note": t.getNote, "app-join": t.joinApp, "app-join-note": t.joinNote, "app-else": t.appElse, "app-copy": t.copy, arm: t.without, "ready-title": t.weak })) if ($(id)) $(id).textContent = text;
      // A browser may still show an older copy of the page for a few minutes.
      if ($("app-copy")) $("app-copy").onclick = async () => { try { await navigator.clipboard.writeText(location.href); $("app-copy").textContent = t.copied; } catch { prompt(t.copy, location.href); } };
      $("app-get").href = "app/karai-alarm.apk"; $("app-join").href = appLink(location.href, { secret: link.secret, from: link.from, to: link.who, language: link.language });
    }
    // Opened again, or from a notification: listen at once. The siren may need one touch.
    if (store.get("on") === link.secret) this.arm({ again: true }); else this.line.open();
  }

  /** The button press is what lets the phone play sound later, so the siren sounds once, briefly. */
  async arm({ again = false } = {}) {
    this.armed = true; document.body.dataset.state = document.body.dataset.state === "alarm" ? "alarm" : "ready";
    if (!again) { try { await this.sound.play(); setTimeout(() => { if (!this.ringing) this.hush(); }, 700); } catch { /* It will ask for a touch when needed. */ } }
    this.line.open(); this.stayAwake(); store.set("on", link.secret);
    // Say at once that this phone is ready, and again when notifications are set up too. That can take a while.
    if (!again) this.line.send("ready", { who: link.who, closed: false }).catch(() => {});
    const closed = await this.whenClosed().catch((error) => { console.warn("Notifications could not be set up", error); return false; });
    $("closed-note").textContent = closed ? t.closed : apple && !matchMedia("(display-mode: standalone)").matches ? t.iphone : t.noClosed; $("closed-note").dataset.on = closed;
    if (closed) await this.line.send("ready", { who: link.who, closed }).catch(() => {});
  }

  async stayAwake() { try { this.lock = await navigator.wakeLock?.request("screen"); } catch { /* The screen may sleep. Notifications still come. */ } }

  /** Ask for notifications, and give the relay this phone's push address. */
  async whenClosed() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
    if ((await Notification.requestPermission()) !== "granted") return false;
    const worker = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(settings().pushKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const push = (await worker.pushManager.getSubscription()) || (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    let phone = store.get("phone"); if (!phone) { phone = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join(""); store.set("phone", phone); }
    await this.line.post("join", { phone, push: push.endpoint });
    // What the notification needs when this page is closed. It stays on this phone.
    const { id } = await this.line.keys(), kept = await caches.open("family-karai");
    await kept.put("family-state", new Response(JSON.stringify({ last: `${settings().relay}/family/${id}/last`, page: location.href, sos: t.sos(name), danger: t.danger, test: t.test(name), fine: t.fine, clear: t.clear(name), over: t.over, late: t.late(name), silent: t.silent, back: t.back(name) })));
    return true;
  }

  ring() { this.sound.currentTime = 0; this.sound.play().catch(() => { if (this.ringing) $("tap").hidden = false; }); }
  hush() { this.sound.pause(); navigator.vibrate?.(0); clearInterval(this.shaking); }

  heard(kind, data, { old, n }) {
    if (kind === "ready" && data.app && data.who === link.who) { document.body.classList.remove("needs-app"); document.body.classList.add("has-app"); $("app-title").textContent = t.appOn; $("app-why").textContent = t.appDone; }
    if (kind === "watch") { this.watch = data; this.showWatch(); }
    if (kind === "back" || kind === "clear") { this.watch = null; this.showWatch(); }
    if (kind === "alarm" || kind === "overdue" || kind === "test") {
      if (kind === "overdue") { this.watch = null; this.showWatch(); }
      this.current = { kind, n, ...data }; this.over = false;
      if (Number(store.get("seen") || 0) >= n) { if (kind !== "test") this.show(false); return; }
      // A test from earlier is not worth waking anyone for.
      if (kind === "test" && old) return;
      this.show(true);
    } else if (kind === "where" && this.current?.kind === "alarm") { Object.assign(this.current, data); this.place(); }
    else if ((kind === "clear" || kind === "back") && this.current && this.current.kind !== "test") { this.hush(); this.ringing = false; this.over = true; document.body.dataset.state = "clear"; $("alarm-title").textContent = kind === "back" ? t.back(name) : t.clear(name); $("alarm-line").textContent = `${t.over} ${clock(data.time)}`; this.current = null; }
  }

  show(sound) {
    const a = this.current, test = a.kind === "test", late = a.kind === "overdue";
    document.body.dataset.state = "alarm"; document.body.dataset.kind = a.kind;
    $("alarm-title").textContent = test ? t.test(name) : late ? t.late(name) : t.sos(name); $("alarm-line").textContent = [test ? t.fine : late ? t.lateLine(clock(a.due)) : t.danger, a.carried && t.carried, a.boat, a.people && t.people(a.people), !late && clock(a.time)].filter(Boolean).join(" · ");
    const p = a.trip, w = new Words(link.language), site = p && (PLACES[p.place] || { latitude: p.latitude, longitude: p.longitude, name: seaPosition(p.latitude, p.longitude) }); $("facts").hidden = !p; if (p) $("facts").textContent = t.facts(name, { ...p, place: link.language === "ta" ? site.tamil || site.name : site.name, leave: clock(p.leave * 1000), back: clock(p.back * 1000) });
    if (!test) this.drift(a, site, w).catch((error) => console.warn("The search area could not be worked out", error)); else $("drift").hidden = true;
    this.place(); $("seen").hidden = !sound; $("told").textContent = "";
    if (!sound) return;
    this.ringing = true; this.ring();
    clearInterval(this.shaking); const shake = () => navigator.vibrate?.([700, 200, 700, 200, 700]); shake(); this.shaking = setInterval(shake, 2600);
  }

  showWatch() { const on = this.watch?.due > Date.now(); $("watch-line").hidden = !on; if (on) $("watch-line").textContent = t.watching(clock(this.watch.due)); }

  /** Where to look first, worked out here with the newest forecast. */
  async drift(a, site, w) {
    const known = a.position, place = site || (known && { latitude: known.latitude, longitude: known.longitude, name: seaPosition(known.latitude, known.longitude) });
    if (!place) return;
    const forecast = await forecastFor(place, place.out === undefined ? 0 : a.trip.distance);
    if (!forecast.ok || this.current !== a) return;
    const now = Date.now() / 1000, trip = { place, leave: now, back: now + 3600, distance: 0, speed: 11, ...(a.trip || {}) }; trip.place = place;
    const areas = searchAreas({ hours: forecast.hours, trip, times: [now, now + 3 * 3600, now + 6 * 3600], known: known && { ...known }, people: a.people }), first = areas[0], km = (x) => (x < 10 ? Math.max(1, Math.round(x)) : Math.round(x));
    if (!first) return;
    $("drift").hidden = false; $("drift-line").textContent = t.area(km(first.km), w.direction(first.bearing), link.language === "ta" ? place.tamil || place.name : place.name, km(first.within)) + (first.ashore > 0.05 ? t.ashore(Math.max(1, Math.round(first.ashore * 10))) : "");
    this.draw(areas, place, link.language === "ta" ? place.tamil || place.name : place.name);
    if (!known) { const c = first.centre; $("place").textContent = seaPosition(c.latitude, c.longitude); $("place-note").textContent = t.look; $("map").hidden = false; $("map").href = `https://maps.google.com/?q=${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`; }
  }

  draw(areas, home, label) {
    const W = 360, H = 260, all = [home, ...areas.flatMap((a) => a.edge)], squash = Math.cos((home.latitude * Math.PI) / 180), xs = all.map((p) => p.longitude * squash), ys = all.map((p) => p.latitude), span = Math.max((Math.max(...xs) - Math.min(...xs)) / (W - 90), (Math.max(...ys) - Math.min(...ys)) / (H - 70), 0.02 / W), mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
    const at = (p) => [W / 2 + (p.longitude * squash - mx) / span, H / 2 - (p.latitude - my) / span].map((n) => n.toFixed(1)), step = [1, 2, 5, 10, 20, 50, 100].find((k) => k / 111.2 / span > 42) || 200, long = step / 111.2 / span, [hx, hy] = at(home);
    // "Now" goes inside its area. The later names go just past the point farthest from the harbour.
    const far = (p) => Math.hypot(at(p)[0] - hx, at(p)[1] - hy), spot = (a, i) => {
      if (!i) return [0, 1].map((k) => Math.round(a.edge.reduce((s, p) => s + +at(p)[k], 0) / a.edge.length) + 4 * k);
      const [x, y] = at(a.edge.reduce((m, p) => (far(p) > far(m) ? p : m))), d = Math.hypot(x - hx, y - hy) || 1; return [Math.max(30, Math.min(W - 30, Math.round(+x + ((x - hx) / d) * 20))), Math.max(14, Math.min(H - 30, Math.round(+y + ((y - hy) / d) * 12 + 4)))];
    };
    const names = [t.now, t.hours(3), t.hours(6)], svg = $("drift").querySelector("svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `${areas.map((a, i) => `<polygon class="area-${i}" points="${a.edge.map((p) => at(p).join(",")).join(" ")}"/>`).reverse().join("")}${areas.map((a, i) => { const [x, y] = spot(a, i); return `<text class="name-${i}" x="${x}" y="${y}" text-anchor="middle"></text>`; }).join("")}<circle class="harbour" cx="${hx}" cy="${hy}" r="5"/><text class="harbour-name" x="${hx > W / 2 ? hx - 9 : +hx + 9}" y="${+hy + 4}" text-anchor="${hx > W / 2 ? "end" : "start"}"></text><path class="rule" d="M14 ${H - 16}v5h${long.toFixed(1)}v-5"/><text x="${(20 + long).toFixed(1)}" y="${H - 10}">${step} km</text><path class="north" d="M${W - 20} 14l6 16-6-4-6 4z"/><text x="${W - 20}" y="44" text-anchor="middle">N</text>`;
    // A name that would touch another one is left out, the last hour first in line.
    const put = []; [0, 2, 1].filter((i) => areas[i]).forEach((i) => { const [x, y] = spot(areas[i], i); if (put.some(([a, b]) => Math.abs(a - x) < 60 && Math.abs(b - y) < 14)) return; put.push([x, y]); svg.querySelector(`.name-${i}`).textContent = names[i]; }); svg.querySelector(".harbour-name").textContent = label;
  }

  place() {
    const p = this.current.position;
    $("place").textContent = p ? seaPosition(p.latitude, p.longitude) : t.none; $("place-note").textContent = p ? `${t.at(clock(p.time * 1000))}, ${t.within(p.metres)}` : "";
    $("map").hidden = !p; if (p) $("map").href = `https://maps.google.com/?q=${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;
  }

  async seen() {
    const a = this.current; this.ringing = false; this.hush(); $("seen").hidden = true;
    if (!a) return;
    store.set("seen", a.n);
    if (a.kind === "test") document.body.dataset.state = "ready";
    try { await this.line.send("seen", { who: link.who, test: a.kind === "test" }); $("told").textContent = t.told(name); } catch { $("seen").hidden = false; }
  }
}
window.family = new Family(); window.family.start();
