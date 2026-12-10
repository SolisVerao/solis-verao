import crypto from "node:crypto";
import {
  getMpAccessToken,
  getSiteUrl,
  isPublicHttpsUrl,
  requireMpAccessToken,
} from "@/lib/env";
import { isValidCPF, onlyDigits } from "@/lib/format";
import type { Order, OrderStatus } from "@/types/store";

const MP_API_BASE = "https://api.mercadopago.com";

export class MercadoPagoApiError extends Error {
  status: number;
  safeClientMessage: string;
  mpError?: string;
  mpMessage?: string;
  mpCause?: unknown;

  constructor(options: {
    status: number;
    safeClientMessage: string;
    mpError?: string;
    mpMessage?: string;
    mpCause?: unknown;
  }) {
    super(options.safeClientMessage);
    this.name = "MercadoPagoApiError";
    this.status = options.status;
    this.safeClientMessage = options.safeClientMessage;
    this.mpError = options.mpError;
    this.mpMessage = options.mpMessage;
    this.mpCause = options.mpCause;
  }
}

export interface MercadoPagoPaymentInfo {
  id: string;
  status: OrderStatus;
  rawStatus: string;
  externalReference?: string;
  transactionAmount: number;
  transactionAmountCents: number;
  dateApproved?: string;
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(getMpAccessToken());
}

export function getMercadoPagoMode(): "production" | "sandbox" | "demo" {
  const token = getMpAccessToken();
  if (!token) return "demo";
  return token.startsWith("TEST-") ? "sandbox" : "production";
}

export function getAppBaseUrl(): string {
  return getSiteUrl();
}

export function mapMercadoPagoStatus(mpStatus?: string): OrderStatus {
  switch ((mpStatus || "").toLowerCase()) {
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "cancelled":
      return "cancelled";
    case "refunded":
    case "charged_back":
      return "refunded";
    case "pending":
    case "in_process":
    case "authorized":
    case "in_mediation":
    default:
      return "pending";
  }
}

function centsToMpAmount(cents: number): number {
  return Number((Math.round(cents) / 100).toFixed(2));
}

