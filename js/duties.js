/**
 * What each lookout on the crew reports: one side of the checked trip, in checked words.
 * The numbers come from the same check as the page's answer, so a lookout cannot disagree with it by mistake.
 */
import { lightAt } from "./checks.js";
import { Words } from "./words.js";
import { border } from "./border.js";
import { heat, record } from "./extras.js";

const RANK = { go: 0, care: 1, stay: 2 };
const COVERS = { wind: ["wind", "rising", "shift"], waves: ["waves", "against"], sky: ["storm", "storms_unread", "thunder", "visibility"] };
export const DUTIES = ["wind", "waves", "sky", "light", "boat", "kit"];

const say = {
  wind: ({ found, result }, w) => [...found.map((c) => w.check(c).join(". ")), ...(result.centres?.count > 1 && result.centres.gap >= 10 ? [w.language === "ta" ? `வானிலை மையங்கள் ${result.centres.low} முதல் ${result.centres.high} கி.மீ/மணி வரை வேறுபடுகின்றன.` : `The weather centres disagree, from ${result.centres.low} to ${result.centres.high} km/h.`] : [])],
  waves: ({ found, result }, w) => [...found.map((c) => w.check(c).join(". ")), ...(result.missing.includes("current") ? [w.language === "ta" ? "நீரோட்டக் கணிப்பு இல்லை." : "There is no current forecast here."] : [])],
  sky: ({ found, result }, w) => [...(found.length ? found.map((c) => w.check(c).join(". ")) : [w.language === "ta" ? "இந்தப் பயணத்தில் இடியோ மூடுபனியோ கணிக்கப்படவில்லை. 1000 கி.மீ-க்குள் புயல் இல்லை." : "No thunder or mist is forecast for this trip, and no cyclone is within 1000 km."]), ...(result.missing.includes("visibility") ? [w.language === "ta" ? "பார்வைத் தூரக் கணிப்பு இல்லை." : "There is no forecast of how far you can see."] : [])],
  light: ({ result, plan, point }, w) => {
    const n = result.dark_hours, moon = [plan.leave, plan.back].some((t) => { const l = lightAt(t, point); return l.dark && l.moon; });
    if (!n) return [w.language === "ta" ? "பயணம் முழுவதும் பகல் வெளிச்சத்தில் இருக்கும்." : "The whole trip is in daylight."];
    return [w.language === "ta" ? `${n} மணி நேரம் இருட்டில் இருப்பீர்கள்${moon ? ", நிலா வெளிச்சம் இருக்கும்" : ", நிலா வெளிச்சம் இல்லை"}. விளக்கு எடுத்துச் செல்லுங்கள்.` : `${n} ${n === 1 ? "hour is" : "hours are"} in the dark, ${moon ? "with some moonlight" : "with no moonlight"}. Carry a light.`];
  },
  boat: ({ result, plan }, w) => {
    const taller = result.worst.highest >= plan.boat_width, home = Math.round(result.hours_home * 60);
    return w.language === "ta"
      ? [`மிக உயரமான அலை ${result.worst.highest} மீ. உங்கள் படகின் அகலம் ${plan.boat_width} மீ${taller ? ". அந்த அலை பக்கவாட்டில் உடைந்தால் படகு கவிழலாம்" : ""}.`, `கரைக்குத் திரும்ப சுமார் ${home} நிமிடம் ஆகும்.`]
      : [`The highest wave could be ${result.worst.highest} m and your boat is ${plan.boat_width} m wide${taller ? ", so a breaking one could roll her over" : ""}.`, `It takes about ${home} minutes to get home.`];
  },
  // Karai's own short list. It says nothing about how much is enough.
  kit: ({ result }, w) => [w.language === "ta" ? `அனைவருக்கும் உயிர்காப்புக் கவசம், குடிநீர், நீர்புகாப் பையில் சார்ஜ் செய்த தொலைபேசி, நங்கூரம், கூடுதல் எரிபொருள்${result.dark_hours ? ", விளக்கு" : ""} எடுத்துச் செல்லுங்கள்.` : `Carry a life jacket for everyone, drinking water, a charged phone in a dry bag, an anchor and extra fuel${result.dark_hours ? ", and a light" : ""}.`],
};

/** One lookout's report. `level` is the worst of the checks it covers, or null when it only gives facts. */
export function report(duty, { result, plan, point, clock }) {
  const found = result.checks.filter((c) => COVERS[duty]?.includes(c.id)), boat = result.checks.find((c) => c.id === "waves");
  const level = COVERS[duty] ? found.reduce((worst, c) => (RANK[c.level] > RANK[worst] ? c.level : worst), "go") : duty === "boat" ? boat.level : null;
  const words = (language) => say[duty]({ found, result, plan, point }, new Words(language, clock)).join(" ");
  return { ok: true, duty, level, ready_text: { english: words("en"), tamil: words("ta") } };
}

/** Lookouts that work out something of their own, some from another reading. */
const OWN = { border, record, heat };
export const ALL = [...DUTIES, ...Object.keys(OWN)];
/** Any lookout's report, from `trip.facts()`. */
export async function look(duty, facts) { return OWN[duty] ? OWN[duty](facts) : report(duty, facts); }

/** The verdict a reply gives, or null when it gives none. Used to compare the crew's words with the rules. */
export function verdictIn(text) {
  const t = String(text).toLowerCase().replace(/[’`]/g, "'");
  const said = { stay: /\b(don't|do not|should not|shouldn't) go\b|போக வேண்டாம்/, care: /\btake care\b|கவனம்/, go: /\byou can go\b|போகலாம்/ };
  const found = ["stay", "care", "go"].filter((k) => said[k].test(t));
  return found.length === 1 ? found[0] : found[0] ?? null;
}

/**
 * Whether the agents' last words may stand. `rule` is the site's own answer for the trip on the page.
 * "silent": the crew was called and no lookout reported, so any numbers were made up. "bolder": the words are less careful than the rules. "stricter": they are more careful.
 */
export function judge({ rule, text, crew = false, reported = 0, elsewhere = false }) {
  const said = verdictIn(text);
  if (crew && !reported) return { kind: "silent", said };
  if (!rule || !said) return { kind: "none", said };
  if (said === rule) return { kind: "same", said };
  // A better time or another harbour may rightly have a calmer answer than the trip on the page.
  return { kind: elsewhere ? "differ" : RANK[said] < RANK[rule] ? "bolder" : "stricter", said };
}
