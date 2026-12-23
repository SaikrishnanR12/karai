/**
 * Fishing harbours. `out` is the compass direction straight out to sea.
 * Positions are close to the harbour mouth and good enough for a forecast, not for navigation.
 */
const list = [
  ["pulicat", 13.42, 80.33, 90, "Pulicat", "பழவேற்காடு", ["pazhaverkadu", "palaverkadu"]],
  ["chennai", 13.125, 80.298, 95, "Chennai, Kasimedu", "சென்னை, காசிமேடு", ["madras", "kasimedu", "royapuram", "சென்னை", "காசிமேடு", "ராயபுரம்"]],
  ["mahabalipuram", 12.62, 80.2, 100, "Mahabalipuram", "மாமல்லபுரம்", ["mamallapuram", "kovalam", "மகாபலிபுரம்"]],
  ["puducherry", 11.91, 79.835, 95, "Puducherry", "புதுச்சேரி", ["pondicherry", "pondy", "பாண்டிச்சேரி", "பாண்டி"]],
  ["cuddalore", 11.71, 79.785, 95, "Cuddalore", "கடலூர்", ["kadalur"]],
  ["nagapattinam", 10.765, 79.855, 90, "Nagapattinam", "நாகப்பட்டினம்", ["nagai", "velankanni", "நாகை", "வேளாங்கண்ணி"]],
  ["rameswaram", 9.285, 79.32, 60, "Rameswaram", "ராமேஸ்வரம்", ["rameshwaram", "pamban", "பாம்பன்", "ராமேசுவரம்"]],
  ["thoothukudi", 8.795, 78.165, 95, "Thoothukudi", "தூத்துக்குடி", ["tuticorin"]],
  ["kanyakumari", 8.095, 77.565, 120, "Kanyakumari, Chinnamuttom", "கன்னியாகுமரி, சின்னமுட்டம்", ["cape comorin", "chinnamuttom", "kanniyakumari", "கன்னியாகுமரி", "குமரி"]],
  ["colachel", 8.17, 77.255, 215, "Colachel", "குளச்சல்", ["kulachal"]],
  ["vizhinjam", 8.375, 76.99, 225, "Vizhinjam", "விழிஞ்ஞம்", ["trivandrum", "thiruvananthapuram"]],
  ["kochi", 9.97, 76.24, 265, "Kochi", "கொச்சி", ["cochin", "munambam"]],
  ["mangaluru", 12.85, 74.83, 265, "Mangaluru", "மங்களூர்", ["mangalore"]],
  ["kakinada", 16.95, 82.26, 95, "Kakinada", "காக்கிநாடா", []],
  ["visakhapatnam", 17.695, 83.3, 120, "Visakhapatnam", "விசாகப்பட்டினம்", ["vizag"]],
  ["puri", 19.795, 85.83, 160, "Puri", "பூரி", []],
];

export const PLACES = Object.freeze(Object.fromEntries(list.map(([id, latitude, longitude, out, name, tamil, other]) =>
  [id, Object.freeze({ id, latitude, longitude, out, name, tamil, words: Object.freeze([id, tamil.split(",")[0], ...other]), country: "IN" })])));

/** The point a number of kilometres out from a place. A place with no direction is used as it is. */
export function outAt(place, km) {
  if (typeof place.out !== "number") return { latitude: place.latitude, longitude: place.longitude };
  const a = (place.out * Math.PI) / 180, north = (km / 111.2) * Math.cos(a), east = (km / 111.2) * Math.sin(a) / Math.cos((place.latitude * Math.PI) / 180);
  return { latitude: round(place.latitude + north), longitude: round(place.longitude + east) };
}

const round = (x) => Math.round(x * 1000) / 1000;

export function distanceKm(a, b) {
  const r = Math.PI / 180, s = Math.sin(((b.latitude - a.latitude) * r) / 2) ** 2
    + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(((b.longitude - a.longitude) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(s, 1)));
}
