/**
 * Reads a question in English, Tamil, or Tamil typed in English letters, with no AI and no network.
 * It only picks out a place, times, a boat and a distance. Anything it is unsure of is left out.
 */
import { PLACES } from "./places.js";

export const NUMBERS = { ஒரு: 1, ஒன்று: 1, ஒன்னு: 1, இரண்டு: 2, ரெண்டு: 2, மூன்று: 3, மூணு: 3, நான்கு: 4, நாலு: 4, ஐந்து: 5, அஞ்சு: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8, ஒன்பது: 9, ஒம்பது: 9, பத்து: 10, பதினொன்று: 11, பதினொரு: 11, பன்னிரண்டு: 12, பன்னிரெண்டு: 12,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, naalu: 4, nalu: 4, anju: 5, aaru: 6, ezhu: 7, ettu: 8, pathu: 10 };
const DAYS = [["sunday", "ஞாயிறு", "ஞாயிற்று"], ["monday", "திங்கள்", "திங்கட்"], ["tuesday", "செவ்வாய்"], ["wednesday", "புதன்"], ["thursday", "வியாழ"], ["friday", "வெள்ளி"], ["saturday", "சனி"]];
const PARTS = [
  ["night", /tonight|\bnight\b|இரவு|ராத்திரி|\bira(v|vu)\b|rathiri/], ["evening", /\beve?ning|\bevng\b|மாலை|சாயங்கால|maalai|saayangalam/],
  ["afternoon", /afternoon|\bnoon\b|மதியம்|பிற்பகல்|madhiyam|mathiyam/], ["morning", /\bmor?n+(?:ing|ign|g)?\b|\bmrng\b|dawn|காலை|விடியற்|kaalai|kalai(la|yil)?\b/],
];

/** Tamil names change their ending, as in கடலூர் and கடலூரில். Match the part that stays. */
const stem = (word) => word.toLowerCase().replace(/(ம்|டு|்)$/, "");

function toClock(hour, minute, half, part) {
  let h = hour % 12;
  if (hour > 12) h = hour; else if (half === "p") h += 12; else if (half === "a") h += 0;
  else if (part === "afternoon" || part === "evening") h += 12;
  else if (part === "night") h = hour >= 6 && hour < 12 ? hour + 12 : hour === 12 ? 24 : hour;
  else if (!part && hour === 12) h = 12;
  return h * 60 + minute;
}

