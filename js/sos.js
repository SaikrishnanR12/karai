/**
 * Help at sea. Works with no internet, no account and no AI: it opens this phone's own dialler and
 * messages, already filled in. A web page cannot call or send by itself, so the person presses the
 * last button. Family numbers stay on this phone. Agents can open this, but never read the numbers.
 */
import { Line, familyLink, isSecret, newSecret, settings } from "./alarm.js";

export const COAST_GUARD = "1554", EMERGENCY = "112";
const MOST = 5;

/** A phone number ready to dial, or null. Ten digits are taken as an Indian mobile. */
export function cleanPhone(raw) {
  const text = String(raw || "").replace(/[\s().\-\u00a0]/g, "");
  if (/^\+\d{8,15}$/.test(text)) return text;
  const digits = text.replace(/^(0091|91(?=\d{10}$)|0)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** Opens the phone's messages with everyone and the words filled in. Apple's phones want another form. */
export function smsLink(phones, text, apple = false) {
  const body = encodeURIComponent(text);
  return apple ? (phones.length > 1 ? `sms:/open?addresses=${phones.join(",")}&body=${body}` : `sms:${phones[0]}&body=${body}`) : `sms:${phones.join(",")}?body=${body}`;
}

/** Degrees and minutes, as a boat's GPS and the Coast Guard say it. */
export function seaPosition(latitude, longitude) {
  const one = (value, plus, minus, width) => {
    const thousandths = Math.round(Math.abs(value) * 60000), degrees = Math.floor(thousandths / 60000);
    return `${String(degrees).padStart(width, "0")}°${((thousandths % 60000) / 1000).toFixed(3).padStart(6, "0")}′${value < 0 ? minus : plus}`;
  };
  return `${one(latitude, "N", "S", 2)} ${one(longitude, "E", "W", 3)}`;
}

/** What the family receives. It only says what is known. `sailing` is the trip on the page, when it is happening now. */
export function sosText({ language, me, position, at, sailing, coastGuard = true }) {
  const ta = language === "ta", who = [me?.name, me?.boat && (ta ? `படகு ${me.boat}` : `boat ${me.boat}`), me?.people && (ta ? `${me.people} பேர்` : `${me.people} on board`)].filter(Boolean).join(", ");
  const where = position ? `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}` : "";
  const call = coastGuard ? COAST_GUARD : EMERGENCY;
  return (ta ? [
    "SOS! நான் கடலில் ஆபத்தில் இருக்கிறேன். உதவி தேவை.", who && `${who}.`,
    position ? `${at} இருந்த இடம்: ${where} (${position.metres} மீ வரை வேறுபடலாம்) https://maps.google.com/?q=${where.replace(" ", "")}` : "என் இருப்பிடம் இன்னும் கிடைக்கவில்லை.",
    sailing && `${sailing.leave} ${sailing.place} கரையிலிருந்து புறப்பட்டேன். ${sailing.back} திரும்ப வேண்டும்.`,
    `உடனே ${call}-ஐ அழைத்து இதைச் சொல்லுங்கள்.`,
  ] : [
    "SOS! I am in danger at sea and need help.", who && `${who}.`,
    position ? `Position at ${at}: ${where} (within ${position.metres} m) https://maps.google.com/?q=${where.replace(" ", "")}` : "My phone has not found my position.",
    sailing && `Planned trip: left ${sailing.place} ${sailing.leave}, due back ${sailing.back}.`,
    `Call ${call} now and tell them this.`,
  ]).filter(Boolean).join(" ");
}

const SAY = {
  en: {
    title: "SOS", lead: "Call first. Then tell your family.", guard: "Call the Coast Guard", family: "Message my family", police: "Police, fire, ambulance",
    ready: (n) => `${n} ${n === 1 ? "person" : "people"}, with your position. You press send.`, none: "Add their numbers first",
    finding: "Finding your position…", nowhere: "Your position is not available. Turn on location, or read it from your GPS.", within: (m, at) => `Within ${m} m, at ${at}. Read this to the Coast Guard.`,
    say: "Say where you are, how many people are on board, what is wrong, and your boat's name and colour.",
    signal: "No phone signal? Use VHF channel 16, your distress transmitter (DAT) or a flare, and signal to boats near you.",
    truth: "This page cannot call or text by itself. It opens your phone's dialler and messages, filled in, and you press call or send. The Coast Guard and police know nothing until you call. Only for real danger.",
    each: "One person at a time", call: "Call", text: "Text", copy: "Copy the message", copied: "Copied.",
    mine: "My family's numbers", private: "The numbers stay only on this phone. Karai never sees them.", name: "My name", boat: "Boat name or number", people: "People on board", who: "Name", phone: "Phone number", pick: "Choose from my phone", save: "Save", saved: "Saved on this phone.", unsaved: "This browser did not let Karai save them.",
    wrong: (x) => `Check this number: ${x}`, trial: "Send a test message", trialText: "This is a test from Karai. I am fine. In danger at sea, I will send you my position from this number.",
    alarm: "Sound the alarm on my family's phones", alarmReady: (n) => `${n} ${n === 1 ? "phone" : "phones"} ready. It goes at once. Needs internet.`, alarmNone: "Set it up on their phones first",
    alarmSending: "Sending the alarm…", alarmWaiting: "Not sent: no internet. Trying again. Call or text now.", alarmSent: (at) => `The alarm was sent at ${at}.`, notSeen: "Nobody has answered it yet. Keep calling.", seenBy: (n, at) => `${n} saw it at ${at}.`, someone: "Someone", fine: "I am fine. Stop the alarm", alarmOver: "Your family was told that you are fine.",
    phones: "An alarm on their phones", phonesHow: "Send each person their link. They open it and press “Turn on the alarm”. Then your SOS sounds a siren on their phone and shows where you are.", invite: (n) => `${n || "I"} ${n ? "wants" : "want"} your phone to sound an alarm in danger at sea. Open this and press “Turn on the alarm”:`, isReady: "Ready", isReadyOpen: "Ready only while their page is open", isNot: "Not set up yet", tryAlarm: "Test the alarm", testSent: "The test was sent. Waiting for them to answer.",
    close: "Close", setup: "Add family numbers for SOS", change: "Family numbers for SOS",
    help: (x) => `Get help for ${x}`, theBoat: "the boat", shoreLead: "Call their phone first. If there is no answer, call the Coast Guard.", tell: "Tell them this:",
    facts: (n, s, b) => `${n} left ${s.place} ${s.leave}, due back ${s.back}. The boat is ${b.boat_length} m long and ${b.boat_width} m wide, and planned to go ${b.distance} km out.`,
  },
  ta: {
    title: "SOS", lead: "முதலில் அழையுங்கள். பிறகு குடும்பத்துக்குச் சொல்லுங்கள்.", guard: "கடலோரக் காவல்படையை அழை", family: "குடும்பத்துக்குச் செய்தி அனுப்பு", police: "காவல், தீயணைப்பு, ஆம்புலன்ஸ்",
    ready: (n) => `${n} பேருக்கு, உங்கள் இருப்பிடத்துடன். அனுப்பு பொத்தானை நீங்கள் அழுத்த வேண்டும்.`, none: "முதலில் அவர்களின் எண்களைச் சேருங்கள்",
    finding: "உங்கள் இருப்பிடத்தைத் தேடுகிறேன்…", nowhere: "உங்கள் இருப்பிடம் கிடைக்கவில்லை. தொலைபேசியில் Location-ஐ இயக்குங்கள், அல்லது உங்கள் GPS கருவியைப் பாருங்கள்.", within: (m, at) => `${at} நிலவரம், ${m} மீ வரை வேறுபடலாம். இதைக் காவல்படைக்கு வாசித்துச் சொல்லுங்கள்.`,
    say: "எங்கே இருக்கிறீர்கள், எத்தனை பேர், என்ன பிரச்சினை, படகின் பெயர், நிறம் ஆகியவற்றைச் சொல்லுங்கள்.",
    signal: "சிக்னல் இல்லையா? VHF சேனல் 16, DAT கருவி அல்லது ஒளிக்குறியைப் (flare) பயன்படுத்துங்கள். அருகில் உள்ள படகுகளுக்குச் சைகை காட்டுங்கள்.",
    truth: "இந்தப் பக்கம் தானாக அழைக்கவோ குறுஞ்செய்தி அனுப்பவோ முடியாது. உங்கள் தொலைபேசியில் எல்லாவற்றையும் தயாராகத் திறக்கும். அழை, அனுப்பு பொத்தான்களை நீங்கள் அழுத்த வேண்டும். நீங்கள் அழைக்கும் வரை காவல்படைக்கும் காவல்துறைக்கும் தெரியாது. உண்மையான ஆபத்துக்கு மட்டும்.",
    each: "ஒவ்வொருவராக", call: "அழை", text: "செய்தி", copy: "செய்தியை நகலெடு", copied: "நகலெடுக்கப்பட்டது.",
    mine: "என் குடும்பத்தின் எண்கள்", private: "இந்தத் தொலைபேசியில் மட்டுமே இருக்கும். கரை இவற்றைப் பார்ப்பதில்லை.", name: "என் பெயர்", boat: "படகின் பெயர் அல்லது எண்", people: "படகில் எத்தனை பேர்", who: "பெயர்", phone: "தொலைபேசி எண்", pick: "தொலைபேசியிலிருந்து தேர்ந்தெடு", save: "சேமி", saved: "இந்தத் தொலைபேசியில் சேமிக்கப்பட்டது.", unsaved: "இந்த உலாவியில் சேமிக்க முடியவில்லை.",
    wrong: (x) => `இந்த எண்ணைச் சரிபாருங்கள்: ${x}`, trial: "சோதனைச் செய்தி அனுப்பு", trialText: "இது கரை தளத்தின் சோதனைச் செய்தி. நான் நலமாக இருக்கிறேன். கடலில் ஆபத்து என்றால் இந்த எண்ணிலிருந்து என் இருப்பிடத்தை அனுப்புவேன்.",
    alarm: "குடும்பத்தின் தொலைபேசிகளில் சைரன் ஒலி", alarmReady: (n) => `${n} தொலைபேசி தயார். உடனே செல்லும். இணையம் தேவை.`, alarmNone: "முதலில் அவர்களின் தொலைபேசியில் அமைக்கவும்",
    alarmSending: "எச்சரிக்கை அனுப்பப்படுகிறது…", alarmWaiting: "அனுப்பப்படவில்லை: இணையம் இல்லை. மீண்டும் முயல்கிறது. இப்போதே அழையுங்கள் அல்லது செய்தி அனுப்புங்கள்.", alarmSent: (at) => `${at} மணிக்கு எச்சரிக்கை அனுப்பப்பட்டது.`, notSeen: "இன்னும் யாரும் பார்க்கவில்லை. தொடர்ந்து அழையுங்கள்.", seenBy: (n, at) => `${n} ${at} மணிக்குப் பார்த்தார்.`, someone: "ஒருவர்", fine: "நான் நலம். எச்சரிக்கையை நிறுத்து", alarmOver: "நீங்கள் நலம் என்று குடும்பத்துக்குச் சொல்லப்பட்டது.",
    phones: "அவர்களின் தொலைபேசியில் எச்சரிக்கை", phonesHow: "ஒவ்வொருவருக்கும் அவர்களின் இணைப்பை அனுப்புங்கள். அவர்கள் அதைத் திறந்து “எச்சரிக்கையை இயக்கு” என்பதை அழுத்த வேண்டும். பிறகு உங்கள் SOS அவர்களின் தொலைபேசியில் சைரன் ஒலித்து, நீங்கள் இருக்கும் இடத்தைக் காட்டும்.", invite: (n) => `கடலில் ஆபத்து என்றால் உங்கள் தொலைபேசியில் சைரன் ஒலிக்க வேண்டும்${n ? ` (${n})` : ""}. இதைத் திறந்து “எச்சரிக்கையை இயக்கு” என்பதை அழுத்துங்கள்:`, isReady: "தயார்", isReadyOpen: "பக்கம் திறந்திருந்தால் மட்டும் தயார்", isNot: "இன்னும் அமைக்கவில்லை", tryAlarm: "எச்சரிக்கையைச் சோதிக்க", testSent: "சோதனை அனுப்பப்பட்டது. அவர்களின் பதிலுக்குக் காத்திருக்கிறது.",
    close: "மூடு", setup: "SOS-க்குக் குடும்பத்தின் எண்களைச் சேருங்கள்", change: "SOS-க்கான குடும்ப எண்கள்",
    help: (x) => `${x}: உதவி தேடுங்கள்`, theBoat: "படகு", shoreLead: "முதலில் அவர்களை அழையுங்கள். பதில் இல்லையென்றால் காவல்படையை அழையுங்கள்.", tell: "இதைச் சொல்லுங்கள்:",
    facts: (n, s, b) => `${n}: ${s.leave} ${s.place} கரையிலிருந்து புறப்பட்டது. ${s.back} திரும்ப வேண்டும். படகு ${b.boat_length} மீ நீளம், ${b.boat_width} மீ அகலம். ${b.distance} கி.மீ தூரம் போகத் திட்டம்.`,
  },
};
export const sosWords = SAY;

const make = (tag, props = {}, ...kids) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids.filter((k) => k !== null && k !== undefined)); return node; };

