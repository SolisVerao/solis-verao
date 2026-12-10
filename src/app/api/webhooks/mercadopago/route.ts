import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { getMpWebhookSecret } from "@/lib/env";
import { getRequestGeo } from "@/lib/geo";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
} from "@/lib/mercadopago";
import {
  getExpectedOrderTotalCents,
  isPaymentAmountMatchingOrder,
} from "@/lib/order-sync";
import {
  applyPaymentStatusUpdate,
  getOrderById,
  recordPaymentEvent,
} from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifyWebhookSignature(params: {
  request: Request;
  rawDataId: string | null;
}): { ok: boolean; reason?: string } {
  const secret = getMpWebhookSecret();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return {
        ok: false,
        reason: "MP_WEBHOOK_SECRET não configurada em produção.",
      };
    }
    return { ok: true };
  }

  const xSignature = params.request.headers.get("x-signature");
  const xRequestId = params.request.headers.get("x-request-id");
  if (!xSignature || !xRequestId) {
    return { ok: false, reason: "Cabeçalhos de assinatura ausentes." };
  }

  let ts = "";
  let v1 = "";
  for (const part of xSignature.split(",")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === "ts") ts = val;
    else if (key === "v1") v1 = val;
  }

  if (!ts || !v1) {
    return { ok: false, reason: "Formato de x-signature inválido." };
  }

  // Documentação oficial Mercado Pago: se data.id for alfanumérico, usar minúsculas
  const normalizedId = params.rawDataId
    ? params.rawDataId.trim().toLowerCase()
    : "";

  let manifest = "";
  if (normalizedId) manifest += `id:${normalizedId};`;
  if (xRequestId) manifest += `request-id:${xRequestId.trim()};`;
  if (ts) manifest += `ts:${ts};`;

  const computedHex = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");

  const cleanV1 = v1.toLowerCase();
  if (!/^[0-9a-f]+$/.test(cleanV1) || cleanV1.length !== computedHex.length) {
    return { ok: false, reason: "Hash v1 inválido." };
  }

  try {
    const valid = crypto.timingSafeEqual(
      Buffer.from(computedHex, "hex"),
      Buffer.from(cleanV1, "hex")
    );
    return valid
      ? { ok: true }
      : { ok: false, reason: "Assinatura HMAC divergente." };
  } catch {
    return { ok: false, reason: "Falha ao comparar assinatura." };
  }
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const rawText = await request.text().catch(() => "");
    let body: Record<string, unknown> = {};
    if (rawText) {
      try {
        body = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        body = {};
      }
    }

    const bodyData =
      body.data && typeof body.data === "object"
        ? (body.data as Record<string, unknown>)
        : {};

    const queryDataId =
      url.searchParams.get("data.id") || url.searchParams.get("id");
    const bodyDataId =
      bodyData.id !== undefined
        ? String(bodyData.id)
        : body.id !== undefined
          ? String(body.id)
          : null;

    const paymentId = queryDataId || bodyDataId;
    const signatureCheck = verifyWebhookSignature({
      request,
      rawDataId: queryDataId || bodyDataId,
    });

    if (!signatureCheck.ok) {
      console.warn("[Webhook MP] Assinatura inválida:", signatureCheck.reason);
      return NextResponse.json(
        { error: "Assinatura inválida." },
        { status: 401 }
      );
    }

    const topic = String(
      url.searchParams.get("type") ||
        url.searchParams.get("topic") ||
        body.type ||
        body.topic ||
        ""
    ).toLowerCase();

    if (topic !== "payment") {
      return NextResponse.json({
        received: true,
        ignored: "non_payment_topic",
      });
    }

    if (!paymentId) {
      return NextResponse.json({
        received: true,
        ignored: "missing_payment_id",
      });
    }

    if (!isMercadoPagoConfigured()) {
      return NextResponse.json({ received: true, mode: "demo" });
    }

    const mpPayment = await getMercadoPagoPayment(String(paymentId));
    if (!mpPayment) {
      // Ex.: "Simular notificação" no painel MP envia ID fictício -> 404 na API MP
      return NextResponse.json({
        received: true,
        ignored: "payment_not_found",
      });
    }

    const xRequestId = request.headers.get("x-request-id") || "";
    const payloadHash = crypto
      .createHash("sha256")
      .update(`${paymentId}:${mpPayment.rawStatus}:${rawText}`)
      .digest("hex")
      .slice(0, 24);
    const eventId = xRequestId
      ? `${paymentId}:${xRequestId}`
      : `${paymentId}:${mpPayment.rawStatus}:${payloadHash}`;

    const isNewEvent = await recordPaymentEvent({
      id: eventId,
      mpPaymentId: mpPayment.id,
      eventType: `payment.${mpPayment.rawStatus}`,
      requestId: xRequestId,
      payloadHash,
    });

    if (!isNewEvent) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    if (!mpPayment.externalReference) {
      return NextResponse.json({
        received: true,
        ignored: "missing_external_reference",
      });
    }

    const order = await getOrderById(mpPayment.externalReference);
    if (!order) {
      return NextResponse.json({
        received: true,
        ignored: "order_not_found",
      });
    }

    if (
      mpPayment.status === "approved" &&
      !isPaymentAmountMatchingOrder(order, mpPayment)
    ) {
      console.error("[Webhook MP] Valor pago diferente do total do pedido.", {
        orderId: order.id,
        expectedCents: getExpectedOrderTotalCents(order),
        paidCents: mpPayment.transactionAmountCents,
      });
      return NextResponse.json({
        received: true,
        ignored: "amount_mismatch",
      });
    }

    const { updated, transitionedToApproved } = await applyPaymentStatusUpdate({
      orderId: order.id,
      nextStatus: mpPayment.status,
      mpPaymentId: mpPayment.id,
      mpStatus: mpPayment.rawStatus,
      paidAt: mpPayment.dateApproved,
    });

    if (updated && transitionedToApproved) {
      await recordPurchaseApproved(updated, getRequestGeo(request));
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error(
      "[Webhook MP] Erro ao processar notificação:",
      err instanceof Error ? err.message : String(err)
    );
    return NextResponse.json({ received: true, warning: "handled_with_error" });
  }
}
