import type { FastifyInstance } from "fastify";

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
  app.get("/settings", async (request) => {
    const isAdmin = request.authUser?.role === "ADMIN";

    return {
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
