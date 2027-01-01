import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auditAs } from "../monitoring/audit.js";
import {
  getReservationHours,
  setReservationHours,
  MIN_RESERVATION_HOURS,
  MAX_RESERVATION_HOURS,
} from "../services/settings-service.js";

const updateSchema = z.object({
  reservationHours: z
    .number()
    .int()
    .min(MIN_RESERVATION_HOURS)
    .max(MAX_RESERVATION_HOURS),
}).strict();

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
  // Réservé à l'ADMIN : PATCH n'est pas ouvert dans la matrice d'accès.
  app.patch("/settings", async (request, reply) => {
    const parsed = updateSchema.safeParse(request.body);

    if (!parsed.success) {
      return reply.code(400).send({
        error: `Le délai doit être un nombre entier entre ${MIN_RESERVATION_HOURS} et ${MAX_RESERVATION_HOURS} heures.`,
      });
    }

    const { reservationHours } = parsed.data;
    await setReservationHours(reservationHours);
    await auditAs(request, "SETTINGS_UPDATED", "Délai de réservation", `${reservationHours} h`);

    return { reservationHours };
  });

  app.get("/settings", async (request) => {
    const isAdmin = request.authUser?.role === "ADMIN";

    return {
      reservationHours: await getReservationHours(),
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
