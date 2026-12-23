/** Everything the page says, in English and Tamil. `say` fills in the checks' numbers. */
import { Clock } from "./clock.js";

export const TEXT = {
  en: {
    go: "You can go", care: "Take care", stay: "Don't go", unknown: "No answer",
    go_line: "Wind and waves stay inside the limits for this boat.", care_line: "Read the reasons before you decide.", stay_line: "Part of this trip is too dangerous for this boat.",
    from: "From", leave: "Leave", back: "Back", long: "Boat length, m", wide: "Boat width, m", out: "Distance out, km", at: "at", kmh: "km/h",
    why: "Why", ask: "Ask about a trip", ask_hint: "Example: Can I go at 4 tomorrow?", begin_title: "Where and when are you going out?", begin_go: "Check the sea", choose: "Choose", begin_missing: "Choose the parts that are blinking.", begin_when: "What time do you want to leave? Say it here, or choose it below.", begin_boat: "Is this your boat? Change the numbers if not.", begin_say: "Fill this in, or just ask in the box above.", new_trip: "New trip", send: "Ask", listen: "Speak", listening: "Listening…", read_out: "Read aloud", stop: "Stop",
    find: "Find a better time", undo: "Undo", play: "Play the trip", pause: "Pause", agents: "Ask Karai", chat: "Open chat", report: "Detailed review", close: "Close", share: "Make a shore link", other: "தமிழ்",
    loading: "Reading the forecast…", days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], today: "Today", tomorrow: "Tomorrow",
    dirs: ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"],
    official: "Always check the official warning before you leave", limits: "How it decides",
    better: "Better times", none: "No time in the next days passes every check.", heard_nothing: "I did not catch a time or a place. Try: leave at 4 tomorrow morning, back at 11.",
    no_mic: "This browser cannot listen. Type your question.", no_voice: "This device has no voice for this language.",
    past: "Cyclone Murasu, 1 to 4 November 2026. These are forecasts kept from those days, not today's sea.",
    scale: "To scale: your boat and the highest wave to expect.", now: "Now", today_sea: "Back to today's sea", storm_button: "Replay a real cyclone",
    timeline: "The next days at sea, hour by hour",
    shore_go: "Forecast within the limits", shore_care: "Forecast near the limits", shore_stay: "Forecast over the limits", shore_note: "For this boat, during this trip.",
    no_connection: "The forecast could not be read. Check your connection. Do not guess the sea from an old forecast.", no_sea: "There is no sea forecast at that position. It may be on land.", outside: "The forecast does not reach that far. Choose a trip inside the next four days.",
    gap: "Part of the forecast is missing during this trip, so there is no answer.", passed: "That leaving time has passed. Choose a new time.", order: "The time back must be after the time out.", too_long: "Karai checks trips of up to two days.",
    range: "Use a number from {min} to {max}.", too_wide: "The boat is too wide for its length. Check both numbers.", replay: "This is a past cyclone. Go back to today's sea first.", dark: "Dark", moonlight: "Moonlight", day: "Daylight",
  },
  ta: {
    go: "போகலாம்", care: "கவனம்", stay: "போக வேண்டாம்", unknown: "பதில் இல்லை",
    go_line: "காற்றும் அலையும் இந்தப் படகுக்கான அளவுக்குள் உள்ளன.", care_line: "காரணங்களைப் படித்து முடிவு செய்யுங்கள்.", stay_line: "இந்தப் பயணத்தின் ஒரு பகுதி இந்தப் படகுக்கு மிகவும் ஆபத்தானது.",
    from: "புறப்படும் இடம்", leave: "புறப்பாடு", back: "திரும்புதல்", long: "படகு நீளம், மீ", wide: "படகு அகலம், மீ", out: "தூரம், கி.மீ", at: "மணிக்கு", kmh: "கி.மீ/மணி",
    why: "ஏன்", ask: "பயணம் பற்றிக் கேளுங்கள்", ask_hint: "உதாரணம்: நாளை காலை 4 மணிக்குப் போகலாமா?", begin_title: "எங்கிருந்து, எப்போது கடலுக்குப் போகிறீர்கள்?", begin_go: "கடலைப் பார்", choose: "தேர்வு செய்க", begin_missing: "மின்னும் இடங்களைத் தேர்வு செய்யுங்கள்.", begin_when: "எத்தனை மணிக்குப் புறப்படுகிறீர்கள்? இங்கே சொல்லுங்கள், அல்லது கீழே தேர்வு செய்யுங்கள்.", begin_boat: "இது உங்கள் படகா? இல்லையென்றால் எண்களை மாற்றுங்கள்.", begin_say: "இதை நிரப்புங்கள், அல்லது மேலே உள்ள பெட்டியில் கேளுங்கள்.", new_trip: "புதிய பயணம்", send: "கேள்", listen: "பேசுங்கள்", listening: "கேட்கிறேன்…", read_out: "வாசித்துக் காட்டு", stop: "நிறுத்து",
    find: "நல்ல நேரம் தேடு", undo: "முந்தைய நிலை", play: "பயணத்தைக் காட்டு", pause: "நிறுத்து", agents: "கரையிடம் கேளுங்கள்", chat: "உரையாடல்", report: "விரிவான ஆய்வு", close: "மூடு", share: "கரைக்கு இணைப்பு அனுப்பு", other: "English",
    loading: "வானிலையைப் படிக்கிறேன்…", days: ["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"], today: "இன்று", tomorrow: "நாளை",
    dirs: ["வடக்கு", "வடகிழக்கு", "கிழக்கு", "தென்கிழக்கு", "தெற்கு", "தென்மேற்கு", "மேற்கு", "வடமேற்கு"],
    official: "புறப்படும் முன் அதிகாரப்பூர்வ எச்சரிக்கையைப் பாருங்கள்", limits: "எப்படி முடிவு செய்கிறது",
    better: "நல்ல நேரங்கள்", none: "அடுத்த சில நாட்களில் எல்லா அளவுக்கும் பொருந்தும் நேரம் இல்லை.", heard_nothing: "நேரமோ இடமோ புரியவில்லை. இப்படிக் கேளுங்கள்: நாளை காலை 4 மணிக்குப் போய் 11 மணிக்குத் திரும்பலாமா?",
    no_mic: "இந்த உலாவியால் கேட்க முடியாது. கேள்வியைத் தட்டச்சு செய்யுங்கள்.", no_voice: "இந்தக் கருவியில் தமிழ்க் குரல் இல்லை.",
    past: "முராசு புயல், 2026 நவம்பர் 1 முதல் 4 வரை. இது அந்த நாட்களின் வானிலை. இன்றைய கடல் அல்ல.",
    scale: "ஒரே அளவில்: உங்கள் படகும் எதிர்பார்க்கும் மிக உயரமான அலையும்.", now: "இப்போது", today_sea: "இன்றைய கடலுக்குத் திரும்பு", storm_button: "உண்மையான புயலைப் பாருங்கள்",
    timeline: "அடுத்த நாட்களின் கடல், மணிக்கு மணி",
    shore_go: "வானிலை அளவுக்குள் உள்ளது", shore_care: "வானிலை எல்லைக்கு அருகில்", shore_stay: "வானிலை எல்லையைத் தாண்டுகிறது", shore_note: "இந்தப் படகுக்கு, இந்தப் பயண நேரத்தில்.",
    no_connection: "வானிலையைப் படிக்க முடியவில்லை. இணைய இணைப்பைப் பாருங்கள். பழைய வானிலையை நம்பிப் போக வேண்டாம்.", no_sea: "அந்த இடத்துக்குக் கடல் வானிலை இல்லை. அது நிலமாக இருக்கலாம்.", outside: "அவ்வளவு தூரத்துக்கு வானிலை தெரியாது. அடுத்த நான்கு நாட்களுக்குள் ஒரு பயணத்தைத் தேர்வு செய்யுங்கள்.",
    gap: "இந்தப் பயண நேரத்தில் வானிலைத் தகவலின் ஒரு பகுதி இல்லை. அதனால் பதில் இல்லை.", passed: "அந்தப் புறப்படும் நேரம் கடந்துவிட்டது. புதிய நேரத்தைத் தேர்வு செய்யுங்கள்.", order: "திரும்பும் நேரம் புறப்படும் நேரத்துக்குப் பிறகு இருக்க வேண்டும்.", too_long: "இரண்டு நாட்கள் வரையிலான பயணங்களை மட்டுமே பார்க்க முடியும்.",
    range: "{min} முதல் {max} வரை ஓர் எண்ணைத் தாருங்கள்.", too_wide: "நீளத்தை விட அகலம் அதிகமாகத் தெரிகிறது. இரண்டு எண்களையும் பாருங்கள்.", replay: "இது பழைய புயல். முதலில் இன்றைய கடலுக்குத் திரும்புங்கள்.", dark: "இருட்டு", moonlight: "நிலா வெளிச்சம்", day: "பகல் வெளிச்சம்",
  },
};