export class Sos {
  /** `page` gives the language, the trip and the clock. `store` reads and writes this phone's own storage. */
  constructor(dialog, page, store) {
    this.dialog = dialog; this.page = page; this.store = store; this.position = null;
    let me = null;
    try { me = JSON.parse(store.read("sos") || "null"); } catch { /* Damaged. Start again. */ }
    this.me = { name: String(me?.name || ""), boat: String(me?.boat || ""), people: Number(me?.people) || null, secret: isSecret(me?.secret) ? me.secret : null, family: (Array.isArray(me?.family) ? me.family : []).filter((p) => cleanPhone(p?.phone)).slice(0, MOST) };
    this.apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    this.phones = new Map(); this.seenBy = []; this.alarm = null;
    dialog.addEventListener("close", () => { if (!this.alarm) { this.stopWatching(); this.line?.close(); this.line = null; } });
  }

  get t() { return SAY[this.page.words.language]; }
  get inIndia() { return this.page.trip.place.country === "IN"; }

  open({ setup = false } = {}) {
    this.setup = setup; this.note = "";
    if (!setup && !this.page.trip.shore) this.watch();
    if (!this.page.trip.shore) this.listen();
    this.draw();
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.scrollTop = 0;
    (setup ? this.dialog.querySelector("input") : this.dialog.querySelector(".sos-act"))?.focus({ preventScroll: true });
  }

