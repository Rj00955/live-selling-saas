import type { FastifyPluginAsync } from "fastify";
import { listMessages } from "../messaging/message-log.js";

export const messageRoutes: FastifyPluginAsync = async (app) => {
  app.get("/messages", async () => ({
    success: true,
    messages: listMessages(),
  }));
};