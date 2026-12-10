"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { trackEvent } from "@/lib/analytics-client";
import { formatBRL } from "@/lib/format";

const KIT_ITEMS = [
  "Guarda-Sol 2,0m FPS 50+",
  "2 Cadeiras em Alumínio",
  "Esteira Dupla Face",
  "Bolsa de Palha + Sacola",
];

export function ComboSpotlightSection() {
  const { buyNow, addItem } = useCart();

  return (
    <section
      id="kit-destaque"
      className="py-12 sm:py-16 bg-white border-y border-[#E7E1D7]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-br from-[#0B2545] to-[#0E4D64] text-white overflow-hidden shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 relative bg-white h-72 sm:h-96 lg:h-full min-h-[320px] flex items-center justify-center p-4">
              <img
                src="/images/kit-praia-completo.jpg?v=3"
                alt="Kit Praia Completo Solis com guarda-sol e cadeira dupla com cooler"
                className="w-full h-full max-h-[380px] object-contain"
              />
              <span className="absolute top-4 left-4 bg-[#B91C1C] text-white text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full shadow-md">
                NATAL -50% OFF
              </span>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-10 space-y-6">
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-widest text-[#5EEAD4]">
                  Natal &amp; Réveillon • Economize {formatBRL(234.95)}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                  Kit Praia Completo Solis — Não fique de fora
                </h2>
                <p className="text-sm sm:text-base text-white/80 max-w-xl">
                  Conjunto leve, resistente à maresia e já com{" "}
                  <strong className="text-white">Frete Grátis</strong>.
                </p>
              </div>

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-white/95">
                {KIT_ITEMS.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-white/15">
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                      {formatBRL(234.95)}
                    </span>
                    <span className="text-sm text-white/60 line-through tabular-nums">
                      {formatBRL(469.9)}
                    </span>
                  </div>
                  <p className="text-xs text-[#86EFAC] font-semibold mt-0.5 tabular-nums">
                    {formatBRL(223.2)} no Pix • 6x de {formatBRL(39.16)} s/ juros
                  </p>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent({
                        eventType: "cta_click",
                        label: "Destaque: Garantir Meu Kit (-50%)",
                        section: "Destaque Kit Praia",
                      });
                      buyNow("kit-praia-completo", "listrado-marinho", 1);
                    }}
                    className="inline-flex items-center justify-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold px-6 py-3.5 rounded-xl text-sm sm:text-base shadow-lg shadow-black/20 transition-all cursor-pointer"
                  >
                    <span>Garantir Meu Kit (-50%)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addItem("kit-praia-completo", "listrado-marinho", 1, {
                        openCart: true,
                      })
                    }
                    className="inline-flex items-center justify-center bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold px-4 py-3.5 rounded-xl text-sm transition-colors cursor-pointer"
                  >
                    + Carrinho
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
