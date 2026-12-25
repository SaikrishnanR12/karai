/**
 * Words for the worst day, learned on land: what to say on the radio, and a short pretend emergency set in the person's own trip.
 * The order of the call follows the UK coastguard's page for small boats. The practice is Karai's own; nothing here calls or sends anything.
 */
import { Words } from "./words.js";

/** `life` is true when lives are in danger now: that call is MAYDAY. The other is PAN-PAN. */
export const TROUBLES = Object.freeze({
  sinking: { life: true, en: "We are taking in water and sinking.", ta: "படகில் தண்ணீர் ஏறுகிறது. மூழ்குகிறோம்.", name: ["Sinking", "மூழ்குதல்"] },
  capsized: { life: true, en: "Our boat has turned over. We are in the water, holding on to it.", ta: "படகு கவிழ்ந்துவிட்டது. அதைப் பிடித்துக்கொண்டு தண்ணீரில் இருக்கிறோம்.", name: ["Turned over", "கவிழ்தல்"] },
  overboard: { life: true, en: "A person is overboard and we cannot find them.", ta: "ஒருவர் கடலில் விழுந்துவிட்டார். காணவில்லை.", name: ["Person overboard", "கடலில் விழுதல்"] },
  fire: { life: true, en: "We have a fire on board.", ta: "படகில் தீப்பிடித்துள்ளது.", name: ["Fire", "தீ"] },
  engine: { life: false, en: "Our engine has stopped and we are drifting.", ta: "இயந்திரம் நின்றுவிட்டது. மிதந்து போகிறோம்.", name: ["Engine stopped", "இயந்திரம் நிற்றல்"] },
  injured: { life: false, en: "One person is hurt and needs a doctor.", ta: "ஒருவருக்குக் காயம். மருத்துவர் தேவை.", name: ["Someone hurt", "காயம்"] },
});

/** What to say on the radio, line by line, with a Tamil line under each. */
export function radio({ kind = "engine", boat_name = "", people = null } = {}, { place, trip }) {
  const t = TROUBLES[kind];
  if (!t) return { ok: false, field: "kind", reason: `Give one of: ${Object.keys(TROUBLES).join(", ")}.` };
  const call = t.life ? "MAYDAY" : "PAN-PAN", said = t.life ? "மேடே" : "பான் பான்", name = String(boat_name || "").replace(/[<>\n]/g, "").trim().slice(0, 40), boat = name || "(boat's name)", own = name || "(படகின் பெயர்)", count = Number(people) >= 1 && Number(people) <= 60 ? Math.round(people) : null;
  const listed = typeof place.out === "number", en = new Words("en"), ta = new Words("ta");
  const lines = [
    [`${call}, ${call}, ${call}.`, `${said}, ${said}, ${said}.`],
    ...(t.life ? [] : [["All stations, all stations, all stations.", "அனைவருக்கும், அனைவருக்கும், அனைவருக்கும்."]]),
    [`This is ${boat}, ${boat}, ${boat}.`, `இது ${own}, ${own}, ${own}.`],
    ...(t.life ? [[`${call}, ${boat}.`, `${said}, ${own}.`]] : []),
    [`My position is (read it from the GPS)${listed ? `, about ${trip.distance} km ${en.direction(place.out)} of ${place.name}` : ""}.`, `நான் இருக்கும் இடம் (GPS-ஐப் பார்த்துச் சொல்லுங்கள்)${listed ? `, ${place.tamil}-இலிருந்து ${ta.direction(place.out)} திசையில் சுமார் ${trip.distance} கி.மீ` : ""}.`],
    [t.en, t.ta], [t.life ? "I need help at once." : "I need help.", t.life ? "உடனே உதவி தேவை." : "உதவி தேவை."],
    [count ? `${count} ${count === 1 ? "person" : "people"} on board.` : "(How many) people on board.", count ? `படகில் ${count} பேர்.` : "படகில் (எத்தனை) பேர்."], ["Over.", "ஓவர்."],
  ];
  const notes = ["VHF radio, channel 16, high power. Press to talk, let go to listen. No answer: say it all again. With a phone signal, call the Coast Guard on 1554. Learn this on land, and never send it as a test.", "VHF ரேடியோ, சேனல் 16, அதிக சக்தி. பேச அழுத்துங்கள், கேட்க விடுங்கள். பதில் இல்லையெனில் முழுவதும் மீண்டும் சொல்லுங்கள். தொலைபேசி சிக்னல் இருந்தால் 1554-ஐ அழையுங்கள். இதைக் கரையில் பழகுங்கள். சோதனைக்காக ஒருபோதும் அனுப்பாதீர்கள்."];
  return { ok: true, kind, call, lines, notes, sent: false, ready_text: { english: `${lines.map((l) => l[0]).join(" ")} ${notes[0]}`, tamil: `${lines.map((l) => l[1]).join(" ")} ${notes[1]}` } };
}

