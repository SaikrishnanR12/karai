// Keeps the page itself on the phone, so SOS opens with no internet. The newest version always wins
// when there is a connection. Forecasts are never kept: an old sea must not look like today's.
const KEEP = "karai-14";
const CORE = ["./", "styles.css", "site.js", "favicon.svg", "family.html", "carry.html", "js/alarm.js", "js/app.js", "js/ask.js", "js/bench.js", "js/border.js", "js/carry.js", "js/checks.js", "js/clock.js", "js/crew.js", "assets/sea.jpg", "js/duties.js", "js/drift.js", "js/drill.js", "js/extras.js", "js/family.js", "js/forecast.js", "js/heard.js", "js/helper.js", "js/places.js", "js/reads.js", "js/sea-view.js", "js/sos.js", "js/signal.js", "js/lib/qrcode.js", "js/timeline.js", "js/trip.js", "js/voice.js", "js/words.js", "fonts/anek-tamil-latin-wdth-normal.woff2", "fonts/anek-tamil-tamil-wdth-normal.woff2"];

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

// The family's alarm. The push itself is empty, so read which kind it was, and never stay silent if that fails.
self.addEventListener("push", (event) => event.waitUntil((async () => {
  const state = await (await (await caches.open("family-karai")).match("family-state"))?.json();
  if (!state) return self.registration.showNotification("Karai: SOS", { body: "1554", tag: "karai-alarm", requireInteraction: true });
  let kind = "alarm";
  try { kind = (await (await fetch(state.last, { signal: AbortSignal.timeout(6000) })).json()).last?.kind || "alarm"; } catch { /* Treat it as an alarm. */ }
  const ends = kind === "clear" || kind === "back", [title, body] = kind === "test" ? [state.test, state.fine] : kind === "clear" ? [state.clear, state.over] : kind === "back" ? [state.back, state.over] : kind === "overdue" ? [state.late, state.silent] : [state.sos, state.danger];
  // The same tag with renotify makes the phone sound again each time, without a pile of notifications.
  await self.registration.showNotification(title, { body, tag: "karai-alarm", renotify: true, requireInteraction: !ends && kind !== "test", silent: false, vibrate: ends ? [200] : [900, 200, 900, 200, 900, 200, 900], icon: "favicon.svg" });
})()));
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const page = (await (await (await caches.open("family-karai")).match("family-state"))?.json())?.page || new URL("family.html", self.registration.scope).href;
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => c.url.split("#")[0] === page.split("#")[0]);
    return open ? open.focus() : self.clients.openWindow(page);
  })());
});

// A message that waited for a signal. The phone wakes this when it is back in reach.
self.addEventListener("sync", (event) => { if (event.tag === "karai-send") event.waitUntil(sendKept()); });
async function sendKept() {
  const kept = await caches.open("outbox-karai");
  for (const request of await kept.keys()) {
    const { url, body } = await (await kept.match(request)).json(), answer = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    // Any refusal but "too many" is final. Throwing makes the phone try again later.
    if (answer.ok || (answer.status >= 400 && answer.status < 429)) await kept.delete(request); else throw new Error("Try again later");
  }
}
