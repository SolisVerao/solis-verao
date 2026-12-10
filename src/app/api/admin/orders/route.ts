import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/admin-auth";
import { getMercadoPagoMode } from "@/lib/mercadopago";
import {
  getStoreBackend,
  isPersistentStoreConfigured,
  listOrders,
} from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const provided = request.headers.get("x-admin-password");
  const auth = verifyAdminPassword(provided);

  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.reason || "Não autorizado." },
      { status: 401 }
    );
  }

  const orders = await listOrders(150);

  return NextResponse.json({
    orders,
    meta: {
      paymentMode: getMercadoPagoMode(),
      storeBackend: getStoreBackend(),
      persistentStore: isPersistentStoreConfigured(),
      isDefaultPassword: auth.isDefaultPassword,
    },
  });
}
