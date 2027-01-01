import type { FastifyBaseLogger } from "fastify";
import { prisma } from "../config/db.js";
import { buildWaitlistReservationText } from "../messaging/order-message.js";
import { recordMessage } from "../messaging/message-log.js";
import { messenger } from "./messenger-reply-service.js";

const INTERVAL_MS = 10_000;

// Prévient les clients servis depuis la liste d'attente (réapprovisionnement,
// annulation ou expiration). Une seule tentative par client : Meta n'autorise
// qu'une réponse privée par commentaire.
export async function notifyReservedWaitlistEntries(
  log: FastifyBaseLogger,
): Promise<number> {
  const entries = await prisma.waitlistEntry.findMany({
    where: {
      status: "RESERVED",
      notifiedAt: null,
      order: {
        is: { status: "PENDING", reservationExpiresAt: { gt: new Date() } },
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      order: {
        include: {
          product: { select: { name: true, price: true } },
          productVariant: { select: { size: true, color: true } },
        },
      },
    },
  });

  let sent = 0;

  for (const entry of entries) {
    const order = entry.order;
    if (!order) continue;

    // Marquer avant d'envoyer évite un double envoi.
    const claimed = await prisma.waitlistEntry.updateMany({
      where: { id: entry.id, notifiedAt: null },
      data: { notifiedAt: new Date() },
    });
    if (claimed.count !== 1) continue;

    const text = buildWaitlistReservationText({
      customerName: order.customerName,
      quantity: order.quantity,
      productName: order.product.name,
      size: order.productVariant?.size ?? null,
      color: order.productVariant?.color ?? null,
      unitPrice: order.product.price,
      reservationHours: order.reservationHours,
    });

    const result = await messenger.sendPrivateReply(entry.fbCommentId, text);

    if (result.ok) {
      sent++;
      recordMessage({
        kind: "CONFIRMATION",
        orderId: order.id,
        customerName: order.customerName,
        text,
        mode: messenger.mode,
      });
      log.info(
        { orderId: order.id, mode: messenger.mode },
        "Waitlist notification sent",
      );
    } else {
      log.warn(
        { orderId: order.id, mode: messenger.mode, reason: result.reason },
        "Waitlist notification not sent",
      );
    }
  }

  return sent;
}

export function startWaitlistNotificationJob(log: FastifyBaseLogger) {
  let running = false;

  const timer = setInterval(async () => {
    if (running) return;
    running = true;

    try {
      await notifyReservedWaitlistEntries(log);
    } catch (error) {
      log.error({ error }, "Waitlist notification job failed");
    } finally {
      running = false;
    }
  }, INTERVAL_MS);

  return () => clearInterval(timer);
}
