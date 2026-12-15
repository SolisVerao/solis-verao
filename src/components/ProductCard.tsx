"use client";

import { useState } from "react";
import { MessageCircle, ShoppingBag, Star } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { STORE_CONFIG } from "@/data/store";
import { trackEvent } from "@/lib/analytics-client";
import { calcDiscountPercent, formatBRL } from "@/lib/format";
import type { Product } from "@/types/store";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addItem, buyNow, setQuickViewProduct } = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants[0]?.id ?? ""
  );

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants[0];

  const unitPrice = Math.max(
    1,
    product.price + (selectedVariant?.priceDelta ?? 0)
  );
  const compareAtPrice = Math.max(
    unitPrice,
    product.compareAtPrice + (selectedVariant?.priceDelta ?? 0) * 2
  );
  const pixPrice = unitPrice * (1 - STORE_CONFIG.pixDiscountRate);
  const discountPct = calcDiscountPercent(unitPrice, compareAtPrice);

  return (
    <article className="group bg-white rounded-2xl border border-[#E7E1D7] hover:border-[#0E9AA7]/60 shadow-2xs hover:shadow-lg transition-all duration-200 flex flex-col overflow-hidden">
      {/* Imagem */}
      <div className="relative aspect-square bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setQuickViewProduct(product)}
          className="w-full h-full block cursor-pointer"
          aria-label={`Ver detalhes de ${product.name}`}
        >
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform duration-300"
          />
        </button>

        {discountPct > 0 && (
          <span className="absolute top-3 left-3 bg-[#B91C1C] text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm tabular-nums pointer-events-none">
            -{discountPct}%
          </span>
        )}
      </div>

      {/* Conteúdo */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display font-bold text-[15px] text-[#0B2545] leading-snug line-clamp-2">
              <button
                type="button"
                onClick={() => setQuickViewProduct(product)}
                className="text-left hover:text-[#0E9AA7] transition-colors cursor-pointer"
              >
                {product.name}
              </button>
            </h3>
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0B2545] shrink-0 pt-0.5 tabular-nums">
              <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
              {product.rating.toFixed(1)}
            </span>
          </div>

          {product.variants.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {product.variants.map((variant) => {
                const active = variant.id === selectedVariant?.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(variant.id);
                      trackEvent({
                        eventType: "variant_select",
                        productId: product.id,
                        productName: product.shortName,
                        variantLabel: variant.label,
                        category: product.category,
                        value: Math.max(1, product.price + variant.priceDelta),
                        section: "Card de Produto",
                      });
                    }}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                      active
                        ? "bg-[#0B2545] text-white border-[#0B2545]"
                        : "bg-[#FAF7F2] text-[#334155] border-[#E2E8F0] hover:border-[#0E9AA7]"
                    }`}
                  >
                    {variant.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Preço + Ações */}
        <div className="space-y-3 pt-2 border-t border-[#F1ECE3]">
          <div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-display text-2xl font-extrabold text-[#0B2545] tabular-nums">
                {formatBRL(unitPrice)}
              </span>
              {compareAtPrice > unitPrice && (
                <span className="text-xs text-[#94A3B8] line-through tabular-nums">
                  {formatBRL(compareAtPrice)}
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              <span className="font-bold text-[#15803D]">
                {formatBRL(pixPrice)} no Pix (-5%)
              </span>
              {product.freeShipping && (
                <span className="font-semibold text-[#0E9AA7]">
                  {" "}
                  • Frete Grátis
                </span>
              )}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                addItem(product.id, selectedVariant?.id, 1, { openCart: true })
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#0B2545] hover:bg-[#133866] text-white font-bold text-xs sm:text-sm py-2.5 px-3 rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Adicionar</span>
            </button>
            <button
              type="button"
              onClick={() => buyNow(product.id, selectedVariant?.id, 1)}
              aria-label={`Pedir ${product.shortName} no WhatsApp`}
              title="Pedir agora no WhatsApp"
              className="inline-flex items-center justify-center gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs sm:text-sm py-2.5 px-3.5 rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
