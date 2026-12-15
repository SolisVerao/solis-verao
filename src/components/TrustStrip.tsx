import { MessageCircle, QrCode, RotateCcw, Truck } from "lucide-react";

const TRUST_ITEMS = [
  {
    icon: QrCode,
    title: "5% OFF no Pix",
    subtitle: "Desconto garantido no pedido",
    tone: "text-[#15803D] bg-[#DCFCE7]",
  },
  {
    icon: MessageCircle,
    title: "Pedido pelo WhatsApp",
    subtitle: "Atendimento rápido e direto",
    tone: "text-[#15803D] bg-[#DCFCE7]",
  },
  {
    icon: Truck,
    title: "Frete Grátis",
    subtitle: "Acima de R$ 199",
    tone: "text-[#EA580C] bg-[#FFEDD5]",
  },
  {
    icon: RotateCcw,
    title: "Compra Garantida",
    subtitle: "Troca fácil em 7 dias",
    tone: "text-[#0B2545] bg-[#E2E8F0]",
  },
];

export function TrustStrip() {
  return (
    <section className="py-4 border-y border-[#E7E1D7] bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {TRUST_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-center gap-3 p-2 rounded-xl"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.tone}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-xs sm:text-sm text-[#0B2545] leading-tight">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B] leading-snug">
                    {item.subtitle}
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
