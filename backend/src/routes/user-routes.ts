import { Prisma, UserRole } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { hashPassword } from "../auth/password.js";
import { auditAs } from "../monitoring/audit.js";

// Champs renvoyés par l'API : jamais le hash du mot de passe.
const publicFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: z.enum(UserRole),
  password: z.string().min(10).max(200),
});

const updateSchema = z
  .object({
    role: z.enum(UserRole).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.role !== undefined || data.isActive !== undefined);

function hasPrismaCode(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

// Réservé à l'ADMIN : "users" est absent de la matrice d'accès (access-policy.ts).
export async function userRoutes(app: FastifyInstance) {
  app.get("/users", async () => {
    const users = await prisma.user.findMany({
      select: publicFields,
      orderBy: { createdAt: "asc" },
    });
    return { users };
  });

  app.post("/users", async (request, reply) => {
    const parsed = createSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Données invalides (mot de passe : 10 caractères minimum)",
      });
    }

    const { password, ...data } = parsed.data;

    try {
      const user = await prisma.user.create({
        data: { ...data, passwordHash: await hashPassword(password) },
        select: publicFields,
      });
      await auditAs(request, "USER_CREATED", user.email, `rôle ${user.role}`);
      return reply.code(201).send({ user });
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        return reply.code(409).send({ error: "Cet e-mail est déjà utilisé" });
      }
      throw error;
    }
  });

  app.patch<{ Params: { id: string } }>("/users/:id", async (request, reply) => {
    const parsed = updateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Données invalides" });
    }

    // Un administrateur ne peut pas se bloquer lui-même.
    if (request.params.id === request.authUser?.id) {
      return reply.code(400).send({
        error: "Vous ne pouvez pas modifier votre propre rôle ou statut",
      });
    }

    try {
      const user = await prisma.user.update({
        where: { id: request.params.id },
        data: parsed.data,
        select: publicFields,
      });
      const changes = [
        parsed.data.role !== undefined ? `rôle ${parsed.data.role}` : null,
        parsed.data.isActive !== undefined
          ? parsed.data.isActive
            ? "compte réactivé"
            : "compte désactivé"
          : null,
      ].filter(Boolean);
      await auditAs(request, "USER_UPDATED", user.email, changes.join(", "));
      return { user };
    } catch (error) {
      if (hasPrismaCode(error, "P2025")) {
        return reply.code(404).send({ error: "Membre introuvable" });
      }
      throw error;
    }
  });
}