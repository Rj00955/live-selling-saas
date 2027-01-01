// Mémoire des messages Messenger envoyés ou reçus, pour l'affichage de démo.
// Elle vit dans le processus : elle est perdue au redémarrage du backend.

export type MessageKind = "CONFIRMATION" | "ACKNOWLEDGEMENT" | "SELLER_ALERT" | "WAITLIST_REPLY" | "MULTIPLE_PRODUCTS_REPLY" | "OUT_OF_STOCK_REPLY" | "SHIPMENT";

export type MessageEntry = {
  id: string;
  at: string;
  kind: MessageKind;
  orderId: string | null; // null : client en liste d'attente, pas encore de commande
  customerName: string | null;
  // Confirmation et accusé : texte envoyé au client.
  // Alerte vendeur : texte écrit par le client.
  text: string;
  mode: "simulated" | "live";
};

const MAX_ENTRIES = 200;
const entries: MessageEntry[] = [];
let counter = 0;

export function recordMessage(
  entry: Omit<MessageEntry, "id" | "at">,
): MessageEntry {
  counter += 1;
  const saved: MessageEntry = {
    ...entry,
    id: `msg-${counter}`,
    at: new Date().toISOString(),
  };

  entries.push(saved);
  if (entries.length > MAX_ENTRIES) entries.shift();

  return saved;
}

// Du plus récent au plus ancien.
export function listMessages(): MessageEntry[] {
  return [...entries].reverse();
}