export class Words {
  constructor(language = "en", clock = new Clock()) { this.language = language; this.clock = clock; }
  get t() { return TEXT[this.language]; }

  direction(degrees) { return this.t.dirs[Math.round(degrees / 45) % 8]; }

  /** "4:00 am", or "காலை 4:00". */
  hour(seconds) {
    const { hour, minute } = this.clock.parts(seconds), h = ((hour + 11) % 12) + 1, m = String(minute).padStart(2, "0");
    if (this.language === "en") return `${h}:${m} ${hour < 12 ? "am" : "pm"}`;
    const part = hour < 4 ? "இரவு" : hour < 6 ? "அதிகாலை" : hour < 12 ? "காலை" : hour < 16 ? "மதியம்" : hour < 19 ? "மாலை" : "இரவு";
    return `${part} ${h}:${m}`;
  }

  day(seconds, now) {
    const days = Math.round((this.clock.midnight(seconds) - this.clock.midnight(now)) / 86400);
    return days === 0 ? this.t.today : days === 1 ? this.t.tomorrow : `${this.t.days[this.clock.parts(seconds).weekday]} ${this.clock.parts(seconds).date}`;
  }

  /** Wind and waves in one short sentence. */
  sea(wind, wave) { return this.language === "ta" ? `காற்று ${wind} கி.மீ/மணி வரை, அலை ${wave} மீ வரை.` : `Wind up to ${wind} km/h, waves up to ${wave} m.`; }

