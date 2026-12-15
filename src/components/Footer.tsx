"use client";

import { MessageCircle, Sun } from "lucide-react";
import { STORE_CONFIG } from "@/data/store";
import { trackEvent } from "@/lib/analytics-client";

export function Footer() {
  const waUrl = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    "Olá! Gostaria de tirar uma dúvida sobre os produtos de verão da Solis."
  )}`;

  return (
    <footer className="bg-[#0B2545] text-white pt-10 pb-24 sm:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F97316] flex items-center justify-center">
                <Sun className="w-4 h-4 text-white" />
              </div>
              <span className="font-display font-extrabold text-lg">
                Solis <span className="text-[#5EEAD4]">Verão</span>
              </span>
            </div>
            <p className="text-sm text-white/75 max-w-sm">
              {STORE_CONFIG.slogan}
            </p>
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() =>
                trackEvent({
                  eventType: "cta_click",
                  label: "Rodapé: WhatsApp",
                  section: "Rodapé",
                })
              }
              className="inline-flex items-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp {STORE_CONFIG.whatsappDisplay}</span>
            </a>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <p className="font-display font-bold text-xs uppercase tracking-wider text-white/60">
              Links
            </p>
            <ul className="space-y-1.5 text-sm text-white/80">
              <li>
                <a href="#catalogo" className="hover:text-white transition-colors">
                  Catálogo
                </a>
              </li>
              <li>
                <a href="#kit-destaque" className="hover:text-white transition-colors">
                  Kit Praia (-50%)
                </a>
              </li>
              <li>
                <a href="#avaliacoes" className="hover:text-white transition-colors">
                  Avaliações
                </a>
              </li>
              <li>
                <a href="#duvidas" className="hover:text-white transition-colors">
                  Dúvidas
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <p className="font-display font-bold text-xs uppercase tracking-wider text-white/60">
              Pagamento
            </p>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="bg-white/10 border border-white/15 px-3 py-1.5 rounded-lg text-[#86EFAC]">
                Pix (5% OFF)
              </span>
              <span className="bg-white/10 border border-white/15 px-3 py-1.5 rounded-lg">
                Pedido via WhatsApp
              </span>
              <span className="bg-white/10 border border-white/15 px-3 py-1.5 rounded-lg">
                Compra Segura
              </span>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/60">
          <p>{STORE_CONFIG.brandName} — Todos os direitos reservados</p>
          <p>{STORE_CONFIG.supportEmail}</p>
        </div>
      </div>
    </footer>
  );
}
