/** Times are kept in seconds since 1970 and shown in the harbour's own time, whatever the device says. */
export class Clock {
  constructor(offset = 19800) { this.offset = offset; }

  parts(seconds) {
    const d = new Date((seconds + this.offset) * 1000);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
  }

  /** "2026-12-24T04:00" at the harbour. */
  local(seconds) { return new Date((seconds + this.offset) * 1000).toISOString().slice(0, 16); }

  /** Seconds for a harbour time such as "2026-12-24T04:00", "today 16:00" or "tomorrow 04:00", or null. The site works out the date, so an agent need not. */
  read(text, now = Date.now() / 1000) {
    const near = /^(today|tomorrow)[T ](\d\d):(\d\d)$/i.exec(String(text || ""));
    if (near) return +near[2] > 23 || +near[3] > 59 ? null : this.midnight(now, near[1].toLowerCase() === "tomorrow" ? 1 : 0) + near[2] * 3600 + near[3] * 60;
    const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(String(text || ""));
    if (!m || +m[2] > 12 || +m[4] > 23 || +m[5] > 59) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return new Date(ms).getUTCDate() === +m[3] ? ms / 1000 - this.offset : null;
  }

  /** Midnight that starts the harbour's day, some days from the given moment. */
  midnight(seconds, days = 0) {
    return Math.floor((seconds + this.offset) / 86400) * 86400 - this.offset + days * 86400;
  }
}
