import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";

type AlertVariant = "success" | "error" | "warning" | "info";

const variants = {
  success: {
    box: "border-green-200 bg-green-50 text-green-800",
    iconClass: "text-green-600",
    Icon: CircleCheck,
  },
  error: {
    box: "border-red-200 bg-red-50 text-red-700",
    iconClass: "text-red-600",
    Icon: CircleAlert,
  },
  warning: {
    box: "border-amber-200 bg-amber-50 text-amber-800",
    iconClass: "text-amber-600",
    Icon: TriangleAlert,
  },
  info: {
    box: "border-[#E5E9E4] bg-white text-[#252B27]",
    iconClass: "text-[#405C49]",
    Icon: Info,
  },
} as const;

export function Alert({
  variant,
  title,
  children,
  onClose,
}: {
  variant: AlertVariant;
  title?: string;
  children: ReactNode;
  onClose?: () => void;
}) {
  const { box, iconClass, Icon } = variants[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${box}`}
    >
      <Icon aria-hidden className={`mt-0.5 h-5 w-5 shrink-0 ${iconClass}`} />

      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        <div className={title ? "mt-0.5" : ""}>{children}</div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="shrink-0 rounded-md p-1 opacity-70 transition hover:opacity-100"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}