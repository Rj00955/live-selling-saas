import type { FastifyInstance } from "fastify";
import { prisma } from "../config/db.js";
import { expirationJob, getMetricsSnapshot } from "../monitoring/metrics.js";

type Level = "ok" | "warning" | "error";
type Alert = { level: Exclude<Level, "ok">; message: string };

const MINUTE_MS = 60_000;

// Réservé à l'ADMIN : "supervision" est absent de la matrice d'accès (access-policy.ts).
export async function supervisionRoutes(app: FastifyInstance) {
  app.get("/supervision", async () => {
    const now = Date.now();
    const alerts: Alert[] = [];

    // Base de données : test simple et mesure du temps de réponse.
    let database: { status: Level; latencyMs: number | null } = {
      status: "ok",
      latencyMs: null,
    };
    try {
      const started = Date.now();
      await prisma.$queryRaw`SELECT 1`;
      database = { status: "ok", latencyMs: Date.now() - started };
    } catch {
      database = { status: "error", latencyMs: null };
      alerts.push({ level: "error", message: "La base de données ne répond pas." });
    }

    // Tâche d'expiration : doit tourner toutes les minutes.
    let jobStatus: Level = "ok";
    if (!expirationJob.lastRunAt) {
      jobStatus = "warning";
    } else if (now - expirationJob.lastRunAt.getTime() > 3 * MINUTE_MS) {
      jobStatus = "error";
      alerts.push({
        level: "error",
        message: "La vérification des réservations ne s'est pas exécutée depuis plus de 3 minutes.",
      });
    } else if (expirationJob.lastError) {
      jobStatus = "warning";
      alerts.push({
        level: "warning",
        message: "La dernière vérification des réservations a rencontré une erreur.",
      });
    }

    const metrics = getMetricsSnapshot();
    if (metrics.status5xx > 0) {
      alerts.push({
        level: "warning",
        message: `${metrics.status5xx} erreur(s) serveur depuis le démarrage.`,
      });
    }

    const messengerMode =
      process.env.MESSENGER_MODE === "live" ? "live" : "simulated";

    // Les compteurs et le journal dépendent de la base : ignorés si elle est en panne.
    let failedLogins15m = 0;
    let pendingOrders = 0;
    let waitingWaitlist = 0;
    let audit: Awaited<ReturnType<typeof prisma.auditLog.findMany>> = [];

    if (database.status === "ok") {
      const since = new Date(now - 15 * MINUTE_MS);
      [failedLogins15m, pendingOrders, waitingWaitlist, audit] =
        await Promise.all([
          prisma.auditLog.count({
            where: { action: "LOGIN_FAILED", createdAt: { gte: since } },
          }),
          prisma.order.count({ where: { status: "PENDING" } }),
          prisma.waitlistEntry.count({ where: { status: "WAITING" } }),
          prisma.auditLog.findMany({
            orderBy: { createdAt: "desc" },
            take: 30,
          }),
        ]);

      if (failedLogins15m >= 10) {
        alerts.push({
          level: "warning",
          message: `${failedLogins15m} échecs de connexion en 15 minutes.`,
        });
      }
    }

    return {
      checkedAt: new Date(now).toISOString(),
      alerts,
      components: {
        server: { status: "ok" as Level },
        database,
        expirationJob: {
          status: jobStatus,
          lastRunAt: expirationJob.lastRunAt,
          lastDurationMs: expirationJob.lastDurationMs,
          lastExpiredCount: expirationJob.lastExpiredCount,
        },
        messenger: { mode: messengerMode },
      },
      metrics,
      activity: { failedLogins15m, pendingOrders, waitingWaitlist },
      audit,
    };
  });
}
