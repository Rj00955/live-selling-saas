import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auditAs } from "../monitoring/audit.js";
import {
  getReservationHours,
  setReservationHours,
  getOutOfStockPolicy,
  setOutOfStockPolicy,
  OUT_OF_STOCK_POLICIES,
  getPurchaseKeywords,
  setPurchaseKeywords,
  MIN_RESERVATION_HOURS,
  MAX_RESERVATION_HOURS,
} from "../services/settings-service.js";

const updateSchema = z.object({
  reservationHours: z
    .number()
    .int()
    .min(MIN_RESERVATION_HOURS)
    .max(MAX_RESERVATION_HOURS)
    .optional(),
  outOfStockPolicy: z.enum(OUT_OF_STOCK_POLICIES).optional(),
  // Lettres, espaces et apostrophes : un chiffre pourrait imiter un code produit.
  purchaseKeywords: z
    .array(z.string().trim().min(2).max(30).regex(/^[\p{L}' -]+$/u))
    .max(20)
    .optional(),
}).strict().refine((data) => Object.keys(data).length > 0);

const flag = (...names: string[]) => names.every((name) => Boolean(process.env[name]?.trim()));

// Nom de la base (jamais l'adresse complète ni le mot de passe).
function databaseName(): string | null {
  try {
    return new URL(process.env.DATABASE_URL ?? "").pathname.replace(/^\//, "") || null;
  } catch {
    return null;
  }
}

// Accessible à tous les rôles connectés (matrice d'accès : "settings").
// Ne renvoie jamais de secret : seulement des indicateurs "configuré ou non".
export async function settingsRoutes(app: FastifyInstance) {
  // ADMIN : tous les réglages. Gestionnaire de stock : rupture de stock seulement.
  app.patch("/settings", async (request, reply) => {
    const parsed = updateSchema.safeParse(request.body);

    if (!parsed.success) {
      return reply.code(400).send({
        error: `Réglage invalide. Le délai doit être un nombre entier entre ${MIN_RESERVATION_HOURS} et ${MAX_RESERVATION_HOURS} heures.`,
      });
    }

    const { reservationHours, outOfStockPolicy, purchaseKeywords } = parsed.data;

    if (
      request.authUser?.role !== "ADMIN" &&
      (reservationHours !== undefined || purchaseKeywords !== undefined)
    ) {
      return reply.code(403).send({ error: "Accès refusé" });
    }

    if (purchaseKeywords !== undefined) {
      await setPurchaseKeywords(purchaseKeywords);
      await auditAs(request, "SETTINGS_UPDATED", "Mots-clés d'achat", purchaseKeywords.join(", "));
    }

    if (reservationHours !== undefined) {
      await setReservationHours(reservationHours);
      await auditAs(request, "SETTINGS_UPDATED", "Délai de réservation", `${reservationHours} h`);
    }

    if (outOfStockPolicy !== undefined) {
      await setOutOfStockPolicy(outOfStockPolicy);
      await auditAs(
        request,
        "SETTINGS_UPDATED",
        "Rupture de stock",
        outOfStockPolicy === "REFUSE" ? "Refus" : "Liste d'attente",
      );
    }

    return { reservationHours, outOfStockPolicy, purchaseKeywords };
  });

  app.get("/settings", async (request) => {
    const isAdmin = request.authUser?.role === "ADMIN";

    return {
      ...((isAdmin || request.authUser?.role === "STOCK_MANAGER") && {
        outOfStockPolicy: await getOutOfStockPolicy(),
      }),
      // Délai et mots-clés : visibles par l'ADMIN uniquement.
      ...(isAdmin && {
        reservationHours: await getReservationHours(),
        purchaseKeywords: await getPurchaseKeywords(),
      }),
      shop: {
        name: process.env.SHOP_NAME?.trim() || "Tiako dia Tiako",
      },
      integration: {
        messengerMode: process.env.MESSENGER_MODE === "live" ? "live" : "simulated",
        webhookConfigured: flag("META_VERIFY_TOKEN", "META_APP_SECRET"),
        pageConfigured: flag("META_PAGE_ID", "META_PAGE_ACCESS_TOKEN"),
      },
      application: {
        environment: process.env.NODE_ENV ?? "development",
        database: isAdmin ? databaseName() : null,
      },
    };
  });
}
