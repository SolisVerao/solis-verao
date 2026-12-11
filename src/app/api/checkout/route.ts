import { NextResponse } from "next/server";
import { z } from "zod";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { isMisticPayConfigured } from "@/lib/env";
import { getRequestGeo } from "@/lib/geo";
import {
  createMisticPayPixPayment,
  MisticPayApiError,
} from "@/lib/misticpay";
import { generateOrderId, saveOrder } from "@/lib/order-store";
import { calculateOrderTotals } from "@/lib/pricing";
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
  paymentMethod: z.literal("pix").optional().default("pix"),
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
    if (!isMisticPayConfigured()) {
      return NextResponse.json(
        {
          error:
            "Pagamento Pix ainda não está ativo: configure MISTICPAY_CLIENT_ID e MISTICPAY_CLIENT_SECRET nas variáveis de ambiente da Netlify.",
        },
        { status: 503 }
      );
    }

    const rawBody = await request.json().catch(() => ({}));
    const parsed = CheckoutSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message || "Dados do checkout inválidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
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
      mode: "misticpay",
      paymentMethod: "pix",
      totalCents: calc.pricing.totalCents,
      mpStatus: "PENDENTE",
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

    const misticPix = await createMisticPayPixPayment(baseOrder);
    baseOrder.status = misticPix.status;
    baseOrder.mpPaymentId = misticPix.transactionId;
    baseOrder.mpStatus = misticPix.rawStatus;
    if (misticPix.status === "approved") {
      baseOrder.paidAt = now;
    }

    const paymentData: OrderPaymentData = {
      provider: "misticpay",
      mpPaymentId: misticPix.transactionId,
      qrCode: misticPix.qrCode,
      qrCodeBase64: misticPix.qrCodeBase64,
      ticketUrl: misticPix.ticketUrl,
      expiresAt: misticPix.expiresAt,
    };

    baseOrder.paymentData = paymentData;
    await saveOrder(baseOrder);

    if (baseOrder.status === "approved") {
      await recordPurchaseApproved(baseOrder, getRequestGeo(request));
    }

    return NextResponse.json({
      order: baseOrder,
      mode: baseOrder.mode,
      paymentData,
    });
  } catch (err) {
    if (err instanceof MisticPayApiError) {
      const httpStatus = err.status >= 400 && err.status < 500 ? 400 : 502;
      return NextResponse.json(
        { error: err.safeClientMessage },
        { status: httpStatus }
      );
    }
    const message =
      err instanceof Error ? err.message : "Erro interno ao processar checkout.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
