/**
 * The line between a boat and the family's phones. Both ends hold one secret, which travels only inside
 * the family link, after the #. The relay in between sees a random id and sealed boxes, nothing else.
 */
/** Where the relay runs, and its public push key. Empty means the alarm is not switched on yet. */
const SETTINGS = { relay: "https://karai-alarm.karai-ai.workers.dev", pushKey: "BBu_VCPKbmqsJKvQndlIEbPRbtCQVaBonSDV7TzuuNvMONmhkc-bcY-hCI6sXTxbvxhn-lxWLY6q_jT6nif51M0" };
const local = typeof location !== "undefined" && ["localhost", "127.0.0.1"].includes(location.hostname);
export function settings() {
  // Tests on this computer may name a local relay.
  try { return { ...SETTINGS, ...(local ? JSON.parse(localStorage.getItem("karai-relay") || "{}") : {}) }; } catch { return SETTINGS; }
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hash = (text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

export const newSecret = () => toText(crypto.getRandomValues(new Uint8Array(18)));
export const isSecret = (x) => /^[\w-]{24}$/.test(String(x || ""));

/** The relay's id and the sealing key both come from the secret, and neither gives it away. */
export async function keysFrom(secret) {
  return { id: hex(await hash(`karai-id ${secret}`)).slice(0, 32), key: await crypto.subtle.importKey("raw", await hash(`karai-key ${secret}`), "AES-GCM", false, ["encrypt", "decrypt"]) };
}
export async function seal(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), box = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
  return `${toText(iv)}.${toText(box)}`;
}
/** Null when it was not sealed by this family. */
export async function unseal(key, box) {
  try { const [iv, data] = box.split("."); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: toBytes(iv) }, key, toBytes(data)))); } catch { return null; }
}

/** One family's line. `heard` gets every message, already opened. It reconnects by itself. */
export class Line {
  constructor(secret, heard = () => {}, changed = () => {}) { this.secret = secret; this.heard = heard; this.changed = changed; this.last = 0; this.tries = 0; }

  async keys() { return (this.pair ||= await keysFrom(this.secret)); }
  async post(what, body) {
    const { id } = await this.keys(), answer = await fetch(`${settings().relay}/family/${id}/${what}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    if (!answer.ok) throw new Error(`The alarm relay answered ${answer.status}`);
    return answer.json();
  }
  /** `open` is what the relay may read: only the due time of a watch. */
  async send(kind, data = {}, open = {}) { return this.post("send", { ...open, kind, box: await seal((await this.keys()).key, { ...data, time: Date.now() }) }); }
  /** The same message, ready to be carried by something else. */
  async wrapped(kind, data = {}) { const { id, key } = await this.keys(); return { id, kind, box: await seal(key, { ...data, time: Date.now() }) }; }

  async open() {
    this.wanted = true;
    const { id, key } = await this.keys(), url = settings().relay.replace(/^http/, "ws");
    if (!this.wanted || this.socket) return;
    const socket = (this.socket = new WebSocket(`${url}/family/${id}/line`)); let queue = Promise.resolve();
    const take = async (m, old) => { if (m.n <= this.last) return; const data = await unseal(key, m.box); this.last = m.n; if (data) this.heard(m.kind, data, { old, n: m.n, time: m.time }); };
    socket.onopen = () => { this.tries = 0; this.on = true; this.changed(true); this.beat = setInterval(() => { if (this.quiet) { socket.close(); return; } this.quiet = true; socket.send("ping"); }, 20000); };
    socket.onmessage = (e) => {
      this.quiet = false;
      if (e.data === "pong") return;
      const got = JSON.parse(e.data);
      queue = queue.then(async () => { if (got.history) for (const m of got.history) await take(m, true); else await take(got, false); });
    };
    socket.onclose = () => { clearInterval(this.beat); this.quiet = false; this.on = false; this.socket = null; this.changed(false); if (this.wanted) this.again = setTimeout(() => this.open(), Math.min(1000 * 2 ** this.tries++, 15000)); };
  }
  close() { this.wanted = false; clearTimeout(this.again); this.socket?.close(); }
}

/**
 * Messages that wait for a signal. The phone sends them by itself when it is back in reach, on Android's
 * Chrome even after the page is closed. Elsewhere the open page sends them.
 */
export async function keepForSignal({ id, kind, box }) {
  try {
    const kept = await caches.open("outbox-karai"); await kept.put(`outbox/${kind}`, new Response(JSON.stringify({ url: `${settings().relay}/family/${id}/send`, body: { kind, box } })));
    await (await navigator.serviceWorker?.ready)?.sync?.register("karai-send"); return true;
  } catch { return false; }
}
export async function dropKept(kind) { try { await (await caches.open("outbox-karai")).delete(`outbox/${kind}`); } catch { /* Nothing was kept. */ } }

/**
 * The siren, as a sound file made here. It uses the whole range of the sound, in the pitch people hear
 * best. A page cannot turn a phone's volume up, so the phone's own volume still decides.
 */
export function siren() {
  const rate = 22050, seconds = 1.6, n = Math.round(rate * seconds), view = new DataView(new ArrayBuffer(44 + n * 2)), word = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); view.setUint32(4, 36 + n * 2, true); word(8, "WAVEfmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, "data"); view.setUint32(40, n * 2, true);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, beat = t % 0.2, pitch = t % 0.4 < 0.2 ? 3000 : 2400, on = t < 1.2 && beat < 0.16;
    phase += (2 * Math.PI * pitch) / rate;
    const edge = Math.min(beat / 0.004, (0.16 - beat) / 0.004, 1);
    view.setInt16(44 + i * 2, on ? Math.max(-1, Math.min(1, Math.sin(phase) * 1.8)) * Math.max(edge, 0) * 32767 : 0, true);
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** Hands the family link to the Android alarm app. Without the app, the phone gets it instead. */
export function appLink(page, { secret, from, to, language }) {
  const site = new URL("./", page.split("#")[0].split("?")[0]).href, q = new URLSearchParams({ k: secret, l: language, r: settings().relay, s: site }); if (from) q.set("n", from); if (to) q.set("w", to);
  return `intent://family?${q}#Intent;scheme=karai;package=in.karai.alarm;S.browser_fallback_url=${encodeURIComponent(`${site}app/karai-alarm.apk`)};end`;
}

/** A link for one person. Everything after the # stays in their browser. */
export function familyLink(page, { secret, from, to, language }) {
  const q = new URLSearchParams({ k: secret }); if (from) q.set("n", from); if (to) q.set("w", to); q.set("l", language);
  return `${new URL("family.html", page.split("#")[0].split("?")[0])}#${q}`;
}
