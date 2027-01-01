import test from "node:test";
import assert from "node:assert/strict";
import { buildOrderConfirmationText } from "../messaging/order-message.js";
import {
  createMessengerClient,
  SimulatedMessengerClient,
} from "../messaging/messenger-client.js";

const baseOrder = {
  customerName: "Client Un",
  quantity: 2,
  productName: "Robe fleurie",
  size: "M",
  color: "NOIR",
  unitPrice: 160000,
  reservationHours: 24,
};

test("Le message contient le malagasy puis le français", () => {
  const text = buildOrderConfirmationText(baseOrder);
  const [malagasy, french] = text.split("\n\n");

  assert.match(malagasy, /^Salama Client Un!/);
  assert.match(french, /^Bonjour Client Un !/);
});

test("Le message indique le produit, les variantes, le total et la durée", () => {
  const text = buildOrderConfirmationText(baseOrder);

  assert.ok(text.includes("2 x Robe fleurie (M, NOIR)"));
  assert.ok(text.includes("320 000 Ar"));
  assert.ok(text.includes("24 ora"));
  assert.ok(text.includes("24 h"));
});

test("Un produit sans variante n'affiche pas de parenthèses", () => {
  const text = buildOrderConfirmationText({
    ...baseOrder,
    quantity: 1,
    productName: "Sac",
    size: null,
    color: null,
    unitPrice: 45000,
  });

  assert.ok(text.includes("1 x Sac."));
  assert.ok(!text.includes("Sac ("));
  assert.ok(text.includes("45 000 Ar"));
});

test("Un client sans nom reçoit un salut simple", () => {
  const text = buildOrderConfirmationText({
    ...baseOrder,
    customerName: null,
  });

  assert.match(text, /^Salama! /);
  assert.ok(text.includes("Bonjour !"));
});

test("Le montant n'utilise que des espaces ordinaires", () => {
  const text = buildOrderConfirmationText(baseOrder);

  assert.ok(!/[\u202f\u00a0]/.test(text));
});

test("Sans configuration, le client Messenger est simulé", () => {
  assert.equal(createMessengerClient({}).mode, "simulated");
});

test("Le mode live exige l'identifiant de Page et le jeton", () => {
  assert.throws(() => createMessengerClient({ MESSENGER_MODE: "live" }));
  assert.throws(() =>
    createMessengerClient({ MESSENGER_MODE: "live", META_PAGE_ID: "123" }),
  );
  assert.equal(
    createMessengerClient({
      MESSENGER_MODE: "live",
      META_PAGE_ID: "123",
      META_PAGE_ACCESS_TOKEN: "jeton-de-test",
    }).mode,
    "live",
  );
});

test("Un mode inconnu est refusé", () => {
  assert.throws(() => createMessengerClient({ MESSENGER_MODE: "oups" }));
});

test("Le client simulé répond ok sans accès réseau", async () => {
  const result = await new SimulatedMessengerClient().sendPrivateReply("c1");

  assert.deepEqual(result, { ok: true, messageId: "simulated:c1" });
});