/** Each step: the question, three answers with the right one first, and why. The page mixes the answers. */
const DRILLS = {
  engine: { name: ["The engine stops", "இயந்திரம் நின்றால்"], begin: (f) => [`Practice. It is ${f.time.en}. You are ${f.far} km out. The engine stops and will not start. The wind is ${f.wind} km/h.`, `பயிற்சி. மணி ${f.time.ta}. கரையிலிருந்து ${f.far} கி.மீ தூரத்தில் இருக்கிறீர்கள். இயந்திரம் நின்றுவிட்டது, மீண்டும் ஓடவில்லை. காற்று ${f.wind} கி.மீ/மணி.`],
    steps: [
      { ask: ["What do you do first?", "முதலில் என்ன செய்வீர்கள்?"], right: ["Everyone puts on a life jacket", "எல்லோரும் உயிர்காப்புக் கவசம் அணிவது"], wrong: [["Open up the engine and work on it", "இயந்திரத்தைத் திறந்து பழுது பார்ப்பது"], ["Swim for the shore", "கரைக்கு நீந்துவது"]], why: ["A boat with no engine turns sideways to the waves and can roll. Jackets go on while it is still calm.", "இயந்திரம் இல்லாத படகு அலைக்குப் பக்கவாட்டில் திரும்பிக் கவிழலாம். அமைதியாக இருக்கும்போதே கவசம் அணியுங்கள்."] },
      { ask: ["How do you slow the drift?", "மிதந்து போவதை எப்படிக் குறைப்பீர்கள்?"], right: ["Anchor from the front of the boat", "படகின் முன்பக்கத்திலிருந்து நங்கூரம் போடுவது"], wrong: [["Anchor from the back of the boat", "படகின் பின்பக்கத்திலிருந்து நங்கூரம் போடுவது"], ["Do nothing until someone comes", "யாராவது வரும் வரை ஒன்றும் செய்யாமல் இருப்பது"]], why: ["From the front, the boat faces the waves. From the back, waves come in over the low stern and fill her.", "முன்பக்கம் போட்டால் படகு அலையை நேராகப் பார்க்கும். பின்பக்கம் போட்டால் அலை உள்ளே புகுந்து நிரம்பும்."] },
      { ask: ["When do you call for help?", "எப்போது உதவிக்கு அழைப்பீர்கள்?"], right: ["Now, while the phone or radio still works", "இப்போதே, தொலைபேசியோ ரேடியோவோ வேலை செய்யும்போது"], wrong: [["When it gets dark", "இருட்டிய பிறகு"], ["When the waves come in", "அலை உள்ளே வரும்போது"]], why: (f) => [`${f.drift.en} Every hour makes you harder to find.`, `${f.drift.ta} ஒவ்வொரு மணி நேரமும் உங்களைக் கண்டுபிடிப்பது கடினமாகும்.`] },
    ] },
  overboard: { name: ["Someone falls in", "ஒருவர் கடலில் விழுந்தால்"], begin: (f) => [`Practice. It is ${f.time.en}, ${f.far} km out. You are pulling the net, and one of your crew falls into the sea. The waves are ${f.wave} m.`, `பயிற்சி. மணி ${f.time.ta}, ${f.far} கி.மீ தூரம். வலை இழுக்கும்போது ஒருவர் கடலில் விழுந்துவிட்டார். அலை ${f.wave} மீ.`],
    steps: [
      { ask: ["What do you do first?", "முதலில் என்ன செய்வீர்கள்?"], right: ["Shout, and one person keeps pointing at them", "சத்தம் போட்டு, ஒருவர் அவரையே கைகாட்டிக்கொண்டிருப்பது"], wrong: [["Jump in after them", "பின்னால் நீங்களும் குதிப்பது"], ["Finish pulling in the net", "வலையை முழுவதும் இழுப்பது"]], why: ["A head in the waves is lost from sight in seconds. If you jump, there are two people to save.", "அலைகளுக்கிடையே தலை சில நொடிகளில் மறைந்துவிடும். நீங்களும் குதித்தால் இருவரைக் காப்பாற்ற வேண்டும்."] },
      { ask: ["What do you throw?", "எதை எறிவீர்கள்?"], right: ["Anything that floats: a can, a buoy, a float", "மிதக்கும் எதையும்: கேன், மிதவை"], wrong: [["The anchor", "நங்கூரத்தை"], ["The fishing net", "மீன் வலையை"]], why: ["A tied-shut empty can holds a person up, and marks the place. A net can trap them.", "மூடிய காலி கேன் ஒருவரை மிதக்க வைக்கும், இடத்தையும் காட்டும். வலை அவரைச் சிக்க வைக்கும்."] },
      { ask: ["You are beside them. What about the engine?", "அவர் அருகில் வந்துவிட்டீர்கள். இயந்திரத்தை என்ன செய்வீர்கள்?"], right: ["Stop it before they are close to the propeller", "விசிறி அருகே வரும் முன் நிறுத்துவது"], wrong: [["Keep it running fast", "வேகமாக ஓட விடுவது"], ["Go backwards to them", "பின்னோக்கிப் போவது"]], why: ["The propeller can kill. Stop it, then lift them in.", "விசிறி உயிரைப் பறிக்கும். நிறுத்திவிட்டு அவரை ஏற்றுங்கள்."] },
    ] },
  capsized: { name: ["The boat turns over", "படகு கவிழ்ந்தால்"], begin: (f) => [`Practice. It is ${f.time.en}, ${f.far} km out. A wave of ${f.highest} m breaks from the side and your boat turns over. You are all in the water.`, `பயிற்சி. மணி ${f.time.ta}, ${f.far} கி.மீ தூரம். ${f.highest} மீ அலை பக்கவாட்டில் உடைந்து படகு கவிழ்ந்துவிட்டது. எல்லோரும் தண்ணீரில் இருக்கிறீர்கள்.`],
    steps: [
      { ask: ["What do you do first?", "முதலில் என்ன செய்வீர்கள்?"], right: ["Count everyone, and all hold on to the boat", "எல்லோரையும் எண்ணி, படகைப் பிடித்துக்கொள்வது"], wrong: [["The best swimmer goes for help", "நன்றாக நீந்துபவர் உதவிக்குப் போவது"], ["Dive for the engine", "இயந்திரத்துக்காக மூழ்கித் தேடுவது"]], why: ["Someone may be under the boat. She still floats, so hold on.", "யாராவது படகுக்கு அடியில் இருக்கலாம். படகு இன்னும் மிதக்கிறது. பிடித்துக்கொள்ளுங்கள்."] },
      { ask: ["You can see the shore. Do you swim?", "கரை தெரிகிறது. நீந்திப் போவீர்களா?"], right: ["No, stay with the boat", "இல்லை, படகுடன் இருப்பது"], wrong: [["Yes, all together", "ஆம், எல்லோரும் சேர்ந்து"], ["Yes, one by one", "ஆம், ஒவ்வொருவராக"]], why: (f) => [`The shore is ${f.far} km away, farther than it looks. A boat is far easier to see than a head.`, `கரை ${f.far} கி.மீ தூரம். தெரிவதை விட அதிகம். தலையை விடப் படகைக் கண்டுபிடிப்பது எளிது.`] },
      { ask: ["How do you stay found?", "மற்றவர் கண்ணில் படுவது எப்படி?"], right: ["Tie yourselves together, and wave something bright", "ஒருவரோடு ஒருவர் கட்டிக்கொண்டு, பளிச்சென்ற துணியை அசைப்பது"], wrong: [["Take off the life jackets to move freely", "எளிதாக நகரக் கவசத்தைக் கழற்றுவது"], ["Spread out to be seen from more places", "பல இடங்களில் தெரியப் பிரிந்து போவது"]], why: ["Searchers look for one spot of colour. People who drift apart are found one by one, or not at all.", "தேடுபவர்கள் ஒரு வண்ணப் புள்ளியைத் தேடுவார்கள். பிரிந்தவர்களைக் கண்டுபிடிப்பது மிகவும் கடினம்."] },
    ] },
};
export const DRILL_KINDS = Object.keys(DRILLS);
export const drillName = (kind, ta) => DRILLS[kind].name[ta ? 1 : 0];

