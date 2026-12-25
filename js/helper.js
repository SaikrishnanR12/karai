import { HIGHEST, checkHour } from "./checks.js";

/**
 * Karai's own helper: answers in the chat with no AI, no account and no cost, so a fisher can ask at once.
 * It understands trips, better times, reasons and danger. For anything else it says what it can do.
 * People who have an AI account can hand the chat to the agents instead.
 */
const DANGER = /\bsos\b|\bmay ?day\b|sinking|capsiz|overturned|man overboard|drowning|\brescue\b|\bsave (me|us)\b|(engine|motor)( has| is)? (stopped|failed|dead|died|broken)|taking (on|in) water|^\s*help( me| us)?\s*$|மூழ்கு|மூழ்கி|கவிழ்ந்த|காப்பாற்று|இன்ஜின் நின்று|இயந்திரம் நின்று|^\s*உதவி\s*$|kaapaath?u|kappathu/i;
/** "Let me practise: man overboard" is a drill. "This is not a drill" is not. */
const PRETEND = /\b(practi[cs]e|practi[cs]ing|drill|radio words)\b|what (do|should|to) .*say on the radio|பயிற்சி/i, REAL = /\bnot (a|an|any)? ?(drill|practi[cs]e)|\breal(ly)?\b|பயிற்சி (இல்லை|அல்ல)|உண்மை/i;
export const inDanger = (text) => { const t = String(text || "").replace(/[!?.,]/g, " "); return DANGER.test(t) && !(PRETEND.test(t) && !REAL.test(t)); };

/** "4 people with me" is five on board. "We are 4" and "4 பேர்" are four. */
export function countPeople(text) {
  const s = String(text || "").toLowerCase(), m = /(\d{1,2})\s*(?:other\s+)?(?:people|persons?|men|crew|members|friends|fishermen|fishers|பேர்|ஆட்கள்|நபர்|per\b|paer\b)/.exec(s);
  if (!m || !+m[1]) return null;
  return +m[1] + (/with me|along with|besides me|plus me|\bfriends\b|என்னுடன்|என்னோடு|ennoda|ennudan/.test(s) || new RegExp(`\\bwith\\s+${m[1]}\\b`).test(s) ? 1 : 0);
}

const SAY = {
  en: {
    hello: "Tell me when and where you want to go out. I will check the sea for your boat.", hint: "Type or tap a question…", send: "Send",
    chips: ["Can I go tomorrow at 4 am?", "When is a better time?", "Why?"],
    sos: "Press “Call the Coast Guard” now. Nothing is sent until you call or press send.",
    storm: "The page now shows Cyclone Murasu, with the forecasts kept from November 2026. It is not today's sea.",
    lost: "I can check a trip, find a better time, or open SOS. Try: Can I go from Chennai at 4 tomorrow morning and be back by 11?",
    assumed: (h) => `I took ${h} hours at sea. Change “Back” if that is wrong.`, listed: "The better times are listed on the page.",
    report: "Give me a detailed review of this trip.", title: "Detailed review", within: "Within the limits", boat: (p) => `Boat ${p.boat_length} m long, ${p.boat_width} m wide, going ${p.distance} km out.`, checks: "Every check", hours: "Hour by hour (wind and gusts in km/h, usual and highest wave in m)",
    unknown: "Not in this report: your engine, your load, the surf at the river mouth and the rocks. Forecasts are weakest close to the shore.", more: "To talk it over with the crew of 19 AI agents, open “Change who answers” below.",
    better: "Better times:", none: "No time in the next days passes every check.", to: "to", official: "Always check the official warning before you leave.",
    people: (n) => `For ${n} people: this check does not know your load. Carry a life jacket for each person, and no more people than the boat is allowed.`,
  },
  ta: {
    hello: "எப்போது, எங்கிருந்து கடலுக்குப் போகிறீர்கள்? உங்கள் படகுக்குக் கடலைப் பார்த்துச் சொல்கிறேன்.", hint: "உங்கள் கேள்வி…", send: "அனுப்பு",
    chips: ["நாளை காலை 4 மணிக்குப் போகலாமா?", "நல்ல நேரம் எப்போது?", "ஏன்?"],
    sos: "இப்போதே “கடலோரக் காவல்படையை அழை” பொத்தானை அழுத்துங்கள். நீங்கள் அழைக்கும் வரை அல்லது அனுப்பும் வரை யாருக்கும் தெரியாது.",
    storm: "இப்போது பக்கம் முராசு புயலைக் காட்டுகிறது. இது 2026 நவம்பரின் கணிப்பு. இன்றைய கடல் அல்ல.",
    lost: "பயணத்தைச் சரிபார்க்க, நல்ல நேரம் தேட, SOS திறக்க என்னால் முடியும். இப்படிக் கேளுங்கள்: நாளை காலை 4 மணிக்குப் போய் 11 மணிக்குத் திரும்பலாமா?",
    assumed: (h) => `கடலில் ${h} மணி நேரம் என்று எடுத்துக்கொண்டேன். தவறு என்றால் “திரும்புதல்” நேரத்தை மாற்றுங்கள்.`, listed: "நல்ல நேரங்கள் பக்கத்தில் உள்ளன.",
    report: "இந்தப் பயணத்தைப் பற்றி விரிவான ஆய்வு தாருங்கள்.", title: "விரிவான ஆய்வு", within: "அளவுக்குள்", boat: (p) => `படகு ${p.boat_length} மீ நீளம், ${p.boat_width} மீ அகலம், ${p.distance} கி.மீ தூரம்.`, checks: "எல்லாச் சரிபார்ப்புகளும்", hours: "மணிக்கு மணி (காற்று, திடீர்க் காற்று கி.மீ/மணி; அலை, மிக உயர அலை மீ)",
    unknown: "இந்த அறிக்கையில் இல்லாதவை: உங்கள் இயந்திரம், சுமை, முகத்துவார அலை, பாறைகள். கரை அருகில் கணிப்பு தவறும் வாய்ப்பு அதிகம்.", more: "19 AI உதவியாளர்களுடன் பேச, கீழே “யார் பதில் சொல்வது” என்பதைத் திறக்கவும்.",
    better: "நல்ல நேரங்கள்:", none: "அடுத்த சில நாட்களில் எல்லா அளவுக்கும் பொருந்தும் நேரம் இல்லை.", to: "முதல்", official: "புறப்படும் முன் அதிகாரப்பூர்வ எச்சரிக்கையைப் பாருங்கள்.",
    people: (n) => `${n} பேர்: உங்கள் சுமை இதற்குத் தெரியாது. ஒவ்வொருவருக்கும் உயிர்காப்பு உடை எடுத்துச் செல்லுங்கள். படகுக்கு அனுமதித்த எண்ணிக்கைக்கு மேல் ஏற்ற வேண்டாம்.`,
  },
};
export const helperWords = SAY;

