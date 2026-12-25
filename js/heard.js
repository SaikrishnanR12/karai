/**
 * What the visitor really said. In a test, an agent filled in a fuel price nobody gave, and another made up a boat's
 * name. Telling them not to was not enough, so the page looks for each value in the visitor's own messages first.
 */
import { NUMBERS } from "./ask.js";

const TIMES = [/\d{1,2}(?:[:.]\d\d)?\s*(?:am|pm|மணி)?\s*(?:to|till|until|[-–]|முதல்)\s*\d{1,2}(?:[:.]\d\d)?\s*(?:am|pm|மணி)/gi, /\d{1,2}(?:[:.]\d\d)?\s*(?:a\.?m\b|p\.?m\b|o'?clock|மணிக்கு|மணி(?!\S))/gi, /\d+(?:\.\d+)?\s*(?:km\b|kms\b|kilomet|கி\.?மீ)/gi];
const TIMESBY = { k: 1000, thousand: 1000, ஆயிரம்: 1000, hundred: 100, நூறு: 100 };

/** Every number in the words, without the times of day and the distances. */
export function numbersIn(words) {
  let text = String(words).toLowerCase().replace(/(\d),(?=\d{2,3}\b)/g, "$1"); for (const t of TIMES) text = text.replace(t, " ");
  const found = [];
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(k\b|thousand|ஆயிரம்|hundred|நூறு)?/g)) found.push(Number(m[1]) * (TIMESBY[m[2]] || 1));
  for (const m of text.matchAll(/([\p{L}\p{M}]+)(?:\s+(thousand|ஆயிரம்|hundred|நூறு))?/gu)) if (Object.hasOwn(NUMBERS, m[1])) found.push(NUMBERS[m[1]] * (TIMESBY[m[2]] || 1));
  if (/\bhalf\b|அரை/.test(text)) found.push(0.5);
  return found;
}

/**
 * Split what an agent sent into the values the visitor said and the names of those they did not.
 * With no chat on the page there is nothing to compare, so everything is kept.
 */
export function heard(given, messages) {
  const kept = {}, unsaid = []; if (!messages.length) return { kept: given, unsaid };
  const words = messages.join(" \n "), numbers = numbersIn(words), low = words.toLowerCase();
  for (const [k, v] of Object.entries(given)) {
    if (typeof v === "number" ? numbers.some((n) => Math.abs(n - v) < 0.001) : low.includes(String(v).trim().toLowerCase())) kept[k] = v; else unsaid.push(k);
  }
  return { kept, unsaid };
}

const LATIN_IN_TAMIL = new Set("ai gps sos vhf dsc mayday pan karai km kmph kg am pm app link go wifi gdacs osha".split(" "));
/**
 * Whether an AI's words came out broken. Small models sometimes mix Korean, Arabic or half-English words into Tamil.
 * On a day with a cyclone one of those jumbles held the word for "you can travel", so the page never shows one as an answer.
 */
export function broken(text) {
  const letters = String(text).match(/[\p{L}\p{M}]/gu) || [], tamil = letters.some((c) => /\p{Script=Tamil}/u.test(c));
  if (letters.filter((c) => !/[\p{Script=Tamil}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(c)).length) return true;
  if (!tamil) return false;
  // A Tamil word joined to Latin letters, or several stray English words.
  return /\p{Script=Tamil}[\p{M}]*[a-z]{2,}|[a-zà-ÿ]{2,}\p{Script=Tamil}/iu.test(text) || (String(text).match(/[a-zà-ÿ]{2,}/gi) || []).filter((w) => !LATIN_IN_TAMIL.has(w.toLowerCase())).length > 2;
}
