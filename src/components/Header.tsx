"use client";

import { MessageCircle, ShoppingBag, Sun } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { STORE_CONFIG } from "@/data/store";
import { trackEvent } from "@/lib/analytics-client";
import { formatBRL } from "@/lib/format";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

export function Header() {
  const { itemCount, summary, setIsCartOpen } = useCart();
  const subtotal = summary?.pricing.subtotal ?? 0;
  const waHref = buildWhatsAppUrl(
    `Olá ${STORE_CONFIG.brandName}! Gostaria de atendimento pelo WhatsApp.`
  );

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#E7E1D7]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <a href="#" className="flex items-center gap-2.5 group shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F97316] to-[#FB923C] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <Sun className="w-5 h-5" />
          </div>
          <span className="font-display font-extrabold text-lg tracking-tight text-[#0B2545]">
            Solis <span className="text-[#0E9AA7]">Verão</span>
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#334155]">
          <a href="#catalogo" className="hover:text-[#0E9AA7] transition-colors">
            Catálogo
          </a>
          <a href="#kit-destaque" className="hover:text-[#0E9AA7] transition-colors">
            Kit Praia
          </a>
          <a href="#avaliacoes" className="hover:text-[#0E9AA7] transition-colors">
            Avaliações
          </a>
          <a href="#duvidas" className="hover:text-[#0E9AA7] transition-colors">
            Dúvidas
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            onClick={() =>
              trackEvent({
                eventType: "cta_click",
                label: "Header: WhatsApp",
                section: "Header",
              })
            }
            className="hidden sm:inline-flex items-center gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors shadow-xs"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label="Abrir carrinho"
            className="inline-flex items-center gap-2 bg-[#0B2545] hover:bg-[#133866] text-white px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-[#FDE68A]" />
            <span className="hidden sm:inline">Carrinho</span>
            {itemCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 bg-[#F97316] text-white text-xs font-bold px-2 py-0.5 rounded-full tabular-nums">
                <span>{itemCount}</span>
                <span className="hidden sm:inline">• {formatBRL(subtotal)}</span>
              </span>
            ) : (
              <span className="inline-flex items-center justify-center bg-white/15 text-white text-xs font-bold w-5 h-5 rounded-full tabular-nums">
                0
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
