import { isMisticPayConfigured } from "@/lib/env";
import {
  getMercadoPagoMode,
  isMercadoPagoConfigured,
} from "@/lib/mercadopago";
import type { Order } from "@/types/store";

export type PaymentGatewayMode = "misticpay" | "mercadopago" | "demo";
export type AdminPaymentMode = "misticpay" | "production" | "sandbox" | "demo";

export function getActivePaymentGateway(): PaymentGatewayMode {
  if (isMisticPayConfigured()) return "misticpay";
  if (isMercadoPagoConfigured()) return "mercadopago";
  return "demo";
}

export function isLivePaymentConfigured(): boolean {
  return getActivePaymentGateway() !== "demo";
}

export function isRealOrderMode(mode: Order["mode"]): boolean {
  return mode === "misticpay" || mode === "mercadopago";
}

export function getAdminPaymentMode(): AdminPaymentMode {
  if (isMisticPayConfigured()) return "misticpay";
  return getMercadoPagoMode();
}
