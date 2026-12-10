import Link from "next/link";
import { ArrowLeft, CheckCircle2, MessageCircle } from "lucide-react";
import { STORE_CONFIG } from "@/data/store";
import { formatBRL } from "@/lib/format";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
} from "@/lib/mercadopago";
import { getOrderById, updateOrder } from "@/lib/order-store";

export const dynamic = "force-dynamic";

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{
    order?: string;
    external_reference?: string;
    payment_id?: string;
    collection_id?: string;
  }>;
}) {
  const params = await searchParams;
  const orderId = params.order || params.external_reference || "";
  const mpPaymentId = params.payment_id || params.collection_id || "";

  let order = orderId ? await getOrderById(orderId) : null;

  if (isMercadoPagoConfigured() && mpPaymentId && orderId) {
    try {
      const mpPayment = await getMercadoPagoPayment(mpPaymentId);
      if (mpPayment.status === "approved" && order) {
        const updated = await updateOrder(order.id, (curr) => ({
          ...curr,
          status: "approved",
          paymentData: {
            ...curr.paymentData,
            mpPaymentId: mpPayment.id,
          },
        }));
        if (updated) order = updated;
      }
    } catch {
      // Segue exibindo confirmação com base nos parâmetros de retorno
    }
  }

  const waUrl = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    `Olá Solis Verão! Meu pagamento foi aprovado${orderId ? ` (Pedido #${orderId})` : ""}.`
  )}`;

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
          {orderId && (
            <p className="text-sm text-[#475569]">
              Pedido <strong className="text-[#0B2545]">#{orderId}</strong>{" "}
              confirmado e encaminhado para separação.
            </p>
          )}
        </div>

        {order && (
          <div className="bg-[#FAF7F2] rounded-2xl border border-[#E7E1D7] p-4 text-left text-sm space-y-1.5">
            <p className="font-bold text-[#0B2545]">
              {order.customer.name || "Cliente"}
            </p>
            <p className="text-xs text-[#475569]">
              Total: <strong>{formatBRL(order.pricing.total)}</strong> •{" "}
              {order.pricing.shippingLabel}
            </p>
          </div>
        )}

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
