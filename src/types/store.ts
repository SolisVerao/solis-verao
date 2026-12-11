export type CategoryId =
  | "all"
  | "piscinas"
  | "coolers"
  | "ventiladores"
  | "kits"
  | "cadeiras";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  priceDelta: number;
  badge?: string;
  inStock: boolean;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  category: Exclude<CategoryId, "all">;
  tagline: string;
  description: string;
  image: string;
  gallery?: string[];
  price: number;
  compareAtPrice: number;
  rating: number;
  reviewCount: number;
  badge?: string;
  badgeTone?: "orange" | "teal" | "navy" | "green";
  freeShipping?: boolean;
  highlights: string[];
  specs: ProductSpec[];
  variants: ProductVariant[];
  stockLeft: number;
  isBestseller?: boolean;
  isOrderBump?: boolean;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface ResolvedCartItem {
  productId: string;
  variantId: string;
  name: string;
  shortName: string;
  variantLabel: string;
  image: string;
  unitPrice: number;
  compareAtUnitPrice: number;
  quantity: number;
  lineTotal: number;
  freeShipping: boolean;
}

export type ShippingMethodId = "free" | "pac" | "sedex" | "pickup";

export interface ShippingOption {
  id: ShippingMethodId;
  label: string;
  eta: string;
  price: number;
}

export type PaymentMethod = "pix" | "credit_card" | "boleto";

export type OrderStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "refunded";

export type FulfillmentStatus = "aguardando" | "enviado" | "entregue";

export interface CouponDefinition {
  code: string;
  discountRate: number;
  minSubtotal: number;
  description: string;
}

export interface OrderCustomer {
  name: string;
  email: string;
  phone: string;
  cpf: string;
}

export interface OrderAddress {
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface OrderPricingBreakdown {
  subtotal: number;
  compareAtSubtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  shippingMethodId: ShippingMethodId;
  shippingLabel: string;
  shippingEta: string;
  shippingCost: number;
  pixDiscount: number;
  cardInterest: number;
  installments: number;
  installmentValue: number;
  total: number;
  totalCents?: number;
  totalSavings: number;
}

export interface OrderPaymentData {
  provider?: "misticpay" | "mercadopago" | "demo";
  qrCode?: string;
  qrCodeBase64?: string;
  ticketUrl?: string;
  checkoutUrl?: string;
  boletoLine?: string;
  mpPaymentId?: string;
  mpPreferenceId?: string;
  cardLast4?: string;
  cardBrand?: string;
  expiresAt?: string;
}

export interface OrderTrackingMeta {
  sessionId?: string;
  visitorId?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
}

export interface Order {
  id: string;
  status: OrderStatus;
  fulfillmentStatus?: FulfillmentStatus;
  trackingCode?: string;
  mode: "misticpay" | "mercadopago" | "demo";
  paymentMethod: PaymentMethod;
  totalCents?: number;
  mpPaymentId?: string;
  mpStatus?: string;
  paidAt?: string;
  lastMpSyncAt?: string;
  customer: OrderCustomer;
  address: OrderAddress;
  items: ResolvedCartItem[];
  pricing: OrderPricingBreakdown;
  paymentData: OrderPaymentData;
  tracking?: OrderTrackingMeta;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewItem {
  id: string;
  author: string;
  location: string;
  productName: string;
  rating: number;
  dateLabel: string;
  comment: string;
  verified: boolean;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}
