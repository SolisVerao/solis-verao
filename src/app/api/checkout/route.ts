import { NextResponse } from "next/server";
import { z } from "zod";
import { recordPurchaseApproved } from "@/lib/analytics-store";
import { getRequestGeo } from "@/lib/geo";
import {
  createMercadoPagoCheckoutPreference,
  createMercadoPagoPixPayment,
  isMercadoPagoConfigured,
  MercadoPagoApiError,
} from "@/lib/mercadopago";
import { generateOrderId, saveOrder } from "@/lib/order-store";
import { generateDemoBoletoLine, generateDemoPixPayment } from "@/lib/pix-demo";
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
  paymentMethod: z.enum(["pix", "credit_card", "boleto"]),
  installments: z.number().int().min(1).max(12).optional(),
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
  card: z
    .object({
      holderName: z.string().trim().optional().default(""),
      last4: z.string().trim().optional().default("0000"),
      brand: z.string().trim().optional().default("Cartão de Crédito"),
    })
    .optional(),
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
    const rawBody = await request.json();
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
      paymentMethod: input.paymentMethod,
      installments: input.installments,
      cep: input.address.cep,
    });

    const mpConfigured = isMercadoPagoConfigured();
    const orderId = generateOrderId();
    const now = new Date().toISOString();

    const baseOrder: Order = {
      id: orderId,
      status: "pending",
      fulfillmentStatus: "aguardando",
      mode: mpConfigured ? "mercadopago" : "demo",
      paymentMethod: input.paymentMethod,
      totalCents: calc.pricing.totalCents,
      mpStatus: mpConfigured ? "pending" : undefined,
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

    let paymentData: OrderPaymentData = {};

    if (mpConfigured) {
      if (input.paymentMethod === "pix") {
        const mpPix = await createMercadoPagoPixPayment(baseOrder);
        baseOrder.status = mpPix.status;
        baseOrder.mpPaymentId = mpPix.mpPaymentId;
        baseOrder.mpStatus = mpPix.rawStatus;
        if (mpPix.status === "approved") {
          baseOrder.paidAt = now;
        }
        paymentData = {
          mpPaymentId: mpPix.mpPaymentId,
          qrCode: mpPix.qrCode,
          qrCodeBase64: mpPix.qrCodeBase64,
          ticketUrl: mpPix.ticketUrl,
          expiresAt: mpPix.expiresAt,
        };
      } else {
        const pref = await createMercadoPagoCheckoutPreference(baseOrder);
        paymentData = {
          mpPreferenceId: pref.mpPreferenceId,
          checkoutUrl: pref.checkoutUrl,
        };
      }
    } else {
      if (input.paymentMethod === "pix") {
        const demoPix = await generateDemoPixPayment({
          orderId,
          amount: calc.pricing.total,
        });
        paymentData = {
          qrCode: demoPix.qrCode,
          qrCodeBase64: demoPix.qrCodeBase64,
          expiresAt: demoPix.expiresAt,
        };
      } else if (input.paymentMethod === "credit_card") {
        baseOrder.status = "approved";
        paymentData = {
          cardLast4: input.card?.last4 || "0000",
          cardBrand: input.card?.brand || "Cartão de Crédito",
        };
      } else {
        paymentData = {
          boletoLine: generateDemoBoletoLine(orderId, calc.pricing.total),
          expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        };
      }
    }

    baseOrder.paymentData = paymentData;
    await saveOrder(baseOrder);

    if (baseOrder.mode === "mercadopago" && baseOrder.status === "approved") {
      await recordPurchaseApproved(baseOrder, getRequestGeo(request));
    }

    return NextResponse.json({
      order: baseOrder,
      mode: baseOrder.mode,
      paymentData,
    });
  } catch (err) {
    if (err instanceof MercadoPagoApiError) {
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
