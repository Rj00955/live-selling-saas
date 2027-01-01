"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { apiFetch } from "../lib/api";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface WaitlistEntry {
  id: string;
  rank: number;
  customerName: string | null;
  quantity: number;
  createdAt: string;
  product: { code: string; name: string };
  variant: { size: string | null; color: string | null } | null;
}

// `refreshSignal` change à chaque rechargement des commandes : la liste suit.
export function WaitlistPanel({ refreshSignal }: { refreshSignal: unknown }) {
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await apiFetch(`${API_URL}/waitlist`);
        if (!response.ok) throw new Error();
        const data = await response.json();

        if (!cancelled) {
          setEntries(data.entries ?? []);
          setError("");
        }
      } catch {
        if (!cancelled) {
          setError("Impossible de charger la liste d'attente.");
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [refreshSignal]);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E9E4] bg-white shadow-sm">
      <div className="border-b border-[#E5E9E4] px-6 py-5">
        <h2 className="font-semibold text-[#252B27]">Liste d&apos;attente</h2>
        <p className="mt-1 text-sm text-[#7B857D]">
          {entries.length} client(s) en attente de stock
        </p>
      </div>

      {error ? (
        <p className="p-6 text-sm text-red-700">{error}</p>
      ) : entries.length === 0 ? (
        <div className="p-12 text-center">
          <Users aria-hidden className="mx-auto h-10 w-10 text-[#7B857D]" />
          <p className="mt-3 font-medium text-[#252B27]">
            Aucun client en attente
          </p>
          <p className="mt-1 text-sm text-[#7B857D]">
            Les clients en rupture de stock apparaîtront ici.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F8F9F7] text-xs uppercase tracking-wide text-[#7B857D]">
              <tr>
                <th className="px-4 py-3 font-medium">Rang</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Produit</th>
                <th className="px-4 py-3 font-medium">Quantité</th>
                <th className="px-4 py-3 font-medium">Depuis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9E4] text-sm text-[#252B27]">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-3">{entry.rank}</td>
                  <td className="px-4 py-3">
                    {entry.customerName || "Client Facebook"}
                  </td>
                  <td className="px-4 py-3">
                    {[
                      `${entry.product.code} · ${entry.product.name}`,
                      entry.variant?.size,
                      entry.variant?.color,
                    ]
                      .filter(Boolean)
                      .join(" / ")}
                  </td>
                  <td className="px-4 py-3">{entry.quantity}</td>
                  <td className="px-4 py-3 text-xs text-[#7B857D]">
                    {new Intl.DateTimeFormat("fr-FR", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(entry.createdAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
