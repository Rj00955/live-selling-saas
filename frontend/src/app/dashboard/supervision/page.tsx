"use client";

import { useEffect, useState } from "react";
import { API_URL, apiFetch } from "../../../lib/api";
import { useAuth } from "../../../components/auth-provider";
import { Alert } from "../../../components/alert";

type Level = "ok" | "warning" | "error";

type AuditEntry = {
  id: string;
  createdAt: string;
  action: string;
  actorEmail: string | null;
  target: string | null;
  details: string | null;
};

type Supervision = {
  checkedAt: string;
  alerts: { level: "warning" | "error"; message: string }[];
  components: {
    server: { status: Level };
    database: { status: Level; latencyMs: number | null };
    expirationJob: {
      status: Level;
      lastRunAt: string | null;
      lastDurationMs: number | null;
      lastExpiredCount: number | null;
    };
    messenger: { mode: "simulated" | "live" };
  };
  metrics: {
    startedAt: string;
    uptimeSeconds: number;
    nodeVersion: string;
    memoryMb: number;
    requests: number;
    status2xx: number;
    status3xx: number;
    status4xx: number;
    status5xx: number;
    averageMs: number;
  };
  activity: { failedLogins15m: number; pendingOrders: number; waitingWaitlist: number };
  audit: AuditEntry[];
};

const REFRESH_MS = 15_000;

const actionLabels: Record<string, string> = {
  LOGIN_SUCCESS: "Connexion réussie",
  LOGIN_FAILED: "Connexion échouée",
  PASSWORD_CHANGED: "Mot de passe modifié",
  USER_CREATED: "Membre ajouté",
  USER_UPDATED: "Membre modifié",
  ORDER_CONFIRMED: "Commande confirmée",
  ORDER_CANCELLED: "Commande annulée",
  RESERVATIONS_EXPIRED: "Réservations expirées",
  SETTINGS_UPDATED: "Paramètre modifié",
  ORDER_PAID: "Commande payée",
  ORDER_SHIPPED: "Commande expédiée",
  LIVE_STARTED: "Live démarré",
  LIVE_ENDED: "Live terminé",
};

const statusStyle: Record<Level, { label: string; dot: string }> = {
  ok: { label: "Opérationnel", dot: "bg-green-500" },
  warning: { label: "À surveiller", dot: "bg-amber-500" },
  error: { label: "En panne", dot: "bg-red-500" },
};

function formatDuration(seconds: number) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min ${seconds % 60} s`;
}

function formatTime(value: string | null) {
  if (!value) return "Jamais";
  return new Date(value).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function StatusCard({
  title,
  status,
  lines,
  badge,
}: {
  title: string;
  status?: Level;
  lines: string[];
  badge?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E5E9E4] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#252B27]">{title}</h3>
        {status ? (
          <span className="inline-flex items-center gap-2 text-xs text-[#252B27]">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${statusStyle[status].dot}`} />
            {statusStyle[status].label}
          </span>
        ) : (
          <span className="rounded-full bg-[#E8EFE9] px-2.5 py-1 text-xs font-medium text-[#405C49]">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-3 space-y-1 text-sm text-[#7B857D]">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-[#E5E9E4] bg-white p-5">
      <p className="text-xs uppercase tracking-wide text-[#7B857D]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[#252B27]">{value}</p>
    </div>
  );
}

