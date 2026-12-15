export type PaymentGatewayMode = "whatsapp";
export type AdminPaymentMode = "whatsapp";

export function getActivePaymentGateway(): PaymentGatewayMode {
  return "whatsapp";
}

export function isLivePaymentConfigured(): boolean {
  return true;
}

export function isRealOrderMode(mode: string): boolean {
  return mode === "whatsapp";
}

export function getAdminPaymentMode(): AdminPaymentMode {
  return "whatsapp";
}
