/**
 * Reads the forecast from several weather centres and keeps the worst of them for each hour.
 * Data: Open-Meteo (https://open-meteo.com, CC BY 4.0). Storms: GDACS (https://www.gdacs.org).
 * Only a position and dates are sent. Nothing about the person or the boat is.
 */
import { distanceKm } from "./places.js";

export const AIR = Object.freeze({ best_match: "Open-Meteo best match", ecmwf_ifs025: "ECMWF, Europe", gfs_seamless: "GFS, USA", icon_seamless: "ICON, Germany" });
export const SEA = Object.freeze({ meteofrance_wave: "Météo-France", ecmwf_wam025: "ECMWF, Europe", ncep_gfswave025: "GFS Wave, USA" });
/** The only one of these models that forecasts the current. */
const CURRENT = "meteofrance_currents";
const AIR_VALUES = "wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,precipitation,visibility,cape,cloud_cover";
const SEA_VALUES = "wave_height,wave_period,wave_direction,wind_wave_height,wind_wave_period,wind_wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,ocean_current_velocity,ocean_current_direction";
const number = (x) => typeof x === "number" && Number.isFinite(x);

async function getJson(url, again = true) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), credentials: "omit" });
  // The service is busy for a moment now and then. Ask once more.
  if (again && (response.status === 429 || response.status >= 500)) { await new Promise((done) => setTimeout(done, 1500)); return getJson(url, false); }
  if (!response.ok) throw new Error(`status ${response.status}`);
  return response.json();
}

/**
 * The clock people there use. Past about 22 km from land the service gives the open ocean's own time zone, which was
 * half an hour off for a trip from Chennai. Boats keep the time of the shore they left.
 */
export function offsetAt({ latitude, longitude }, air) {
  const seas = latitude > 4 && latitude < 24.5 && longitude > 66 && longitude < 94.5;
  return seas && /^(Etc\/)?GMT/.test(air.timezone || "") ? 19800 : air.utc_offset_seconds ?? 0;
}

/** The two web addresses for a position. `past` is {start, end} as dates, for a storm that is over. */
export function addresses({ latitude, longitude }, past) {
  const at = `latitude=${latitude}&longitude=${longitude}&timezone=auto&timeformat=unixtime`;
  const when = past ? `start_date=${past.start}&end_date=${past.end}` : "past_days=1&forecast_days=5";
  return {
    air: `https://${past ? "historical-forecast-api" : "api"}.open-meteo.com/v1/forecast?${at}&${when}&hourly=${AIR_VALUES}&models=${Object.keys(AIR).join(",")}`,
    sea: `https://marine-api.open-meteo.com/v1/marine?${at}&${when}&hourly=${SEA_VALUES}&models=${[...Object.keys(SEA), CURRENT].join(",")}&cell_selection=sea`,
  };
}

