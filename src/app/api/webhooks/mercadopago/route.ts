import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { getMpWebhookSecret } from "@/lib/env";
import { getRequestGeo } from "@/lib/geo";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
} from "@/lib/mercadopago";
import { updateOrder } from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifyWebhookSignature(
  request: Request,
  dataId: string | null
): boolean {
  const secret = getMpWebhookSecret();
  if (!secret || !dataId) return true;

  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id");
  if (!xSignature || !xRequestId) return false;

  const parts = Object.fromEntries(
    xSignature.split(",").map((part) => {
      const [k, v] = part.trim().split("=");
      return [k, v];
    })
  );

  if (!parts.ts || !parts.v1) return false;

  const manifest = `id:${dataId};request-id:${xRequestId};ts:${parts.ts};`;
  const computed = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(computed, "hex"),
      Buffer.from(parts.v1, "hex")
    );
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    if (!isMercadoPagoConfigured()) {
      return NextResponse.json({ received: true, mode: "demo" });
    }

    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const topic =
      url.searchParams.get("type") ||
      url.searchParams.get("topic") ||
      body?.type ||
      body?.topic;

    const paymentId =
      url.searchParams.get("data.id") ||
      url.searchParams.get("id") ||
      body?.data?.id ||
      body?.id;

    if (!verifyWebhookSignature(request, paymentId ? String(paymentId) : null)) {
      return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
    }

    if (topic === "payment" && paymentId) {
      const mpPayment = await getMercadoPagoPayment(String(paymentId));
      if (mpPayment.externalReference) {
        const updated = await updateOrder(mpPayment.externalReference, (order) => ({
          ...order,
          status: mpPayment.status,
          paymentData: {
            ...order.paymentData,
            mpPaymentId: mpPayment.id,
          },
        }));
        if (updated && mpPayment.status === "approved") {
          await recordPurchaseApproved(updated, getRequestGeo(request));
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao processar webhook.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