  // ---- The alarm on the family's phones ----

  /** Whether the alarm service is switched on for this website. */
  get canAlarm() { return Boolean(settings().relay) && Boolean(globalThis.crypto?.subtle); }
  keep() { return this.store.write("sos", JSON.stringify(this.me)); }

  /** Hear which phones are ready, and who has seen an alarm. */
  listen() {
    if (!this.canAlarm || !this.me.secret || this.line) return;
    this.line = new Line(this.me.secret, (kind, data, { old }) => {
      if (kind === "ready") this.phones.set(data.who || "?", data);
      // The page may have been closed since the alarm. Pick it up again, so it can still be stopped.
      if (kind === "alarm" && old && !this.alarm) { this.alarm = { kind, state: "sent", time: data.time }; this.seenBy = []; }
      if (kind === "clear" && old && this.alarm?.kind === "alarm") this.alarm = null;
      if (kind === "seen" && this.alarm && Boolean(data.test) === (this.alarm.kind === "test")) this.seenBy.push({ who: data.who, time: data.time });
      this.alarmChanged();
    });
    this.line.open();
  }

  /** Sound it. With no internet it keeps trying, and says so. */
  async sound(kind) {
    this.listen(); this.seenBy = [];
    const alarm = (this.alarm = { kind, state: "sending" }); this.alarmChanged();
    while (this.alarm === alarm && alarm.state !== "sent") {
      try {
        const position = this.position, answer = await this.line.send(kind, kind === "alarm" ? { boat: this.me.boat, people: this.me.people, position } : {});
        Object.assign(alarm, { state: "sent", time: Date.now(), phones: answer.phones, told: position?.time, toldAt: Date.now() });
      } catch { alarm.state = "waiting"; this.alarmChanged(); await new Promise((r) => { const go = () => { clearTimeout(timer); removeEventListener("online", go); r(); }, timer = setTimeout(go, 5000); addEventListener("online", go); }); }
    }
    this.alarmChanged();
    if (kind === "test") setTimeout(() => { if (this.alarm === alarm) { this.alarm = null; this.alarmChanged(); } }, 60000);
  }

