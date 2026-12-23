import test from "node:test";
import assert from "node:assert/strict";
import { readQuestion } from "../js/ask.js";

test("reads a question with typing mistakes", () => {
  assert.equal(readQuestion("can igo out on 10 at morning?").leave, 600);
  assert.deepEqual(readQuestion("Can i go out at 4 tmr mornign"), { day: 1, leave: 240 });
});

test("the number of people is not a time", () => {
  assert.deepEqual(readQuestion("can 4 people go tomorrow at 5 am"), { day: 1, leave: 300 });
});

test("says when morning or evening was not given", () => {
  assert.equal(readQuestion("can i go at 4 tomorrow").vague, true);
  assert.equal(readQuestion("can i go at 4 am tomorrow").vague, undefined);
});
