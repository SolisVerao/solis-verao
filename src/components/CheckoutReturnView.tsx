import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  RotateCcw,
} from "lucide-react";
import { STORE_CONFIG } from "@/data/store";
import { formatBRL } from "@/lib/format";
import {
  syncOrderWithMercadoPago,
  toPublicOrderStatus,
} from "@/lib/order-sync";

export async function CheckoutReturnView({ orderId }: { orderId: string }) {
  const syncedOrder = orderId ? await syncOrderWithMercadoPago(orderId) : null;
  const order = syncedOrder ? toPublicOrderStatus(syncedOrder) : null;

  if (!order) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E7E1D7] rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-[#0B2545]">
              Pedido não localizado
            </h1>
            <p className="text-sm text-[#475569]">
              Não encontramos um pedido correspondente neste link. Se você acabou
              de finalizar sua compra, verifique o código no nosso atendimento.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-6 rounded-xl text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para a Loja</span>
          </Link>
        </div>
      </div>
    );
  }

  const waUrl = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    `Olá Solis Verão! Sobre meu pedido #${order.id}...`
  )}`;

  if (order.status === "approved") {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
        <div className="bg-white border border-[#BBF7D0] rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="inline-block bg-[#DCFCE7] text-[#15803D] text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
              Pagamento Aprovado
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545]">
              Obrigado pela compra!
            </h1>
            <p className="text-sm text-[#475569]">
              Pedido <strong className="text-[#0B2545]">#{order.id}</strong>{" "}
              confirmado no servidor e encaminhado para separação.
            </p>
          </div>

          <div className="bg-[#FAF7F2] rounded-2xl border border-[#E7E1D7] p-4 text-left text-sm space-y-1.5">
            <p className="font-bold text-[#0B2545]">
              Total: {formatBRL(order.pricing.total)}
            </p>
            <p className="text-xs text-[#475569]">
              {order.pricing.shippingLabel} ({order.pricing.shippingEta})
            </p>
            <ul className="pt-2 border-t border-[#E7E1D7] space-y-1 text-xs text-[#334155]">
              {order.items.map((item, idx) => (
                <li key={idx} className="flex justify-between gap-2">
                  <span>
                    {item.quantity}x {item.shortName} ({item.variantLabel})
                  </span>
                  <span className="font-semibold">
                    {formatBRL(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-3.5 px-5 rounded-xl text-sm"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Acompanhar no WhatsApp</span>
            </a>
            <Link
              href="/"
              className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-5 rounded-xl text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar para a Loja</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (order.status === "refunded") {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
        <div className="bg-white border border-purple-200 rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center mx-auto">
            <RotateCcw className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <span className="inline-block bg-purple-100 text-purple-800 text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
              Pagamento Reembolsado
            </span>
            <h1 className="font-display text-2xl font-extrabold text-[#0B2545]">
              Valor estornado
            </h1>
            <p className="text-sm text-[#475569]">
              O pedido <strong className="text-[#0B2545]">#{order.id}</strong>{" "}
              consta como reembolsado ou em contestação no gateway.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-6 rounded-xl text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para a Loja</span>
          </Link>
        </div>
      </div>
    );
  }

  if (order.status === "rejected" || order.status === "cancelled") {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
        <div className="bg-white border border-red-200 rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <span className="inline-block bg-red-100 text-red-700 text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
              Não Aprovado
            </span>
            <h1 className="font-display text-2xl font-extrabold text-[#0B2545]">
              Pagamento não concluído
            </h1>
            <p className="text-sm text-[#475569]">
              O pedido <strong className="text-[#0B2545]">#{order.id}</strong>{" "}
              foi recusado ou cancelado. Você pode voltar à loja e tentar via Pix
              (com 5% OFF) ou outro cartão.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white font-bold py-3.5 px-6 rounded-xl text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tentar Novamente na Loja</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
      <div className="bg-white border border-[#E7E1D7] rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <Clock className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <span className="inline-block bg-amber-100 text-amber-800 text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
            Aguardando Confirmação
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#0B2545]">
            Pagamento em Processamento
          </h1>
          <p className="text-sm text-[#475569]">
            O pedido <strong className="text-[#0B2545]">#{order.id}</strong> (
            {formatBRL(order.pricing.total)}) ainda está aguardando confirmação
            bancária. Assim que aprovar, enviaremos o rastreio.
          </p>
        </div>

        {order.paymentData?.ticketUrl && (
          <a
            href={order.paymentData.ticketUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-3 px-5 rounded-xl text-sm"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Abrir Guia de Pagamento</span>
          </a>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold py-3.5 px-5 rounded-xl text-sm"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Falar no WhatsApp</span>
          </a>
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:bg-[#133866] text-white font-bold py-3.5 px-5 rounded-xl text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para a Loja</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
