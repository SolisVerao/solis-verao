import { recordPurchaseApproved } from "@/lib/analytics-store";
import { isMisticPayConfigured } from "@/lib/env";
import type { RequestGeo } from "@/lib/geo";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
  searchMercadoPagoPaymentsByReference,
  type MercadoPagoPaymentInfo,
} from "@/lib/mercadopago";
import { checkMisticPayTransaction } from "@/lib/misticpay";
import {
  applyPaymentStatusUpdate,
  getOrderById,
  touchOrderMpSync,
} from "@/lib/order-store";
import type { Order, OrderStatus } from "@/types/store";

const SYNC_COOLDOWN_MS = 10_000;
const recentSyncTimestamps = new Map<string, number>();

export interface PublicOrderStatus {
  id: string;
  status: OrderStatus;
  mpStatus?: string;
  mode: "misticpay" | "mercadopago" | "demo";
  paymentMethod: Order["paymentMethod"];
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
  items: Array<{
    shortName: string;
    variantLabel: string;
    quantity: number;
    lineTotal: number;
  }>;
  pricing: {
    subtotal: number;
    couponDiscount: number;
    shippingLabel: string;
    shippingEta: string;
    shippingCost: number;
    pixDiscount: number;
    cardInterest: number;
    installments: number;
    total: number;
  };
  paymentData: {
    qrCode?: string;
    qrCodeBase64?: string;
    ticketUrl?: string;
    expiresAt?: string;
    boletoLine?: string;
  };
}

export function toPublicOrderStatus(order: Order): PublicOrderStatus {
  return {
    id: order.id,
    status: order.status,
    mpStatus: order.mpStatus,
    mode: order.mode,
    paymentMethod: order.paymentMethod,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items.map((item) => ({
      shortName: item.shortName,
      variantLabel: item.variantLabel,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    pricing: {
      subtotal: order.pricing.subtotal,
      couponDiscount: order.pricing.couponDiscount,
      shippingLabel: order.pricing.shippingLabel,
      shippingEta: order.pricing.shippingEta,
      shippingCost: order.pricing.shippingCost,
      pixDiscount: order.pricing.pixDiscount,
      cardInterest: order.pricing.cardInterest,
      installments: order.pricing.installments,
      total: order.pricing.total,
    },
    paymentData: {
      qrCode: order.paymentData?.qrCode,
      qrCodeBase64: order.paymentData?.qrCodeBase64,
      ticketUrl: order.paymentData?.ticketUrl,
      expiresAt: order.paymentData?.expiresAt,
      boletoLine: order.paymentData?.boletoLine,
    },
  };
}

export function getExpectedOrderTotalCents(order: Order): number {
  return (
    order.totalCents ??
    order.pricing?.totalCents ??
    Math.round(Number(order.pricing?.total || 0) * 100)
  );
}

export function isPaymentAmountMatchingOrder(
  order: Order,
  mpPayment: MercadoPagoPaymentInfo
): boolean {
  const expectedCents = getExpectedOrderTotalCents(order);
  return mpPayment.transactionAmountCents === expectedCents;
}

export async function syncOrderWithMercadoPago(
  orderId: string,
  geo?: RequestGeo
): Promise<Order | null> {
  if (!orderId) return null;

  const order = await getOrderById(orderId);
  if (!order) return null;

  if (order.mode === "demo" || order.status !== "pending") {
    return order;
  }

  if (order.mode === "misticpay") {
    if (!isMisticPayConfigured()) return order;

    const now = Date.now();
    const lastInMemory = recentSyncTimestamps.get(orderId) ?? 0;
    const lastInDb = order.lastMpSyncAt
      ? Date.parse(order.lastMpSyncAt) || 0
      : 0;
    const lastSyncMs = Math.max(lastInMemory, lastInDb);

    if (now - lastSyncMs < SYNC_COOLDOWN_MS) {
      return order;
    }

    recentSyncTimestamps.set(orderId, now);
    await touchOrderMpSync(orderId, new Date(now).toISOString()).catch(
      () => undefined
    );

    try {
      const txId = order.mpPaymentId || order.paymentData?.mpPaymentId || order.id;
      const misticTx = await checkMisticPayTransaction(txId);
      if (!misticTx) return order;

      if (
        misticTx.status === "approved" &&
        misticTx.amountCents > 0 &&
        misticTx.amountCents !== getExpectedOrderTotalCents(order)
      ) {
        console.warn("[OrderSync MisticPay] Valor diverge do total do pedido.", {
          orderId: order.id,
          expectedCents: getExpectedOrderTotalCents(order),
          paidCents: misticTx.amountCents,
        });
        return order;
      }

      const { updated, transitionedToApproved } = await applyPaymentStatusUpdate({
        orderId: order.id,
        nextStatus: misticTx.status,
        mpPaymentId: misticTx.id,
        mpStatus: misticTx.rawStatus,
      });

      if (updated && transitionedToApproved) {
        await recordPurchaseApproved(updated, geo);
      }

      return updated ?? order;
    } catch (err) {
      console.warn(
        "[OrderSync MisticPay] Falha pontual ao consultar transação:",
        err instanceof Error ? err.message : String(err)
      );
      return order;
    }
  }

  if (!isMercadoPagoConfigured()) {
    return order;
  }

  const now = Date.now();
  const lastInMemory = recentSyncTimestamps.get(orderId) ?? 0;
  const lastInDb = order.lastMpSyncAt
    ? Date.parse(order.lastMpSyncAt) || 0
    : 0;
  const lastSyncMs = Math.max(lastInMemory, lastInDb);

  if (now - lastSyncMs < SYNC_COOLDOWN_MS) {
    return order;
  }

  recentSyncTimestamps.set(orderId, now);
  const nowIso = new Date(now).toISOString();
  await touchOrderMpSync(orderId, nowIso).catch(() => undefined);

  try {
    let mpPayment = await searchMercadoPagoPaymentsByReference(order.id);
    if (!mpPayment && (order.mpPaymentId || order.paymentData?.mpPaymentId)) {
      const mpId = order.mpPaymentId || order.paymentData?.mpPaymentId || "";
      if (mpId) {
        mpPayment = await getMercadoPagoPayment(mpId);
      }
    }

    if (!mpPayment) {
      return order;
    }

    if (
      mpPayment.status === "approved" &&
      !isPaymentAmountMatchingOrder(order, mpPayment)
    ) {
      console.warn("[OrderSync] Valor pago diverge do total do pedido.", {
        orderId: order.id,
        expectedCents: getExpectedOrderTotalCents(order),
        paidCents: mpPayment.transactionAmountCents,
      });
      return order;
    }

    const { updated, transitionedToApproved } = await applyPaymentStatusUpdate({
      orderId: order.id,
      nextStatus: mpPayment.status,
      mpPaymentId: mpPayment.id,
      mpStatus: mpPayment.rawStatus,
      paidAt: mpPayment.dateApproved,
    });

    if (updated && transitionedToApproved) {
      await recordPurchaseApproved(updated, geo);
    }

    return updated ?? order;
  } catch (err) {
    console.warn(
      "[OrderSync] Falha pontual ao consultar status no Mercado Pago:",
      err instanceof Error ? err.message : String(err)
    );
    return order;
  }
}