function formatIsoWithBrOffset(addMs: number): string {
  const target = new Date(Date.now() + addMs);
  const offsetMinutes = -180; // -03:00 (Horário de Brasília)
  const shifted = new Date(target.getTime() + offsetMinutes * 60_000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mi = String(shifted.getUTCMinutes()).padStart(2, "0");
  const ss = String(shifted.getUTCSeconds()).padStart(2, "0");
  const ms = String(shifted.getUTCMilliseconds()).padStart(3, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}.${ms}-03:00`;
}

async function mpFetch<T>(
  apiPath: string,
  init: RequestInit = {},
  options?: { idempotencyKey?: string; allowNotFound?: boolean }
): Promise<T | null> {
  const token = requireMpAccessToken();
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (options?.idempotencyKey) {
    headers.set("X-Idempotency-Key", options.idempotencyKey);
  }

  const response = await fetch(`${MP_API_BASE}${apiPath}`, {
    ...init,
    method,
    headers,
    cache: "no-store",
  });

  if (options?.allowNotFound && response.status === 404) {
    return null;
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (!response.ok) {
    const mpError =
      typeof data.error === "string" ? data.error : undefined;
    const mpMessage =
      typeof data.message === "string" ? data.message : undefined;
    const mpCause = data.cause;

    // Registro detalhado no servidor sem expor token
    console.error(`[MercadoPago] ${method} ${apiPath} falhou`, {
      status: response.status,
      error: mpError,
      message: mpMessage,
      cause: mpCause,
    });

    throw new MercadoPagoApiError({
      status: response.status,
      safeClientMessage:
        "Não foi possível processar o pagamento com o Mercado Pago no momento. Tente novamente em instantes.",
      mpError,
      mpMessage,
      mpCause,
    });
  }

  return data as T;
}

function isMissingPixKeyError(err: MercadoPagoApiError): boolean {
  const combined = [
    err.mpMessage || "",
    err.mpError || "",
    JSON.stringify(err.mpCause || ""),
  ]
    .join(" ")
    .toLowerCase();

  return /key|chave|13253|qr_code|without.*key|collector|financial_institution|pix.*unavailable|payment_method/.test(
    combined
  );
}

export async function createMercadoPagoPixPayment(order: Order): Promise<{
  mpPaymentId: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl?: string;
  expiresAt?: string;
  status: OrderStatus;
  rawStatus: string;
}> {
  const siteUrl = getSiteUrl();
  const publicHttps = isPublicHttpsUrl(siteUrl);

  const [firstNameRaw, ...restName] = (order.customer.name || "Cliente Solis")
    .trim()
    .split(/\s+/);
  const firstName = firstNameRaw || "Cliente";
  const lastName = restName.join(" ") || "Solis";
  const cpfDigits = onlyDigits(order.customer.cpf || "");
  const hasValidCpf = isValidCPF(cpfDigits);
  const safeEmail = order.customer.email.includes("@")
    ? order.customer.email.trim()
    : "cliente@solisverao.com.br";

  const totalCents =
    order.totalCents ??
    order.pricing.totalCents ??
    Math.round(Number(order.pricing.total || 0) * 100);
  const expiresAt = formatIsoWithBrOffset(30 * 60 * 1000);

  const body: Record<string, unknown> = {
    transaction_amount: centsToMpAmount(totalCents),
    description: `Pedido ${order.id} — Solis Verão`,
    payment_method_id: "pix",
    external_reference: order.id,
    date_of_expiration: expiresAt,
    payer: {
      email: safeEmail,
      first_name: firstName,
      last_name: lastName,
      ...(hasValidCpf
        ? {
            identification: {
              type: "CPF",
              number: cpfDigits,
            },
          }
        : {}),
    },
  };

  if (publicHttps) {
    body.notification_url = `${siteUrl}/api/webhooks/mercadopago`;
  } else {
    console.warn(
      `[MercadoPago] SITE_URL (${siteUrl}) não é HTTPS público: omitindo notification_url no Pix. Para testar webhooks localmente, use ngrok e defina a URL HTTPS em SITE_URL.`
    );
  }

  try {
    const data = await mpFetch<{
      id?: string | number;
      status?: string;
      date_of_expiration?: string;
      point_of_interaction?: {
        transaction_data?: {
          qr_code?: string;
          qr_code_base64?: string;
          ticket_url?: string;
        };
      };
    }>(
      "/v1/payments",
      {
        method: "POST",
        body: JSON.stringify(body),
      },
      { idempotencyKey: crypto.randomUUID() }
    );

    const txData = data?.point_of_interaction?.transaction_data ?? {};
    const rawStatus = String(data?.status || "pending");
    return {
      mpPaymentId: String(data?.id || ""),
      qrCode: String(txData.qr_code || ""),
      qrCodeBase64: String(txData.qr_code_base64 || ""),
      ticketUrl: txData.ticket_url ? String(txData.ticket_url) : undefined,
      expiresAt: data?.date_of_expiration
        ? String(data.date_of_expiration)
        : expiresAt,
      status: mapMercadoPagoStatus(rawStatus),
      rawStatus,
    };
  } catch (err) {
    if (err instanceof MercadoPagoApiError && isMissingPixKeyError(err)) {
      throw new MercadoPagoApiError({
        status: 400,
        safeClientMessage:
          "Pix indisponível no momento: a conta do Mercado Pago precisa ter uma chave Pix cadastrada e ativa.",
        mpError: err.mpError,
        mpMessage: err.mpMessage,
        mpCause: err.mpCause,
      });
    }
    throw err;
  }
}

function buildPositiveCheckoutItems(order: Order) {
  const discountCents = Math.round(
    (order.pricing.couponDiscount + order.pricing.pixDiscount) * 100
  );
  const interestCents = Math.round(order.pricing.cardInterest * 100);
  const totalCents =
    order.totalCents ??
    order.pricing.totalCents ??
    Math.round(Number(order.pricing.total || 0) * 100);

  if (discountCents > 0 || interestCents > 0) {
    const summaryLabel = order.items
      .map((i) => `${i.quantity}x ${i.shortName}`)
      .join(", ")
      .slice(0, 180);

    return [
      {
        id: order.id,
        title: `Pedido ${order.id} — ${summaryLabel}`,
        quantity: 1,
        currency_id: "BRL",
        unit_price: centsToMpAmount(Math.max(100, totalCents)),
      },
    ];
  }

  const items = order.items.map((item) => ({
    id: `${item.productId}-${item.variantId}`,
    title: `${item.shortName} (${item.variantLabel})`,
    quantity: Math.max(1, Math.floor(item.quantity)),
    currency_id: "BRL",
    unit_price: centsToMpAmount(Math.round(item.unitPrice * 100)),
  }));

  const shippingCents = Math.round(order.pricing.shippingCost * 100);
  if (shippingCents > 0) {
    items.push({
      id: "frete",
      title: order.pricing.shippingLabel,
      quantity: 1,
      currency_id: "BRL",
      unit_price: centsToMpAmount(shippingCents),
    });
  }

  return items;
}

export async function createMercadoPagoCheckoutPreference(
  order: Order
): Promise<{
  mpPreferenceId: string;
  checkoutUrl: string;
}> {
  const token = requireMpAccessToken();
  const siteUrl = getSiteUrl();
  const publicHttps = isPublicHttpsUrl(siteUrl);
  const isSandboxToken = token.startsWith("TEST-");
  const items = buildPositiveCheckoutItems(order);

  const excludedTypes =
    order.paymentMethod === "boleto"
      ? [{ id: "credit_card" }, { id: "debit_card" }, { id: "bank_transfer" }]
      : order.paymentMethod === "credit_card"
        ? [{ id: "ticket" }]
        : [];

  const cpfDigits = onlyDigits(order.customer.cpf || "");
  const hasValidCpf = isValidCPF(cpfDigits);
  const cepDigits = onlyDigits(order.address.cep || "");
  const safeEmail = order.customer.email.includes("@")
    ? order.customer.email.trim()
    : "cliente@solisverao.com.br";

  const body: Record<string, unknown> = {
    items,
    payer: {
      name: order.customer.name || "Cliente Solis",
      email: safeEmail,
      ...(hasValidCpf
        ? {
            identification: {
              type: "CPF",
              number: cpfDigits,
            },
          }
        : {}),
      ...(cepDigits.length === 8 || order.address.street
        ? {
            address: {
              zip_code: cepDigits,
              street_name: order.address.street || "Rua",
              street_number: order.address.number || "S/N",
            },
          }
        : {}),
    },
    external_reference: order.id,
    payment_methods: {
      excluded_payment_types: excludedTypes,
      installments: 12,
    },
  };

  if (publicHttps) {
    body.back_urls = {
      success: `${siteUrl}/checkout/sucesso?order=${encodeURIComponent(order.id)}`,
      pending: `${siteUrl}/checkout/pendente?order=${encodeURIComponent(order.id)}`,
      failure: `${siteUrl}/checkout/erro?order=${encodeURIComponent(order.id)}`,
    };
    body.auto_return = "approved";
    body.notification_url = `${siteUrl}/api/webhooks/mercadopago`;
  } else {
    console.warn(
      `[MercadoPago] SITE_URL (${siteUrl}) não é HTTPS público: omitindo back_urls, auto_return e notification_url no Checkout Pro. Para testar retorno e webhook localmente, use ngrok e defina a URL HTTPS em SITE_URL.`
    );
  }

  const data = await mpFetch<{
    id?: string;
    init_point?: string;
    sandbox_init_point?: string;
  }>("/checkout/preferences", {
    method: "POST",
    body: JSON.stringify(body),
  });

  const checkoutUrl = isSandboxToken
    ? String(data?.sandbox_init_point || data?.init_point || "")
    : String(data?.init_point || data?.sandbox_init_point || "");

  if (!data?.id || !checkoutUrl) {
    throw new MercadoPagoApiError({
      status: 502,
      safeClientMessage:
        "Não foi possível iniciar o Checkout Pro no Mercado Pago.",
    });
  }

  return {
    mpPreferenceId: String(data.id),
    checkoutUrl,
  };
}

function mapRawPaymentToInfo(
  raw: Record<string, unknown>
): MercadoPagoPaymentInfo {
  const rawStatus = String(raw.status || "pending");
  const amount = Number(raw.transaction_amount || 0);
  return {
    id: String(raw.id || ""),
    status: mapMercadoPagoStatus(rawStatus),
    rawStatus,
    externalReference: raw.external_reference
      ? String(raw.external_reference)
      : undefined,
    transactionAmount: amount,
    transactionAmountCents: Math.round((amount + Number.EPSILON) * 100),
    dateApproved: raw.date_approved ? String(raw.date_approved) : undefined,
  };
}

export async function getMercadoPagoPayment(
  paymentId: string
): Promise<MercadoPagoPaymentInfo | null> {
  const data = await mpFetch<Record<string, unknown>>(
    `/v1/payments/${encodeURIComponent(paymentId)}`,
    { method: "GET" },
    { allowNotFound: true }
  );
  if (!data || !data.id) return null;
  return mapRawPaymentToInfo(data);
}

export async function searchMercadoPagoPaymentsByReference(
  externalReference: string
): Promise<MercadoPagoPaymentInfo | null> {
  if (!externalReference) return null;

  const data = await mpFetch<{ results?: Array<Record<string, unknown>> }>(
    `/v1/payments/search?external_reference=${encodeURIComponent(
      externalReference
    )}&sort=date_created&criteria=desc&limit=5`,
    { method: "GET" }
  );

  const results = Array.isArray(data?.results) ? data.results : [];
  if (results.length === 0) return null;
  return mapRawPaymentToInfo(results[0]);
}
