import assert from "node:assert/strict";
import test from "node:test";
import { familyLink, isSecret, keysFrom, newSecret, seal, siren, unseal } from "../js/alarm.js";

test("only the family's secret opens an alarm", async () => {
  const secret = newSecret(), mine = await keysFrom(secret), other = await keysFrom(newSecret());
  assert.ok(isSecret(secret)); assert.ok(!isSecret("short")); assert.ok(!isSecret(null));
  assert.match(mine.id, /^[0-9a-f]{32}$/); assert.notEqual(mine.id, other.id); assert.ok(!mine.id.includes(secret));
  const box = await seal(mine.key, { boat: "Kadal Rani", position: { latitude: 13.1 } });
  assert.ok(!box.includes("Kadal")); assert.deepEqual(await unseal(mine.key, box), { boat: "Kadal Rani", position: { latitude: 13.1 } });
  assert.equal(await unseal(other.key, box), null); assert.equal(await unseal(mine.key, "junk"), null);
});

test("the family link keeps its secret after the #", () => {
  const link = new URL(familyLink("https://example.com/karai/?x=1#shore", { secret: "s".repeat(24), from: "Murugan", to: "Selvi", language: "ta" }));
  assert.equal(link.pathname, "/karai/family.html"); assert.equal(link.search, ""); assert.equal(new URLSearchParams(link.hash.slice(1)).get("k"), "s".repeat(24));
});

test("the siren uses the full range of the sound", async () => {
  const data = new DataView(await siren().arrayBuffer()); let peak = 0;
  for (let i = 44; i < data.byteLength; i += 2) peak = Math.max(peak, Math.abs(data.getInt16(i, true)));
  assert.ok(peak > 32000, String(peak));
});