/** One practice run. It holds its own facts, so the story stays the same if the page changes. */
export class Drill {
  constructor(kind, { place, trip, clock, hour, highest, drift }) {
    this.kind = DRILLS[kind] ? kind : "engine"; this.at = 0; this.score = 0; this.tries = 0; this.last = null;
    const time = (trip.leave + trip.back) / 2, ride = Math.min((trip.distance / trip.speed) * 3600, (trip.back - trip.leave) / 2), far = Math.round(trip.distance * Math.min((time - trip.leave) / ride, 1));
    const text = drift?.ok ? { en: drift.ready_text.english.split(". ").slice(0, -1).join(". ") + ".", ta: drift.ready_text.tamil.split(". ").slice(0, -1).join(". ") + "." } : { en: "The wind and current carry you all the time.", ta: "காற்றும் நீரோட்டமும் உங்களைக் கொண்டு போய்க்கொண்டே இருக்கும்." };
    this.facts = { time: { en: new Words("en", clock).hour(time), ta: new Words("ta", clock).hour(time) }, far, wind: Math.round(hour.wind), wave: Math.round(hour.wave * 10) / 10, highest, drift: text };
  }
  get script() { return DRILLS[this.kind]; }
  get done() { return this.at >= this.script.steps.length; }
  /** The three answers in a fixed mixed order, so A is not always right. */
  choices(i = this.at) { const s = this.script.steps[i], all = [s.right, ...s.wrong], turn = (i * 2 + this.kind.length) % 3; return all.map((_, k) => all[(k + turn) % 3]); }
  answer(letter) {
    if (this.done) return { ok: false, reason: "This practice is over. Start a new one." };
    const k = "ABC".indexOf(String(letter).trim().toUpperCase()[0]);
    if (k < 0) return { ok: false, field: "choice", reason: "Give A, B or C." };
    const s = this.script.steps[this.at], right = this.choices()[k] === s.right, why = typeof s.why === "function" ? s.why(this.facts) : s.why;
    this.score += right ? 1 : 0; this.last = { right, why, best: s.right }; this.at++;
    return { ok: true, right };
  }
  /** What to show or say now, in one language. */
  tell(ta) {
    const i = ta ? 1 : 0, out = { practice: true, kind: this.kind, name: this.script.name[i], step: Math.min(this.at + 1, 3), of: this.script.steps.length, score: this.score, done: this.done };
    if (!this.at) out.story = this.script.begin(this.facts)[i];
    if (this.last) out.last = { right: this.last.right, verdict: this.last.right ? (ta ? "சரி." : "Right.") : ta ? `இல்லை. சரியான பதில்: ${this.last.best[1]}.` : `No. The answer is: ${this.last.best[0]}.`, why: this.last.why[i] };
    if (this.done) out.end = ta ? `முடிந்தது. ${this.script.steps.length}-இல் ${this.score} சரி. உங்கள் குழுவுடன் கரையில் செய்து பாருங்கள்.` : `Finished. ${this.score} of ${this.script.steps.length} right. Now do it with your crew, on land.`;
    else { out.question = this.script.steps[this.at].ask[i]; out.choices = this.choices().map((c, k) => ({ letter: "ABC"[k], text: c[i] })); }
    return out;
  }
}
