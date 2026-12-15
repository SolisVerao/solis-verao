"use client";

import { MessageCircle } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { STORE_CONFIG } from "@/data/store";
import { trackEvent } from "@/lib/analytics-client";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

export function WhatsAppFloatingButton() {
  const { itemCount } = useCart();

  const href = buildWhatsAppUrl(
    `Olá ${STORE_CONFIG.brandName}! Estou no site e gostaria de ajuda para escolher meus produtos.`
  );

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Falar no WhatsApp Solis Verão"
      title={`Falar no WhatsApp ${STORE_CONFIG.whatsappDisplay}`}
      onClick={() =>
        trackEvent({
          eventType: "cta_click",
          label: "Botão Flutuante: WhatsApp",
          section: "Flutuante",
        })
      }
      className={`fixed right-4 sm:right-6 z-40 inline-flex items-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold px-4 py-3.5 rounded-full shadow-xl shadow-[#16A34A]/30 transition-all hover:scale-105 ${
        itemCount > 0 ? "bottom-20 sm:bottom-6" : "bottom-5 sm:bottom-6"
      }`}
    >
      <MessageCircle className="w-5 h-5" />
      <span className="hidden sm:inline text-sm">WhatsApp</span>
    </a>
  );
}
