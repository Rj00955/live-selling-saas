import type { FastifyBaseLogger } from "fastify";
import { prisma } from "../config/db.js";
import { createMessengerClient } from "../messaging/messenger-client.js";
import { buildOrderConfirmationText } from "../messaging/order-message.js";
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