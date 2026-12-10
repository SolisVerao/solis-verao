"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { FAQS } from "@/data/store";
import { trackEvent } from "@/lib/analytics-client";

export function FaqSection() {
  const [openId, setOpenId] = useState<string>(FAQS[0]?.id ?? "");

  return (
    <section id="duvidas" className="py-12 sm:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545] text-center">
          Dúvidas frequentes
        </h2>

        <div className="space-y-2.5">
          {FAQS.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div
                key={faq.id}
                className="bg-white rounded-2xl border border-[#E7E1D7] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    const next = isOpen ? "" : faq.id;
                    setOpenId(next);
                    if (next) {
                      trackEvent({
                        eventType: "cta_click",
                        label: `FAQ: ${faq.question}`,
                        section: "Dúvidas Frequentes",
                      });
                    }
                  }}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-display font-bold text-sm sm:text-base text-[#0B2545] hover:bg-[#FAF7F2]/60 transition-colors cursor-pointer"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#0E9AA7] shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[#475569] leading-relaxed border-t border-[#F1ECE3] pt-3">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
