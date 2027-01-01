"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { API_URL, apiFetch } from "../../../lib/api";
import { useAuth } from "../../../components/auth-provider";
import { Alert } from "../../../components/alert";

const appVersion = "1.0";

type SettingsData = {
  reservationHours: number;
  outOfStockPolicy: "WAITLIST" | "REFUSE";
  purchaseKeywords: string[];
  shop: { name: string };
  integration: {
    messengerMode: "simulated" | "live";
    webhookConfigured: boolean;
    pageConfigured: boolean;
  };
  application: { environment: string; database: string | null };
};

const roleLabels = {
  ADMIN: "Administrateur",
  SELLER: "Vendeur",
  STOCK_MANAGER: "Gestionnaire de stock",
} as const;

const roleRights = {
  ADMIN:
    "Accès complet : produits, commandes, clients, équipe et supervision.",
  SELLER:
    "Consultation des produits et des clients, gestion des commandes (confirmer ou annuler) et messages Messenger.",
  STOCK_MANAGER:
    "Création et modification des produits, consultation des commandes.",
} as const;

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E9E4] bg-white">
      <div className="border-b border-[#E5E9E4] px-6 py-5">
        <h3 className="font-semibold text-[#252B27]">{title}</h3>
        <p className="mt-1 text-sm text-[#7B857D]">{subtitle}</p>
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-[#E5E9E4] py-3 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <p className="text-sm font-medium text-[#252B27]">{label}</p>
      <div className="text-sm text-[#7B857D]">{children}</div>
    </div>
  );
}

