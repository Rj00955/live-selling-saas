import type { FastifyBaseLogger } from "fastify";
import { prisma } from "../config/db.js";
import { createMessengerClient } from "../messaging/messenger-client.js";
import {
  buildOrderConfirmationText,
  WAITLIST_PUBLIC_REPLY,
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

// Prévient publiquement un client mis en liste d'attente. Le message privé
// reste ainsi disponible pour le moment où l'article se libère.
export async function sendWaitlistReply(
  commentId: string,
  customerName: string | null,
  log: FastifyBaseLogger,
): Promise<void> {
  try {
    const result = await messenger.replyToComment(commentId, WAITLIST_PUBLIC_REPLY);

    if (result.ok) {
      recordMessage({
        kind: "WAITLIST_REPLY",
        orderId: null,
        customerName,
        text: WAITLIST_PUBLIC_REPLY,
        mode: messenger.mode,
      });
      log.info({ commentId, mode: messenger.mode }, "Waitlist public reply sent");
    } else {
      log.warn(
        { commentId, mode: messenger.mode, reason: result.reason },
        "Waitlist public reply not sent",
      );
    }
  } catch (error) {
    log.error({ error, commentId }, "Waitlist public reply failed");
  }
}
