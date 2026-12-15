import { STORE_CONFIG } from "@/data/store";
import { formatBRL, onlyDigits } from "@/lib/format";
import type { Order } from "@/types/store";

export const WHATSAPP_NUMBER = STORE_CONFIG.whatsappNumber;
export const WHATSAPP_DISPLAY = STORE_CONFIG.whatsappDisplay;

export function buildWhatsAppUrl(
  message: string,
  targetNumber = WHATSAPP_NUMBER
): string {
  const digits = onlyDigits(targetNumber) || WHATSAPP_NUMBER;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildOrderWhatsAppMessage(
  order: Order,
  notes?: string
): string {
  const lines: string[] = [
    `Olá *${STORE_CONFIG.brandName}*! ☀️ Gostaria de finalizar meu pedido *#${order.id}*:`,
    "",
    `👤 *Cliente:* ${order.customer.name || "Não informado"}`,
  ];

  if (order.customer.phone) {
    lines.push(`📱 *WhatsApp:* ${order.customer.phone}`);
  }
  if (order.customer.email) {
    lines.push(`✉️ *E-mail:* ${order.customer.email}`);
  }

  lines.push("", "🛒 *Itens do Pedido:*");
  for (const item of order.items) {
    lines.push(
      `• ${item.quantity}x ${item.shortName} (${item.variantLabel}) — ${formatBRL(item.lineTotal)}`
    );
  }

  lines.push("", `📦 *Subtotal:* ${formatBRL(order.pricing.subtotal)}`);

  if (order.pricing.couponCode && order.pricing.couponDiscount > 0) {
    lines.push(
      `🎟️ *Cupom (${order.pricing.couponCode}):* -${formatBRL(order.pricing.couponDiscount)}`
    );
  }

  if (order.pricing.pixDiscount > 0) {
    lines.push(
      `💚 *Desconto Pix (-5%):* -${formatBRL(order.pricing.pixDiscount)}`
    );
  }

  lines.push(
    `🚚 *Entrega:* ${order.pricing.shippingLabel} (${
      order.pricing.shippingCost === 0
        ? "GRÁTIS"
        : formatBRL(order.pricing.shippingCost)
    })`
  );
  lines.push(`💰 *Total estimado no Pix:* *${formatBRL(order.pricing.total)}*`);

  const streetPart = [order.address.street, order.address.number]
    .filter(Boolean)
    .join(", ");
  const cityState = [order.address.city, order.address.state]
    .filter(Boolean)
    .join("/");
  const addressParts = [
    streetPart,
    order.address.complement,
    order.address.neighborhood,
    cityState,
    order.address.cep ? `CEP ${order.address.cep}` : "",
  ].filter(Boolean);

  if (addressParts.length > 0) {
    lines.push("", `📍 *Endereço de entrega:* ${addressParts.join(" — ")}`);
  }

  const cleanNotes = notes?.trim();
  if (cleanNotes) {
    lines.push("", `📝 *Observação:* ${cleanNotes}`);
  }

  lines.push("", "Aguardo os dados para finalizar o pagamento! 😊");

  return lines.join("\n");
}
