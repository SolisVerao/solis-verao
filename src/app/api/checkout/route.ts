import { NextResponse } from "next/server";
import { z } from "zod";
import { generateOrderId, saveOrder } from "@/lib/order-store";
import { calculateOrderTotals } from "@/lib/pricing";
import { buildOrderWhatsAppMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import type { Order, OrderPaymentData } from "@/types/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CheckoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1, "Adicione ao menos 1 produto ao carrinho."),
  couponCode: z.string().max(32).nullable().optional(),
  shippingMethodId: z.enum(["free", "pac", "sedex", "pickup"]).optional(),
  notes: z.string().trim().max(300).optional().default(""),
  customer: z
    .object({
      name: z.string().trim().optional().default(""),
      email: z.string().trim().optional().default(""),
      phone: z.string().trim().optional().default(""),
      cpf: z.string().trim().optional().default(""),
    })
    .optional()
    .default({ name: "", email: "", phone: "", cpf: "" }),
  address: z
    .object({
      cep: z.string().trim().optional().default(""),
      street: z.string().trim().optional().default(""),
      number: z.string().trim().optional().default(""),
      complement: z.string().trim().optional().default(""),
      neighborhood: z.string().trim().optional().default(""),
      city: z.string().trim().optional().default(""),
      state: z.string().trim().optional().default(""),
    })
    .optional()
    .default({
      cep: "",
      street: "",
      number: "",
      complement: "",
      neighborhood: "",
      city: "",
      state: "",
    }),
  tracking: z
    .object({
      visitorId: z.string().trim().max(100).optional(),
      sessionId: z.string().trim().max(100).optional(),
      utmSource: z.string().trim().max(80).optional(),
      utmMedium: z.string().trim().max(80).optional(),
      utmCampaign: z.string().trim().max(120).optional(),
      referrer: z.string().trim().max(260).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => ({}));
    const parsed = CheckoutSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message || "Dados do pedido inválidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (!input.customer.name.trim()) {
      return NextResponse.json(
        { error: "Informe seu nome completo para enviar o pedido no WhatsApp." },
        { status: 400 }
      );
    }

    const calc = calculateOrderTotals({
      items: input.items,
      couponCode: input.couponCode,
      shippingMethodId: input.shippingMethodId,
      paymentMethod: "pix",
      cep: input.address.cep,
    });

    const orderId = generateOrderId();
    const now = new Date().toISOString();

    const baseOrder: Order = {
      id: orderId,
      status: "pending",
      fulfillmentStatus: "aguardando",
      mode: "whatsapp",
      paymentMethod: "whatsapp",
      totalCents: calc.pricing.totalCents,
      customer: {
        name: input.customer.name,
        email: input.customer.email,
        phone: input.customer.phone,
        cpf: input.customer.cpf,
      },
      address: {
        cep: input.address.cep,
        street: input.address.street,
        number: input.address.number,
        complement: input.address.complement || "",
        neighborhood: input.address.neighborhood,
        city: input.address.city,
        state: input.address.state.toUpperCase(),
      },
      items: calc.resolvedItems,
      pricing: calc.pricing,
      paymentData: {},
      tracking: input.tracking,
      createdAt: now,
      updatedAt: now,
    };

    const whatsappMessage = buildOrderWhatsAppMessage(baseOrder, input.notes);
    const whatsappUrl = buildWhatsAppUrl(whatsappMessage);

    const paymentData: OrderPaymentData = {
      provider: "whatsapp",
      whatsappUrl,
      notes: input.notes || undefined,
    };

    baseOrder.paymentData = paymentData;
    await saveOrder(baseOrder);

    return NextResponse.json({
      order: baseOrder,
      mode: baseOrder.mode,
      whatsappUrl,
      whatsappMessage,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro interno ao montar pedido.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
