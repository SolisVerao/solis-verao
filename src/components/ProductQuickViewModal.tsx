"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  Star,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { STORE_CONFIG } from "@/data/store";
import { calcDiscountPercent, formatBRL, formatCEP, onlyDigits } from "@/lib/format";
import { getShippingOptionsForCart } from "@/lib/pricing";

export function ProductQuickViewModal() {
  const { quickViewProduct, setQuickViewProduct, addItem, buyNow } = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [activeImage, setActiveImage] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [cepInput, setCepInput] = useState("");
  const [shippingPreview, setShippingPreview] = useState<string | null>(null);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariantId(quickViewProduct.variants[0]?.id ?? "");
      setActiveImage(quickViewProduct.image);
      setQuantity(1);
      setShippingPreview(null);
    }
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setQuickViewProduct(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickViewProduct, setQuickViewProduct]);

  if (!quickViewProduct) return null;

  const variant =
    quickViewProduct.variants.find((v) => v.id === selectedVariantId) ??
    quickViewProduct.variants[0];

  const unitPrice = Math.max(
    1,
    quickViewProduct.price + (variant?.priceDelta ?? 0)
  );
  const compareAt = Math.max(
    unitPrice,
    quickViewProduct.compareAtPrice + (variant?.priceDelta ?? 0) * 2
  );
  const lineTotal = unitPrice * quantity;
  const pixTotal = lineTotal * (1 - STORE_CONFIG.pixDiscountRate);
  const discountPct = calcDiscountPercent(unitPrice, compareAt);

  const handleEstimateCep = () => {
    const clean = onlyDigits(cepInput);
    if (clean.length !== 8) {
      setShippingPreview("Informe um CEP válido com 8 dígitos.");
      return;
    }
    const opts = getShippingOptionsForCart(
      lineTotal,
      Boolean(quickViewProduct.freeShipping),
      clean
    );
    const primary = opts[0];
    setShippingPreview(
      `${primary.label}: ${
        primary.price === 0 ? "GRÁTIS" : formatBRL(primary.price)
      } (${primary.eta})`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={quickViewProduct.name}
      onClick={() => setQuickViewProduct(null)}
    >
      <div
        className="relative bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setQuickViewProduct(null)}
          aria-label="Fechar detalhes"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/95 border border-[#E2E8F0] text-[#0B2545] flex items-center justify-center hover:bg-[#FAF7F2] shadow-sm cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Imagem */}
          <div className="md:col-span-5 bg-[#FAF7F2] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="aspect-square rounded-2xl overflow-hidden bg-white border border-[#E7E1D7]">
                <img
                  src={activeImage || quickViewProduct.image}
                  alt={quickViewProduct.name}
                  className="w-full h-full object-contain p-2"
                />
              </div>

              {quickViewProduct.gallery &&
                quickViewProduct.gallery.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {quickViewProduct.gallery.map((imgUrl, idx) => {
                      const isSelected =
                        (activeImage || quickViewProduct.image) === imgUrl;
                      return (
                        <button
                          key={imgUrl}
                          type="button"
                          onClick={() => setActiveImage(imgUrl)}
                          aria-label={`Ver foto ${idx + 1} de ${quickViewProduct.shortName}`}
                          className={`w-14 h-14 rounded-xl overflow-hidden bg-white border-2 shrink-0 cursor-pointer transition-all ${
                            isSelected
                              ? "border-[#0E9AA7] ring-1 ring-[#0E9AA7]"
                              : "border-[#E7E1D7] hover:border-[#94A3B8]"
                          }`}
                        >
                          <img
                            src={imgUrl}
                            alt={`${quickViewProduct.shortName} miniatura ${idx + 1}`}
                            className="w-full h-full object-contain p-0.5"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {quickViewProduct.specs.map((spec) => (
                <div
                  key={spec.label}
                  className="bg-white rounded-xl p-2.5 border border-[#E7E1D7]"
                >
                  <span className="text-[#64748B] block text-[11px]">
                    {spec.label}
                  </span>
                  <span className="font-bold text-[#0B2545]">{spec.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Info & Ação */}
          <div className="md:col-span-7 p-6 sm:p-7 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {discountPct > 0 && (
                  <span className="bg-[#0B2545] text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
                    -{discountPct}% OFF
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545]">
                  <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-current" />
                  {quickViewProduct.rating.toFixed(1)} (
                  {quickViewProduct.reviewCount} avaliações)
                </span>
                {quickViewProduct.stockLeft <= 7 && (
                  <span className="text-xs font-bold text-[#C2410C] bg-[#FFF7ED] px-2.5 py-0.5 rounded-full">
                    Últimas {quickViewProduct.stockLeft} unidades
                  </span>
                )}
              </div>

              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B2545] leading-snug">
                {quickViewProduct.name}
              </h3>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                {quickViewProduct.description}
              </p>
            </div>

            {/* Highlights */}
            <ul className="space-y-1.5">
              {quickViewProduct.highlights.map((h) => (
                <li
                  key={h}
                  className="flex items-start gap-2 text-sm text-[#334155]"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>

            {/* Variantes */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Escolha sua opção:
              </p>
              <div className="flex flex-wrap gap-2">
                {quickViewProduct.variants.map((v) => {
                  const active = v.id === variant?.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                        active
                          ? "bg-[#0B2545] text-white border-[#0B2545]"
                          : "bg-[#FAF7F2] text-[#334155] border-[#E2E8F0] hover:border-[#0E9AA7]"
                      }`}
                    >
                      {v.label}
                      {v.priceDelta > 0 && ` (+${formatBRL(v.priceDelta)})`}
                      {v.priceDelta < 0 && ` (${formatBRL(v.priceDelta)})`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Preço & Quantidade */}
            <div className="bg-[#FAF7F2] rounded-2xl p-4 border border-[#E7E1D7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                {compareAt > unitPrice && (
                  <span className="text-xs text-[#94A3B8] line-through tabular-nums block">
                    De {formatBRL(compareAt * quantity)}
                  </span>
                )}
                <span className="font-display text-3xl font-extrabold text-[#0B2545] tabular-nums">
                  {formatBRL(lineTotal)}
                </span>
                <p className="text-xs font-bold text-[#15803D] inline-flex items-center gap-1 mt-1 tabular-nums">
                  <QrCode className="w-3.5 h-3.5" />
                  {formatBRL(pixTotal)} no Pix (-5%)
                </p>
              </div>

              <div className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-xl p-1 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir quantidade"
                  className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#FAF7F2] text-[#0B2545] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center font-bold text-sm tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar quantidade"
                  className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#FAF7F2] text-[#0B2545] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Simulador rápido de CEP */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#0E9AA7]" />
                <span className="text-xs font-bold text-[#0B2545]">
                  Simular frete e prazo de entrega:
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cepInput}
                  onChange={(e) => setCepInput(formatCEP(e.target.value))}
                  placeholder="00000-000"
                  maxLength={9}
                  className="w-40 px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm tabular-nums focus:outline-none focus:border-[#0E9AA7]"
                />
                <button
                  type="button"
                  onClick={handleEstimateCep}
                  className="px-4 py-2 rounded-xl bg-[#0B2545] text-white text-xs font-bold hover:bg-[#133866] cursor-pointer"
                >
                  Calcular
                </button>
              </div>
              {shippingPreview && (
                <p className="text-xs font-semibold text-[#15803D]">
                  {shippingPreview}
                </p>
              )}
            </div>

            {/* Botões finais */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  buyNow(quickViewProduct.id, variant?.id, quantity)
                }
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-3.5 px-5 rounded-xl shadow-lg shadow-[#16A34A]/25 transition-all cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Pedir no WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  addItem(quickViewProduct.id, variant?.id, quantity, {
                    openCart: true,
                  });
                  setQuickViewProduct(null);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-5 rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar ao Carrinho</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <ShieldCheck className="w-4 h-4 text-[#15803D]" />
              <span>
                Finalize direto no nosso WhatsApp oficial{" "}
                {STORE_CONFIG.whatsappDisplay} • +5% OFF no Pix.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
