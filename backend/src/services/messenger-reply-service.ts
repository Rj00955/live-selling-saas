import type { FastifyBaseLogger } from "fastify";
import { prisma } from "../config/db.js";
import { createMessengerClient } from "../messaging/messenger-client.js";
import {
  buildOrderConfirmationText,
  buildShipmentText,
  WAITLIST_PUBLIC_REPLY,
  MULTIPLE_PRODUCTS_PUBLIC_REPLY,
  OUT_OF_STOCK_PUBLIC_REPLY,
} from "../messaging/order-message.js";
import { recordMessage } from "../messaging/message-log.js";


// Créé au chargement : une configuration « live » incomplète arrête le démarrage.

export const messenger = createMessengerClient();



// Envoie la confirmation d'une commande. Ne lève jamais d'erreur : un échec
// d'envoi ne doit pas empêcher la commande, il est seulement journalisé.
export async function sendOrderConfirmation(
  orderId: string,
  commentId: string,
  log: FastifyBaseLogger,
): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        product: { select: { name: true, price: true } },
        productVariant: { select: { size: true, color: true } },
      },
    });

    if (!order) {
      log.warn(
        { orderId, commentId },
        "Messenger confirmation skipped: order not found",
      );
      return;
    }

    const text = buildOrderConfirmationText({
      customerName: order.customerName,
      quantity: order.quantity,
      productName: order.product.name,
      size: order.productVariant?.size ?? null,
      color: order.productVariant?.color ?? null,
      unitPrice: order.product.price,
      reservationHours: order.reservationHours,
    });

    const result = await messenger.sendPrivateReply(commentId, text);

    if (result.ok) {
            recordMessage({
        kind: "CONFIRMATION",
        orderId,
        customerName: order.customerName,
        text,
        mode: messenger.mode,
      });
      log.info(
        {
          orderId,
          commentId,
          mode: messenger.mode,
          messageId: result.messageId,
          // Le texte n'est journalisé qu'en simulation.
          ...(messenger.mode === "simulated" ? { text } : {}),
        },
        "Messenger confirmation sent",
      );
    } else {
      log.warn(
        { orderId, commentId, mode: messenger.mode, reason: result.reason },
        "Messenger confirmation not sent",
      );
    }
  } catch (error) {
    log.error(
      { error, orderId, commentId },
      "Messenger confirmation failed",
    );
  }
}

// Réponse publique sous un commentaire. Elle laisse le message privé
// disponible pour plus tard.
async function sendPublicReply(
  kind: "WAITLIST_REPLY" | "MULTIPLE_PRODUCTS_REPLY" | "OUT_OF_STOCK_REPLY",
  text: string,
  commentId: string,
  customerName: string | null,
  log: FastifyBaseLogger,
): Promise<void> {
  try {
    const result = await messenger.replyToComment(commentId, text);

    if (result.ok) {
      recordMessage({
        kind,
        orderId: null,
        customerName,
        text,
        mode: messenger.mode,
      });
      log.info({ commentId, kind, mode: messenger.mode }, "Public reply sent");
    } else {
      log.warn(
        { commentId, kind, mode: messenger.mode, reason: result.reason },
        "Public reply not sent",
      );
    }
  } catch (error) {
    log.error({ error, commentId, kind }, "Public reply failed");
  }
}

export function sendWaitlistReply(
  commentId: string,
  customerName: string | null,
  log: FastifyBaseLogger,
) {
  return sendPublicReply("WAITLIST_REPLY", WAITLIST_PUBLIC_REPLY, commentId, customerName, log);
}

export function sendMultipleProductsReply(
  commentId: string,
  customerName: string | null,
  log: FastifyBaseLogger,
) {
  return sendPublicReply("MULTIPLE_PRODUCTS_REPLY", MULTIPLE_PRODUCTS_PUBLIC_REPLY, commentId, customerName, log);
}

export function sendOutOfStockReply(
  commentId: string,
  customerName: string | null,
  log: FastifyBaseLogger,
) {
  return sendPublicReply("OUT_OF_STOCK_REPLY", OUT_OF_STOCK_PUBLIC_REPLY, commentId, customerName, log);
}

// Message direct : en réel, Meta ne l'accepte que dans les 24 h qui suivent
// un message du client (la réponse privée au commentaire est déjà utilisée).
export async function sendShipmentMessage(
  orderId: string,
  log: FastifyBaseLogger,
): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { product: { select: { name: true } } },
    });
    if (!order) return;

    const text = buildShipmentText(order.customerName, order.quantity, order.product.name);
    const result = await messenger.sendMessage(order.customerFbId, text);

    if (result.ok) {
      recordMessage({
        kind: "SHIPMENT",
        orderId,
        customerName: order.customerName,
        text,
        mode: messenger.mode,
      });
    } else {
      log.warn({ orderId, reason: result.reason }, "Shipment message not sent");
    }
  } catch (error) {
    log.error({ error, orderId }, "Shipment message failed");
  }
}
