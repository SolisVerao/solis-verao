"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useCart } from "@/context/CartContext";

export function ToastContainer() {
  const { toasts, dismissToast } = useCart();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === "error";
        const isInfo = toast.tone === "info";
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl border p-3.5 shadow-xl flex items-start gap-2.5 bg-white ${
              isError
                ? "border-red-200"
                : isInfo
                  ? "border-[#BAE6FD]"
                  : "border-[#BBF7D0]"
            }`}
          >
            {isError ? (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            ) : isInfo ? (
              <Info className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-bold text-xs text-[#0B2545]">{toast.title}</p>
              {toast.description && (
                <p className="text-[11px] text-[#475569] mt-0.5">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fechar aviso"
              className="text-[#94A3B8] hover:text-[#0B2545] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
