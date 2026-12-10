"use client";

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { trackEvent } from "@/lib/analytics-client";

export function AnnouncementBar() {
  const { applyCoupon, couponCode } = useCart();
  const [copied, setCopied] = useState(false);

  const handleCouponClick = () => {
    trackEvent({
      eventType: "cta_click",
      label: "Barra Topo: NATAL10",
      section: "Barra Superior",
    });
    applyCoupon("NATAL10");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText("NATAL10").catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="bg-[#991B1B] text-white text-xs sm:text-[13px] py-2 px-3 border-b border-white/15">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
        <span className="text-white/95">
          <strong>Natal &amp; Réveillon Garantido:</strong> TODO O SITE 50% OFF •{" "}
          <strong className="text-[#BBF7D0]">+5% no Pix</strong>
        </span>
        <button
          type="button"
          onClick={handleCouponClick}
          className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 transition-colors px-2.5 py-0.5 rounded-full font-semibold text-white border border-white/25 cursor-pointer"
          title="Clique para aplicar o cupom NATAL10"
        >
          {copied || couponCode === "NATAL10" ? (
            <>
              <Check className="w-3 h-3 text-[#BBF7D0]" />
              <span>NATAL10 ativo (-10% extra)</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3 h-3 text-[#FDE68A]" />
              <span>NATAL10 (-10% extra)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
