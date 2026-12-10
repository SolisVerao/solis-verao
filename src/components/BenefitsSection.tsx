import { Shield, Snowflake, Truck } from "lucide-react";

const BENEFITS = [
  {
    icon: Shield,
    title: "Alumínio anticorrosão",
    description: "Não enferruja na maresia e suporta até 130 kg.",
  },
  {
    icon: Snowflake,
    title: "Bebidas geladas até 36h",
    description: "Isolamento térmico reforçado para o fim de semana inteiro.",
  },
  {
    icon: Truck,
    title: "Chega pro Natal e Réveillon",
    description: "Estoque nacional com despacho em até 24h úteis e rastreio.",
  },
];

export function BenefitsSection() {
  return (
    <section id="diferenciais" className="py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {BENEFITS.map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                className="bg-white rounded-2xl border border-[#E7E1D7] p-6 flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-[#0B2545]">
                    {b.title}
                  </h3>
                  <p className="text-sm text-[#64748B] mt-1 leading-relaxed">
                    {b.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
