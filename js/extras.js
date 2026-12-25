/**
 * Three things a weather page does not say: how wrong the forecast has been here lately, how hot the trip will feel,
 * and what the trip costs. Data: Open-Meteo (CC BY 4.0). Only a position and dates are sent.
 */
import { LIMITS } from "./checks.js";
import { Words } from "./words.js";

const DAY = 86400, date = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10), kept = new Map();
async function read(url) {
  const old = kept.get(url);
  if (old && Date.now() - old.at < 20 * 60000) return old.promise;
  const promise = fetch(url, { signal: AbortSignal.timeout(12000), credentials: "omit" }).then((r) => { if (!r.ok) throw new Error(`status ${r.status}`); return r.json(); });
  kept.set(url, { at: Date.now(), promise }); promise.catch(() => kept.delete(url));
  return promise;
}
const number = (x) => typeof x === "number" && Number.isFinite(x), whole = (x) => Math.round(x);

/** How far off the wind forecast was at this place in the last seven days, when made as early as the one for this trip. */
export async function record({ point, plan, result, clock, now }) {
  const until = Math.min(now, plan.leave), ahead = Math.max(1, Math.min(4, Math.ceil((plan.leave - now) / DAY))), early = `wind_speed_10m_previous_day${ahead}`;
  let data;
  try { data = await read(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${point.latitude}&longitude=${point.longitude}&hourly=wind_speed_10m,${early}&start_date=${date(until - 7 * DAY)}&end_date=${date(until)}&timeformat=unixtime`); } catch (error) { return { ok: false, reason: `The old forecasts could not be read (${error.message}).` }; }
  const h = data.hourly || {}, misses = [];
  (h.time || []).forEach((time, i) => { const came = h.wind_speed_10m?.[i], said = h[early]?.[i]; if (time <= until && time > until - 7 * DAY && number(came) && number(said)) misses.push({ time, by: came - said }); });
  if (misses.length < 48) return { ok: false, reason: "There are too few old forecasts for this place to compare." };
  const usual = misses.reduce((s, m) => s + Math.abs(m.by), 0) / misses.length, worst = misses.reduce((a, b) => (b.by > a.by ? b : a)), extra = Math.max(0, whole(worst.by)), wind = result.worst.wind + extra, already = result.worst.wind >= LIMITS.wind.stay, over = wind >= LIMITS.wind.stay && !already;
  const words = (ta) => {
    const when = ahead === 1 ? (ta ? "முந்தைய நாள்" : "the day before") : ta ? `${ahead} நாட்களுக்கு முன்` : `${ahead} days before`;
    return (ta
      ? [`கடந்த 7 நாட்களில், ${when} சொன்ன காற்றுக் கணிப்பு சராசரியாக ${whole(usual)} கி.மீ/மணி தவறியது.`, extra ? `ஒரு முறை காற்று சொன்னதை விட ${extra} கி.மீ/மணி அதிகமாக வந்தது. மீண்டும் அப்படி நடந்தால் இந்தப் பயணத்தில் காற்று ${wind} கி.மீ/மணி ஆகலாம். ${over ? `அது ${LIMITS.wind.stay} என்ற அளவைத் தாண்டும்` : already ? "கணிப்பே ஏற்கனவே அளவைத் தாண்டிவிட்டது" : `அதுவும் ${LIMITS.wind.stay} என்ற அளவுக்குள்தான்`}.` : "சொன்னதை விடக் காற்று அதிகமாக வரவில்லை.", "இது பிந்தைய கணிப்புகளுடன் ஒப்பிட்டது. அளவிட்ட காற்றுடன் அல்ல."]
      : [`In the last 7 days here, the wind forecast made ${when} was off by ${whole(usual)} km/h on average.`, extra ? `Once, the wind came ${extra} km/h stronger than it said. If that happens again, this trip could get ${wind} km/h${over ? `, over the limit of ${LIMITS.wind.stay}` : already ? ". The forecast is already over the limit" : `. That is still under the limit of ${LIMITS.wind.stay}`}.` : "The wind never came stronger than it said.", "Compared with later forecasts, not with measured wind."]).join(" ");
  };
  return { ok: true, duty: "record", level: over ? "care" : "go", days_compared: 7, forecast_made_days_before: ahead, usual_miss_kmh: whole(usual), worst_miss_kmh: extra, worst_miss_at: clock.local(worst.time), wind_if_it_misses_like_that_kmh: wind, ready_text: { english: words(false), tamil: words(true) } };
}

/** Heat as it feels, and drinking water. Bands and cups are from the US worker heat guidance (OSHA): 91, 103 and 115 °F; a cup every 20 minutes. */
const HOT = 33, VERY = 39, CUP = 0.24;
export async function heat({ point, plan, clock, past }) {
  let data;
  try { data = await read(`https://${past ? "historical-forecast-api" : "api"}.open-meteo.com/v1/forecast?latitude=${point.latitude}&longitude=${point.longitude}&hourly=apparent_temperature&start_date=${date(plan.leave)}&end_date=${date(plan.back)}&timeformat=unixtime`); } catch (error) { return { ok: false, reason: `The heat forecast could not be read (${error.message}).` }; }
  const h = data.hourly || {}, used = (h.time || []).map((time, i) => ({ time, feels: h.apparent_temperature?.[i] })).filter((x) => number(x.feels) && x.time > plan.leave - 3600 && x.time < plan.back + 3600);
  if (!used.length) return { ok: false, reason: "There is no heat forecast for these hours." };
  const top = used.reduce((a, b) => (b.feels > a.feels ? b : a)), feels = whole(top.feels), hours = (plan.back - plan.leave) / 3600, litres = Math.max(1, Math.ceil(hours * (feels >= VERY ? 4 : 3) * CUP * 2) / 2), level = feels >= VERY ? "care" : "go";
  const words = (ta) => {
    const at = new Words(ta ? "ta" : "en", clock).hour(top.time);
    return ta
      ? `${at} மணிக்கு அதிகபட்சமாக ${feels}°C போல உணர்வீர்கள். ஒருவருக்குக் குறைந்தது ${litres} லிட்டர் குடிநீர் எடுத்துச் செல்லுங்கள்: 20 நிமிடத்துக்கு ஒரு கோப்பை.${feels >= HOT ? " நிழல் வேண்டும். தலைசுற்றல் அல்லது குழப்பம் இருந்தால் வெப்பத் தாக்கம்." : ""}`
      : `It will feel like ${feels}°C at its hottest, around ${at}. Carry at least ${litres} litres of drinking water for each person: a cup every 20 minutes.${feels >= HOT ? " Rig some shade. Feeling dizzy or confused is a sign of heat illness." : ""}`;
  };
  return { ok: true, duty: "heat", level, feels_like_c: feels, at: clock.local(top.time), litres_per_person: litres, ready_text: { english: words(false), tamil: words(true) } };
}

export const MONEY = Object.freeze({
  litres_per_hour: { min: 0.5, max: 80, text: "Fuel the engine burns in one hour, in litres." },
  price_per_litre: { min: 1, max: 500, text: "Price of one litre of fuel, in rupees." },
  usual_income: { min: 0, max: 500000, text: "What a usual trip brings in, in rupees, before fuel." },
});
const rupees = (x) => `₹${Math.round(x).toLocaleString("en-IN")}`;
/** What this trip costs in fuel, and what waiting for the next good time costs. Uses only the person's own numbers. `next` is that time, if there is one. */
export function cost(given, { trip, plan, answer, next, clock, now }) {
  for (const [name, r] of Object.entries(MONEY)) {
    if (given[name] === undefined || given[name] === null || given[name] === "") { if (name === "usual_income") continue; return { ok: false, field: name, reason: `Missing: ${r.text} Ask the person. Do not guess it.` }; }
    if (!(Number(given[name]) >= r.min && Number(given[name]) <= r.max)) return { ok: false, field: name, reason: `${r.text} It must be from ${r.min} to ${r.max}.` };
  }
  const hours = Math.min((2 * trip.distance) / trip.speed, (plan.back - plan.leave) / 3600), burn = hours * given.litres_per_hour, carry = Math.ceil(burn * 1.5), fuel = burn * given.price_per_litre, income = given.usual_income === undefined || given.usual_income === "" ? null : Number(given.usual_income), left = income === null ? null : income - fuel;
  const waits = next && next.leave > plan.leave ? Math.round((next.leave - plan.leave) / 3600) : null, sooner = next && next.leave < plan.leave;
  const words = (ta) => {
    const w = new Words(ta ? "ta" : "en", clock), out = [], litres = burn < 10 ? Math.max(0.1, Math.round(burn * 10) / 10) : Math.round(burn), short = left !== null && left < 0;
    out.push(ta ? `போய்வர சுமார் ${litres} லிட்டர் எரிபொருள்: ${rupees(fuel)}. ${carry} லிட்டர் எடுத்துச் செல்லுங்கள், மூன்றில் ஒரு பங்கு மிச்சமாக இருக்கும்.` : `Running out and back burns about ${litres} litres: ${rupees(fuel)}. Carry ${carry} litres, so one third is spare.`);
    if (short) out.push(ta ? `வழக்கமான வருமானத்தை விட எரிபொருள் செலவு ${rupees(-left)} அதிகம்.` : `The fuel costs ${rupees(-left)} more than a usual catch brings in.`);
    else if (left !== null) out.push(ta ? `வழக்கமான வருமானத்தில் எரிபொருள் போக ${rupees(left)} மிஞ்சும்.` : `A usual catch leaves ${rupees(left)} after fuel.`);
    if (answer === "stay") out.push(ta ? "இந்தப் பயணத்துக்குப் பதில் “போக வேண்டாம்”. பணம் அதை மாற்றாது." : "The answer for this trip is “Don't go”. Money does not change it.");
    if (answer !== "go" && sooner) out.push(ta ? `${w.day(next.leave, now)} ${w.hour(next.leave)} மணிக்கு முன்னதாகவே புறப்பட்டால் பதில் இதைவிட நல்லது. காத்திருக்கத் தேவையில்லை.` : `Leaving earlier, ${w.day(next.leave, now)} at ${w.hour(next.leave)}, has a better answer. You need not wait.`);
    else if (answer !== "go" && waits) out.push(ta ? `அடுத்த நல்ல நேரம்: ${w.day(next.leave, now)} ${w.hour(next.leave)}, ${waits} மணி நேரம் கழித்து.${left > 0 ? ` காத்திருந்தால் அதிகபட்சமாக இந்த ஒரு பயணத்தின் ${rupees(left)} போகும். படகு போகாது.` : ""}` : `The next better time is ${w.day(next.leave, now)} at ${w.hour(next.leave)}, ${waits} hours later.${left > 0 ? ` Waiting costs you at most this one trip: ${rupees(left)}. It does not cost you the boat.` : ""}`);
    else if (answer !== "go") out.push(ta ? "அடுத்த நாட்களில் இதைவிட நல்ல நேரம் இல்லை." : "No better time was found in the next days.");
    return out.join(" ");
  };
  return { ok: true, fuel_litres_burned: Math.round(burn * 10) / 10, fuel_litres_to_carry: carry, fuel_cost_rupees: Math.round(fuel), left_after_fuel_rupees: left === null ? null : Math.round(left), hours_to_wait: answer === "go" || sooner ? 0 : waits, not_counted: "Fuel burned over the nets, ice, food, wages and repairs.", ready_text: { english: words(false), tamil: words(true) } };
}
