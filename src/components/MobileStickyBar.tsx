"use client";

import { MessageCircle, ShoppingBag } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatBRL } from "@/lib/format";

export function MobileStickyBar() {
  const { itemCount, summary, setIsCheckoutOpen, setIsCartOpen } = useCart();

  if (itemCount === 0) return null;

  const totalPix = summary?.pricing.total ?? 0;

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-white/95 backdrop-blur-md border-t border-[#E7E1D7] px-4 py-3 shadow-2xl">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-[#0B2545] text-white flex items-center justify-center relative">
            <ShoppingBag className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#F97316] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {itemCount}
            </span>
          </div>
          <div>
            <p className="text-[11px] text-[#64748B] font-semibold">
              Total no Pix
            </p>
            <p className="font-display font-extrabold text-base text-[#0B2545] tabular-nums">
              {formatBRL(totalPix)}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setIsCheckoutOpen(true)}
          className="inline-flex items-center gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm px-5 py-3 rounded-xl shadow-md cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Pedir no WhatsApp</span>
        </button>
      </div>
    </div>
  );
}
