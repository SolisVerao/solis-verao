import { getOrderById } from "@/lib/order-store";
import type { Order, OrderStatus } from "@/types/store";

export interface PublicOrderStatus {
  id: string;
  status: OrderStatus;
  mpStatus?: string;
  mode: "whatsapp";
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
    whatsappUrl?: string;
  };
}

export function toPublicOrderStatus(order: Order): PublicOrderStatus {
  return {
    id: order.id,
    status: order.status,
    mpStatus: order.mpStatus,
    mode: "whatsapp",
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
      whatsappUrl: order.paymentData?.whatsappUrl,
    },
  };
}

export async function getPublicOrderById(
  orderId: string
): Promise<Order | null> {
  if (!orderId) return null;
  return getOrderById(orderId);
}
