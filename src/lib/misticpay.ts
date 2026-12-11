import QRCode from "qrcode";
import {
  getMisticPayApiBaseUrl,
  getMisticPayClientId,
  getMisticPayClientSecret,
  getMisticPayWebhookToken,
  getSiteUrl,
  isMisticPayConfigured,
  isPublicHttpsUrl,
} from "@/lib/env";
import { onlyDigits } from "@/lib/format";
import type { Order, OrderStatus } from "@/types/store";

export { isMisticPayConfigured };

export class MisticPayApiError extends Error {
  readonly status: number;
  readonly safeClientMessage: string;
  readonly details?: unknown;

  constructor(status: number, safeClientMessage: string, details?: unknown) {
    super(safeClientMessage);
    this.name = "MisticPayApiError";
    this.status = status;
    this.safeClientMessage = safeClientMessage;
    this.details = details;
  }
}

export interface MisticPayPixResult {
  transactionId: string;
  status: OrderStatus;
  rawStatus: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl?: string;
  expiresAt: string;
}

export interface MisticPayTransactionInfo {
  id: string;
  clientTransactionId: string;
  status: OrderStatus;
  rawStatus: string;
  amountCents: number;
  updatedAt?: string;
}

function getBasicAuthHeader(): string {
  const clientId = getMisticPayClientId();
  const clientSecret = getMisticPayClientSecret();
  if (!clientId || !clientSecret) {
    throw new MisticPayApiError(
      500,
      "Credenciais MisticPay (MISTICPAY_CLIENT_ID / MISTICPAY_CLIENT_SECRET) não configuradas no servidor."
    );
  }
  const encoded = Buffer.from(`${clientId}:${clientSecret}`, "utf8").toString(
    "base64"
  );
  return `Basic ${encoded}`;
}

export function mapMisticPayStatus(rawStatus: string | undefined): OrderStatus {
  const s = (rawStatus || "").trim().toUpperCase();
  if (
    s === "COMPLETO" ||
    s === "PAID" ||
    s === "APPROVED" ||
    s === "CONFIRMED" ||
    s === "CONCLUIDO"
  ) {
    return "approved";
  }
  if (s === "FALHA" || s === "FAILED" || s === "REJECTED") {
    return "rejected";
  }
  if (s === "CANCELADO" || s === "CANCELLED" || s === "EXPIRED") {
    return "cancelled";
  }
  if (
    s === "DEVOLVIDO" ||
    s === "DEVOLVIDO_PARCIAL" ||
    s === "REFUNDED"
  ) {
    return "refunded";
  }
  return "pending";
}

function getOrderAmountCents(order: Order): number {
  const cents =
    order.totalCents ??
    order.pricing?.totalCents ??
    Math.round(Number(order.pricing?.total || 0) * 100);
  if (!Number.isFinite(cents) || cents <= 0) {
    throw new MisticPayApiError(400, "Valor do pedido inválido para cobrança Pix.");
  }
  return Math.round(cents);
}

