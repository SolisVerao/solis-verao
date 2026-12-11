import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/admin-auth";
import {
  getStoreBackend,
  isPersistentStoreConfigured,
  listOrders,
} from "@/lib/order-store";
import { getAdminPaymentMode } from "@/lib/payment-gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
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
        paymentMode: getAdminPaymentMode(),
        storeBackend: getStoreBackend(),
        persistentStore: isPersistentStoreConfigured(),
        isDefaultPassword: auth.isDefaultPassword,
      },
    });
  } catch (err) {
    console.error("[Admin Orders GET] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao carregar pedidos.",
      },
      { status: 500 }
    );
  }
}