function Badge({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        ok ? "bg-green-50 text-green-800" : "bg-[#F0F3EF] text-[#526456]"
      }`}
    >
      {ok ? yes : no}
    </span>
  );
}

const fieldClass =
  "w-full rounded-lg border border-[#D5DBD4] bg-white px-3 py-2 text-sm outline-none focus:border-[#405C49]";

export default function SettingsPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loadError, setLoadError] = useState("");

  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [hours, setHours] = useState("24");
  const [saving, setSaving] = useState(false);
  const [hoursError, setHoursError] = useState("");
  const [hoursSuccess, setHoursSuccess] = useState("");

  const [policy, setPolicy] = useState("WAITLIST");
  const [policyError, setPolicyError] = useState("");
  const [policySuccess, setPolicySuccess] = useState("");

  const [keywords, setKeywords] = useState("");
  const [keywordsError, setKeywordsError] = useState("");
  const [keywordsSuccess, setKeywordsSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;

    apiFetch(`${API_URL}/settings`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = (await response.json()) as SettingsData;
        if (!cancelled) {
          setSettings(data);
          setHours(String(data.reservationHours ?? 24));
          setPolicy(data.outOfStockPolicy ?? "WAITLIST");
          setKeywords((data.purchaseKeywords ?? []).join(", "));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError("Impossible de charger les informations de la plateforme.");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (form.next !== form.confirm) {
      setError("La confirmation ne correspond pas au nouveau mot de passe.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch(`${API_URL}/auth/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: form.current, newPassword: form.next }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 429) {
        setError("Trop de tentatives. Réessayez dans une minute.");
      } else if (!response.ok) {
        setError(data.error ?? "Impossible de modifier le mot de passe.");
      } else {
        setForm({ current: "", next: "", confirm: "" });
        setSuccess("Votre mot de passe a été modifié.");
      }
    } catch {
      setError("Serveur injoignable. Réessayez dans un instant.");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveHours(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHoursError("");
    setHoursSuccess("");
    setSaving(true);
    try {
      const response = await apiFetch(`${API_URL}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationHours: Number(hours) }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setHoursError(data.error ?? "Impossible d'enregistrer le délai.");
      } else {
        setHoursSuccess(`Délai enregistré : ${data.reservationHours} h.`);
      }
    } catch {
      setHoursError("Serveur injoignable. Réessayez dans un instant.");
    } finally {
      setSaving(false);
    }
  }

  async function savePolicy(next: string) {
    const previous = policy;
    setPolicy(next);
    setPolicyError("");
    setPolicySuccess("");
    try {
      const response = await apiFetch(`${API_URL}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outOfStockPolicy: next }),
      });
      if (!response.ok) throw new Error();
      setPolicySuccess("Choix enregistré.");
    } catch {
      setPolicy(previous);
      setPolicyError("Impossible d'enregistrer le choix.");
    }
  }

  async function saveKeywords(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setKeywordsError("");
    setKeywordsSuccess("");
    const list = keywords.split(",").map((word) => word.trim()).filter(Boolean);

    try {
      const response = await apiFetch(`${API_URL}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purchaseKeywords: list }),
      });
      if (!response.ok) throw new Error();
      setKeywordsSuccess("Mots-clés enregistrés.");
    } catch {
      setKeywordsError("Enregistrement impossible. 20 mots au maximum, de 2 à 30 lettres, sans chiffres.");
    }
  }

  const integration = settings?.integration;

  return (
    <div className="space-y-7">
      <div>
        <p className="text-sm text-[#7B857D]">Configuration</p>
        <h2 className="mt-1 text-2xl font-semibold text-[#252B27]">Paramètres</h2>
        <p className="mt-2 text-sm text-[#7B857D]">
          Votre compte et l&apos;état de la plateforme Tiako Live.
        </p>
      </div>

      <Section title="Mon profil" subtitle="Les informations de votre compte.">
        <Row label="Nom">{user.name}</Row>
        <Row label="Adresse e-mail">{user.email}</Row>
        <Row label="Rôle">
          <span className="rounded-lg bg-[#F0F3EF] px-3 py-1.5 text-xs font-medium text-[#405C49]">
            {roleLabels[user.role]}
          </span>
        </Row>
        <div className="mt-4 rounded-xl border border-[#E5E9E4] bg-[#F8F9F7] p-4">
          <p className="text-sm font-medium text-[#405C49]">Vos droits d&apos;accès</p>
          <p className="mt-2 text-xs leading-6 text-[#7B857D]">{roleRights[user.role]}</p>
        </div>
      </Section>

      <Section title="Changer mon mot de passe" subtitle="Minimum 10 caractères. Choisissez-en un que vous n'utilisez pas ailleurs.">
        <form onSubmit={changePassword} className="max-w-md space-y-3">
          {error && <Alert variant="error" onClose={() => setError("")}>{error}</Alert>}
          {success && <Alert variant="success" onClose={() => setSuccess("")}>{success}</Alert>}

          <input type="password" aria-label="Mot de passe actuel" placeholder="Mot de passe actuel"
            autoComplete="current-password" required maxLength={200}
            value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} className={fieldClass} />
          <input type="password" aria-label="Nouveau mot de passe" placeholder="Nouveau mot de passe"
            autoComplete="new-password" required minLength={10} maxLength={200}
            value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} className={fieldClass} />
          <input type="password" aria-label="Confirmer le nouveau mot de passe" placeholder="Confirmer le nouveau mot de passe"
            autoComplete="new-password" required minLength={10} maxLength={200}
            value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} className={fieldClass} />

          <button type="submit" disabled={submitting}
            className="rounded-lg bg-[#405C49] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#33493a] disabled:opacity-60">
            {submitting ? "Modification…" : "Modifier le mot de passe"}
          </button>
        </form>
      </Section>

      <Section title="Boutique" subtitle="Informations générales de votre espace vendeur.">
        <Row label="Nom de la boutique">{settings?.shop.name ?? "…"}</Row>
        <Row label="Nom de la plateforme">Tiako Live</Row>
      </Section>

      {user.role === "ADMIN" && (
        <>
        <Section title="Réservations" subtitle="Durée pendant laquelle un article reste réservé au client, de 24 à 48 heures.">
          <form onSubmit={saveHours} className="max-w-md space-y-3">
            {hoursError && <Alert variant="error" onClose={() => setHoursError("")}>{hoursError}</Alert>}
            {hoursSuccess && <Alert variant="success" onClose={() => setHoursSuccess("")}>{hoursSuccess}</Alert>}

            <input type="number" aria-label="Délai de réservation en heures" min={24} max={48} step={1} required
              disabled={!settings || user.role !== "ADMIN"}
              value={hours} onChange={(e) => setHours(e.target.value)} className={fieldClass} />
            <p className="text-xs text-[#7B857D]">
              S&apos;applique aux nouvelles réservations. Les réservations en cours gardent leur délai.
            </p>

            {user.role === "ADMIN" && (
              <button type="submit" disabled={saving || !settings}
                className="rounded-lg bg-[#405C49] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#33493a] disabled:opacity-60">
                {saving ? "Enregistrement…" : "Enregistrer le délai"}
              </button>
            )}
          </form>
        </Section>

        <Section title="Mots-clés d'achat" subtitle="Mots qui déclenchent une commande, en plus de Haka, JP, Je prends, etc.">
          <form onSubmit={saveKeywords} className="max-w-md space-y-3">
            {keywordsError && <Alert variant="error" onClose={() => setKeywordsError("")}>{keywordsError}</Alert>}
            {keywordsSuccess && <Alert variant="success" onClose={() => setKeywordsSuccess("")}>{keywordsSuccess}</Alert>}

            <input type="text" aria-label="Mots-clés supplémentaires, séparés par des virgules"
              placeholder="Exemple : mividy, alako" disabled={!settings || user.role !== "ADMIN"}
              value={keywords} onChange={(e) => setKeywords(e.target.value)} className={fieldClass} />
            <p className="text-xs text-[#7B857D]">Séparez les mots par des virgules.</p>

            {user.role === "ADMIN" && (
              <button type="submit" disabled={!settings}
                className="rounded-lg bg-[#405C49] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#33493a] disabled:opacity-60">
                Enregistrer les mots-clés
              </button>
            )}
          </form>
        </Section>
        </>
      )}

      {(user.role === "ADMIN" || user.role === "STOCK_MANAGER") && (
        <Section title="Rupture de stock" subtitle="Que faire quand un client commande un article qui manque.">
          <div className="max-w-md space-y-3">
            {policyError && <Alert variant="error" onClose={() => setPolicyError("")}>{policyError}</Alert>}
            {policySuccess && <Alert variant="success" onClose={() => setPolicySuccess("")}>{policySuccess}</Alert>}

            <select aria-label="En cas de rupture de stock" value={policy}
              disabled={!settings}
              onChange={(e) => void savePolicy(e.target.value)} className={fieldClass}>
              <option value="WAITLIST">Mettre le client en liste d&apos;attente</option>
              <option value="REFUSE">Refuser la commande</option>
            </select>
            <p className="text-xs text-[#7B857D]">
              Les clients déjà en liste d&apos;attente gardent leur place.
            </p>
          </div>
        </Section>
      )}

      <Section title="Intégration Facebook et Messenger" subtitle="État réel de la connexion, relevé sur le serveur.">
        {loadError && <Alert variant="error">{loadError}</Alert>}
        {integration && (
          <>
            <Row label="Envoi des messages Messenger">
              <Badge ok={integration.messengerMode === "live"} yes="Réel" no="Simulation" />
            </Row>
            <Row label="Réception des commentaires (webhook)">
              <Badge ok={integration.webhookConfigured} yes="Configuré" no="Non configuré" />
            </Row>
            <Row label="Page Facebook connectée">
              <Badge ok={integration.pageConfigured} yes="Configurée" no="Non configurée" />
            </Row>
            <div className="mt-4 rounded-xl border border-[#E5E9E4] bg-[#F8F9F7] p-4">
              <p className="text-sm font-medium text-[#405C49]">À savoir</p>
              <p className="mt-2 text-xs leading-6 text-[#7B857D]">
                {integration.messengerMode === "live"
                  ? "Les messages sont envoyés aux clients via Meta."
                  : "En mode simulation, aucun message réel n'est envoyé aux clients."}{" "}
                Les clés de connexion ne sont jamais affichées et ne sont pas modifiables depuis cette page.
              </p>
            </div>
          </>
        )}
        {!integration && !loadError && <p className="text-sm text-[#7B857D]">Chargement…</p>}
      </Section>

      <Section title="Application" subtitle="Détails de la version en cours d'utilisation.">
        <Row label="Version">
          <span className="rounded-lg bg-[#F0F3EF] px-3 py-1.5 text-xs font-medium text-[#405C49]">{appVersion}</span>
        </Row>
        <Row label="Environnement">
          {settings ? (settings.application.environment === "production" ? "Production" : "Développement") : "…"}
        </Row>
        {settings?.application.database && <Row label="Base de données">{settings.application.database}</Row>}
      </Section>
    </div>
  );
}
