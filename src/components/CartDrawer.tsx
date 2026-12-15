"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { PRODUCTS } from "@/data/products";
import { STORE_CONFIG } from "@/data/store";
import { formatBRL } from "@/lib/format";

export function CartDrawer() {
  const {
    items,
    summary,
    isCartOpen,
    setIsCartOpen,
    setIsCheckoutOpen,
    updateQuantity,
    removeItem,
    addItem,
    couponCode,
    applyCoupon,
    removeCoupon,
  } = useCart();

  const [couponInput, setCouponInput] = useState("");

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCartOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCartOpen, setIsCartOpen]);

  if (!isCartOpen) return null;

  const resolvedItems = summary?.resolvedItems ?? [];
  const pricing = summary?.pricing;
  const amountToFree =
    summary?.amountToFreeShipping ?? STORE_CONFIG.freeShippingThreshold;
  const qualifiesFree = summary?.qualifiesForFreeShipping ?? false;
  const progressPct = qualifiesFree
    ? 100
    : Math.min(
        100,
        Math.round(
          ((pricing?.subtotal ?? 0) / STORE_CONFIG.freeShippingThreshold) * 100
        )
      );

  // Order Bump inteligente: sugere item barato que ainda não está no carrinho
  const bumpCandidate = PRODUCTS.find(
    (p) =>
      p.isOrderBump && !items.some((cartItem) => cartItem.productId === p.id)
  );

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    if (applyCoupon(couponInput)) {
      setCouponInput("");
    }
  };

  const handleCheckout = () => {
    setIsCartOpen(false);
    setIsCheckoutOpen(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B2545]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Carrinho de compras"
      onClick={() => setIsCartOpen(false)}
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E7E1D7] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#F97316]" />
            <h2 className="font-display font-extrabold text-lg text-[#0B2545]">
              Seu Carrinho
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Fechar carrinho"
            className="w-9 h-9 rounded-full hover:bg-[#FAF7F2] flex items-center justify-center text-[#475569] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de Progresso Frete Grátis */}
        {resolvedItems.length > 0 && (
          <div className="px-5 py-3 bg-[#FAF7F2] border-b border-[#E7E1D7] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B2545]">
              <Truck
                className={`w-4 h-4 shrink-0 ${
                  qualifiesFree ? "text-[#15803D]" : "text-[#0E9AA7]"
                }`}
              />
              {qualifiesFree ? (
                <span className="text-[#15803D]">
                  Parabéns! Você desbloqueou <strong>Frete Grátis</strong>!
                </span>
              ) : (
                <span>
                  Falta apenas{" "}
                  <strong className="text-[#F97316] tabular-nums">
                    {formatBRL(amountToFree)}
                  </strong>{" "}
                  para ganhar <strong>Frete Grátis</strong>
                </span>
              )}
            </div>
            <div className="h-2 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  qualifiesFree ? "bg-[#15803D]" : "bg-[#0E9AA7]"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Lista de Itens */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {resolvedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-[#FAF7F2] border border-[#E7E1D7] flex items-center justify-center text-[#0E9AA7]">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <p className="font-display font-bold text-lg text-[#0B2545]">
                  Seu carrinho está vazio
                </p>
                <p className="text-sm text-[#64748B] max-w-xs">
                  Escolha suas cadeiras, coolers, piscinas ou kits de praia e
                  garanta 5% OFF no Pix.
                </p>
              </div>
              <a
                href="#catalogo"
                onClick={() => setIsCartOpen(false)}
                className="inline-flex items-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm px-5 py-3 rounded-xl transition-colors"
              >
                Explorar Produtos
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {resolvedItems.map((item) => (
                  <div
                    key={`${item.productId}-${item.variantId}`}
                    className="flex gap-3 p-3 rounded-2xl border border-[#E7E1D7] bg-white"
                  >
                    <img
                      src={item.image}
                      alt={item.shortName}
                      className="w-20 h-20 rounded-xl object-cover bg-[#FAF7F2] shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display font-bold text-sm text-[#0B2545] leading-snug line-clamp-1">
                            {item.shortName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {item.variantLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            removeItem(item.productId, item.variantId)
                          }
                          aria-label={`Remover ${item.shortName}`}
                          className="text-[#94A3B8] hover:text-red-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2">
                        <div className="flex items-center gap-1 border border-[#E2E8F0] rounded-lg p-0.5 bg-[#FAF7F2]">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                item.productId,
                                item.variantId,
                                item.quantity - 1
                              )
                            }
                            aria-label="Diminuir quantidade"
                            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white text-[#0B2545] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                item.productId,
                                item.variantId,
                                item.quantity + 1
                              )
                            }
                            aria-label="Aumentar quantidade"
                            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white text-[#0B2545] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="font-display font-bold text-sm text-[#0B2545] tabular-nums">
                          {formatBRL(item.lineTotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Bump */}
              {bumpCandidate && (
                <div className="rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#C2410C]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Aproveite e leve junto com desconto</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <img
                      src={bumpCandidate.image}
                      alt={bumpCandidate.shortName}
                      className="w-14 h-14 rounded-xl object-cover bg-white border border-[#FED7AA] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs sm:text-sm text-[#0B2545] truncate">
                        {bumpCandidate.shortName}
                      </p>
                      <p className="text-xs text-[#15803D] font-bold tabular-nums">
                        Por apenas {formatBRL(bumpCandidate.price)}{" "}
                        <span className="text-[#94A3B8] line-through font-normal">
                          {formatBRL(bumpCandidate.compareAtPrice)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        addItem(
                          bumpCandidate.id,
                          bumpCandidate.variants[0]?.id,
                          1,
                          { openCart: false }
                        )
                      }
                      className="shrink-0 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold px-3 py-2 rounded-xl cursor-pointer"
                    >
                      + Adicionar
                    </button>
                  </div>
                </div>
              )}

              {/* Cupom */}
              <div className="pt-2 space-y-2">
                {couponCode ? (
                  <div className="flex items-center justify-between bg-[#DCFCE7] border border-[#BBF7D0] px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#15803D]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Cupom {couponCode} aplicado (-
                      {formatBRL(pricing?.couponDiscount ?? 0)})
                    </span>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="underline hover:no-underline cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="space-y-1.5">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Cupom de desconto (ex: NATAL10)"
                          className="w-full pl-8 pr-3 py-2 border border-[#E2E8F0] rounded-xl text-xs uppercase focus:outline-none focus:border-[#0E9AA7]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-xl bg-[#0B2545] text-white text-xs font-bold hover:bg-[#133866] cursor-pointer"
                      >
                        Aplicar
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyCoupon("NATAL10")}
                      className="text-[11px] font-semibold text-[#0E9AA7] hover:underline cursor-pointer"
                    >
                      Clique aqui para aplicar o cupom NATAL10 (10% OFF)
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Resumo */}
        {resolvedItems.length > 0 && pricing && (
          <div className="p-5 border-t border-[#E7E1D7] bg-[#FAF7F2] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#475569]">
                <span>Subtotal</span>
                <span className="tabular-nums font-semibold">
                  {formatBRL(pricing.subtotal)}
                </span>
              </div>
              {pricing.couponDiscount > 0 && (
                <div className="flex justify-between text-[#15803D] font-semibold">
                  <span>Cupom ({pricing.couponCode})</span>
                  <span className="tabular-nums">
                    -{formatBRL(pricing.couponDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#15803D] font-semibold">
                <span>Desconto Pix (-5%)</span>
                <span className="tabular-nums">
                  -{formatBRL(pricing.pixDiscount)}
                </span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Frete estimado</span>
                <span className="font-semibold text-[#15803D] tabular-nums">
                  {pricing.shippingCost === 0
                    ? "GRÁTIS"
                    : formatBRL(pricing.shippingCost)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-[#E7E1D7]">
                <span className="font-display font-extrabold text-base text-[#0B2545]">
                  Total no Pix
                </span>
                <span className="font-display font-extrabold text-2xl text-[#0B2545] tabular-nums">
                  {formatBRL(pricing.total)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-4 px-6 rounded-xl text-base shadow-lg shadow-[#16A34A]/25 transition-all cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              <span>Finalizar Pedido no WhatsApp</span>
              <ArrowRight className="w-5 h-5" />
            </button>
            <p className="text-[11px] text-center text-[#64748B]">
              Atendimento direto pelo WhatsApp{" "}
              <strong className="text-[#0B2545]">
                {STORE_CONFIG.whatsappDisplay}
              </strong>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
