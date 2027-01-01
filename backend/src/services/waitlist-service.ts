
import type { Prisma } from "@prisma/client";
import { getReservationHours } from "./settings-service.js";

/**
 * Reserves stock for the first eligible customer.
 * Must be called inside a Prisma transaction.
 *
 * One entry is processed per call.
 * FIFO is strict: never skip the oldest WAITING entry.
 */
export async function reserveNextWaitlistEntryTx(
  tx: Prisma.TransactionClient,
  productId: string,
  productVariantId: string | null,
) {
  // Get the oldest waiting entry.
  const entry = await tx.waitlistEntry.findFirst({
    where: {
      productId,
      productVariantId,
      status: "WAITING",
    },
    orderBy: [
      { createdAt: "asc" },
      { id: "asc" },
    ],
    include: {
      comment: true,
    },
  });

  if (!entry) return null;

  // Claim the entry to prevent duplicate processing.
  const claimed = await tx.waitlistEntry.updateMany({
    where: {
      id: entry.id,
      status: "WAITING",
    },
    data: {
      status: "RESERVED",
    },
  });

  if (claimed.count !== 1) return null;

  // Atomically check and decrement stock.
  const stockUpdate = productVariantId
    ? await tx.productVariant.updateMany({
        where: {
          id: productVariantId,
          productId,
          stock: { gte: entry.quantity },
        },
        data: {
          stock: { decrement: entry.quantity },
        },
      })
    : await tx.product.updateMany({
        where: {
          id: productId,
          stock: { gte: entry.quantity },
        },
        data: {
          stock: { decrement: entry.quantity },
        },
      });

  // Strict FIFO: do not skip the oldest customer.
  if (stockUpdate.count !== 1) {
    await tx.waitlistEntry.update({
      where: { id: entry.id },
      data: { status: "WAITING" },
    });

    return null;
  }

  // Start the countdown when stock is actually allocated.
  const reservationHours = await getReservationHours(tx);
  const reservationExpiresAt = new Date(
    Date.now() + reservationHours * 60 * 60 * 1000,
  );

  const order = await tx.order.create({
    data: {
      productId,
      productVariantId,
      quantity: entry.quantity,
      customerFbId: entry.comment.fbUserId,
      customerName: entry.comment.userName,
      customerId: entry.comment.customerId,
      liveSessionId: entry.comment.liveSessionId,
      sourceCommentId: entry.fbCommentId,
      reservationHours,
      reservationExpiresAt,
    },
  });

  // Record the stock reservation.
  await tx.stockMovement.create({
    data: {
      productId,
      productVariantId,
      orderId: order.id,
      type: "RESERVATION",
      quantity: -entry.quantity,
      note: `Waitlist reservation ${entry.id}`,
      idempotencyKey: `waitlist-reservation:${entry.id}`,
    },
  });

  // Link the order to the waitlist entry.
  await tx.waitlistEntry.update({
    where: { id: entry.id },
    data: {
      orderId: order.id,
      status: "RESERVED",
    },
  });

  return { entry, order };
}

/**
 * Serves waiting customers in FIFO order for as long as the stock allows.
 * Stops at the first customer whose quantity cannot be satisfied.
 */
export async function reserveWaitingEntriesTx(
  tx: Prisma.TransactionClient,
  productId: string,
  productVariantId: string | null,
) {
  while (await reserveNextWaitlistEntryTx(tx, productId, productVariantId)) {
    // Each turn reserves stock for one customer.
  }
}