function centsToDecimalReais(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

function resolveMisticPayWebhookUrl(): string | undefined {
  const siteUrl = getSiteUrl();
  if (!isPublicHttpsUrl(siteUrl)) {
    console.warn(
      `[MisticPay] SITE_URL (${siteUrl}) não é HTTPS público. projectWebhook omitido neste ambiente.`
    );
    return undefined;
  }

  const base = `${siteUrl}/api/webhooks/misticpay`;
  const token = getMisticPayWebhookToken();
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

function stripBase64DataUrlPrefix(raw: string): string {
  return raw.replace(/^data:image\/[a-zA-Z+]+;base64,/i, "").trim();
}

function safePickRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return {};
  return raw as Record<string, unknown>;
}

async function misticPayFetch<T>(
  endpointPath: string,
  init: { method?: "GET" | "POST"; body?: Record<string, unknown> } = {}
): Promise<T> {
  const baseUrl = getMisticPayApiBaseUrl();
  const res = await fetch(`${baseUrl}${endpointPath}`, {
    method: init.method ?? "POST",
    headers: {
      Authorization: getBasicAuthHeader(),
      "Content-Type": "application/json",
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    cache: "no-store",
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    console.error("[MisticPay] Erro na API:", {
      path: endpointPath,
      status: res.status,
      message: json.message ?? json.error ?? null,
      code: json.code ?? null,
    });

    if (res.status === 401 || res.status === 403) {
      throw new MisticPayApiError(
        res.status,
        "Credenciais ou permissões da MisticPay inválidas (verifique CLIENT_ID, CLIENT_SECRET e escopos TRANSACTION_CREATE / TRANSACTION_READ).",
        json
      );
    }

    const detail =
      typeof json.message === "string" && json.message
        ? json.message
        : "Não foi possível gerar o Pix na MisticPay. Tente novamente em instantes.";

    throw new MisticPayApiError(res.status, detail, json);
  }

  return json as T;
}

export async function createMisticPayPixPayment(
  order: Order
): Promise<MisticPayPixResult> {
  if (!isMisticPayConfigured()) {
    throw new MisticPayApiError(500, "Gateway MisticPay não configurado.");
  }

  const payerDocument = onlyDigits(order.customer.cpf || "");
  if (payerDocument.length !== 11 && payerDocument.length !== 14) {
    throw new MisticPayApiError(
      400,
      "Informe um CPF válido (11 dígitos) ou CNPJ válido para gerar o Pix."
    );
  }

  const payerName =
    order.customer.name.trim() || "Cliente Solis Verao";
  const amount = centsToDecimalReais(getOrderAmountCents(order));
  const projectWebhook = resolveMisticPayWebhookUrl();

  const rawRes = await misticPayFetch<Record<string, unknown>>(
    "/api/transactions/create",
    {
      method: "POST",
      body: {
        amount,
        payerName,
        payerDocument,
        transactionId: order.id,
        description: `Pedido Solis Verao #${order.id}`,
        ...(projectWebhook ? { projectWebhook } : {}),
      },
    }
  );

  const nested = safePickRecord(rawRes.data ?? rawRes.transaction);
  const payload = Object.keys(nested).length > 0 ? nested : rawRes;

  const providerTransactionId = String(
    payload.transactionId ||
      payload.id ||
      rawRes.transactionId ||
      rawRes.id ||
      order.id
  );
  const copyPaste = String(
    payload.copyPaste ||
      payload.qrCode ||
      payload.pixCode ||
      payload.emv ||
      rawRes.copyPaste ||
      rawRes.qrCode ||
      ""
  ).trim();

  if (!copyPaste) {
    throw new MisticPayApiError(
      502,
      "A MisticPay não retornou o código Pix Copia e Cola para este pedido."
    );
  }

  let qrCodeBase64 = stripBase64DataUrlPrefix(
    String(
      payload.qrCodeBase64 ||
        payload.qrcodeBase64 ||
        rawRes.qrCodeBase64 ||
        ""
    )
  );

  if (!qrCodeBase64) {
    const generatedUrl = await QRCode.toDataURL(copyPaste, {
      width: 320,
      margin: 1,
    });
    qrCodeBase64 = stripBase64DataUrlPrefix(generatedUrl);
  }

  const qrcodeUrl = String(
    payload.qrcodeUrl || payload.qrCodeUrl || rawRes.qrcodeUrl || ""
  ).trim();
  const rawStatus = String(
    payload.transactionState ||
      payload.status ||
      rawRes.transactionState ||
      rawRes.status ||
      "PENDENTE"
  );

  return {
    transactionId: providerTransactionId,
    status: mapMisticPayStatus(rawStatus),
    rawStatus,
    qrCode: copyPaste,
    qrCodeBase64,
    ticketUrl: qrcodeUrl || undefined,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

export async function checkMisticPayTransaction(
  transactionId: string
): Promise<MisticPayTransactionInfo | null> {
  if (!transactionId) return null;

  try {
    const rawRes = await misticPayFetch<Record<string, unknown>>(
      "/api/transactions/check",
      {
        method: "POST",
        body: { transactionId },
      }
    );

    const nested = safePickRecord(rawRes.transaction ?? rawRes.data);
    const tx = Object.keys(nested).length > 0 ? nested : rawRes;

    const rawStatus = String(
      tx.transactionState || tx.status || rawRes.transactionState || ""
    );
    const rawValue = Number(tx.value ?? tx.amount ?? rawRes.value ?? 0);

    return {
      id: String(tx.transactionId || tx.id || transactionId),
      clientTransactionId: String(
        tx.clientTransactionId ||
          tx.externalReference ||
          tx.transactionId ||
          transactionId
      ),
      status: mapMisticPayStatus(rawStatus),
      rawStatus,
      amountCents:
        Number.isFinite(rawValue) && rawValue > 0
          ? Math.round(rawValue * 100)
          : 0,
      updatedAt:
        String(tx.updatedAt || tx.createdAt || "") || undefined,
    };
  } catch (err) {
    if (err instanceof MisticPayApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}
