"use client";

import { ArrowRight, Star } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { trackEvent } from "@/lib/analytics-client";

export function HeroSection() {
  const { buyNow } = useCart();

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#FAF7F2] to-[#FAF7F2] pt-8 pb-10 sm:pt-12 sm:pb-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="text-xs font-bold uppercase tracking-widest text-[#B91C1C] block">
              Natal &amp; Réveillon • Todo o Site 50% OFF
            </span>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold text-[#0B2545] leading-[1.12] tracking-tight">
              Natal e Réveillon garantido com produtos Solis Verão!
            </h1>

            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-lg">
              Não fique de fora — monte seu carrinho com{" "}
              <strong className="text-[#15803D]">+5% no Pix</strong> e finalize
              com atendimento rápido direto no nosso WhatsApp{" "}
              <strong className="text-[#0B2545]">(11) 96440-9573</strong>.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <a
                href="#catalogo"
                onClick={() =>
                  trackEvent({
                    eventType: "cta_click",
                    label: "Hero: Garantir Ofertas (-50%)",
                    section: "Hero",
                  })
                }
                className="inline-flex items-center justify-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold px-6 py-3.5 rounded-xl text-base shadow-lg shadow-[#F97316]/25 transition-all"
              >
                <span>Garantir Ofertas (-50%)</span>
                <ArrowRight className="w-5 h-5" />
              </a>

              <button
                type="button"
                onClick={() => {
                  trackEvent({
                    eventType: "cta_click",
                    label: "Hero: Comprar Kit Praia (-50%)",
                    section: "Hero",
                  });
                  buyNow("kit-praia-completo", "listrado-marinho", 1);
                }}
                className="inline-flex items-center justify-center bg-white hover:bg-[#F8FAFC] text-[#0B2545] border border-[#CBD5E1] hover:border-[#0B2545] font-bold px-6 py-3.5 rounded-xl text-base transition-all cursor-pointer"
              >
                Comprar Kit Praia (-50%)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] font-medium pt-1">
              <span className="inline-flex items-center gap-1 text-[#0B2545] font-bold">
                <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
                4.9/5 (+1.840 entregas)
              </span>
              <span>•</span>
              <span>Envio em até 24h</span>
              <span>•</span>
              <span className="text-[#B91C1C] font-semibold">
                Estoque limitado para as festas
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl overflow-hidden shadow-xl border border-[#E7E1D7] bg-white aspect-[16/10]">
              <img
                src="/images/hero-verao.jpg"
                alt="Natal e Réveillon Solis Verão: piscina inflável, cadeiras listradas em alumínio, guarda-sol e coolers térmicos"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
