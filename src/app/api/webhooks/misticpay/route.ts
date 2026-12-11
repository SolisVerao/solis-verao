import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { getMisticPayWebhookToken, isMisticPayConfigured } from "@/lib/env";
import { getRequestGeo } from "@/lib/geo";
import { checkMisticPayTransaction } from "@/lib/misticpay";
import {
  applyPaymentStatusUpdate,
  getOrderById,
  recordPaymentEvent,
} from "@/lib/order-store";
import { getExpectedOrderTotalCents } from "@/lib/order-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function verifyOptionalWebhookToken(request: Request): boolean {
  const configuredToken = getMisticPayWebhookToken();
  if (!configuredToken) return true;

  const url = new URL(request.url);
  const provided =
    url.searchParams.get("token")?.trim() ||
    request.headers.get("x-webhook-token")?.trim() ||
    "";

  if (!provided) return false;
  return crypto.timingSafeEqual(
    sha256Buffer(provided),
    sha256Buffer(configuredToken)
  );
}

export async function POST(request: Request) {
  if (!verifyOptionalWebhookToken(request)) {
    return NextResponse.json(
      { error: "Token de webhook MisticPay inválido." },
      { status: 401 }
    );
  }

  const rawText = await request.text().catch(() => "");
  let payload: Record<string, unknown> | null = null;
  try {
    payload = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    payload = null;
  }

  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ received: true, ignored: true });
  }

  const nested =
    payload.data && typeof payload.data === "object"
      ? (payload.data as Record<string, unknown>)
      : {};
  const body = Object.keys(nested).length > 0 ? nested : payload;

  const txType = String(
    body.transactionType || payload.transactionType || ""
  ).toUpperCase();
  if (txType.includes("SAQUE") || txType.includes("WITHDRAW")) {
    return NextResponse.json({ received: true, ignored: txType });
  }

  const txId = String(body.transactionId || payload.transactionId || "").trim();
  const clientTxId = String(
    body.clientTransactionId ||
      body.externalReference ||
      payload.clientTransactionId ||
      ""
  ).trim();
  const rawStatus = String(
    body.transactionState ||
      body.status ||
      payload.transactionState ||
      payload.status ||
      ""
  ).trim();

  if (!isMisticPayConfigured() || !txId) {
    return NextResponse.json({ received: true, configured: isMisticPayConfigured() });
  }

  const payloadHash = crypto
    .createHash("sha256")
    .update(rawText || JSON.stringify(payload))
    .digest("hex");

  await recordPaymentEvent({
    id: `misticpay:${txId}:${rawStatus || "event"}`,
    mpPaymentId: txId,
    eventType: "misticpay_webhook",
    payloadHash,
  });

  try {
    const verified = await checkMisticPayTransaction(txId);
    if (!verified) {
      return NextResponse.json({
        received: true,
        ignored: "transaction_not_found",
      });
    }

    const candidates = Array.from(
      new Set([verified.clientTransactionId, clientTxId, txId].filter(Boolean))
    );
    let order = null;
    for (const candidateId of candidates) {
      order = await getOrderById(candidateId);
      if (order) break;
    }

    if (!order) {
      return NextResponse.json({
        received: true,
        ignored: "order_not_found",
      });
    }

    if (
      verified.status === "approved" &&
      verified.amountCents > 0 &&
      verified.amountCents !== getExpectedOrderTotalCents(order)
    ) {
      console.warn("[Webhook MisticPay] Valor diverge do total do pedido.", {
        orderId: order.id,
        expectedCents: getExpectedOrderTotalCents(order),
        paidCents: verified.amountCents,
      });
      return NextResponse.json({
        received: true,
        ignored: "amount_mismatch",
      });
    }

    const { updated, transitionedToApproved } = await applyPaymentStatusUpdate({
      orderId: order.id,
      nextStatus: verified.status,
      mpPaymentId: verified.id || txId,
      mpStatus: verified.rawStatus || rawStatus,
    });

    if (updated && transitionedToApproved) {
      await recordPurchaseApproved(updated, getRequestGeo(request));
    }

    return NextResponse.json({
      received: true,
      orderId: order.id,
      status: updated?.status ?? verified.status,
    });
  } catch (err) {
    console.error("[Webhook MisticPay] Erro ao processar notificação:", {
      txId,
      message: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ received: true, retryableError: true });
  }
}
