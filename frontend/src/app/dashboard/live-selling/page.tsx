"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { API_URL, apiFetch } from "../../../lib/api";
import { useAuth } from "../../../components/auth-provider";
import { Alert } from "../../../components/alert";
import { ConfirmDialog } from "../../../components/confirm-dialog";

type Summary = {
  id: string;
  title: string;
  startedAt: string;
  endedAt: string | null;
  commentCount: number;
  orderCount: number;
  pendingCount: number;
  total: number;
};

type ActiveLive = Summary & {
  comments: { id: string; userName: string | null; message: string; createdAt: string }[];
  orders: {
    id: string;
    customerName: string | null;
    quantity: number;
    status: string;
    product: { code: string; name: string; price: number };
  }[];
};

type Overview = { active: ActiveLive | null; history: Summary[] };

const statusLabels: Record<string, string> = {
  PENDING: "En attente",
  CONFIRMED: "Confirmée",
  PAID: "Payée",
  CANCELLED: "Annulée",
};

const formatPrice = (price: number) => `${new Intl.NumberFormat("fr-FR").format(price)} Ar`;
const formatDate = (date: string) =>
  new Date(date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E9E4] bg-white">
      <h2 className="border-b border-[#E5E9E4] p-5 font-semibold text-[#252B27]">{title}</h2>
      <div className="max-h-96 overflow-y-auto">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="p-8 text-center text-sm text-[#7B857D]">{children}</p>;
}

export default function LiveSellingPage() {
  const { user } = useAuth();
  const canManage = user.role === "ADMIN" || user.role === "SELLER";

  const [data, setData] = useState<Overview | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const closeConfirm = useCallback(() => setConfirmEnd(false), []);

  const load = useCallback(async () => {
    try {
      const response = await apiFetch(`${API_URL}/live`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      setData((await response.json()) as Overview);
    } catch {
      setError("Impossible de charger les lives.");
    }
  }, []);

  useEffect(() => {
    if (!canManage) return;
    const first = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [canManage, load]);

  async function send(path: string, init: RequestInit) {
    setError("");
    setBusy(true);
    try {
      const response = await apiFetch(`${API_URL}${path}`, init);
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error ?? "Action impossible.");
      } else {
        setTitle("");
      }
      await load();
    } catch {
      setError("Serveur injoignable. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send("/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
  }

  if (!canManage) {
    return <Alert variant="info">Cette page est réservée au vendeur et à l&apos;administrateur.</Alert>;
  }

  const active = data?.active;
  const stats = [
    { label: "Commentaires reçus", value: active?.commentCount ?? 0 },
    { label: "Commandes", value: active?.orderCount ?? 0 },
    { label: "Commandes en attente", value: active?.pendingCount ?? 0 },
    { label: "Montant des commandes", value: formatPrice(active?.total ?? 0) },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#252B27]">Live Selling</h1>
        <p className="mt-2 text-sm text-[#7B857D]">
          Démarrez ici en même temps que votre live Facebook pour suivre les commandes.
        </p>
      </div>

      {error && <Alert variant="error" onClose={() => setError("")}>{error}</Alert>}

      <section className="rounded-2xl border border-[#E5E9E4] bg-white p-6">
        {!data ? (
          <p className="text-sm text-[#7B857D]">Chargement…</p>
        ) : active ? (
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-red-500" />
                <h2 className="text-lg font-semibold text-[#252B27]">{active.title}</h2>
              </div>
              <p className="mt-2 text-sm text-[#7B857D]">En cours depuis le {formatDate(active.startedAt)}</p>
            </div>
            <button type="button" disabled={busy}
              onClick={() => setConfirmEnd(true)}
              className="rounded-xl border border-red-200 px-5 py-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">
              Terminer le live
            </button>
          </div>
        ) : (
          <form onSubmit={start} className="flex flex-col gap-3 sm:flex-row">
            <input aria-label="Titre du live" placeholder="Titre du live, ex. : Vente du samedi"
              required minLength={2} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#D5DBD4] px-3 py-2 text-sm outline-none focus:border-[#405C49]" />
            <button type="submit" disabled={busy}
              className="shrink-0 rounded-xl bg-[#405C49] px-5 py-3 text-sm font-medium text-white hover:bg-[#33493a] disabled:opacity-50">
              + Démarrer un live
            </button>
          </form>
        )}
      </section>

      {active && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-[#E5E9E4] bg-white p-5">
                <p className="text-sm text-[#7B857D]">{stat.label}</p>
                <p className="mt-3 text-2xl font-bold text-[#252B27]">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card title="Commentaires en direct">
              {active.comments.length === 0 ? (
                <Empty>Aucun commentaire pour le moment.</Empty>
              ) : (
                <ul className="divide-y divide-[#E5E9E4]">
                  {active.comments.map((comment) => (
                    <li key={comment.id} className="px-5 py-3 text-sm">
                      <p className="font-medium text-[#252B27]">{comment.userName || "Client Facebook"}</p>
                      <p className="mt-1 text-[#7B857D]">{comment.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Commandes du live">
              {active.orders.length === 0 ? (
                <Empty>Aucune commande pour le moment.</Empty>
              ) : (
                <ul className="divide-y divide-[#E5E9E4]">
                  {active.orders.map((order) => (
                    <li key={order.id} className="flex justify-between gap-3 px-5 py-3 text-sm">
                      <div>
                        <p className="font-medium text-[#252B27]">{order.customerName || "Client Facebook"}</p>
                        <p className="mt-1 text-[#7B857D]">
                          {order.quantity} x {order.product.name} ({order.product.code})
                        </p>
                      </div>
                      <p className="text-[#7B857D]">{statusLabels[order.status] ?? order.status}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmEnd && Boolean(active)}
        variant="danger"
        title="Terminer ce live ?"
        message={`Le live « ${active?.title ?? ""} » sera clôturé et ajouté à l'historique.`}
        confirmLabel="Terminer le live"
        cancelLabel="Continuer le live"
        onConfirm={() => {
          closeConfirm();
          if (active) void send(`/live/${active.id}/end`, { method: "PATCH" });
        }}
        onCancel={closeConfirm}
      />

      <Card title="Historique des lives">
        {!data || data.history.length === 0 ? (
          <Empty>Aucun live terminé.</Empty>
        ) : (
          <ul className="divide-y divide-[#E5E9E4]">
            {data.history.map((live) => (
              <li key={live.id} className="flex flex-col justify-between gap-2 px-5 py-4 text-sm sm:flex-row">
                <div>
                  <p className="font-medium text-[#252B27]">{live.title}</p>
                  <p className="mt-1 text-[#7B857D]">{formatDate(live.startedAt)}</p>
                </div>
                <p className="text-[#405C49]">
                  {live.commentCount} commentaire(s) · {live.orderCount} commande(s) · {formatPrice(live.total)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