/** Returns what was found: {place, day, weekday, leave, back, hours, length, distance, wants}. Times are minutes after midnight. */
export function readQuestion(input) {
  let text = ` ${String(input || "").toLowerCase().normalize("NFC").replace(/[?!,]/g, " ")} `;
  for (const [word, n] of Object.entries(NUMBERS)) text = text.replace(new RegExp(`(?<![\\p{L}\\p{M}])${word}(?![\\p{L}\\p{M}])`, "gu"), String(n));
  const found = {};
  // A number of people is not a time.
  text = text.replace(/\d+\s*(?:other\s+)?(?:people|persons?|men|crew|members|friends|fishermen|fishers|பேர்|ஆட்கள்|நபர்)|\b(?:we are|with)\s+\d+\b(?!\s*(?::|am|pm|km|feet|ft|m\b))/g, " ");
  for (const place of Object.values(PLACES)) if (place.words.some((w) => text.includes(stem(w)))) { found.place = place.id; break; }
  const take = (pattern, use) => { const m = pattern.exec(text); if (m) { use(m); text = text.replace(m[0], " "); } return Boolean(m); };
  const n = "(\\d+(?:\\.\\d+)?)";
  take(new RegExp(`${n}\\s*(?:km|kms|kilomet\\w*|கி\\.?\\s?மீ\\.?|கிலோ\\s?மீட்டர்\\S*)`), (m) => { found.distance = +m[1]; });
  take(new RegExp(`${n}\\s*-?\\s*(?:feet|foot|ft|அடி\\S*|adi)(?![a-z])`), (m) => { found.length = Math.round(m[1] * 3.048) / 10; });
  take(new RegExp(`${n}\\s*-?\\s*(?:metres?|meters?|m|மீட்டர்\\S*|மீ)(?![\\p{L}\\p{M}])`, "u"), (m) => { found.length = +m[1]; });
  take(new RegExp(`${n}\\s*-?\\s*(?:hours?|hrs?|மணி\\s?நேர\\S*|mani\\s?neram)(?![a-z])`), (m) => { found.hours = +m[1]; });
  if (/day after tomorrow|மறுநாள்|நாளை மறு|naalai ?marunaal/.test(text)) found.day = 2;
  else if (/\bto?m+o+r+o+w*\b|\btm(?:r|w|rw|o)\b|\b2mr?o?w\b|நாளை|நாளைக்கு|naalai|nalai|naalaiku|nalaiku/.test(text)) found.day = 1;
  else if (/today|tonight|இன்று|இன்னைக்கு|இன்றைக்கு|indru|innaiku|innaikku/.test(text)) found.day = 0;
  else DAYS.forEach((names, i) => { if (names.some((d) => text.includes(d))) found.weekday = i; });
  const parts = PARTS.map(([name, pattern]) => ({ name, at: text.search(pattern) })).filter((p) => p.at >= 0);
  // A time is a number with am, pm, a colon, "at", "by" or மணி, or beside a word such as "morning".
  const clock = /(?:\b(at|on|by|leave|until|till|from|around|back(?: at| by)?|return(?: at| by)?)\s+)?(\d{1,2})(?:[:.](\d\d))?\s*(a\.?m\b\.?|p\.?m\b\.?|o'?clock|noon|midnight|மணி\S*|mani\S*)?/g;
  const times = [];
  for (let m; (m = clock.exec(text));) {
    if (!m[0].trim()) { clock.lastIndex++; continue; }
    if (+m[2] > 24 || (m[3] && +m[3] > 59)) continue;
    // "10 at morning" and "morning 10" are times. A bare number with nothing beside it is not.
    const beside = parts.some((p) => p.at - (m.index + m[0].length) < 8 && m.index - p.at < 16);
    if (!((m[1] && m[1] !== "on") || m[3] || m[4] || (beside && +m[2] >= 1 && +m[2] <= 12))) continue;
    const near = parts.length ? parts.reduce((x, y) => (Math.abs(y.at - m.index) < Math.abs(x.at - m.index) ? y : x)).name : null;
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 22), before = text.slice(Math.max(0, m.index - 14), m.index + (m[1]?.length || 0) + 1);
    const back = /back|return|until|till|\bby\b|home/.test(before) || /^\s*(திரும்ப|வர(?!ை)|கரை|வரை|thirumb|varal)/.test(after);
    times.push({ hour: +m[2], minute: +(m[3] || 0), half: /^(a|midnight)/.test(m[4] || "") ? "a" : /^(p|noon)/.test(m[4] || "") ? "p" : null, part: near, back });
  }
  const out = times.find((t) => !t.back), home = times.find((t) => t.back) || times.filter((t) => t !== out)[0];
  if (out) { found.leave = toClock(out.hour, out.minute, out.half, out.part); found.vague = !out.half && !out.part && out.hour < 12; }
  if (home && home !== out) {
    found.back = toClock(home.hour, home.minute, home.half, home.half ? null : out && home.part === out.part ? null : home.part);
    while (found.leave !== undefined && found.back <= found.leave) found.back += 12 * 60;
  }
  if (!out && parts.length && found.day !== undefined) found.leave = { morning: 300, afternoon: 780, evening: 1020, night: 1200 }[parts[0].name];
  if (/\bwhen\b|best time|better time|எப்போ|எந்த நேர|நல்ல நேர|eppo|entha neram/.test(text)) found.wants = "times";
  if (/cyclone|murasu|புயல்|முராசு|puyal/.test(text) && /replay|last|novem|murasu|show|முராசு|காட்டு|நவம்பர்|kaattu/.test(text)) found.wants = "storm";
  if (!found.vague) delete found.vague;
  return found;
}
