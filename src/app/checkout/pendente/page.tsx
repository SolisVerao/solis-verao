import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CheckoutPendingPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; external_reference?: string }>;
}) {
  const params = await searchParams;
  const orderId = params.order || params.external_reference || "";

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
      <div className="bg-white border border-[#E7E1D7] rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <Clock className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-extrabold text-[#0B2545]">
            Pagamento em Processamento
          </h1>
          <p className="text-sm text-[#475569]">
            {orderId
              ? `Seu pedido #${orderId} está aguardando a confirmação do pagamento.`
              : "Seu pedido está aguardando confirmação bancária."}{" "}
            Assim que o gateway aprovar, enviaremos o código de rastreio por e-mail e WhatsApp.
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
