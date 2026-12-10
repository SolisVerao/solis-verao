import { isValidCPF, onlyDigits } from "@/lib/format";
import type { Order, OrderStatus } from "@/types/store";

const MP_API_BASE = "https://api.mercadopago.com";

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());
}

export function getMercadoPagoMode(): "production" | "sandbox" | "demo" {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() || "";
  if (!token) return "demo";
  return token.startsWith("TEST-") ? "sandbox" : "production";
}

function getAccessToken(): string {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado.");
  }
  return token;
}

export function getAppBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "")}`;

  const vercelPreview = process.env.VERCEL_URL?.trim();
  if (vercelPreview) return `https://${vercelPreview.replace(/^https?:\/\//, "")}`;

  return "http://localhost:3000";
}

export function mapMercadoPagoStatus(mpStatus?: string): OrderStatus {
  switch (mpStatus) {
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "cancelled":
    case "refunded":
    case "charged_back":
      return "cancelled";
    default:
      return "pending";
  }
}

export async function createMercadoPagoPixPayment(order: Order): Promise<{
  mpPaymentId: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl?: string;
  expiresAt?: string;
  status: OrderStatus;
}> {
  const token = getAccessToken();
  const baseUrl = getAppBaseUrl();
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

  const body: Record<string, unknown> = {
    transaction_amount: Number(order.pricing.total.toFixed(2)),
    description: `Pedido ${order.id} — Solis Verão`,
    payment_method_id: "pix",
    external_reference: order.id,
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

  if (baseUrl.startsWith("https://")) {
    body.notification_url = `${baseUrl}/api/webhooks/mercadopago`;
  }

  const response = await fetch(`${MP_API_BASE}/v1/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Idempotency-Key": `${order.id}-pix`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.message || "Erro ao criar pagamento Pix no Mercado Pago."
    );
  }

  const txData = data?.point_of_interaction?.transaction_data ?? {};
  return {
    mpPaymentId: String(data.id),
    qrCode: String(txData.qr_code || ""),
    qrCodeBase64: String(txData.qr_code_base64 || ""),
    ticketUrl: txData.ticket_url ? String(txData.ticket_url) : undefined,
    expiresAt: data.date_of_expiration
      ? String(data.date_of_expiration)
      : undefined,
    status: mapMercadoPagoStatus(data.status),
  };
}

function buildPositiveCheckoutItems(order: Order) {
  const discountTotal =
    order.pricing.couponDiscount + order.pricing.pixDiscount;

  // Quando há cupom/desconto ou juros, consolidar em item único positivo garante
  // soma exata com total do pedido sem enviar unit_price negativo ao Mercado Pago.
  if (discountTotal > 0 || order.pricing.cardInterest > 0) {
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
        unit_price: Number(Math.max(0.01, order.pricing.total).toFixed(2)),
      },
    ];
  }

  const items = order.items.map((item) => ({
    id: `${item.productId}-${item.variantId}`,
    title: `${item.shortName} (${item.variantLabel})`,
    quantity: item.quantity,
    currency_id: "BRL",
    unit_price: Number(item.unitPrice.toFixed(2)),
  }));

  if (order.pricing.shippingCost > 0) {
    items.push({
      id: "frete",
      title: order.pricing.shippingLabel,
      quantity: 1,
      currency_id: "BRL",
      unit_price: Number(order.pricing.shippingCost.toFixed(2)),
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
  const token = getAccessToken();
  const baseUrl = getAppBaseUrl();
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
    back_urls: {
      success: `${baseUrl}/checkout/sucesso?order=${encodeURIComponent(order.id)}`,
      pending: `${baseUrl}/checkout/pendente?order=${encodeURIComponent(order.id)}`,
      failure: `${baseUrl}/checkout/erro?order=${encodeURIComponent(order.id)}`,
    },
    payment_methods: {
      excluded_payment_types: excludedTypes,
      installments: 12,
    },
  };

  if (baseUrl.startsWith("https://")) {
    body.notification_url = `${baseUrl}/api/webhooks/mercadopago`;
    body.auto_return = "approved";
  }

  const response = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.message || "Erro ao criar Checkout Pro no Mercado Pago."
    );
  }

  const checkoutUrl = isSandboxToken
    ? String(data.sandbox_init_point || data.init_point)
    : String(data.init_point || data.sandbox_init_point);

  return {
    mpPreferenceId: String(data.id),
    checkoutUrl,
  };
}

export async function getMercadoPagoPayment(paymentId: string): Promise<{
  id: string;
  status: OrderStatus;
  externalReference?: string;
}> {
  const token = getAccessToken();
  const response = await fetch(
    `${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.message || "Erro ao consultar pagamento no Mercado Pago."
    );
  }

  return {
    id: String(data.id),
    status: mapMercadoPagoStatus(data.status),
    externalReference: data.external_reference
      ? String(data.external_reference)
      : undefined,
  };
}
