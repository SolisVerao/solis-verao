import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminPassword } from "@/lib/admin-auth";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { getOrderById, updateOrder } from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PatchOrderSchema = z.object({
  status: z.enum(["pending", "approved", "cancelled", "refunded"]).optional(),
  fulfillmentStatus: z.enum(["aguardando", "enviado", "entregue"]).optional(),
  trackingCode: z.string().trim().max(64).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const provided = request.headers.get("x-admin-password");
    const auth = verifyAdminPassword(provided);

    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.reason || "Não autorizado." },
        { status: 401 }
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

    const body = await request.json().catch(() => ({}));
    const parsed = PatchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para atualizar pedido." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const updated = await updateOrder(id, (order) => ({
      ...order,
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.status === "approved"
        ? { paidAt: order.paidAt || nowIso }
        : {}),
      ...(parsed.data.fulfillmentStatus !== undefined
        ? { fulfillmentStatus: parsed.data.fulfillmentStatus }
        : {}),
      ...(parsed.data.trackingCode !== undefined
        ? { trackingCode: parsed.data.trackingCode }
        : {}),
    }));

    if (
      updated &&
      parsed.data.status === "approved" &&
      existing.status !== "approved"
    ) {
      await recordPurchaseApproved(updated);
    }

    return NextResponse.json({ order: updated });
  } catch (err) {
    console.error("[Admin Order PATCH] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao atualizar pedido.",
      },
      { status: 500 }
    );
  }
}
