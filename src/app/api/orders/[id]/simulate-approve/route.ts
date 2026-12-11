import { NextResponse } from "next/server";
import { getOrderById, updateOrder } from "@/lib/order-store";
import { isLivePaymentConfigured } from "@/lib/payment-gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (isLivePaymentConfigured()) {
    return NextResponse.json(
      { error: "Aprovação simulada desativada quando um gateway real está ativo." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await getOrderById(id);

  if (!existing) {
    return NextResponse.json(
      { error: "Pedido não encontrado." },
      { status: 404 }
    );
  }

  const updated = await updateOrder(id, (order) => ({
    ...order,
    status: "approved",
  }));

  return NextResponse.json({ order: updated });
}
