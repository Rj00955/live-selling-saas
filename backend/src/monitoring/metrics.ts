import type { FastifyInstance } from "fastify";

// Indicateurs gardés en mémoire : ils repartent à zéro au redémarrage du serveur.
const startedAt = new Date();

const counters = {
  requests: 0,
  status2xx: 0,
  status3xx: 0,
  status4xx: 0,
  status5xx: 0,
  totalDurationMs: 0,
};

// État de la tâche automatique qui expire les réservations.
export const expirationJob = {
  running: false,
  lastRunAt: null as Date | null,
  lastDurationMs: null as number | null,
  lastExpiredCount: null as number | null,
  lastError: null as string | null,
};

export function registerMetrics(app: FastifyInstance) {
  app.addHook("onResponse", async (request, reply) => {
    // Le suivi de la page de supervision elle-même fausserait les chiffres.
    if (request.url.startsWith("/supervision")) return;

    counters.requests += 1;
    counters.totalDurationMs += reply.elapsedTime;

    const family = Math.floor(reply.statusCode / 100);
    if (family === 2) counters.status2xx += 1;
    else if (family === 3) counters.status3xx += 1;
    else if (family === 4) counters.status4xx += 1;
    else if (family === 5) counters.status5xx += 1;
  });
}

export function getMetricsSnapshot() {
  const memory = process.memoryUsage();

  return {
    startedAt,
    uptimeSeconds: Math.round(process.uptime()),
    nodeVersion: process.version,
    memoryMb: Math.round(memory.rss / 1024 / 1024),
    requests: counters.requests,
    status2xx: counters.status2xx,
    status3xx: counters.status3xx,
    status4xx: counters.status4xx,
    status5xx: counters.status5xx,
    averageMs:
      counters.requests === 0
        ? 0
        : Math.round(counters.totalDurationMs / counters.requests),
  };
}
