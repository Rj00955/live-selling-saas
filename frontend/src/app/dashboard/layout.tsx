"use client";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  UserCog,
  Users,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { AuthProvider, useAuth } from "../../components/auth-provider";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
};

const navItems: NavItem[] = [
  { label: "Vue d'ensemble", href: "/dashboard", icon: LayoutDashboard },
  { label: "Live Selling", href: "/dashboard/live-selling", icon: Video },
  { label: "Commandes", href: "/dashboard/orders", icon: ClipboardList },
  { label: "Produits & Stock", href: "/dashboard/products", icon: Package },
  { label: "Clients", href: "/dashboard/customers", icon: Users },
  { label: "Équipe", href: "/dashboard/team", icon: UserCog, adminOnly: true },
  { label: "Supervision", href: "/dashboard/supervision", icon: Activity, adminOnly: true },
  { label: "Paramètres", href: "/dashboard/settings", icon: Settings },
];

const pageTitles: Record<string, string> = {
  "/dashboard": "Vue d'ensemble",
  "/dashboard/live-selling": "Live Selling",
  "/dashboard/orders": "Commandes",
  "/dashboard/products": "Produits & Stock",
  "/dashboard/customers": "Clients",
  "/dashboard/team": "Équipe",
  "/dashboard/supervision": "Supervision",
  "/dashboard/settings": "Paramètres",
};

const roleLabels = {
  ADMIN: "Administrateur",
  SELLER: "Vendeur",
  STOCK_MANAGER: "Gestionnaire de stock",
} as const;

function Sidebar({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  const { user } = useAuth();
  const visibleItems = navItems.filter(
    (item) => !item.adminOnly || user.role === "ADMIN",
  );

  return (
    <aside className="flex h-full w-62.5 shrink-0 flex-col bg-[#202923] text-white">
      <div className="flex h-20.5 items-center gap-3 border-b border-white/10 px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#405C49] text-lg font-bold">
          T
        </div>

        <div>
          <p className="text-lg font-bold tracking-wide">Tiako Live</p>
          <p className="text-xs text-white/50">Gestion des ventes</p>
        </div>
      </div>

      <div className="px-5 pt-8">
        <p className="mb-4 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">
          Menu principal
        </p>

        <nav className="space-y-1.5">
          {visibleItems.map((item) => {
            const ItemIcon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors ${
                  active
                    ? "bg-[#405C49] font-semibold text-white"
                    : "text-white/65 hover:bg-white/10 hover:text-white"
                }`}
              >
                <ItemIcon aria-hidden className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto border-t border-white/10 p-5">
        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-sm font-medium">Tiako dia Tiako</p>
          <p className="mt-1 text-xs leading-5 text-white/45">
            Plateforme de vente en direct
          </p>
        </div>

        <p className="mt-5 text-center text-[10px] text-white/30">
          Tiako Live · Version 1.0
        </p>
      </div>
    </aside>
  );
}

function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const title = pageTitles[pathname] ?? "Tiako Live";

  return (
    <div className="min-h-screen bg-[#F5F6F4]">
      {/* Sidebar desktop */}
      <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
        <Sidebar pathname={pathname} />
      </div>

      {/* Sidebar mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/50"
          />

          <div className="relative z-10 h-full w-67.5 max-w-[85vw]">
            <div className="absolute right-3 top-3 z-20">
              <button
                type="button"
                aria-label="Fermer le menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-2 text-white hover:bg-white/10"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>

            <Sidebar
              pathname={pathname}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Contenu principal */}
      <div className="min-h-screen lg:ml-62.5">
        <header className="sticky top-0 z-20 flex h-18 items-center justify-between border-b border-[#E5E9E4] bg-white px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Ouvrir le menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-[#405C49] transition-colors hover:bg-[#F0F3EF] lg:hidden"
            >
              <Menu aria-hidden className="h-5 w-5" />
            </button>

            <div>
              <h1 className="text-lg font-semibold text-[#252B27]">
                {title}
              </h1>
              <p className="hidden text-xs text-[#7B857D] sm:block">
                Bienvenue sur votre espace de gestion
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-[#252B27]">
                {user.name}
              </p>
              <p className="text-xs text-[#7B857D]">
                {roleLabels[user.role]}
              </p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DCE9DF] text-sm font-bold text-[#405C49]">
              {user.name.slice(0, 2).toUpperCase()}
            </div>

            <button
              type="button"
              onClick={signOut}
              aria-label="Déconnexion"
              className="inline-flex items-center gap-2 rounded-lg border border-[#D5DBD4] px-3 py-2 text-sm text-[#405C49] transition-colors hover:bg-[#F0F3EF]"
            >
              <LogOut aria-hidden className="h-4 w-4" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-360 p-5 sm:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F6F4] text-sm text-[#7B857D]">
          Chargement…
        </div>
      }
    >
      <AuthProvider>
        <DashboardShell>{children}</DashboardShell>
      </AuthProvider>
    </Suspense>
  );
}