
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { confirmOrder, cancelOrder, markOrderPaid, shipOrder } from "../services/order-service.js";
import { auditAs } from "../monitoring/audit.js";
import { sendShipmentMessage } from "../services/messenger-reply-service.js";

const orderParamsSchema = z.object({
  id: z.string().min(1, "Identifiant de commande invalide."),
});

export const orderRoutes: FastifyPluginAsync = async (app) => {
  // Consulter les commandes
  app.get("/orders", async () => {
    const orders = await prisma.order.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        product: {
          select: {
            code: true,
            name: true,
            price: true,
          },
        },
      },
    });

    return {
      success: true,
      count: orders.length,
      orders,
    };
  });

  // Consulter la liste d'attente (lecture seule)
  app.get("/waitlist", async () => {
    const entries = await prisma.waitlistEntry.findMany({
      where: { status: { in: ["WAITING", "NOTIFIED"] } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: {
        product: { select: { code: true, name: true } },
        productVariant: { select: { size: true, color: true } },
        comment: { select: { userName: true } },
      },
    });

    // Rang de chaque client dans la file de son produit (ou de sa variante).
    const ranks = new Map<string, number>();

    return {
      success: true,
      entries: entries.map((entry) => {
        const queue = `${entry.productId}:${entry.productVariantId ?? ""}`;
        const rank = (ranks.get(queue) ?? 0) + 1;
        ranks.set(queue, rank);

        return {
          id: entry.id,
          rank,
          customerName: entry.comment.userName,
          quantity: entry.quantity,
          createdAt: entry.createdAt,
          product: entry.product,
          variant: entry.productVariant,
        };
      }),
    };
  });

  // Confirmer une commande
  app.patch<{ Params: { id: string } }>(
    "/orders/:id/confirm",
    async (request, reply) => {
      const parsed = orderParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Identifiant de commande invalide.",
        });
      }

      const result = await confirmOrder(parsed.data.id);

      if (!result.success) {
        const statusCode =
          result.message === "Commande introuvable." ? 404 : 409;

        return reply.code(statusCode).send(result);
      }

      await auditAs(request, "ORDER_CONFIRMED", parsed.data.id);

      return reply.code(200).send(result);
    }
  );

  // Annuler une commande
  app.patch<{ Params: { id: string } }>(
    "/orders/:id/cancel",
    async (request, reply) => {
      const parsed = orderParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Identifiant de commande invalide.",
        });
      }

      const result = await cancelOrder(parsed.data.id);

      if (!result.success) {
        const statusCode =
          result.message === "Commande introuvable." ? 404 : 409;

        return reply.code(statusCode).send(result);
      }

      await auditAs(request, "ORDER_CANCELLED", parsed.data.id);

      return reply.code(200).send(result);
    }
  );

  // Marquer une commande comme payée
  app.patch<{ Params: { id: string } }>(
    "/orders/:id/pay",
    async (request, reply) => {
      const result = await markOrderPaid(request.params.id);
      if (!result.success) return reply.code(409).send(result);

      await auditAs(request, "ORDER_PAID", request.params.id);
      return reply.code(200).send(result);
    }
  );

  // Valider l'expédition et prévenir le client
  app.patch<{ Params: { id: string } }>(
    "/orders/:id/ship",
    async (request, reply) => {
      const result = await shipOrder(request.params.id);
      if (!result.success) return reply.code(409).send(result);

      await auditAs(request, "ORDER_SHIPPED", request.params.id);
      // En arrière-plan : un échec d'envoi n'annule pas l'expédition.
      void sendShipmentMessage(request.params.id, request.log);
      return reply.code(200).send(result);
    }
  );
  };
