// Lecture des messages Messenger reçus par le webhook (champ `messaging` d'une
// entrée). Fichier sans dépendance : il se teste seul.

export type InboundMessage = {
  senderId: string;
  messageId: string;
  text: string;
};

// Renvoie uniquement les messages texte écrits par un client. Sont ignorés :
// - les « échos » (messages envoyés par la Page elle-même, sinon boucle infinie) ;
// - les messages dont l'expéditeur est la Page ;
// - les événements sans message (lecture, livraison, etc.) et sans texte.
export function extractInboundMessages(entry: unknown): InboundMessage[] {
  if (typeof entry !== "object" || entry === null) return [];

  const { id: pageId, messaging } = entry as {
    id?: unknown;
    messaging?: unknown;
  };

  if (!Array.isArray(messaging)) return [];

  const result: InboundMessage[] = [];

  for (const event of messaging) {
    const senderId = event?.sender?.id;
    const message = event?.message;

    if (typeof senderId !== "string" || !message) continue;
    if (message.is_echo === true) continue;
    if (pageId !== undefined && String(pageId) === senderId) continue;
    if (typeof message.mid !== "string" || typeof message.text !== "string") {
      continue;
    }

    result.push({ senderId, messageId: message.mid, text: message.text });
  }

  return result;
}