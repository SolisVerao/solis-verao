export type AnalyticsRange = "24h" | "7d" | "30d" | "all";

export type AnalyticsEventType =
  | "page_view"
  | "scroll_depth"
  | "session_engagement"
  | "category_filter"
  | "search_query"
  | "product_view"
  | "variant_select"
  | "product_buy_now_click"
  | "add_to_cart"
  | "cart_open"
  | "coupon_apply"
  | "checkout_open"
  | "checkout_step_payment"
  | "payment_method_select"
  | "checkout_submit"
  | "purchase_approved"
  | "cta_click";

export interface AnalyticsEventRecord {
  id: string;
  eventType: AnalyticsEventType;
  sessionId: string;
  visitorId: string;
  path: string;
  productId: string;
  productName: string;
  variantLabel: string;
  category: string;
  label: string;
  section: string;
  value: number;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  referrer: string;
  deviceType: "mobile" | "tablet" | "desktop";
  browser: string;
  os: string;
  city: string;
  region: string;
  country: string;
  meta: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface ProductAnalyticsRow {
  productId: string;
  name: string;
  shortName: string;
  category: string;
  image: string;
  price: number;
  views: number;
  variantChanges: number;
  buyNowClicks: number;
  addToCartClicks: number;
  totalClicks: number;
  unitsSold: number;
  revenue: number;
  conversionRate: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  count: number;
  percent: number;
  extra?: string;
}

export interface CampaignRow {
  source: string;
  medium: string;
  campaign: string;
  sessions: number;
  clicks: number;
  checkouts: number;
  orders: number;
  revenue: number;
  conversionRate: number;
}

export interface FunnelStep {
  id: string;
  label: string;
  count: number;
  percentOfStart: number;
  stepRate: number;
}

export interface TimelineBucket {
  key: string;
  label: string;
  pageviews: number;
  clicks: number;
  checkouts: number;
  orders: number;
  revenue: number;
}

export interface AnalyticsDashboardResponse {
  range: AnalyticsRange;
  generatedAt: string;
  overview: {
    uniqueVisitors: number;
    sessions: number;
    pageviews: number;
    totalClicks: number;
    productClicks: number;
    buyNowClicks: number;
    addToCartClicks: number;
    checkoutsStarted: number;
    checkoutsPaymentStep: number;
    ordersTotal: number;
    ordersApproved: number;
    ordersPending: number;
    demoOrdersCount: number;
    revenueApproved: number;
    avgTicket: number;
    conversionRate: number;
    avgSessionDurationSec: number;
    bounceRate: number;
  };
  timeline: TimelineBucket[];
  funnel: FunnelStep[];
  scrollDepth: {
    totalSessions: number;
    p25: number;
    p50: number;
    p75: number;
    p100: number;
  };
  productBreakdown: ProductAnalyticsRow[];
  topCtas: BreakdownRow[];
  categoryClicks: BreakdownRow[];
  searchTerms: BreakdownRow[];
  couponStats: BreakdownRow[];
  trafficSources: BreakdownRow[];
  campaigns: CampaignRow[];
  devices: BreakdownRow[];
  browsers: BreakdownRow[];
  osBreakdown: BreakdownRow[];
  locations: BreakdownRow[];
  paymentMethods: {
    method: string;
    label: string;
    selections: number;
    orders: number;
    approvedOrders: number;
    revenue: number;
  }[];
  recentEvents: AnalyticsEventRecord[];
}
