"use client";

import { ArrowRight } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { trackEvent } from "@/lib/analytics-client";

export function FinalCtaSection() {
  const { buyNow } = useCart();

  return (
    <section className="py-12 sm:py-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-br from-[#991B1B] via-[#7F1D1D] to-[#0B2545] text-white p-8 sm:p-12 text-center space-y-5 shadow-xl">
          <span className="text-xs font-bold uppercase tracking-widest text-[#FDE68A] block">
            Lote Promocional de Fim de Ano
          </span>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight max-w-2xl mx-auto">
            Natal e Réveillon garantido com 50% OFF — não fique de fora!
          </h2>
          <p className="text-sm sm:text-base text-white/85 max-w-xl mx-auto">
            Monte seu carrinho com{" "}
            <strong className="text-[#BBF7D0]">+5% OFF no Pix</strong> e
            finalize direto no nosso WhatsApp{" "}
            <strong className="text-white">(11) 96440-9573</strong> antes que o
            lote acabe.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <a
              href="#catalogo"
              onClick={() =>
                trackEvent({
                  eventType: "cta_click",
                  label: "Rodapé CTA: Ver Ofertas (-50%)",
                  section: "Banner Final",
                })
              }
              className="inline-flex items-center justify-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold px-6 py-3.5 rounded-xl text-base shadow-lg transition-all"
            >
              <span>Ver Ofertas (-50%)</span>
              <ArrowRight className="w-5 h-5" />
            </a>
            <button
              type="button"
              onClick={() => {
                trackEvent({
                  eventType: "cta_click",
                  label: "Rodapé CTA: Comprar Kit Praia Agora",
                  section: "Banner Final",
                });
                buyNow("kit-praia-completo", "listrado-marinho", 1);
              }}
              className="inline-flex items-center justify-center bg-white text-[#0B2545] hover:bg-[#FAF7F2] font-bold px-6 py-3.5 rounded-xl text-base transition-colors cursor-pointer"
            >
              Comprar Kit Praia Agora
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
