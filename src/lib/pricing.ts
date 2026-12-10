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
  installments?: number;
  cep?: string;
}

export interface InstallmentOption {
  count: number;
  installmentValue: number;
  totalWithInterest: number;
  interestFree: boolean;
}

export interface PricingCalculationResult {
  resolvedItems: ResolvedCartItem[];
  shippingOptions: ShippingOption[];
  appliedCoupon: { code: string; description: string } | null;
  couponError: string | null;
  qualifiesForFreeShipping: boolean;
  amountToFreeShipping: number;
  installmentOptions: InstallmentOption[];
  pricing: OrderPricingBreakdown;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getShippingOptionsForCart(
  subtotalAfterCoupon: number,
  hasFreeShippingItem: boolean,
  cep?: string
): ShippingOption[] {
  const qualifiesFree =
    subtotalAfterCoupon >= STORE_CONFIG.freeShippingThreshold || hasFreeShippingItem;
  const cleanCep = onlyDigits(cep || "");
  const isSoutheast =
    cleanCep.length === 8 && ["0", "1", "2", "3"].includes(cleanCep[0]);

  const pacPrice = qualifiesFree ? 0 : isSoutheast ? 18.9 : 26.9;
  const sedexPrice = qualifiesFree ? 19.9 : isSoutheast ? 29.9 : 42.9;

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
      price: pacPrice,
    });
  }

  options.push({
    id: "sedex",
    label: "Entrega Turbo (SEDEX / Transportadora)",
    eta: isSoutheast ? "1 a 2 dias úteis" : "2 a 4 dias úteis",
    price: sedexPrice,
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
    const unitPrice = roundCurrency(Math.max(1, product.price + variant.priceDelta));
    const compareAtUnitPrice = roundCurrency(
      Math.max(unitPrice, product.compareAtPrice + variant.priceDelta * 2)
    );

    return {
      productId: product.id,
      variantId: variant.id,
      name: product.name,
      shortName: product.shortName,
      variantLabel: variant.label,
      image: product.image,
      unitPrice,
      compareAtUnitPrice,
      quantity: qty,
      lineTotal: roundCurrency(unitPrice * qty),
      freeShipping: Boolean(product.freeShipping),
    };
  });
}

export function buildInstallmentOptions(baseTotal: number): InstallmentOption[] {
  const safeBase = Math.max(0, baseTotal);
  const options: InstallmentOption[] = [];

  for (let count = 1; count <= STORE_CONFIG.maxInstallments; count++) {
    if (count <= STORE_CONFIG.maxInterestFreeInstallments) {
      options.push({
        count,
        installmentValue: roundCurrency(safeBase / count),
        totalWithInterest: roundCurrency(safeBase),
        interestFree: true,
      });
    } else {
      const rate = STORE_CONFIG.monthlyInterestRate;
      const factor = (rate * Math.pow(1 + rate, count)) / (Math.pow(1 + rate, count) - 1);
      const installmentValue = roundCurrency(safeBase * factor);
      const totalWithInterest = roundCurrency(installmentValue * count);
      options.push({
        count,
        installmentValue,
        totalWithInterest,
        interestFree: false,
      });
    }
  }

  return options;
}

export function calculateOrderTotals(
  input: PricingCalculationInput
): PricingCalculationResult {
  const resolvedItems = resolveCartItems(input.items);

  const subtotal = roundCurrency(
    resolvedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  const compareAtSubtotal = roundCurrency(
    resolvedItems.reduce(
      (sum, item) => sum + item.compareAtUnitPrice * item.quantity,
      0
    )
  );
  const hasFreeShippingItem = resolvedItems.some((item) => item.freeShipping);

  let appliedCoupon: { code: string; description: string } | null = null;
  let couponError: string | null = null;
  let couponDiscount = 0;

  const normalizedCoupon = input.couponCode?.trim().toUpperCase() || "";
  if (normalizedCoupon) {
    const def = COUPONS[normalizedCoupon];
    if (!def) {
      couponError = "Cupom inválido. Experimente NATAL10.";
    } else if (subtotal < def.minSubtotal) {
      couponError = `Cupom ${def.code} válido a partir de R$ ${def.minSubtotal.toFixed(0)}.`;
    } else {
      appliedCoupon = { code: def.code, description: def.description };
      couponDiscount = roundCurrency(subtotal * def.discountRate);
    }
  }

  const subtotalAfterCoupon = roundCurrency(Math.max(0, subtotal - couponDiscount));
  const shippingOptions = getShippingOptionsForCart(
    subtotalAfterCoupon,
    hasFreeShippingItem,
    input.cep
  );

  const requestedMethod = input.shippingMethodId;
  const chosenShipping =
    shippingOptions.find((opt) => opt.id === requestedMethod) ?? shippingOptions[0];

  const paymentMethod: PaymentMethod = input.paymentMethod ?? "pix";
  const pixDiscount =
    paymentMethod === "pix"
      ? roundCurrency(subtotalAfterCoupon * STORE_CONFIG.pixDiscountRate)
      : 0;

  const baseTotal = roundCurrency(
    Math.max(1, subtotalAfterCoupon - pixDiscount + chosenShipping.price)
  );

  const installmentOptions = buildInstallmentOptions(baseTotal);
  const requestedInstallments =
    paymentMethod === "credit_card"
      ? Math.max(
          1,
          Math.min(STORE_CONFIG.maxInstallments, Math.floor(input.installments ?? 1))
        )
      : 1;

  const selectedInstallment =
    installmentOptions.find((opt) => opt.count === requestedInstallments) ??
    installmentOptions[0];

  const finalTotal =
    paymentMethod === "credit_card" ? selectedInstallment.totalWithInterest : baseTotal;
  const cardInterest =
    paymentMethod === "credit_card"
      ? roundCurrency(Math.max(0, finalTotal - baseTotal))
      : 0;

  const catalogSavings = Math.max(0, compareAtSubtotal - subtotal);
  const totalSavings = roundCurrency(catalogSavings + couponDiscount + pixDiscount);

  const qualifiesForFreeShipping =
    subtotalAfterCoupon >= STORE_CONFIG.freeShippingThreshold || hasFreeShippingItem;
  const amountToFreeShipping = qualifiesForFreeShipping
    ? 0
    : roundCurrency(STORE_CONFIG.freeShippingThreshold - subtotalAfterCoupon);

  return {
    resolvedItems,
    shippingOptions,
    appliedCoupon,
    couponError,
    qualifiesForFreeShipping,
    amountToFreeShipping,
    installmentOptions,
    pricing: {
      subtotal,
      compareAtSubtotal,
      couponCode: appliedCoupon?.code ?? null,
      couponDiscount,
      shippingMethodId: chosenShipping.id,
      shippingLabel: chosenShipping.label,
      shippingEta: chosenShipping.eta,
      shippingCost: chosenShipping.price,
      pixDiscount,
      cardInterest,
      installments: selectedInstallment.count,
      installmentValue: selectedInstallment.installmentValue,
      total: finalTotal,
      totalSavings,
    },
  };
}
