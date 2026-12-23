import assert from "node:assert/strict";
import test from "node:test";
import { searchAreas, wayTo } from "../js/drift.js";
import { PLACES } from "../js/places.js";

const T = 1.8e9, sea = (wind, windFrom, current, currentTo) => Array.from({ length: 60 }, (_, i) => ({ time: T + i * 3600, wind, windFrom, winds: [{ speed: wind }], current, currentTo }));
const trip = { place: PLACES.chennai, leave: T, back: T + 7 * 3600, distance: 15, speed: 11 };
const known = { latitude: 13.1, longitude: 80.6, metres: 20, time: T };

test("still air and water leave a boat where it stopped", () => {
  const [a] = searchAreas({ hours: sea(0, 0, 0, 0), trip, known, times: [T + 10 * 3600] });
  assert.ok(wayTo(known, a.centre).km < 0.05); assert.ok(a.within <= 1);
});
test("the wind carries it downwind at the measured rate", () => {
  // From the west at 20 km/h for ten hours, thirteen on board: about 4.4% of 200 km.
  const [a] = searchAreas({ hours: sea(20, 270, 0, 0), trip, known, people: 13, times: [T + 10 * 3600] }), way = wayTo(known, a.centre);
  assert.ok(way.km > 8 && way.km < 9.4, String(way.km)); assert.ok(Math.abs(way.bearing - 90) < 4, String(way.bearing));
});
test("the current carries it too", () => {
  const [a] = searchAreas({ hours: sea(0, 0, 0.5, 0), trip, known, times: [T + 10 * 3600] }), way = wayTo(known, a.centre);
  assert.ok(Math.abs(way.km - 18) < 1, String(way.km)); assert.ok(way.bearing < 3 || way.bearing > 357);
});
test("the area grows with time and always holds its middle", () => {
  const areas = searchAreas({ hours: sea(25, 270, 0.3, 20), trip, times: [T + 8 * 3600, T + 14 * 3600, T + 26 * 3600] });
  assert.equal(areas.length, 3); assert.ok(areas[0].within < areas[1].within && areas[1].within < areas[2].within);
  for (const a of areas) assert.ok(a.edge.length >= 3 && a.edge.length < 60);
});
test("wind towards the shore puts boats ashore, and they stop there", () => {
  const [a] = searchAreas({ hours: sea(30, 95, 0, 0), trip, times: [T + 40 * 3600] });
  assert.ok(a.ashore > 0.9, String(a.ashore)); assert.ok(a.km < 25, String(a.km));
});
test("the same trip gives the same area", () => {
  const once = () => JSON.stringify(searchAreas({ hours: sea(25, 40, 0.3, 200), trip, times: [T + 9 * 3600] })); assert.equal(once(), once());
});
