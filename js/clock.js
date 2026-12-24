/** Times are kept in seconds since 1970 and shown in the harbour's own time, whatever the device says. */
export class Clock {
  constructor(offset = 19800) { this.offset = offset; }

  parts(seconds) {
    const d = new Date((seconds + this.offset) * 1000);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
  }

  /** "2026-12-24T04:00" at the harbour. */
  local(seconds) { return new Date((seconds + this.offset) * 1000).toISOString().slice(0, 16); }

  /** "today 16:00", "tomorrow 4 am", "9:30 pm" or "noon" as a day word and seconds into the day, or null. A bare "9" is not clear enough. */
  static spoken(text) {
    const m = /^(?:(today|tomorrow)(?:\s+at)?[T\s]+)?(?:(noon|midnight)|(\d{1,2})(?::(\d\d))?\s*(am|pm)?)$/i.exec(String(text || "").trim().replace(/\b([ap])\.?m\.?$/i, "$1m"));
    if (!m) return null;
    const day = m[1]?.toLowerCase(), half = m[5]?.toLowerCase();
    if (m[2]) return { day, seconds: m[2].toLowerCase() === "noon" ? 43200 : 0 };
    let hour = +m[3]; const minute = +(m[4] || 0);
    if ((m[4] === undefined && !half) || minute > 59 || (half ? hour < 1 || hour > 12 : hour > 23)) return null;
    if (half) hour = (hour % 12) + (half === "pm" ? 12 : 0);
    return { day, seconds: hour * 3600 + minute * 60 };
  }

  /**
   * Seconds for a harbour time such as "2026-12-24T04:00", "tomorrow 04:00" or "5 am", or null. Without a day it is the
   * next time the clock shows that. The site works out the date, so an agent need not.
   */
  read(text, now = Date.now() / 1000) {
    const said = Clock.spoken(text);
    if (said) { const at = this.midnight(now, said.day === "tomorrow" ? 1 : 0) + said.seconds; return !said.day && at <= now ? at + 86400 : at; }
    const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(String(text || ""));
    if (!m || +m[2] > 12 || +m[4] > 23 || +m[5] > 59) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return new Date(ms).getUTCDate() === +m[3] ? ms / 1000 - this.offset : null;
  }

  /**
   * A moment said without a date, such as "back at noon": the first noon after the boat leaves. Agents often send
   * "today 12:00" for a trip that starts tomorrow, so a day word that lands before the start is read this way too.
   * A full date is never changed.
   */
  readAfter(start, text, now) {
    const said = Clock.spoken(text), at = this.read(text, now);
    if (!said || start === null || (said.day && at > start)) return at;
    const same = this.midnight(start) + said.seconds;
    return same > start ? same : same + 86400;
  }

  /** Midnight that starts the harbour's day, some days from the given moment. */
  midnight(seconds, days = 0) {
    return Math.floor((seconds + this.offset) / 86400) * 86400 - this.offset + days * 86400;
  }
}