/** What the helper says after the page has done what was asked. `done` comes from the page's understand(). */
export function reply(done, { words, trip, people }) {
  const t = SAY[words.language], w = words, lines = [];
  if (done.kind === "sos" || done.kind === "storm" || done.kind === "lost") return t[done.kind];
  if (done.kind === "refused") return w.refusal(done.answer);
  if (done.kind === "need") return w.t.begin_when;
  const times = () => {
    const r = trip.times();
    if (r.ok === false) return [w.refusal(r)];
    return r.times.length ? [t.better, ...r.times.map((x) => `• ${w.day(x.leave, trip.now())}, ${w.hour(x.leave)}: ${w.t[x.answer]}. ${w.sea(x.wind, x.wave)}`)] : [t.none];
  };
  if (done.kind === "times") return [...times(), "", t.official].join("\n");
  const { result, plan, place } = trip;
  if (!result?.ok) return w.refusal(result || trip.problem) || w.t.loading;
  lines.push(`${w.t[result.answer]}.`, `${w.language === "ta" ? place.tamil || place.name : place.name}, ${w.day(plan.leave, trip.now())} ${w.hour(plan.leave)} – ${w.hour(plan.back)}`, "");
  if (done.kind === "report") {
    const grade = (level) => (level === "go" ? t.within : w.t[level]);
    const rows = trip.forecast.hours.filter((h) => h.time > plan.leave - 3600 && h.time <= plan.back).map((h) => {
      const level = checkHour(h, trip.boat).reduce((a, c) => (c.score > a.score ? c : a)).level;
      return `• ${w.hour(h.time)}: ${Math.round(h.wind)} / ${Math.round(h.gust)}, ${h.wave.toFixed(1)} / ${(h.wave * HIGHEST).toFixed(1)}. ${grade(level)}`;
    });
    return [t.title, ...lines.slice(0, 2), t.boat(plan), "", t.checks, ...result.checks.map((c) => `• ${grade(c.level)}: ${w.check(c, plan).join(". ")}`), ...w.notes(result, plan).map((n) => `• ${n}`), "", t.hours, ...rows, "", ...(result.answer === "go" || trip.storm ? [] : [...times(), ""]), t.unknown, "", t.official, "", t.more].join("\n");
  }
  const wary = result.checks.filter((c) => c.level !== "go");
  for (const c of (done.kind === "why" ? result.checks : (wary.length ? wary : result.checks).slice(0, 2))) lines.push(`• ${w.check(c, plan).join(". ")}`);
  if (done.kind === "why") for (const note of w.notes(result, plan)) lines.push(`• ${note}`);
  if (people) lines.push(`• ${t.people(people)}`);
  if (result.answer === "stay" && !trip.storm) lines.push("", ...times());
  lines.push("", t.official);
  return lines.join("\n");
}

