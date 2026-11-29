import type { FastifyBaseLogger } from "fastify";
import { prisma } from "../config/db.js";
import type { InboundMessage } from "../messaging/inbound-messages.js";
import { buildReplyAcknowledgementText } from "../messaging/order-message.js";
import { messenger } from "./messenger-reply-service.js";
import { recordMessage } from "../messaging/message-log.js";

// Mémoire du processus : elle est perdue au redémarrage du backend.
const handledMessageIds = new Set<string>();
const acknowledgedOrderIds = new Set<string>();
const MAX_REMEMBERED = 5000;

function remember(set: Set<string>, value: string) {
  if (set.size >= MAX_REMEMBERED) set.clear();
  set.add(value);
}

// Traite la réponse d'un client : alerte le vendeur (journal) et envoie, une
// seule fois par commande, un message d'attente. Ne lève jamais d'erreur.
export async function handleCustomerReply(
  inbound: InboundMessage,
  log: FastifyBaseLogger,
): Promise<void> {
  try {
    // Meta renvoie parfois le même événement.
    if (handledMessageIds.has(inbound.messageId)) {
      log.info(
        { messageId: inbound.messageId },
        "Messenger reply already handled",
      );
      return;
    }
    remember(handledMessageIds, inbound.messageId);

    const customer = await prisma.customer.findUnique({
      where: { fbUserId: inbound.senderId },
    });

    if (!customer) {
      log.info(
        { senderId: inbound.senderId },
        "Messenger reply from unknown sender ignored",
      );
      return;
    }

    const order = await prisma.order.findFirst({
      where: { customerId: customer.id, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: { product: { select: { name: true } } },
    });

    if (!order) {
      log.info(
        { customerId: customer.id },
        "Messenger reply without pending order ignored",
      );
      return;
    }

    // Alerte pour le vendeur : à chaque réponse du client.
    log.warn(
      {
        orderId: order.id,
        customerId: customer.id,
        customerName: customer.name,
        product: order.product.name,
        text: inbound.text.slice(0, 200),
      },
      "SELLER ALERT: customer replied on Messenger",
    );
        recordMessage({
      kind: "SELLER_ALERT",
      orderId: order.id,
      customerName: customer.name,
      text: inbound.text.slice(0, 200),
      mode: messenger.mode,
    });

    // Message d'attente : une seule fois par commande.
    if (acknowledgedOrderIds.has(order.id)) {
      log.info({ orderId: order.id }, "Order already acknowledged");
      return;
    }
    remember(acknowledgedOrderIds, order.id);

    const text = buildReplyAcknowledgementText({
      customerName: customer.name,
    });
    const result = await messenger.sendMessage(inbound.senderId, text);

    if (result.ok) {
            recordMessage({
        kind: "ACKNOWLEDGEMENT",
        orderId: order.id,
        customerName: customer.name,
        text,
        mode: messenger.mode,
      });
      log.info(
        {
          orderId: order.id,
          mode: messenger.mode,
          messageId: result.messageId,
          // Le texte n'est journalisé qu'en simulation.
          ...(messenger.mode === "simulated" ? { text } : {}),
        },
        "Messenger acknowledgement sent",
      );
    } else {
      log.warn(
        { orderId: order.id, mode: messenger.mode, reason: result.reason },
        "Messenger acknowledgement not sent",
      );
    }
  } catch (error) {
    log.error(
      { error, messageId: inbound.messageId },
      "Messenger reply handling failed",
    );
  }
}