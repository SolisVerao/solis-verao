import { getProductById } from "@/data/products";
import { COUPONS, STORE_CONFIG } from "@/data/store";
import { onlyDigits } from "@/lib/format";
import type {
  CartItem,
  OrderPricingBreakdown,
  PaymentMethod,
  ResolvedCartItem,
  ShippingMethodId,
  ShippingOption,
} from "@/types/store";

export interface PricingCalculationInput {
  items: CartItem[];
  couponCode?: string | null;
  shippingMethodId?: ShippingMethodId;
  paymentMethod?: PaymentMethod;
  cep?: string;
}

export interface PricingCalculationResult {
  resolvedItems: ResolvedCartItem[];
  shippingOptions: ShippingOption[];
  appliedCoupon: { code: string; description: string } | null;
  couponError: string | null;
  qualifiesForFreeShipping: boolean;
  amountToFreeShipping: number;
  pricing: OrderPricingBreakdown;
}

function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

function fromCents(cents: number): number {
  return Number((Math.round(cents) / 100).toFixed(2));
}

export function getShippingOptionsForCart(
  subtotalAfterCoupon: number,
  hasFreeShippingItem: boolean,
  cep?: string
): ShippingOption[] {
  const subtotalCents = toCents(subtotalAfterCoupon);
  const freeThresholdCents = toCents(STORE_CONFIG.freeShippingThreshold);
  const qualifiesFree =
    subtotalCents >= freeThresholdCents || hasFreeShippingItem;
  const cleanCep = onlyDigits(cep || "");
  const isSoutheast =
    cleanCep.length === 8 && ["0", "1", "2", "3"].includes(cleanCep[0]);

  const pacCents = qualifiesFree ? 0 : isSoutheast ? 1890 : 2690;
  const sedexCents = qualifiesFree ? 1990 : isSoutheast ? 2990 : 4290;

  const options: ShippingOption[] = [];

  if (qualifiesFree) {
    options.push({
      id: "free",
      label: "Frete Grátis Expresso Solis",
      eta: isSoutheast ? "2 a 4 dias úteis" : "4 a 7 dias úteis",
      price: 0,
    });
  } else {
    options.push({
      id: "pac",
      label: "Envio Econômico (Correios PAC)",
      eta: isSoutheast ? "4 a 6 dias úteis" : "6 a 9 dias úteis",
      price: fromCents(pacCents),
    });
  }

  options.push({
    id: "sedex",
    label: "Entrega Turbo (SEDEX / Transportadora)",
    eta: isSoutheast ? "1 a 2 dias úteis" : "2 a 4 dias úteis",
    price: fromCents(sedexCents),
  });

  options.push({
    id: "pickup",
    label: "Retirada Expressa (Centro SP — Vila Mariana)",
    eta: "Pronto em até 3 horas úteis",
    price: 0,
  });

  return options;
}

export function resolveCartItems(items: CartItem[]): ResolvedCartItem[] {
  if (!items || items.length === 0) {
    throw new Error("Seu carrinho está vazio.");
  }

  return items.map((item) => {
    const product = getProductById(item.productId);
    if (!product) {
      throw new Error(`Produto não encontrado: ${item.productId}`);
    }
    const variant =
      product.variants.find((v) => v.id === item.variantId) ?? product.variants[0];
    if (!variant || !variant.inStock) {
      throw new Error(`Variante indisponível para ${product.shortName}.`);
    }
    const qty = Math.max(1, Math.min(20, Math.floor(item.quantity)));
    const unitPriceCents = Math.max(
      100,
      toCents(product.price) + toCents(variant.priceDelta)
    );
    const compareAtUnitPriceCents = Math.max(
      unitPriceCents,
      toCents(product.compareAtPrice) + toCents(variant.priceDelta) * 2
    );

    return {
      productId: product.id,
      variantId: variant.id,
      name: product.name,
      shortName: product.shortName,
      variantLabel: variant.label,
      image: product.image,
      unitPrice: fromCents(unitPriceCents),
      compareAtUnitPrice: fromCents(compareAtUnitPriceCents),
      quantity: qty,
      lineTotal: fromCents(unitPriceCents * qty),
      freeShipping: Boolean(product.freeShipping),
    };
  });
}

