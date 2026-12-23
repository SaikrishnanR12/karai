/** Where the sun and moon are. Plain numbers only, so the trip checks and the sky use the same times. */
const RAD = Math.PI / 180;

/** Direction and height of the sun and moon. Low-precision almanac formulas, good to about a degree. */
export function almanac(date, latitude, longitude) {
  const d = date.getTime() / 86400000 - 10957.5;
  const tilt = 23.439 * RAD;
  const place = (lon, lat) => {
    const ra = Math.atan2(Math.sin(lon) * Math.cos(tilt) - Math.tan(lat) * Math.sin(tilt), Math.cos(lon));
    const dec = Math.asin(Math.sin(lat) * Math.cos(tilt) + Math.cos(lat) * Math.sin(tilt) * Math.sin(lon));
    const hour = (18.697374558 + 24.06570982441908 * d) * 15 * RAD + longitude * RAD - ra;
    const y = Math.sin(latitude * RAD) * Math.sin(dec) + Math.cos(latitude * RAD) * Math.cos(dec) * Math.cos(hour);
    const east = -Math.cos(dec) * Math.sin(hour);
    const north = Math.sin(dec) * Math.cos(latitude * RAD) - Math.cos(dec) * Math.sin(latitude * RAD) * Math.cos(hour);
    return { x: east, y, z: -north }; // x is east, y is up, z is south
  };
  const g = (357.529 + 0.98560028 * d) * RAD;
  const sunLon = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const m = (134.963 + 13.064993 * d) * RAD;
  const moonLon = (218.316 + 13.176396 * d + 6.289 * Math.sin(m)) * RAD;
  const moonLat = 5.128 * RAD * Math.sin((93.272 + 13.22935 * d) * RAD);
  const lit = (1 - Math.cos(moonLon - sunLon) * Math.cos(moonLat)) / 2;
  return { sun: place(sunLon, 0), moon: place(moonLon, moonLat), moonLit: lit };
}
