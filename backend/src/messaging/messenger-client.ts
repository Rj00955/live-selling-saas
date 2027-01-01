// Envoi des messages Messenger. Deux implémentations :
// - simulée : aucun accès réseau, sert au développement et aux démonstrations ;
// - réelle  : appelle la Graph API de Meta (réponse privée à un commentaire).
// Le mode se choisit par MESSENGER_MODE (simulated par défaut).

import process from "node:process";

export type SendResult =
  | { ok: true; messageId: string }
  | { ok: false; reason: string };

export interface MessengerClient {
  readonly mode: "simulated" | "live";
  sendPrivateReply(commentId: string, text: string): Promise<SendResult>;
  // Réponse publique sous le commentaire (autorisation pages_manage_engagement).
  replyToComment(commentId: string, text: string): Promise<SendResult>;
  // Message direct : possible seulement dans les 24 h qui suivent un message du client.
  sendMessage(recipientId: string, text: string): Promise<SendResult>;
}

export class SimulatedMessengerClient implements MessengerClient {
  readonly mode = "simulated" as const;

  async sendPrivateReply(commentId: string): Promise<SendResult> {
    return { ok: true, messageId: `simulated:${commentId}` };
  }

  async replyToComment(commentId: string): Promise<SendResult> {
    return { ok: true, messageId: `simulated:reply:${commentId}` };
  }

  async sendMessage(recipientId: string): Promise<SendResult> {
    return { ok: true, messageId: `simulated:${recipientId}` };
  }
}

export class GraphMessengerClient implements MessengerClient {
  readonly mode = "live" as const;

  constructor(
    private readonly pageId: string,
    private readonly accessToken: string,
    private readonly apiVersion: string,
  ) {}

  async sendPrivateReply(commentId: string, text: string): Promise<SendResult> {
    return this.post({
      recipient: { comment_id: commentId },
      message: { text },
    });
  }

  async replyToComment(commentId: string, text: string): Promise<SendResult> {
    return this.post({ message: text }, `${commentId}/comments`);
  }

  async sendMessage(recipientId: string, text: string): Promise<SendResult> {
    return this.post({
      recipient: { id: recipientId },
      messaging_type: "RESPONSE",
      message: { text },
    });
  }

  private async post(
    body: Record<string, unknown>,
    path = `${this.pageId}/messages`,
  ): Promise<SendResult> {
    const url = `https://graph.facebook.com/${this.apiVersion}/${path}`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, access_token: this.accessToken }),
        signal: AbortSignal.timeout(10_000),
      });

      const data = (await response.json().catch(() => ({}))) as {
        message_id?: string;
        id?: string;
        error?: { message?: string };
      };

      if (!response.ok) {
        return {
          ok: false,
          reason: data.error?.message ?? `HTTP ${response.status}`,
        };
      }

      return { ok: true, messageId: String(data.message_id ?? data.id ?? "") };
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : "Erreur réseau",
      };
    }
  }
}

export function createMessengerClient(
  env: Record<string, string | undefined> = process.env,
): MessengerClient {
  const mode = (env.MESSENGER_MODE ?? "simulated").trim().toLowerCase();

  if (mode === "simulated") {
    return new SimulatedMessengerClient();
  }

  if (mode === "live") {
    const pageId = env.META_PAGE_ID?.trim();
    const token = env.META_PAGE_ACCESS_TOKEN?.trim();

    if (!pageId || !token) {
      throw new Error(
        "MESSENGER_MODE=live exige META_PAGE_ID et META_PAGE_ACCESS_TOKEN.",
      );
    }

    return new GraphMessengerClient(
      pageId,
      token,
      env.META_GRAPH_VERSION?.trim() || "v25.0",
    );
  }

  throw new Error(
    `MESSENGER_MODE invalide : "${mode}" (valeurs permises : simulated, live).`,
  );
}