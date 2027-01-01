import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { auditAs } from "../monitoring/audit.js";
import { endLive, getLiveOverview, startLive } from "../services/live-service.js";

const startSchema = z.object({ title: z.string().trim().min(2).max(80) }).strict();

export const liveRoutes: FastifyPluginAsync = async (app) => {
  app.get("/live", async () => getLiveOverview());

  app.post("/live", async (request, reply) => {
    const parsed = startSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Le titre doit contenir 2 à 80 caractères." });
    }

    const session = await startLive(parsed.data.title);
    if (!session) {
      return reply.code(409).send({ error: "Un live est déjà en cours." });
    }

    await auditAs(request, "LIVE_STARTED", session.title);
    return reply.code(201).send({ success: true });
  });

  app.patch<{ Params: { id: string } }>("/live/:id/end", async (request, reply) => {
    if (!(await endLive(request.params.id))) {
      return reply.code(409).send({ error: "Ce live est déjà terminé." });
    }

    await auditAs(request, "LIVE_ENDED", request.params.id);
    return { success: true };
  });
};
