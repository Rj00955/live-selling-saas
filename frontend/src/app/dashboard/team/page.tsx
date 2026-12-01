"use client";

import { useEffect, useState, type FormEvent } from "react";
import { API_URL, apiFetch, type AuthUser } from "../../../lib/api";
import { useAuth } from "../../../components/auth-provider";
import { Alert } from "../../../components/alert";
import { ConfirmDialog } from "../../../components/confirm-dialog";

type Role = AuthUser["role"];
type Member = AuthUser & { isActive: boolean };
type Change = { member: Member; data: { role?: Role; isActive?: boolean }; message: string };

const roleLabels: Record<Role, string> = {
  ADMIN: "Administrateur",
  SELLER: "Vendeur",
  STOCK_MANAGER: "Gestionnaire de stock",
};
const roles = Object.keys(roleLabels) as Role[];
const emptyForm = { name: "", email: "", role: "SELLER" as Role, password: "" };
const fieldClass = "w-full rounded-lg border border-[#D5DBD4] bg-white px-3 py-2 text-sm outline-none focus:border-[#405C49]";

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await apiFetch(`${API_URL}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Une erreur est survenue");
  return data as T;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Une erreur est survenue");

export default function TeamPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "ADMIN";
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [change, setChange] = useState<Change | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    request<{ users: Member[] }>("/users")
      .then((data) => {
        if (!cancelled) setMembers(data.users);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const data = await request<{ user: Member }>("/users", "POST", form);
      setMembers((list) => [...list, data.user]);
      setForm(emptyForm);
      setSuccess(`${data.user.name} a été ajouté à l'équipe.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function applyChange() {
    if (!change) return;
    const { member, data } = change;
    setChange(null);
    setError("");
    setSuccess("");

    try {
      const result = await request<{ user: Member }>(`/users/${member.id}`, "PATCH", data);
      setMembers((list) => list.map((m) => (m.id === result.user.id ? result.user : m)));
      setSuccess("Modification enregistrée.");
    } catch (err) {
      setError(errorText(err));
    }
  }

  if (!isAdmin) {
    return <Alert variant="warning">Cette page est réservée à l&apos;administrateur.</Alert>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#252B27]">Équipe</h2>
        <p className="mt-2 text-sm text-[#7B857D]">Gérez les comptes et les rôles de votre équipe.</p>
      </div>

      {error && <Alert variant="error" onClose={() => setError("")}>{error}</Alert>}
      {success && <Alert variant="success" onClose={() => setSuccess("")}>{success}</Alert>}

      <form onSubmit={addMember} className="rounded-2xl border border-[#E5E9E4] bg-white p-5">
        <h3 className="mb-4 text-base font-semibold text-[#252B27]">Ajouter un membre</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label="Nom" placeholder="Nom" required minLength={2} maxLength={100}
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={fieldClass} />
          <input aria-label="Adresse e-mail" placeholder="Adresse e-mail" type="email" required autoComplete="off"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={fieldClass} />
          <select aria-label="Rôle" value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className={fieldClass}>
            {roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
          </select>
          <input aria-label="Mot de passe provisoire" placeholder="Mot de passe provisoire (10 caractères min.)"
            type="password" required minLength={10} maxLength={200} autoComplete="new-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={fieldClass} />
        </div>
        <button type="submit" disabled={submitting}
          className="mt-4 rounded-lg bg-[#405C49] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#33493a] disabled:opacity-60">
          {submitting ? "Ajout…" : "Ajouter"}
        </button>
      </form>

      {loading ? (
        <div className="rounded-2xl border border-[#E5E9E4] bg-white p-8 text-center text-sm text-[#7B857D]">
          Chargement de l&apos;équipe...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E5E9E4] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E9E4] text-xs uppercase tracking-wide text-[#7B857D]">
              <tr>
                <th className="px-5 py-3 font-medium">Membre</th>
                <th className="px-5 py-3 font-medium">Rôle</th>
                <th className="px-5 py-3 font-medium">Statut</th>
                <th className="px-5 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const self = member.id === user.id;
                return (
                  <tr key={member.id} className="border-b border-[#E5E9E4] last:border-0">
                    <td className="px-5 py-4">
                      <p className="font-medium text-[#252B27]">{member.name}{self && " (vous)"}</p>
                      <p className="text-[#7B857D]">{member.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <select aria-label={`Rôle de ${member.name}`} value={member.role} disabled={self}
                        onChange={(e) => {
                          const role = e.target.value as Role;
                          setChange({ member, data: { role }, message: `${member.name} deviendra « ${roleLabels[role]} ».` });
                        }}
                        className={`${fieldClass} min-w-48 disabled:opacity-60`}>
                        {roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
                      </select>
                    </td>
                    <td className="px-5 py-4 text-[#252B27]">{member.isActive ? "Actif" : "Désactivé"}</td>
                    <td className="px-5 py-4">
                      {!self && (
                        <button type="button"
                          onClick={() => setChange({
                            member,
                            data: { isActive: !member.isActive },
                            message: member.isActive
                              ? `${member.name} ne pourra plus se connecter.`
                              : `${member.name} pourra de nouveau se connecter.`,
                          })}
                          className="rounded-lg border border-[#D5DBD4] px-3 py-2 text-sm text-[#405C49] hover:bg-[#F0F3EF]">
                          {member.isActive ? "Désactiver" : "Réactiver"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={change !== null}
        title="Confirmer la modification"
        message={change?.message ?? ""}
        confirmLabel="Confirmer"
        variant={change?.data.isActive === false ? "danger" : "default"}
        onConfirm={applyChange}
        onCancel={() => setChange(null)}
      />
    </div>
  );
}