  /** Why something was refused, in the page's language. */
  refusal(answer) { return (this.t[answer?.code] || answer?.reason || "").replace("{min}", answer?.min).replace("{max}", answer?.max); }

  /** One reason, as a short title and a sentence. */
  check(c, trip) {
    const at = c.time ? this.hour(c.time) : "";
    if (this.language === "ta") {
      switch (c.id) {
        case "wind": return [`காற்று ${c.wind} கி.மீ/மணி வரை`, `${this.direction(c.from)} திசையிலிருந்து. ${at} மணியளவில் அதிகமாக இருக்கும். திடீர்க் காற்று ${c.gust} வரை. எல்லை: காற்று 35, திடீர்க் காற்று 50.`];
        case "waves": return [`அலை ${c.wave} மீ வரை`, `${at} மணிக்கு மிக உயரமான அலை சுமார் ${c.highest} மீ. உங்கள் படகின் அகலம் ${c.beam} மீ.${c.highest >= c.beam ? " அகலத்தை விட உயரமான அலை பக்கவாட்டில் உடைந்தால் படகு கவிழலாம்." : ""}`];
        case "thunder": return ["இடி மின்னல்", c.centres > 1 ? `${at} முதல் ${c.centres} வானிலை மையங்கள் இடியுடன் மழை என்கின்றன.` : `${at} மணிக்கு இடியுடன் மழை வரலாம். வானத்தைக் கவனியுங்கள்.`];
        case "visibility": return [`${c.km} கி.மீ வரைதான் தெரியும்`, `${at} மணிக்கு மழை அல்லது மூடுபனி. மற்ற படகுகள் உங்களைப் பார்க்க மாட்டார்கள்.`];
        case "against": return ["காற்றுக்கு எதிர் நீரோட்டம்", `${at} மணிக்கு நீரோட்டம் ${c.current} கி.மீ/மணி. அலைகள் செங்குத்தாகி உடையும்.`];
        case "rising": return ["காற்று வேகமாக அதிகரிக்கும்", `${at} மணிக்குள் காற்று ${c.by} கி.மீ/மணி அதிகரித்து ${c.wind} ஆகும்.`];
        case "shift": return ["காற்றின் திசை மாறும்", `${at} மணிக்குள் ${this.direction(c.from)} திசையிலிருந்து ${this.direction(c.to)} திசைக்கு மாறும். அலைகள் குழம்பும்.`];
        case "storm": return [`${c.name} புயல்`, `புயல் ${c.km} கி.மீ தொலைவில் உள்ளது.`];
        case "storms_unread": return ["புயல் பட்டியல் கிடைக்கவில்லை", "அருகில் புயல் உள்ளதா என்று பார்க்க முடியவில்லை. அதிகாரப்பூர்வ எச்சரிக்கையைப் பாருங்கள்."];
        default: return [c.id, ""];
      }
    }
    switch (c.id) {
      case "wind": return [`Wind up to ${c.wind} km/h`, `From the ${this.direction(c.from)}, strongest around ${at}. Gusts reach ${c.gust}. The limits are 35, and 50 for gusts.`];
      case "waves": return [`Waves up to ${c.wave} m`, c.highest >= c.beam
        ? `The highest at ${at} could be about ${c.highest} m. Your boat is ${c.beam} m wide, and a breaking wave taller than that can roll her over.`
        : `The highest at ${at} could be about ${c.highest} m. Your boat is ${c.beam} m wide.`];
      case "thunder": return ["Thunderstorms", c.centres > 1 ? `${c.centres} weather centres forecast thunder around ${at}.` : `Possible around ${at}. Watch the sky and keep a way home.`];
      case "visibility": return [`You can see only ${c.km} km`, `Rain or mist around ${at}. Other boats may not see you.`];
      case "against": return ["Wind against the current", `The current runs at ${c.current} km/h into the wind at ${at}. Waves get steep and break.`];
      case "rising": return ["The wind builds quickly", `It rises by ${c.by} km/h to reach ${c.wind} by ${at}.`];
      case "shift": return ["The wind turns", `From ${this.direction(c.from)} to ${this.direction(c.to)} by ${at}. Expect a confused sea.`];
      case "storms_unread": return ["Cyclone list not available", "Karai could not see whether a cyclone is near. Check the official warning."];
      case "storm": return [`Cyclone ${c.name}`, `It is ${c.km} km away.`];
      default: return [c.id, ""];
    }
  }