export default function SupervisionPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "ADMIN";
  const [data, setData] = useState<Supervision | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    async function load() {
      try {
        const response = await apiFetch(`${API_URL}/supervision`, { cache: "no-store" });
        if (!response.ok) throw new Error("Impossible de charger la supervision.");
        const json = (await response.json()) as Supervision;
        if (!cancelled) {
          setData(json);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Serveur injoignable.");
        }
      }
    }

    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isAdmin]);

  if (!isAdmin) {
    return <Alert variant="warning">Cette page est réservée à l&apos;administrateur.</Alert>;
  }

  const c = data?.components;
  const m = data?.metrics;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#252B27]">Supervision</h2>
        <p className="mt-2 text-sm text-[#7B857D]">
          État du système et journal d&apos;audit. Actualisation toutes les {REFRESH_MS / 1000} secondes
          {data && ` · dernière mesure à ${formatTime(data.checkedAt)}`}.
        </p>
      </div>

      {error && (
        <Alert variant="error" title="Serveur injoignable ou en erreur">
          {error} Les informations affichées peuvent être anciennes.
        </Alert>
      )}

      {data?.alerts.map((alert) => (
        <Alert key={alert.message} variant={alert.level === "error" ? "error" : "warning"}>
          {alert.message}
        </Alert>
      ))}

      {data && data.alerts.length === 0 && !error && (
        <Alert variant="success">Aucune alerte : tous les composants fonctionnent normalement.</Alert>
      )}

      {data && c && m && (
        <>
          <section aria-label="Composants" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatusCard
              title="Serveur"
              status={c.server.status}
              lines={[`En marche depuis ${formatDuration(m.uptimeSeconds)}`, `Mémoire : ${m.memoryMb} Mo`]}
            />
            <StatusCard
              title="Base de données"
              status={c.database.status}
              lines={[c.database.latencyMs === null ? "Ne répond pas" : `Réponse en ${c.database.latencyMs} ms`]}
            />
            <StatusCard
              title="Expiration des réservations"
              status={c.expirationJob.status}
              lines={[
                `Dernière exécution : ${formatTime(c.expirationJob.lastRunAt)}`,
                `Réservations expirées : ${c.expirationJob.lastExpiredCount ?? 0}`,
              ]}
            />
            <StatusCard
              title="Messenger"
              badge={c.messenger.mode === "live" ? "Réel" : "Simulation"}
              lines={[
                c.messenger.mode === "live"
                  ? "Messages envoyés via Meta"
                  : "Aucun message réel n'est envoyé",
              ]}
            />
          </section>

          <section aria-label="Indicateurs" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Requêtes (depuis le démarrage)" value={m.requests} />
            <Metric label="Erreurs client (4xx)" value={m.status4xx} />
            <Metric label="Erreurs serveur (5xx)" value={m.status5xx} />
            <Metric label="Temps de réponse moyen" value={`${m.averageMs} ms`} />
            <Metric label="Échecs de connexion (15 min)" value={data.activity.failedLogins15m} />
            <Metric label="Commandes en attente" value={data.activity.pendingOrders} />
            <Metric label="Clients en liste d'attente" value={data.activity.waitingWaitlist} />
            <Metric label="Requêtes réussies (2xx)" value={m.status2xx} />
          </section>

          <section aria-label="Journal d'audit">
            <h3 className="mb-3 text-base font-semibold text-[#252B27]">Journal d&apos;audit</h3>
            {data.audit.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E9E4] bg-white p-8 text-center text-sm text-[#7B857D]">
                Aucun événement enregistré pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#E5E9E4] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E9E4] text-xs uppercase tracking-wide text-[#7B857D]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Date</th>
                      <th className="px-5 py-3 font-medium">Événement</th>
                      <th className="px-5 py-3 font-medium">Auteur</th>
                      <th className="px-5 py-3 font-medium">Détail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.audit.map((entry) => (
                      <tr key={entry.id} className="border-b border-[#E5E9E4] last:border-0">
                        <td className="whitespace-nowrap px-5 py-3 text-[#7B857D]">{formatTime(entry.createdAt)}</td>
                        <td className={`px-5 py-3 font-medium ${entry.action === "LOGIN_FAILED" ? "text-red-700" : "text-[#252B27]"}`}>
                          {actionLabels[entry.action] ?? entry.action}
                        </td>
                        <td className="px-5 py-3 text-[#252B27]">{entry.actorEmail ?? "—"}</td>
                        <td className="px-5 py-3 text-[#7B857D]">
                          {[entry.target, entry.details].filter(Boolean).join(" · ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {!data && !error && (
        <div className="rounded-2xl border border-[#E5E9E4] bg-white p-8 text-center text-sm text-[#7B857D]">
          Chargement de la supervision...
        </div>
      )}
    </div>
  );
}
