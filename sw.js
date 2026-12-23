// Keeps the page itself on the phone, so SOS opens with no internet. The newest version always wins
// when there is a connection. Forecasts are never kept: an old sea must not look like today's.
const KEEP = "karai-1";
const CORE = ["./", "styles.css", "site.js", "favicon.svg", "js/app.js", "js/ask.js", "js/checks.js", "js/clock.js", "js/forecast.js", "js/helper.js", "js/places.js", "js/reads.js", "js/sea-view.js", "js/sos.js", "js/timeline.js", "js/trip.js", "js/voice.js", "js/words.js", "fonts/anek-tamil-latin-wdth-normal.woff2", "fonts/anek-tamil-tamil-wdth-normal.woff2"];

self.addEventListener("install", (event) => { self.skipWaiting(); event.waitUntil(caches.open(KEEP).then((kept) => kept.addAll(CORE))); });
self.addEventListener("activate", (event) => event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("karai-") && n !== KEEP).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  // The page has two addresses, with and without index.html.
  const name = url.origin + url.pathname.replace(/\/index\.html$/, "/"), core = CORE.some((path) => new URL(path, self.registration.scope).href === name);
  if (!core) return;
  event.respondWith((async () => {
    const kept = await caches.open(KEEP), old = await kept.match(name);
    const fresh = fetch(request).then((answer) => { if (answer.ok) kept.put(name, answer.clone()); return answer; });
    if (!old) return fresh;
    // A weak signal at sea can hang for minutes. Wait four seconds, then use the kept page.
    return Promise.race([fresh, new Promise((resolve) => setTimeout(() => resolve(old), 4000))]).catch(() => old);
  })());
});
