/**
 * Karai's alarm relay, a small Cloudflare Worker. It passes an alarm from a boat to the family's
 * phones, and wakes phones whose page is closed. It cannot read an alarm: names and positions arrive
 * sealed with a key that only the family link holds. A "family" is a random id nobody can guess.
 *
 * It also keeps the shore watch. The boat leaves a sealed plan and one open number: the latest moment it
 * should be back. If no "back" arrives by then, the relay sounds the alarm itself. The boat needs no signal.
 */
const KINDS = ["alarm", "where", "clear", "test", "ready", "seen", "watch", "back"], RINGS = ["alarm", "overdue"];
const DAY = 86400000, MOST_PHONES = 8, KEEP = 60;
/** Only real browser push services, so nobody can make the relay call other addresses. */
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "", known = env.ORIGINS.split(",").map((x) => x.trim()).includes(origin);
    const headers = { "Access-Control-Allow-Origin": known ? origin : "null", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin", "Cache-Control": "no-store" };
    const say = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const path = /^\/family\/([0-9a-f]{32})\/(line|last|send|join|leave)$/.exec(new URL(request.url).pathname);
    if (!path) return say(404, { ok: false });
    if (!known) return say(403, { ok: false });
    if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "local" })).success) return say(429, { ok: false });
    const line = env.LINES.get(env.LINES.idFromName(path[1]));
    if (path[2] === "line") return request.headers.get("Upgrade") === "websocket" ? line.fetch(request) : say(426, { ok: false });
    if ((path[2] === "last") !== (request.method === "GET")) return say(405, { ok: false });
    let body = {};
    if (request.method === "POST") {
      const text = await request.text();
      if (text.length > 6000) return say(413, { ok: false });
      try { body = JSON.parse(text); } catch { return say(400, { ok: false }); }
    }
    const answer = await line.fetch("https://line/" + path[2], { method: "POST", body: JSON.stringify(body) });
    return say(answer.status, await answer.json());
  },
};

export class FamilyLine {
  constructor(state, env) {
    this.state = state; this.store = state.storage; this.env = env;
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") === "websocket") {
      const [theirs, ours] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(ours);
      ours.send(JSON.stringify({ history: await this.recent() }));
      return new Response(null, { status: 101, webSocket: theirs });
    }
    const what = new URL(request.url).pathname.slice(1), body = await request.json(), say = (status, x) => new Response(JSON.stringify(x), { status });
    if (what === "last") return say(200, { ok: true, last: (await this.recent()).filter((m) => ["alarm", "overdue", "clear", "back", "test"].includes(m.kind)).at(-1) || null });
    if (what === "join") return this.join(body, say);
    if (what === "leave") { await this.store.delete(`phone:${String(body.phone).slice(0, 40)}`); return say(200, { ok: true }); }
    if (!KINDS.includes(body.kind) || typeof body.box !== "string" || body.box.length > 3000) return say(400, { ok: false });
    const due = Number(body.due);
    if (body.kind === "watch" && !(due > Date.now() + 30000 && due < Date.now() + 5 * DAY)) return say(400, { ok: false });
    const result = await this.pass(body.kind, body.box, body.kind === "watch" ? { due } : {});
    return say(200, { ok: true, open: this.state.getWebSockets().length, ...result });
  }

  /** Keep a message, hand it to every open page, and ring the closed phones when it matters. */
  async pass(kind, box, more = {}) {
    const message = { n: ((await this.store.get("n")) || 0) + 1, kind, box, time: Date.now(), ...more };
    const messages = [...(await this.recent()), message];
    // Positions and watches repeat, so only the newest is kept.
    const kept = messages.filter((m) => !["where", "watch"].includes(m.kind) || m === message || m.kind !== kind).slice(-KEEP);
    await this.store.put({ n: message.n, messages: kept });
    for (const ws of this.state.getWebSockets()) { try { ws.send(JSON.stringify(message)); } catch { /* It has just closed. */ } }
    let phones = 0;
    if (RINGS.includes(kind) || kind === "test") phones = await this.ring();
    // Ring closed phones again every 30 seconds for ten minutes, until someone has seen it.
    if (RINGS.includes(kind)) await this.store.put({ until: Date.now() + 600000, rang: true });
    if (kind === "watch") await this.store.put("watch", { due: more.due, box });
    if (kind === "back" || kind === "clear") await this.store.delete("watch");
    if (kind === "seen") await this.store.delete("until");
    // Everyone who heard the alarm must also hear that it is over.
    if (kind === "back" || kind === "clear") { const rang = await this.store.get("rang"); await this.store.delete(["until", "rang"]); if (rang) await this.ring(); }
    await this.next();
    return { phones };
  }

  /** One clock serves both jobs: ringing again, and the moment a boat is overdue. */
  async next() {
    const until = await this.store.get("until"), watch = await this.store.get("watch"), times = [until > Date.now() ? Date.now() + 30000 : null, watch ? watch.due : null].filter(Boolean);
    if (times.length) await this.store.setAlarm(Math.min(...times)); else await this.store.deleteAlarm();
  }

  async recent() { return ((await this.store.get("messages")) || []).filter((m) => m.time > Date.now() - DAY || m.kind === "ready" || m.due > Date.now() - DAY); }

  async join({ phone, push }, say) {
    let host = "";
    try { const url = new URL(push); host = url.protocol === "https:" ? url.hostname : ""; } catch { /* Not an address. */ }
    if (!/^[0-9a-f]{16}$/.test(phone) || !PUSH_HOST.test(host) || push.length > 1200) return say(400, { ok: false });
    const phones = await this.store.list({ prefix: "phone:" });
    if (phones.size >= MOST_PHONES && !phones.has(`phone:${phone}`)) return say(409, { ok: false, full: true });
    await this.store.put(`phone:${phone}`, push);
    return say(200, { ok: true });
  }

  async alarm() {
    const watch = await this.store.get("watch"), until = await this.store.get("until");
    // Silence. The boat has not said it is back, so its sealed plan becomes the alarm.
    if (watch && watch.due <= Date.now() + 500) { await this.store.delete("watch"); await this.pass("overdue", watch.box); return; }
    if (until > Date.now()) await this.ring(); else await this.store.delete("until");
    await this.next();
  }

  /** Wake every phone. The push carries nothing: the phone then reads the sealed alarm itself. */
  async ring() {
    const phones = [...(await this.store.list({ prefix: "phone:" }))];
    const rang = await Promise.all(phones.map(async ([key, push]) => {
      try {
        const answer = await fetch(push, { method: "POST", headers: { TTL: "3600", Urgency: "high", "Content-Length": "0", Authorization: await vapid(new URL(push).origin, this.env) } });
        if (answer.status === 404 || answer.status === 410) await this.store.delete(key);
        return answer.ok;
      } catch { return false; }
    }));
    return rang.filter(Boolean).length;
  }

  webSocketMessage() { /* Phones only listen here. They send through /send. */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* Already closed. */ } }
}

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The signature that push services ask for (RFC 8292). */
async function vapid(audience, env) {
  const jwk = JSON.parse(env.PUSH_PRIVATE_KEY), key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (x) => b64(new TextEncoder().encode(JSON.stringify(x)));
  const text = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: audience, exp: Math.floor(Date.now() / 1000) + 43200, sub: env.CONTACT })}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(text));
  const raw = await crypto.subtle.exportKey("raw", await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]));
  return `vapid t=${text}.${b64(signature)}, k=${b64(raw)}`;
}
