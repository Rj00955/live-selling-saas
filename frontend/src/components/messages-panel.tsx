"use client";

import { useEffect, useState } from "react";
import { API_URL, apiFetch } from "../lib/api";

interface MessageEntry {
  id: string;
  at: string;
  kind: "CONFIRMATION" | "ACKNOWLEDGEMENT" | "SELLER_ALERT" | "WAITLIST_REPLY" | "MULTIPLE_PRODUCTS_REPLY" | "OUT_OF_STOCK_REPLY" | "SHIPMENT";
  orderId: string | null;
  customerName: string | null;
  text: string;
  mode: "simulated" | "live";
}

const kinds: Record<
  MessageEntry["kind"],
  { label: string; className: string }
> = {
  CONFIRMATION: {
    label: "Confirmation envoyée",
    className: "bg-green-100 text-green-800",
  },
  ACKNOWLEDGEMENT: {
    label: "Message d'attente envoyé",
    className: "bg-blue-100 text-blue-700",
  },
  WAITLIST_REPLY: {
    label: "Réponse publique : liste d'attente",
    className: "bg-gray-100 text-gray-700",
  },
  MULTIPLE_PRODUCTS_REPLY: {
    label: "Réponse publique : un produit par commentaire",
    className: "bg-gray-100 text-gray-700",
  },
  OUT_OF_STOCK_REPLY: {
    label: "Réponse publique : rupture de stock",
    className: "bg-gray-100 text-gray-700",
  },
  SHIPMENT: {
    label: "Expédition annoncée",
    className: "bg-blue-100 text-blue-700",
  },
  SELLER_ALERT: {
    label: "Alerte vendeur : le client a répondu",
    className: "bg-amber-100 text-amber-700",
  },
};

export function MessagesPanel() {
  const [messages, setMessages] = useState<MessageEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadMessages() {
      try {
        const response = await apiFetch(`${API_URL}/messages`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message ?? data.error ?? "Impossible de charger les messages."
          );
        }

        if (!cancelled) {
          setMessages(data.messages ?? []);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de charger les messages."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMessages();
    const timer = setInterval(() => void loadMessages(), 5000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const simulated = messages.some((message) => message.mode === "simulated");

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E9E4] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-[#E5E9E4] px-6 py-5">
        <div>
          <h2 className="font-semibold text-[#252B27]">Messages Messenger</h2>
          <p className="mt-1 text-sm text-[#7B857D]">
            Confirmations, messages d&apos;attente et réponses des clients.
          </p>
        </div>

        {simulated && (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
            Mode simulation
          </span>
        )}
      </div>

      {error ? (
        <div className="p-6 text-sm text-red-700">{error}</div>
      ) : loading ? (
        <div className="p-8 text-center text-sm text-[#7B857D]">
          Chargement des messages...
        </div>
      ) : messages.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#7B857D]">
          Aucun message pour le moment. Ils apparaissent ici dès qu&apos;une
          commande est créée depuis un commentaire.
        </div>
      ) : (
        <ul className="max-h-105 divide-y divide-[#E5E9E4] overflow-y-auto">
          {messages.map((message) => (
            <li key={message.id} className="px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${kinds[message.kind].className}`}
                >
                  {kinds[message.kind].label}
                </span>
                <span className="text-sm font-medium text-[#252B27]">
                  {message.customerName || "Client Facebook"}
                </span>
                <span className="text-xs text-[#7B857D]">
                  {message.orderId && `#${message.orderId.slice(0, 8)} · `}
                  {new Date(message.at).toLocaleTimeString("fr-FR")}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-[#252B27]">
                {message.text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}