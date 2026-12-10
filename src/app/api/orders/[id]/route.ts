import { NextResponse } from "next/server";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { getRequestGeo } from "@/lib/geo";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
} from "@/lib/mercadopago";
import { getOrderById, updateOrder } from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const queryMpId = url.searchParams.get("mpPaymentId")?.trim();

  let order = await getOrderById(id);

  const mpIdToCheck = order?.paymentData?.mpPaymentId || queryMpId;

  if (
    isMercadoPagoConfigured() &&
    mpIdToCheck &&
    (!order || order.status === "pending")
  ) {
    try {
      const mpPayment = await getMercadoPagoPayment(mpIdToCheck);
      if (order && mpPayment.status !== order.status) {
        const updated = await updateOrder(order.id, (curr) => ({
          ...curr,
          status: mpPayment.status,
          paymentData: {
            ...curr.paymentData,
            mpPaymentId: mpPayment.id,
          },
        }));
        if (updated) {
          order = updated;
          if (updated.status === "approved") {
            await recordPurchaseApproved(updated, getRequestGeo(request));
          }
        }
      }

      if (!order) {
        return NextResponse.json({
          order: null,
          status: mpPayment.status,
          mpPaymentId: mpPayment.id,
        });
      }
    } catch {
      // Fallback para o status atual salvo se a consulta pontual falhar
    }
  }

  if (!order) {
    return NextResponse.json(
      { error: "Pedido não encontrado." },
      { status: 404 }
    );
  }

  return NextResponse.json({ order, status: order.status });
}