/** One or two lines for under the question box. The page itself shows the rest. */
export function brief(done, { words: w, trip, people }) {
  const t = SAY[w.language];
  if (["sos", "storm", "lost", "refused", "need"].includes(done.kind)) return reply(done, { words: w, trip });
  if (done.kind === "times") return t.listed;
  const { result, plan, place } = trip;
  if (!result?.ok) return w.refusal(result || trip.problem) || w.t.loading;
  if (done.kind === "why") return w.check(result.checks.find((c) => c.level === result.answer) || result.checks[0], plan).join(". ");
  return [`${w.t[result.answer]}. ${w.language === "ta" ? place.tamil || place.name : place.name}, ${w.day(plan.leave, trip.now())} ${w.hour(plan.leave)} – ${w.hour(plan.back)}.`, done.assumed && t.assumed(Math.round((plan.back - plan.leave) / 360) / 10), people && t.people(people)].filter(Boolean).join(" ");
}

/** Puts the helper into the chat that Cognizant's runtime draws. */
export class Helper {
  constructor(page, needsKey) {
    this.page = page; this.needsKey = needsKey;
    this.root = document.querySelector("#agent-app"); this.input = document.querySelector("#ns-input"); this.button = document.querySelector("#ns-send"); this.list = document.querySelector("#ns-msgs");
    if (!this.input || !this.button || !this.list) return;
    const mine = (event) => {
      // A letter during a practice. The page marks it itself, whoever answers the rest.
      const letter = /^\W*([abc])\W*$/i.exec(this.input.value)?.[1].toUpperCase(), next = letter && page.crew?.bench.mark(letter);
      if (next) { event.preventDefault(); event.stopImmediatePropagation(); this.bubble("user", letter); this.bubble("bot", next); this.input.value = ""; return; }
      if (!this.own) { if (this.input.value.trim()) { page.danger = inDanger(this.input.value); if (page.danger) page.openSos(); } return; } event.preventDefault(); event.stopImmediatePropagation(); this.answer(this.input.value); };
    // In danger, the page opens SOS itself at once. The agents may take a while to say so.
    // Capture on the parent, so this runs before the runtime's own listeners.
    this.root.addEventListener("click", (e) => { if (e.target === this.button) mine(e); }, true);
    this.root.addEventListener("keydown", (e) => { if (e.target === this.input && e.key === "Enter" && !e.isComposing) mine(e); }, true);
    for (const choice of document.querySelectorAll('[name="helper"]')) choice.addEventListener("change", () => { page.save("helper", choice.value); this.show(); const box = document.querySelector("#who-answers .ns-settings"); if (box) box.open = this.needsKey && choice.value === "agents"; });
    // The runtime opens the settings when there is no key. Nobody needs them here.
    if (this.own) for (const box of document.querySelectorAll("#who-answers, #who-answers .ns-settings")) box.open = false;
    this.show();
  }

  /** The person's choice. Without a choice, agents answer as soon as there is a key. */
  get choice() { return this.page.saved("helper") || (this.needsKey ? "own" : "agents"); }
  get own() { return this.needsKey || this.choice === "own"; }

  show() {
    const t = SAY[this.page.words.language];
    if (!this.input) return;
    this.root.classList.toggle("own-helper", this.own);
    for (const choice of document.querySelectorAll('[name="helper"]')) choice.checked = choice.value === this.choice;
    this.input.placeholder = t.hint; this.button.textContent = t.send;
    const first = this.list.querySelector(".ns-msg.bot"); if (first) first.textContent = t.hello;
    if (this.shown === t) return;
    this.shown = t;
    document.querySelector("#chips").replaceChildren(...t.chips.map((text) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.onclick = () => { this.input.value = text; this.button.click(); }; return b; }));
  }

  bubble(kind, text) { const b = document.createElement("div"); b.className = `ns-msg ${kind}`; b.textContent = text; this.list.append(b); this.list.scrollTop = this.list.scrollHeight; return b; }

  /** Send a question to the agents, whoever was chosen before. Only for a visitor whose agents can answer. */
  send(text) { if (this.own) { this.page.save("helper", "agents"); this.show(); } this.page.danger = false; this.input.value = text; this.button.click(); }

  /** A review goes to whoever is chosen to answer. */
  async say(text) {
    if (this.own) return this.answer(text);
    this.input.value = text; this.button.click();
    return null;
  }
  report() { const text = SAY[this.page.words.language].report; return this.own ? this.answer(text, { kind: "report" }) : this.say(text); }

  async answer(text, known) {
    text = text.trim();
    if (!text || this.busy) return null;
    this.busy = true; this.input.value = ""; this.bubble("user", text);
    const bubble = this.bubble("bot", "…");
    try {
      const done = known || (await this.page.understand(text)), people = countPeople(text);
      if (people) this.page.setPeople(people);
      bubble.textContent = reply(done, { words: this.page.words, trip: this.page.trip, people });
      if (done.kind === "times") this.page.showTimes();
    } catch (error) { console.error("The helper could not answer", error); bubble.textContent = SAY[this.page.words.language].lost; }
    this.busy = false;
    bubble.scrollIntoView({ block: "nearest" }); this.list.scrollTop = Math.max(0, bubble.offsetTop - this.list.offsetTop - 60);
    return bubble.textContent;
  }
}