  /** Send where the boat is now, at most once a minute, while an alarm is on. */
  tellPosition() {
    const a = this.alarm, p = this.position;
    if (a?.kind !== "alarm" || a.state !== "sent" || !p || a.told === p.time || (a.told && Date.now() - a.toldAt < 60000)) return;
    a.told = p.time; a.toldAt = Date.now(); this.line.send("where", { position: p }).catch(() => { a.told = null; });
  }

  async fine() { const kept = this.alarm; try { await this.line.send("clear"); this.alarm = null; this.done = true; } catch { this.alarm = kept; this.failed = true; } this.alarmChanged(); this.done = this.failed = false; }

  /** The alarm's own button and what became of it. */
  alarmBox() {
    const t = this.t, a = this.alarm, clock = (ms) => this.page.words.hour(ms / 1000), box = make("div", { className: "sos-alarm" }), ready = this.phones.size;
    if (!a || a.kind === "test") {
      const press = make("button", { type: "button", className: "sos-act", onclick: () => (ready || this.me.secret ? this.sound("alarm") : this.open({ setup: true })) }, make("strong", { textContent: t.alarm }), make("span", { textContent: ready ? t.alarmReady(ready) : t.alarmNone }));
      box.append(press); if (this.done) box.append(make("p", { role: "status", textContent: t.alarmOver }));
      return box;
    }
    box.classList.add("is-on");
    box.append(make("p", { role: "status" }, make("strong", { textContent: a.state === "sent" ? t.alarmSent(clock(a.time)) : a.state === "waiting" ? t.alarmWaiting : t.alarmSending }), " ", a.state === "sent" ? (this.seenBy.length ? this.seenBy.map((s) => t.seenBy(s.who || t.someone, clock(s.time))).join(" ") : t.notSeen) : ""));
    if (this.failed) box.append(make("p", { textContent: t.alarmWaiting }));
    box.append(make("button", { type: "button", textContent: t.fine, onclick: () => (a.state === "sent" ? this.fine() : ((this.alarm = null), this.alarmChanged())) }));
    return box;
  }
  alarmChanged() {
    this.dialog.querySelector(".sos-alarm")?.replaceWith(this.alarmBox());
    this.dialog.querySelector(".sos-phones")?.replaceWith(this.phoneBox());
  }