/** Put both answers together, one entry an hour. */
export function combine(air, sea) {
  const seaIndex = new Map((sea.hourly?.time || []).map((t, i) => [t, i])), hours = [];
  (air.hourly?.time || []).forEach((time, i) => {
    const j = seaIndex.get(time);
    if (j === undefined) return;
    const a = (name, model) => { const v = air.hourly[`${name}_${model}`]?.[i]; return number(v) ? v : null; };
    const s = (name, model) => { const v = sea.hourly[`${name}_${model}`]?.[j]; return number(v) ? v : null; };
    const winds = Object.keys(AIR).filter((m) => a("wind_speed_10m", m) !== null).map((m) => {
      const speed = a("wind_speed_10m", m);
      return { centre: AIR[m], speed, gust: Math.max(a("wind_gusts_10m", m) ?? speed, speed), from: a("wind_direction_10m", m) ?? 0, code: a("weather_code", m) ?? 0 };
    });
    const waves = Object.keys(SEA).filter((m) => s("wave_height", m) !== null).map((m) => ({ centre: SEA[m], model: m, height: s("wave_height", m), period: s("wave_period", m) || 5, from: s("wave_direction", m) ?? 90 }));
    if (!winds.length || !waves.length) return;
    const wind = winds.reduce((x, y) => (y.speed > x.speed ? y : x)), wave = waves.reduce((x, y) => (y.height > x.height ? y : x));
    // The parts of the sea come from one centre, made taller to match the worst one.
    const main = waves.find((w) => s("wind_wave_height", w.model) !== null) || wave;
    const part = (kind) => ({ height: s(`${kind}_height`, main.model) ?? 0, period: s(`${kind}_period`, main.model) || 3, from: s(`${kind}_direction`, main.model) ?? wave.from });
    const windWave = part("wind_wave"), swell = part("swell_wave"), total = Math.hypot(windWave.height, swell.height), grow = total > 0.02 ? wave.height / total : 0;
    if (grow) { windWave.height *= grow; swell.height *= grow; } else { swell.height = wave.height; swell.period = wave.period; }
    const pick = (name) => a(name, "best_match") ?? Object.keys(AIR).map((m) => a(name, m)).find((v) => v !== null) ?? null;
    hours.push({
      time, wind: wind.speed, gust: Math.max(...winds.map((w) => w.gust)), windFrom: wind.from, windCentre: wind.centre, winds: winds.map(({ centre, speed }) => ({ centre, speed })),
      wave: wave.height, period: wave.period, waveFrom: wave.from, waveCentre: wave.centre, waves: waves.map(({ centre, height, period }) => ({ centre, height, period })), windWave, swell,
      thunder: winds.filter((w) => w.code >= 95).length, code: pick("weather_code") ?? 0, rain: Math.max(...Object.keys(AIR).map((m) => a("precipitation", m) ?? 0)),
      visibility: pick("visibility"), cape: pick("cape"), cloud: (pick("cloud_cover") ?? 30) / 100,
      current: s("ocean_current_velocity", CURRENT) === null ? null : s("ocean_current_velocity", CURRENT) / 3.6, currentTo: s("ocean_current_direction", CURRENT) ?? 0,
    });
  });
  return hours;
}

/** Storms with names that are active now, nearest first. */
export async function readStorms(point) {
  const list = await getJson("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC");
  return (list.features || []).filter((f) => String(f.properties?.iscurrent) === "true" && f.geometry?.type === "Point")
    .map((f) => ({ name: String(f.properties.eventname || f.properties.name || "").slice(0, 40), latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0] }))
    .map((storm) => ({ ...storm, km: Math.round(distanceKm(point, storm)) })).sort((x, y) => x.km - y.km);
}

/** Everything the checks need for one position, or {ok: false, reason}. */
export async function loadForecast(point, { past = null, storms = null } = {}) {
  const url = addresses(point, past);
  let air, sea, near = storms;
  try {
    [air, sea] = await Promise.all([getJson(url.air), getJson(url.sea)]);
  } catch (error) {
    return { ok: false, code: "no_connection", reason: `The forecast could not be read (${error.message}). Do not guess the sea from an old forecast.` };
  }
  if (!near) near = await readStorms(point).catch(() => null);
  const found = { latitude: sea.latitude, longitude: sea.longitude };
  const hours = combine(air, sea);
  if (hours.length < 12 || distanceKm(point, found) > 40) return { ok: false, code: "no_sea", reason: "There is no sea forecast at that position. It may be on land." };
  return { ok: true, point, offset: offsetAt(point, air), hours, storms: near, past, read: Date.now() / 1000 };
}

/** The nearest hour, blended with the next one, for a moment between them. */
export function hourAt(hours, time) {
  if (!hours.length) return null;
  const i = Math.max(0, Math.min(hours.length - 2, hours.findIndex((h) => h.time > time) - 1 + (time >= hours.at(-1).time ? hours.length : 0)));
  const a = hours[i], b = hours[i + 1] || a, f = Math.max(0, Math.min(1, (time - a.time) / Math.max(b.time - a.time, 1)));
  const mix = (x, y) => (number(x) && number(y) ? x + (y - x) * f : x), turn = (x, y) => (x + ((((y - x) % 360) + 540) % 360 - 180) * f + 360) % 360;
  const part = (x, y) => ({ height: mix(x.height, y.height), period: mix(x.period, y.period), from: turn(x.from, y.from) });
  const near = f < 0.5 ? a : b;
  return { ...near, time, wind: mix(a.wind, b.wind), gust: mix(a.gust, b.gust), windFrom: turn(a.windFrom, b.windFrom), wave: mix(a.wave, b.wave), rain: mix(a.rain, b.rain), cloud: mix(a.cloud, b.cloud), visibility: mix(a.visibility, b.visibility), windWave: part(a.windWave, b.windWave), swell: part(a.swell, b.swell) };
}
