import test from "node:test";
import assert from "node:assert/strict";
import { listMessages, recordMessage } from "../messaging/message-log.js";

const base = {
  kind: "CONFIRMATION" as const,
  orderId: "o1",
  customerName: "Client Un",
  text: "Bonjour",
  mode: "simulated" as const,
};

test("Un message enregistré reçoit un identifiant et une date", () => {
  const saved = recordMessage(base);

  assert.ok(saved.id.startsWith("msg-"));
  assert.ok(!Number.isNaN(Date.parse(saved.at)));
});

test("La liste est du plus récent au plus ancien", () => {
  recordMessage({ ...base, text: "premier" });
  recordMessage({ ...base, text: "second" });

  const [latest, previous] = listMessages();
  assert.equal(latest.text, "second");
  assert.equal(previous.text, "premier");
});

test("La mémoire est limitée à 200 messages", () => {
  for (let i = 0; i < 250; i += 1) {
    recordMessage({ ...base, text: `m${i}` });
  }

  assert.equal(listMessages().length, 200);
  assert.equal(listMessages()[0].text, "m249");
});