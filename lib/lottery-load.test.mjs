import assert from "node:assert/strict";
import { normalizeParticipants, drawWinners } from "./lottery.ts";

const raw = Array.from({length: 10000}, (_, i) => "Guest" + i).join("\n");
const participants = normalizeParticipants(raw + "\nGuest0");
assert.equal(participants.length, 10000);
assert.equal(normalizeParticipants(raw + "\nGuest0", false).length, 10001);
const winners = new Set();
let pool = participants;
for (let round = 0; round < 100; round++) {
  const batch = drawWinners(pool, 10);
  for (const winner of batch) winners.add(winner.id);
  pool = pool.filter(person => !winners.has(person.id));
  assert.equal(winners.size, (round + 1) * 10);
}
assert.equal(participants.length, 10000);
assert.equal(pool.length, 9000);
