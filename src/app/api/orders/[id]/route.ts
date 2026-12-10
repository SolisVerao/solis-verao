import { NextResponse } from "next/server";
import { getRequestGeo } from "@/lib/geo";
import {
  syncOrderWithMercadoPago,
  toPublicOrderStatus,
} from "@/lib/order-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const order = await syncOrderWithMercadoPago(id, getRequestGeo(request));

  if (!order) {
    return NextResponse.json(
      { error: "Pedido não encontrado." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    status: order.status,
    order: toPublicOrderStatus(order),
  });
}