  /** In the settings: a link for each person, and whether their phone is ready. */
  phoneBox() {
    const t = this.t, box = make("div", { className: "sos-phones" });
    if (!this.canAlarm || !this.me.family.length || !this.me.secret) return box;
    box.append(make("h3", { textContent: t.phones }), make("p", { textContent: t.phonesHow }));
    for (const p of this.me.family) {
      const who = p.name || p.phone.slice(-4), ready = this.phones.get(who), text = `${t.invite(this.me.name)} ${familyLink(location.href, { secret: this.me.secret, from: this.me.name, to: who, language: this.page.words.language })}`;
      box.append(make("p", { className: "sos-person" }, make("b", {}, who, make("small", { textContent: ready ? (ready.closed ? t.isReady : t.isReadyOpen) : t.isNot })), make("a", { className: "button", textContent: t.text, href: smsLink([p.phone], text, this.apple) }), make("a", { className: "button", textContent: "WhatsApp", href: `https://wa.me/${p.phone.slice(1)}?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" })));
    }
    const a = this.alarm;
    if (this.phones.size) box.append(make("button", { type: "button", textContent: t.tryAlarm, onclick: () => this.sound("test") }));
    if (a?.kind === "test") box.append(make("p", { role: "status", textContent: a.state === "sent" ? (this.seenBy.length ? this.seenBy.map((s) => t.seenBy(s.who || t.someone, this.page.words.hour(s.time / 1000))).join(" ") : t.testSent) : t.alarmWaiting }));
    return box;
  }

  /** The phone's own GPS. It needs no internet. */
  watch() {
    this.stopWatching(); this.lost = !navigator.geolocation;
    if (this.lost) return;
    const good = ({ coords, timestamp }) => { this.lost = false; this.position = { latitude: coords.latitude, longitude: coords.longitude, metres: Math.max(1, Math.round(coords.accuracy)), time: timestamp / 1000 }; this.place(); this.tellPosition(); };
    this.watching = navigator.geolocation.watchPosition(good, () => { this.lost = !this.position; this.place(); }, { enableHighAccuracy: true, maximumAge: 30000, timeout: 30000 });
  }
  stopWatching() { if (this.watching !== undefined) navigator.geolocation.clearWatch(this.watching); this.watching = undefined; }

  /** The trip on the page, but only while it is really under way. */
  sailing(always = false) {
    const { trip, words: w } = this.page, now = Date.now() / 1000, { leave, back } = trip.plan;
    if (!always && (trip.storm || now < leave - 1800 || now > back + 86400)) return null;
    const when = (s) => `${w.day(s, now).replace(/^(To|Yester)/, (x) => x.toLowerCase())} ${w.language === "ta" ? "" : "at "}${w.hour(s)}`;
    return { place: w.language === "ta" ? trip.place.tamil || trip.place.name : trip.place.name, leave: when(leave), back: when(back) };
  }

  message() {
    return sosText({ language: this.page.words.language, me: this.me, position: this.position, at: this.position && this.page.words.hour(this.position.time), sailing: this.sailing(), coastGuard: this.inIndia });
  }

  /** Put the newest position into everything that carries it. */
  place() {
    const box = this.dialog.querySelector(".sos-place"), t = this.t, p = this.position;
    if (!box) return;
    box.replaceChildren(make("strong", { textContent: p ? seaPosition(p.latitude, p.longitude) : this.lost ? "—" : "…" }), make("span", { textContent: p ? t.within(p.metres, this.page.words.hour(p.time)) : this.lost ? t.nowhere : t.finding }));
    const text = this.message();
    for (const a of this.dialog.querySelectorAll("[data-to]")) a.href = smsLink(a.dataset.to.split(","), text, this.apple);
    for (const a of this.dialog.querySelectorAll("[data-whatsapp]")) a.href = `https://wa.me/${a.dataset.whatsapp.slice(1)}?text=${encodeURIComponent(text)}`;
  }

  draw() {
    const t = this.t, shore = this.page.trip.shore, family = this.me.family, act = (href, title, detail, extra = {}) => make("a", { className: "sos-act", href, ...extra }, make("strong", { textContent: title }), make("span", { textContent: detail }));
    const close = make("button", { type: "button", className: "quiet", textContent: t.close, onclick: () => this.dialog.close() });
    const head = (title) => make("header", {}, make("h2", { id: "sos-heading", textContent: title }), close);
    const calls = [this.inIndia ? act(`tel:${COAST_GUARD}`, t.guard, COAST_GUARD) : null, act(`tel:${EMERGENCY}`, t.police, EMERGENCY)];
    if (this.setup) { this.dialog.replaceChildren(head(t.mine), this.form()); return; }
    if (shore) {
      const name = shore.name || t.theBoat;
      this.dialog.replaceChildren(head(t.help(name)), make("p", { textContent: t.shoreLead }), make("div", { className: "sos-acts" }, ...calls.filter(Boolean)), make("p", {}, make("strong", { textContent: t.tell })), make("p", { className: "sos-facts", textContent: t.facts(name.replace(/^the/, "The"), this.sailing(true), this.page.trip.plan) }), make("p", { className: "sos-small", textContent: t.truth }));
      return;
    }
    const tell = family.length ? act("#", t.family, t.ready(family.length)) : make("button", { type: "button", className: "sos-act", onclick: () => { this.open({ setup: true }); } }, make("strong", { textContent: t.family }), make("span", { textContent: t.none }));
    if (family.length) tell.dataset.to = family.map((p) => p.phone).join(",");
    const each = make("details", {}, make("summary", { textContent: t.each }), ...family.map((p) => {
      const text = make("a", { className: "button", textContent: t.text, href: "#" }), whatsapp = make("a", { className: "button", textContent: "WhatsApp", href: "#", target: "_blank", rel: "noopener" });
      text.dataset.to = p.phone; whatsapp.dataset.whatsapp = p.phone;
      return make("p", { className: "sos-person" }, make("b", { textContent: p.name || p.phone }), make("a", { className: "button", textContent: t.call, href: `tel:${p.phone}` }), text, whatsapp);
    }));
    const said = make("span", { role: "status" });
    const copy = make("button", { type: "button", textContent: t.copy, onclick: async () => { try { await navigator.clipboard.writeText(this.message()); said.textContent = t.copied; } catch { said.textContent = this.message(); } } });
    this.dialog.replaceChildren(...[
      head(t.title), make("p", { textContent: t.lead }),
      make("div", { className: "sos-acts" }, ...[calls[0], this.canAlarm ? this.alarmBox() : null, tell, calls[1]].filter(Boolean)),
      make("div", { className: "sos-place" }), make("p", { textContent: t.say }), make("p", { className: "sos-signal", textContent: t.signal }),
      family.length ? each : null, make("div", { className: "actions" }, copy, make("button", { type: "button", textContent: t.change, onclick: () => this.open({ setup: true }) }), said),
      make("p", { className: "sos-small", textContent: t.truth })].filter(Boolean));
    this.place();
  }

  form() {
    const t = this.t, me = this.me, said = make("p", { className: "message", role: "status", textContent: this.note });
    const field = (text, props) => make("label", {}, text, make("input", { autocomplete: "off", ...props }));
    const name = field(t.name, { value: me.name, maxLength: 40 }), boat = field(t.boat, { value: me.boat, maxLength: 40 }), people = field(t.people, { type: "number", min: 1, max: 60, value: me.people || "", inputMode: "numeric" });
    const rows = make("div", { className: "sos-rows" });
    const row = (p = {}) => make("div", { className: "sos-row" }, field(t.who, { value: p.name || "", maxLength: 40 }), field(t.phone, { type: "tel", value: p.phone || "", maxLength: 20, inputMode: "tel" }));
    const fill = (list) => rows.replaceChildren(...[...list, {}, {}, {}].slice(0, Math.min(MOST, Math.max(3, list.length + 1))).map(row));
    fill(me.family);
    const read = () => [...rows.children].map((r) => { const [who, phone] = r.querySelectorAll("input"); return { name: who.value.trim(), typed: phone.value.trim(), phone: cleanPhone(phone.value) }; }).filter((p) => p.typed);
    const pick = navigator.contacts?.select ? make("button", { type: "button", textContent: t.pick, onclick: async () => {
      try { const chosen = await navigator.contacts.select(["name", "tel"], { multiple: true }); fill([...read().map((p) => ({ name: p.name, phone: p.typed })), ...chosen.map((c) => ({ name: c.name?.[0] || "", phone: c.tel?.[0] || "" }))].slice(0, MOST)); } catch { /* They closed the list. */ }
    } }) : null;
    const form = make("form", { className: "sos-form", onsubmit: (e) => {
      e.preventDefault();
      const list = read(), wrong = list.find((p) => !p.phone);
      if (wrong) { said.textContent = t.wrong(wrong.typed); return; }
      const input = (label) => label.querySelector("input").value.trim();
      this.me = { name: input(name), boat: input(boat), people: Number(input(people)) || null, secret: this.me.secret || (globalThis.crypto?.subtle ? newSecret() : null), family: [...new Map(list.map(({ name: n, phone }) => [phone, { name: n, phone }])).values()] };
      this.note = this.keep() ? t.saved : t.unsaved;
      this.listen(); this.draw(); this.page.labels();
    } }, make("p", { textContent: t.private }), rows, pick, name, boat, people, make("button", { type: "submit", className: "sos-save", textContent: t.save }), said);
    if (me.family.length) form.append(make("a", { className: "button", textContent: t.trial, href: smsLink(me.family.map((p) => p.phone), t.trialText, this.apple) }), this.phoneBox());
    return form;
  }
}