export function calculateOrderTotals(
  input: PricingCalculationInput
): PricingCalculationResult {
  const resolvedItems = resolveCartItems(input.items);

  const subtotalCents = resolvedItems.reduce(
    (sum, item) => sum + toCents(item.unitPrice) * item.quantity,
    0
  );
  const compareAtSubtotalCents = resolvedItems.reduce(
    (sum, item) => sum + toCents(item.compareAtUnitPrice) * item.quantity,
    0
  );
  const hasFreeShippingItem = resolvedItems.some((item) => item.freeShipping);

  let appliedCoupon: { code: string; description: string } | null = null;
  let couponError: string | null = null;
  let couponDiscountCents = 0;

  const normalizedCoupon = input.couponCode?.trim().toUpperCase() || "";
  if (normalizedCoupon) {
    const def = COUPONS[normalizedCoupon];
    if (!def) {
      couponError = "Cupom inválido. Experimente NATAL10.";
    } else if (subtotalCents < toCents(def.minSubtotal)) {
      couponError = `Cupom ${def.code} válido a partir de R$ ${def.minSubtotal.toFixed(0)}.`;
    } else {
      appliedCoupon = { code: def.code, description: def.description };
      couponDiscountCents = Math.round(subtotalCents * def.discountRate);
    }
  }

  const subtotalAfterCouponCents = Math.max(
    0,
    subtotalCents - couponDiscountCents
  );
  const shippingOptions = getShippingOptionsForCart(
    fromCents(subtotalAfterCouponCents),
    hasFreeShippingItem,
    input.cep
  );

  const requestedMethod = input.shippingMethodId;
  const chosenShipping =
    shippingOptions.find((opt) => opt.id === requestedMethod) ??
    shippingOptions[0];
  const shippingCostCents = toCents(chosenShipping.price);

  const pixDiscountCents = Math.round(
    subtotalAfterCouponCents * STORE_CONFIG.pixDiscountRate
  );

  const finalTotalCents = Math.max(
    100,
    subtotalAfterCouponCents - pixDiscountCents + shippingCostCents
  );

  const catalogSavingsCents = Math.max(
    0,
    compareAtSubtotalCents - subtotalCents
  );
  const totalSavingsCents =
    catalogSavingsCents + couponDiscountCents + pixDiscountCents;

  const freeThresholdCents = toCents(STORE_CONFIG.freeShippingThreshold);
  const qualifiesForFreeShipping =
    subtotalAfterCouponCents >= freeThresholdCents || hasFreeShippingItem;
  const amountToFreeShippingCents = qualifiesForFreeShipping
    ? 0
    : Math.max(0, freeThresholdCents - subtotalAfterCouponCents);

  const totalReais = fromCents(finalTotalCents);

  return {
    resolvedItems,
    shippingOptions,
    appliedCoupon,
    couponError,
    qualifiesForFreeShipping,
    amountToFreeShipping: fromCents(amountToFreeShippingCents),
    pricing: {
      subtotal: fromCents(subtotalCents),
      compareAtSubtotal: fromCents(compareAtSubtotalCents),
      couponCode: appliedCoupon?.code ?? null,
      couponDiscount: fromCents(couponDiscountCents),
      shippingMethodId: chosenShipping.id,
      shippingLabel: chosenShipping.label,
      shippingEta: chosenShipping.eta,
      shippingCost: fromCents(shippingCostCents),
      pixDiscount: fromCents(pixDiscountCents),
      cardInterest: 0,
      installments: 1,
      installmentValue: totalReais,
      total: totalReais,
      totalCents: finalTotalCents,
      totalSavings: fromCents(totalSavingsCents),
    },
  };
}
