import test from "node:test";
import assert from "node:assert/strict";
import { extractInboundMessages } from "../messaging/inbound-messages.js";
import { buildReplyAcknowledgementText } from "../messaging/order-message.js";
import { SimulatedMessengerClient } from "../messaging/messenger-client.js";

const PAGE_ID = "PAGE_1";

function entryWith(event: unknown) {
  return { id: PAGE_ID, messaging: [event] };
}

test("Un message texte d'un client est lu", () => {
  const messages = extractInboundMessages(
    entryWith({
      sender: { id: "CLIENT_1" },
      recipient: { id: PAGE_ID },
      message: { mid: "m1", text: "Misaotra, ahoana ny fandoavana ?" },
    }),
  );

  assert.deepEqual(messages, [
    {
      senderId: "CLIENT_1",
      messageId: "m1",
      text: "Misaotra, ahoana ny fandoavana ?",
    },
  ]);
});

test("Un écho (message envoyé par la Page) est ignoré", () => {
  const messages = extractInboundMessages(
    entryWith({
      sender: { id: "CLIENT_1" },
      message: { mid: "m2", text: "Bonjour", is_echo: true },
    }),
  );

  assert.equal(messages.length, 0);
});

test("Un message dont l'expéditeur est la Page est ignoré", () => {
  const messages = extractInboundMessages(
    entryWith({
      sender: { id: PAGE_ID },
      message: { mid: "m3", text: "Bonjour" },
    }),
  );

  assert.equal(messages.length, 0);
});

test("Un événement sans message ou sans texte est ignoré", () => {
  assert.equal(
    extractInboundMessages(
      entryWith({ sender: { id: "CLIENT_1" }, read: { watermark: 1 } }),
    ).length,
    0,
  );
  assert.equal(
    extractInboundMessages(
      entryWith({
        sender: { id: "CLIENT_1" },
        message: { mid: "m4", attachments: [{ type: "image" }] },
      }),
    ).length,
    0,
  );
});

test("Une entrée sans messaging ou mal formée ne plante pas", () => {
  assert.deepEqual(extractInboundMessages({ id: PAGE_ID, changes: [] }), []);
  assert.deepEqual(extractInboundMessages(null), []);
  assert.deepEqual(extractInboundMessages("texte"), []);
  assert.deepEqual(extractInboundMessages({ messaging: [null, 3, {}] }), []);
});

test("L'accusé de réception est en malagasy puis en français, sans paiement", () => {
  const text = buildReplyAcknowledgementText({ customerName: "Client Un" });
  const [malagasy, french] = text.split("\n\n");

  assert.match(malagasy, /^Misaotra Client Un!/);
  assert.match(french, /^Merci Client Un !/);
  assert.ok(!/Ar\b/.test(text));
});

test("L'accusé de réception fonctionne sans nom de client", () => {
  const text = buildReplyAcknowledgementText({ customerName: null });

  assert.match(text, /^Misaotra! /);
  assert.ok(text.includes("Merci !"));
});

test("Le client simulé envoie un message direct sans accès réseau", async () => {
  const result = await new SimulatedMessengerClient().sendMessage("CLIENT_1");

  assert.deepEqual(result, { ok: true, messageId: "simulated:CLIENT_1" });
});