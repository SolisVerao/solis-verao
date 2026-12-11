import { isMisticPayConfigured } from "@/lib/env";

export type PaymentGatewayMode = "misticpay" | "unconfigured";
export type AdminPaymentMode = "misticpay" | "unconfigured";

export function getActivePaymentGateway(): PaymentGatewayMode {
  return isMisticPayConfigured() ? "misticpay" : "unconfigured";
}

export function isLivePaymentConfigured(): boolean {
  return isMisticPayConfigured();
}

export function isRealOrderMode(mode: string): boolean {
  return mode === "misticpay";
}

export function getAdminPaymentMode(): AdminPaymentMode {
  return isMisticPayConfigured() ? "misticpay" : "unconfigured";
}