  notes(result, trip) {
    const list = [], ta = this.language === "ta", c = result.centres;
    if (result.turn) list.push(ta ? `கடல் ${this.hour(result.turn.bad)} மணிக்கு மிக மோசமாகும். ${this.hour(result.turn.start)} மணிக்குள் கரைக்குப் புறப்படுங்கள்.` : `The sea gets too rough at ${this.hour(result.turn.bad)}. Start for home by ${this.hour(result.turn.start)}.`);
    if (c && c.count > 1 && c.gap >= 10) list.push(ta ? `வானிலை மையங்கள் வேறுபடுகின்றன: ${this.hour(c.time)} மணிக்குக் காற்று ${c.low} முதல் ${c.high} கி.மீ/மணி வரை. மோசமான அளவையே எடுத்துக்கொண்டோம்.` : `The weather centres disagree: ${c.low} to ${c.high} km/h of wind at ${this.hour(c.time)}. Karai uses the worst one.`);
    if (result.dark_hours) list.push(ta ? `${result.dark_hours} மணி நேரம் இருட்டில் இருப்பீர்கள். விளக்கு எடுத்துச் செல்லுங்கள்.` : `${result.dark_hours} ${result.dark_hours === 1 ? "hour" : "hours"} of this trip ${result.dark_hours === 1 ? "is" : "are"} in the dark. Carry a light.`);
    const gone = { current: ["The forecast has no current here, so that was not checked.", "இங்கே நீரோட்டக் கணிப்பு இல்லை. அது சரிபார்க்கப்படவில்லை."], visibility: ["The forecast does not say how far you can see, so that was not checked.", "பார்வைத் தூரக் கணிப்பு இல்லை. அது சரிபார்க்கப்படவில்லை."] };
    for (const k of result.missing) list.push(gone[k][ta ? 1 : 0]);
    return list;
  }

  /** The answer in a few sentences, for reading aloud. */
  spoken(result, trip, now, place) {
    const t = this.t, name = this.language === "ta" ? place.tamil || place.name : place.name;
    if (!result.ok) return this.refusal(result);
    const head = `${name}. ${this.day(trip.leave, now)} ${this.hour(trip.leave)}. ${t[result.answer]}. ${t[`${result.answer}_line`]}`;
    const reasons = result.checks.filter((c) => c.level !== "go").slice(0, 2);
    return [head, ...(reasons.length ? reasons : result.checks.slice(0, 2)).map((c) => this.check(c, trip).join(". ")), ...this.notes(result, trip).slice(0, 1), `${t.official}.`].join(" ");
  }
}
