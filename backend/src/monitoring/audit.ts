import type { FastifyRequest } from "fastify";
import { prisma } from "../config/db.js";

export type AuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "PASSWORD_CHANGED"
  | "USER_CREATED"
  | "USER_UPDATED"
  | "ORDER_CONFIRMED"
  | "ORDER_CANCELLED"
  | "RESERVATIONS_EXPIRED"
  | "SETTINGS_UPDATED"
  | "ORDER_PAID"
  | "ORDER_SHIPPED"
  | "LIVE_STARTED"
  | "LIVE_ENDED";

type AuditEntry = {
  action: AuditAction;
  actorId?: string | null;
  actorEmail?: string | null;
  target?: string | null;
  details?: string | null;
};

const clip = (value: string | null | undefined, max: number) =>
  value ? value.slice(0, max) : null;

// Ne lève jamais d'erreur : un problème de journal ne doit pas bloquer l'action.
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        actorId: clip(entry.actorId, 100),
        actorEmail: clip(entry.actorEmail, 200),
        target: clip(entry.target, 200),
        details: clip(entry.details, 300),
      },
    });
  } catch (error) {
    console.error("[AUDIT] Écriture impossible :", error);
  }
}

// Raccourci pour une action faite par la personne connectée.
export function auditAs(
  request: FastifyRequest,
  action: AuditAction,
  target?: string,
  details?: string,
) {
  return recordAudit({
    action,
    actorId: request.authUser?.id,
    actorEmail: request.authUser?.email,
    target,
    details,
  });
}
