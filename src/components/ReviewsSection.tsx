import { Star } from "lucide-react";
import { REVIEWS } from "@/data/store";

export function ReviewsSection() {
  const featuredReviews = REVIEWS.slice(0, 3);

  return (
    <section
      id="avaliacoes"
      className="py-12 sm:py-16 bg-white border-y border-[#E7E1D7]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545]">
            Avaliações de clientes
          </h2>
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0B2545]">
            <Star className="w-4 h-4 text-[#F59E0B] fill-current" />
            <span className="tabular-nums">4.9/5</span>
            <span className="text-[#64748B] font-normal">
              (+1.840 pedidos)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {featuredReviews.map((rev) => (
            <article
              key={rev.id}
              className="bg-[#FAF7F2] rounded-2xl border border-[#E7E1D7] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center text-[#F59E0B]">
                  {Array.from({ length: rev.rating }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-[#1E293B] leading-relaxed">
                  &ldquo;{rev.comment}&rdquo;
                </p>
              </div>

              <div className="pt-3 border-t border-[#E7E1D7]">
                <p className="font-bold text-sm text-[#0B2545]">{rev.author}</p>
                <p className="text-xs text-[#64748B]">
                  {rev.location} • {rev.productName}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
