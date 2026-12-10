import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CheckoutErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; external_reference?: string }>;
}) {
  const params = await searchParams;
  const orderId = params.order || params.external_reference || "";

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
      <div className="bg-white border border-red-200 rounded-3xl shadow-xl max-w-lg w-full p-8 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-extrabold text-[#0B2545]">
            Pagamento não concluído
          </h1>
          <p className="text-sm text-[#475569]">
            {orderId
              ? `O pagamento do pedido #${orderId} foi cancelado ou recusado.`
              : "O pagamento não foi aprovado."}{" "}
            Você pode voltar à loja e tentar via Pix (com 5% OFF) ou outro cartão.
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
