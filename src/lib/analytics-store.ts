import fs from "node:fs";
import path from "node:path";
import { CATEGORIES, PRODUCTS } from "@/data/products";
import { getCloudflareD1 } from "@/lib/cloudflare-d1";
import type {
  AnalyticsDashboardResponse,
  AnalyticsEventRecord,
  AnalyticsEventType,
  AnalyticsRange,
  BreakdownRow,
  CampaignRow,
  TimelineBucket,
} from "@/types/analytics";
import type { Order } from "@/types/store";

const memoryEvents: AnalyticsEventRecord[] = [];
const MAX_MEMORY_EVENTS = 8000;

const CLICK_EVENT_TYPES = new Set<AnalyticsEventType>([
  "category_filter",
  "product_view",
  "variant_select",
  "product_buy_now_click",
  "add_to_cart",
  "cart_open",
  "coupon_apply",
  "checkout_open",
  "checkout_step_payment",
  "payment_method_select",
  "checkout_submit",
  "cta_click",
]);

const PRODUCT_CLICK_TYPES = new Set<AnalyticsEventType>([
  "product_view",
  "variant_select",
  "product_buy_now_click",
  "add_to_cart",
]);

function getAnalyticsFilePath(): { dataDir: string; file: string } | null {
  try {
    const cwd = typeof process.cwd === "function" ? process.cwd() : "";
    if (!cwd) return null;
    const dataDir = path.join(cwd, "data");
    return { dataDir, file: path.join(dataDir, "analytics.json") };
  } catch {
    return null;
  }
}

function readLocalEvents(): AnalyticsEventRecord[] {
  const paths = getAnalyticsFilePath();
  if (!paths) return [];
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ paths.file)) {
      return [];
    }
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ paths.file, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnalyticsEventRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalEvents(events: AnalyticsEventRecord[]): void {
  const paths = getAnalyticsFilePath();
  if (!paths) return;
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ paths.dataDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ paths.dataDir, { recursive: true });
    }
    fs.writeFileSync(
      /*turbopackIgnore: true*/ paths.file,
      JSON.stringify(events.slice(0, MAX_MEMORY_EVENTS)),
      "utf8"
    );
  } catch {
    // Fallback em memória já atualizado
  }
}

function getRangeCutoffIso(range: AnalyticsRange): string | null {
  const now = Date.now();
  if (range === "24h") return new Date(now - 24 * 3600 * 1000).toISOString();
  if (range === "7d") return new Date(now - 7 * 24 * 3600 * 1000).toISOString();
  if (range === "30d") return new Date(now - 30 * 24 * 3600 * 1000).toISOString();
  return null;
}

export async function recordAnalyticsEvent(
  partial: Omit<AnalyticsEventRecord, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  }
): Promise<AnalyticsEventRecord> {
  const record: AnalyticsEventRecord = {
    ...partial,
    id:
      partial.id ||
      `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: partial.createdAt || new Date().toISOString(),
  };

  memoryEvents.unshift(record);
  if (memoryEvents.length > MAX_MEMORY_EVENTS) {
    memoryEvents.length = MAX_MEMORY_EVENTS;
  }

  const d1 = getCloudflareD1();
  if (d1) {
    try {
      await d1
        .prepare(
          `INSERT INTO analytics_events (
            id, event_type, session_id, visitor_id, path,
            product_id, product_name, variant_label, category,
            label, section, value, utm_source, utm_medium, utm_campaign,
            referrer, device_type, browser, os, city, region, country,
            meta_json, created_at
          ) VALUES (
            ?1, ?2, ?3, ?4, ?5,
            ?6, ?7, ?8, ?9,
            ?10, ?11, ?12, ?13, ?14, ?15,
            ?16, ?17, ?18, ?19, ?20, ?21, ?22,
            ?23, ?24
          )`
        )
        .bind(
          record.id,
          record.eventType,
          record.sessionId,
          record.visitorId,
          record.path,
          record.productId,
          record.productName,
          record.variantLabel,
          record.category,
          record.label,
          record.section,
          record.value,
          record.utmSource,
          record.utmMedium,
          record.utmCampaign,
          record.referrer,
          record.deviceType,
          record.browser,
          record.os,
          record.city,
          record.region,
          record.country,
          JSON.stringify(record.meta || {}),
          record.createdAt
        )
        .run();
      return record;
    } catch {
      // Continua para fallback local em caso de erro transitório
    }
  }

  const existing = readLocalEvents();
  if (!existing.some((e) => e.id === record.id)) {
    existing.unshift(record);
    writeLocalEvents(existing.slice(0, MAX_MEMORY_EVENTS));
  }
  return record;
}

export async function listAnalyticsEvents(
  range: AnalyticsRange
): Promise<AnalyticsEventRecord[]> {
  const cutoff = getRangeCutoffIso(range);
  const d1 = getCloudflareD1();

  if (d1) {
    try {
      const stmt = cutoff
        ? d1
            .prepare(
              "SELECT * FROM analytics_events WHERE created_at >= ?1 ORDER BY created_at DESC LIMIT 8000"
            )
            .bind(cutoff)
        : d1
            .prepare(
              "SELECT * FROM analytics_events ORDER BY created_at DESC LIMIT 8000"
            );

      const res = await stmt.all<Record<string, unknown>>();
      return (res.results ?? []).map((row) => {
        let meta: Record<string, string | number | boolean> = {};
        try {
          meta = JSON.parse(String(row.meta_json || "{}"));
        } catch {
          meta = {};
        }
        return {
          id: String(row.id || ""),
          eventType: String(row.event_type || "page_view") as AnalyticsEventType,
          sessionId: String(row.session_id || ""),
          visitorId: String(row.visitor_id || ""),
          path: String(row.path || "/"),
          productId: String(row.product_id || ""),
          productName: String(row.product_name || ""),
          variantLabel: String(row.variant_label || ""),
          category: String(row.category || ""),
          label: String(row.label || ""),
          section: String(row.section || ""),
          value: Number(row.value || 0),
          utmSource: String(row.utm_source || ""),
          utmMedium: String(row.utm_medium || ""),
          utmCampaign: String(row.utm_campaign || ""),
          referrer: String(row.referrer || ""),
          deviceType: (String(row.device_type || "desktop") as
            | "mobile"
            | "tablet"
            | "desktop"),
          browser: String(row.browser || "Outro"),
          os: String(row.os || "Outro"),
          city: String(row.city || ""),
          region: String(row.region || ""),
          country: String(row.country || ""),
          meta,
          createdAt: String(row.created_at || new Date().toISOString()),
        };
      });
    } catch {
      // Segue para fallback local
    }
  }

  const paths = getAnalyticsFilePath();
  const hasDiskFile = Boolean(
    paths && fs.existsSync(/*turbopackIgnore: true*/ paths.file)
  );
  const allLocal = readLocalEvents();
  const source = hasDiskFile
    ? allLocal
    : allLocal.length >= memoryEvents.length
      ? allLocal
      : memoryEvents;
  if (!cutoff) return source.slice();
  return source.filter((e) => e.createdAt >= cutoff);
}

export async function clearAnalyticsEvents(): Promise<void> {
  memoryEvents.length = 0;

  const d1 = getCloudflareD1();
  if (d1) {
    try {
      await d1.prepare("DELETE FROM analytics_events").run();
    } catch {
      // Ignora erro transitório
    }
  }

  writeLocalEvents([]);
}

export async function recordPurchaseApproved(
  order: Order,
  geo?: { city: string; region: string; country: string }
): Promise<void> {
  if (order.mode !== "mercadopago") {
    return;
  }

  try {
    await recordAnalyticsEvent({
      eventType: "purchase_approved",
      sessionId: order.tracking?.sessionId || `ord_${order.id}`,
      visitorId: order.tracking?.visitorId || `ord_${order.id}`,
      path: "/checkout/sucesso",
      productId: order.items[0]?.productId || "",
      productName: order.items[0]?.shortName || "",
      variantLabel: order.items[0]?.variantLabel || "",
      category: "",
      label: `Pedido #${order.id}`,
      section: "Pagamento Aprovado",
      value: Number(order.pricing?.total || 0),
      utmSource: order.tracking?.utmSource || "",
      utmMedium: order.tracking?.utmMedium || "",
      utmCampaign: order.tracking?.utmCampaign || "",
      referrer: order.tracking?.referrer || "",
      deviceType: "desktop",
      browser: order.paymentMethod === "pix" ? "Pix" : "Checkout",
      os: "",
      city: geo?.city || order.address.city || "",
      region: geo?.region || order.address.state || "",
      country: geo?.country || "BR",
      meta: {
        orderId: order.id,
        mode: order.mode,
        paymentMethod: order.paymentMethod,
        itemCount: order.items.length,
      },
    });
  } catch {
    // Nunca falha o fluxo principal de pagamento por erro de analytics
  }
}

function toBreakdownRows(
  map: Map<string, { label: string; count: number; extra?: string }>,
  totalDenominator: number,
  limit = 12
): BreakdownRow[] {
  const denom = Math.max(1, totalDenominator);
  return Array.from(map.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      count: item.count,
      percent: Number(((item.count / denom) * 100).toFixed(1)),
      extra: item.extra,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

function formatSourceName(ev: AnalyticsEventRecord): string {
  if (ev.utmSource) {
    const s = ev.utmSource.toLowerCase();
    if (s.includes("ig") || s.includes("insta")) return "Instagram Ads";
    if (s.includes("fb") || s.includes("face") || s.includes("meta"))
      return "Facebook / Meta Ads";
    if (s.includes("tiktok") || s === "tt") return "TikTok Ads";
    if (s.includes("google") || s === "gads") return "Google Ads";
    return ev.utmSource;
  }
  if (ev.referrer) {
    try {
      const host = new URL(ev.referrer).hostname.replace(/^www\./, "");
      if (host.includes("instagram")) return "Instagram";
      if (host.includes("facebook") || host.includes("fb.")) return "Facebook";
      if (host.includes("tiktok")) return "TikTok";
      if (host.includes("google")) return "Google";
      if (host.includes("whatsapp") || host.includes("wa.me")) return "WhatsApp";
      return host;
    } catch {
      return ev.referrer.slice(0, 40);
    }
  }
  return "Direto / Sem Origem";
}

export function buildAnalyticsDashboard(
  events: AnalyticsEventRecord[],
  orders: Order[],
  range: AnalyticsRange
): AnalyticsDashboardResponse {
  const cutoff = getRangeCutoffIso(range);
  const filteredOrders = cutoff
    ? orders.filter((o) => o.createdAt >= cutoff)
    : orders;

  const realOrders = filteredOrders.filter((o) => o.mode === "mercadopago");
  const demoOrders = filteredOrders.filter((o) => o.mode !== "mercadopago");
  const approvedOrders = realOrders.filter((o) => o.status === "approved");
  const pendingOrders = realOrders.filter((o) => o.status === "pending");
  const realApprovedOrderIds = new Set(approvedOrders.map((o) => o.id));

  const visitorIds = new Set<string>();
  const sessionIds = new Set<string>();
  const sessionsWithAnyClick = new Set<string>();
  const sessionsWithProductClick = new Set<string>();
  const sessionsWithCheckout = new Set<string>();
  const sessionsWithPaymentStep = new Set<string>();
  const sessionsWithSubmit = new Set<string>();

  const sessionMaxDuration = new Map<string, number>();
  const sessionScrollMap = new Map<string, Set<number>>();
  const sessionPageviews = new Map<string, number>();

  // Mapas de sessão única para breakdown por sessão
  const sessionDevice = new Map<string, string>();
  const sessionBrowser = new Map<string, string>();
  const sessionOs = new Map<string, string>();
  const sessionLocation = new Map<string, string>();
  const sessionSource = new Map<string, string>();

  let pageviews = 0;
  let totalClicks = 0;
  let productClicks = 0;
  let buyNowClicks = 0;
  let addToCartClicks = 0;
  let checkoutsStarted = 0;
  let checkoutsPaymentStep = 0;

  const ctaMap = new Map<string, { label: string; count: number; extra?: string }>();
  const categoryMap = new Map<string, { label: string; count: number }>();
  const searchMap = new Map<string, { label: string; count: number }>();
  const couponMap = new Map<string, { label: string; count: number }>();
  const paymentClickMap = new Map<string, number>();

  const productStatsMap = new Map<
    string,
    {
      views: number;
      variantChanges: number;
      buyNowClicks: number;
      addToCartClicks: number;
      unitsSold: number;
      revenue: number;
    }
  >();

  for (const p of PRODUCTS) {
    productStatsMap.set(p.id, {
      views: 0,
      variantChanges: 0,
      buyNowClicks: 0,
      addToCartClicks: 0,
      unitsSold: 0,
      revenue: 0,
    });
  }

  const campaignAgg = new Map<
    string,
    {
      source: string;
      medium: string;
      campaign: string;
      sessions: Set<string>;
      clicks: number;
      checkouts: number;
      orders: number;
      revenue: number;
    }
  >();

  const sessionCampaignKey = new Map<string, string>();

  for (const ev of events) {
    if (ev.visitorId) visitorIds.add(ev.visitorId);
    if (ev.sessionId) sessionIds.add(ev.sessionId);

    if (ev.sessionId) {
      if (!sessionDevice.has(ev.sessionId)) {
        sessionDevice.set(ev.sessionId, ev.deviceType || "desktop");
      }
      if (!sessionBrowser.has(ev.sessionId)) {
        sessionBrowser.set(ev.sessionId, ev.browser || "Outro");
      }
      if (!sessionOs.has(ev.sessionId)) {
        sessionOs.set(ev.sessionId, ev.os || "Outro");
      }
      const loc = [ev.city, ev.region || ev.country].filter(Boolean).join(", ");
      if (loc && !sessionLocation.has(ev.sessionId)) {
        sessionLocation.set(ev.sessionId, loc);
      }
      if (!sessionSource.has(ev.sessionId)) {
        sessionSource.set(ev.sessionId, formatSourceName(ev));
      }

      if (ev.utmSource || ev.utmCampaign) {
        const key = `${ev.utmSource || "(direto)"}|${ev.utmMedium || "-"}|${ev.utmCampaign || "(sem campanha)"}`;
        sessionCampaignKey.set(ev.sessionId, key);
        if (!campaignAgg.has(key)) {
          campaignAgg.set(key, {
            source: ev.utmSource || "(direto)",
            medium: ev.utmMedium || "-",
            campaign: ev.utmCampaign || "(sem campanha)",
            sessions: new Set(),
            clicks: 0,
            checkouts: 0,
            orders: 0,
            revenue: 0,
          });
        }
        campaignAgg.get(key)!.sessions.add(ev.sessionId);
      }
    }

    if (ev.eventType === "page_view") {
      pageviews += 1;
      if (ev.sessionId) {
        sessionPageviews.set(
          ev.sessionId,
          (sessionPageviews.get(ev.sessionId) ?? 0) + 1
        );
      }
    }

    if (ev.eventType === "scroll_depth" && ev.sessionId && ev.value > 0) {
      if (!sessionScrollMap.has(ev.sessionId)) {
        sessionScrollMap.set(ev.sessionId, new Set());
      }
      sessionScrollMap.get(ev.sessionId)!.add(Math.round(ev.value));
    }

    if (ev.eventType === "session_engagement" && ev.sessionId && ev.value > 0) {
      const prev = sessionMaxDuration.get(ev.sessionId) ?? 0;
      if (ev.value > prev) sessionMaxDuration.set(ev.sessionId, ev.value);
    }

    if (CLICK_EVENT_TYPES.has(ev.eventType)) {
      totalClicks += 1;
      if (ev.sessionId) sessionsWithAnyClick.add(ev.sessionId);

      const cKey = ev.sessionId ? sessionCampaignKey.get(ev.sessionId) : undefined;
      if (cKey && campaignAgg.has(cKey)) {
        campaignAgg.get(cKey)!.clicks += 1;
      }
    }

    if (PRODUCT_CLICK_TYPES.has(ev.eventType)) {
      productClicks += 1;
      if (ev.sessionId) sessionsWithProductClick.add(ev.sessionId);

      if (ev.productId) {
        if (!productStatsMap.has(ev.productId)) {
          productStatsMap.set(ev.productId, {
            views: 0,
            variantChanges: 0,
            buyNowClicks: 0,
            addToCartClicks: 0,
            unitsSold: 0,
            revenue: 0,
          });
        }
        const st = productStatsMap.get(ev.productId)!;
        if (ev.eventType === "product_view") st.views += 1;
        if (ev.eventType === "variant_select") st.variantChanges += 1;
        if (ev.eventType === "product_buy_now_click") {
          st.buyNowClicks += 1;
          buyNowClicks += 1;
        }
        if (ev.eventType === "add_to_cart") {
          st.addToCartClicks += 1;
          addToCartClicks += 1;
        }
      }
    }

    if (ev.eventType === "checkout_open") {
      checkoutsStarted += 1;
      if (ev.sessionId) {
        sessionsWithCheckout.add(ev.sessionId);
        const cKey = sessionCampaignKey.get(ev.sessionId);
        if (cKey && campaignAgg.has(cKey)) {
          campaignAgg.get(cKey)!.checkouts += 1;
        }
      }
    }

    if (ev.eventType === "checkout_step_payment") {
      checkoutsPaymentStep += 1;
      if (ev.sessionId) sessionsWithPaymentStep.add(ev.sessionId);
    }

    if (ev.eventType === "checkout_submit" && ev.sessionId) {
      sessionsWithSubmit.add(ev.sessionId);
    }

    if (ev.eventType === "cta_click" || ev.eventType === "product_buy_now_click") {
      const label =
        ev.eventType === "product_buy_now_click"
          ? `Comprar Agora (${ev.productName || ev.productId})`
          : ev.label || "Botão";
      const sec = ev.section || (ev.eventType === "product_buy_now_click" ? "Catálogo" : "Página");
      const key = `${sec}:${label}`;
      const existing = ctaMap.get(key) ?? { label, count: 0, extra: sec };
      existing.count += 1;
      ctaMap.set(key, existing);
    }

    if (ev.eventType === "category_filter" && ev.category) {
      const catMeta = CATEGORIES.find((c) => c.id === ev.category);
      const label = catMeta?.label || ev.category;
      const existing = categoryMap.get(ev.category) ?? { label, count: 0 };
      existing.count += 1;
      categoryMap.set(ev.category, existing);
    }

    if (ev.eventType === "search_query" && ev.label) {
      const norm = ev.label.toLowerCase().trim();
      if (norm) {
        const existing = searchMap.get(norm) ?? { label: ev.label.trim(), count: 0 };
        existing.count += 1;
        searchMap.set(norm, existing);
      }
    }

    if (ev.eventType === "coupon_apply" && ev.label) {
      const code = ev.label.toUpperCase().trim();
      const existing = couponMap.get(code) ?? { label: code, count: 0 };
      existing.count += 1;
      couponMap.set(code, existing);
    }

    if (ev.eventType === "payment_method_select" && ev.label) {
      paymentClickMap.set(ev.label, (paymentClickMap.get(ev.label) ?? 0) + 1);
    }

    if (ev.eventType === "purchase_approved" && ev.sessionId) {
      const ordId =
        typeof ev.meta?.orderId === "string" ? ev.meta.orderId : "";
      if (
        ev.meta?.mode !== "demo" &&
        ordId &&
        realApprovedOrderIds.has(ordId)
      ) {
        const cKey = sessionCampaignKey.get(ev.sessionId);
        if (cKey && campaignAgg.has(cKey)) {
          campaignAgg.get(cKey)!.orders += 1;
          campaignAgg.get(cKey)!.revenue += Number(ev.value || 0);
        }
      }
    }
  }

  // Contabilizar apenas vendas reais aprovadas (Mercado Pago)
  const revenueApproved = approvedOrders.reduce(
    (sum, o) => sum + Number(o.pricing?.total || 0),
    0
  );
  const avgTicket =
    approvedOrders.length > 0 ? revenueApproved / approvedOrders.length : 0;

  for (const order of approvedOrders) {
    for (const item of order.items ?? []) {
      const st = productStatsMap.get(item.productId);
      if (st) {
        st.unitsSold += item.quantity;
        st.revenue += item.lineTotal;
      }
    }
  }

  const totalSessions = sessionIds.size;
  const durations = Array.from(sessionMaxDuration.values());
  const avgSessionDurationSec =
    durations.length > 0
      ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length)
      : 0;

  let bounceCount = 0;
  for (const sid of sessionIds) {
    const pv = sessionPageviews.get(sid) ?? 0;
    const clicked = sessionsWithAnyClick.has(sid);
    const dur = sessionMaxDuration.get(sid) ?? 0;
    if (pv <= 1 && !clicked && dur < 10) {
      bounceCount += 1;
    }
  }
  const bounceRate =
    totalSessions > 0 ? Number(((bounceCount / totalSessions) * 100).toFixed(1)) : 0;

  const funnelBase = Math.max(totalSessions, pageviews > 0 ? 1 : 0);
  const conversionBase = totalSessions > 0 ? totalSessions : pageviews;
  const conversionRate =
    conversionBase > 0
      ? Math.min(
          100,
          Number(((approvedOrders.length / conversionBase) * 100).toFixed(2))
        )
      : 0;

  // Scroll depth counts
  let p25 = 0;
  let p50 = 0;
  let p75 = 0;
  let p100 = 0;
  for (const depths of sessionScrollMap.values()) {
    if (depths.has(25) || depths.has(50) || depths.has(75) || depths.has(100)) p25 += 1;
    if (depths.has(50) || depths.has(75) || depths.has(100)) p50 += 1;
    if (depths.has(75) || depths.has(100)) p75 += 1;
    if (depths.has(100)) p100 += 1;
  }

  // Timeline
  const timelineMap = new Map<string, TimelineBucket>();
  const ensureBucket = (key: string, label: string): TimelineBucket => {
    if (!timelineMap.has(key)) {
      timelineMap.set(key, {
        key,
        label,
        pageviews: 0,
        clicks: 0,
        checkouts: 0,
        orders: 0,
        revenue: 0,
      });
    }
    return timelineMap.get(key)!;
  };

  if (range === "24h") {
    const now = new Date();
    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 3600 * 1000);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}`;
      const brtHour = (d.getUTCHours() + 21) % 24;
      ensureBucket(key, `${String(brtHour).padStart(2, "0")}h`);
    }
  } else {
    const days = range === "7d" ? 7 : 14;
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
      const key = d.toISOString().slice(0, 10);
      const label = `${key.slice(8, 10)}/${key.slice(5, 7)}`;
      ensureBucket(key, label);
    }
  }

  for (const ev of events) {
    const bucketKey =
      range === "24h" ? ev.createdAt.slice(0, 13) : ev.createdAt.slice(0, 10);
    const label =
      range === "24h"
        ? `${ev.createdAt.slice(11, 13)}h`
        : `${bucketKey.slice(8, 10)}/${bucketKey.slice(5, 7)}`;
    const bucket = ensureBucket(bucketKey, label);
    if (ev.eventType === "page_view") bucket.pageviews += 1;
    if (CLICK_EVENT_TYPES.has(ev.eventType)) bucket.clicks += 1;
    if (ev.eventType === "checkout_open") bucket.checkouts += 1;
  }

  for (const order of approvedOrders) {
    const bucketKey =
      range === "24h"
        ? order.createdAt.slice(0, 13)
        : order.createdAt.slice(0, 10);
    const label =
      range === "24h"
        ? `${order.createdAt.slice(11, 13)}h`
        : `${bucketKey.slice(8, 10)}/${bucketKey.slice(5, 7)}`;
    const bucket = ensureBucket(bucketKey, label);
    bucket.orders += 1;
    bucket.revenue += Number(order.pricing?.total || 0);
  }

  const timeline = Array.from(timelineMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-31);

  // Funnel steps
  const funnelRaw = [
    { id: "sessions", label: "Sessões / Visitas", count: totalSessions },
    { id: "clicks", label: "Cliques na Página", count: sessionsWithAnyClick.size },
    {
      id: "product",
      label: "Interesse em Produto",
      count: sessionsWithProductClick.size,
    },
    {
      id: "checkout",
      label: "Abriu Checkout",
      count: sessionsWithCheckout.size,
    },
    {
      id: "payment_step",
      label: "Etapa de Pagamento",
      count: sessionsWithPaymentStep.size,
    },
    {
      id: "order_created",
      label: "Pedido Gerado",
      count: realOrders.length,
    },
    {
      id: "approved",
      label: "Venda Aprovada",
      count: approvedOrders.length,
    },
  ];

  const funnel = funnelRaw.map((step, idx) => {
    const prevCount = idx === 0 ? step.count : funnelRaw[idx - 1].count;
    return {
      ...step,
      percentOfStart:
        funnelBase > 0 ? Number(((step.count / funnelBase) * 100).toFixed(1)) : 0,
      stepRate:
        prevCount > 0 ? Number(((step.count / prevCount) * 100).toFixed(1)) : 0,
    };
  });

  // Product Breakdown
  const productBreakdown = PRODUCTS.map((p) => {
    const st = productStatsMap.get(p.id)!;
    const totalPClicks =
      st.views + st.variantChanges + st.buyNowClicks + st.addToCartClicks;
    const conv =
      totalPClicks > 0
        ? Number(((st.unitsSold / totalPClicks) * 100).toFixed(1))
        : 0;
    return {
      productId: p.id,
      name: p.name,
      shortName: p.shortName,
      category: p.category,
      image: p.image,
      price: p.price,
      views: st.views,
      variantChanges: st.variantChanges,
      buyNowClicks: st.buyNowClicks,
      addToCartClicks: st.addToCartClicks,
      totalClicks: totalPClicks,
      unitsSold: st.unitsSold,
      revenue: Number(st.revenue.toFixed(2)),
      conversionRate: conv,
    };
  }).sort((a, b) => b.totalClicks - a.totalClicks || b.unitsSold - a.unitsSold);

  // Session breakdowns (devices, browsers, os, locations, sources)
  const deviceCounts = new Map<string, { label: string; count: number }>();
  const browserCounts = new Map<string, { label: string; count: number }>();
  const osCounts = new Map<string, { label: string; count: number }>();
  const locationCounts = new Map<string, { label: string; count: number }>();
  const sourceCounts = new Map<string, { label: string; count: number }>();

  const deviceLabels: Record<string, string> = {
    mobile: "Celular (Mobile)",
    desktop: "Computador (Desktop)",
    tablet: "Tablet",
  };

  for (const sid of sessionIds) {
    const d = sessionDevice.get(sid) || "desktop";
    deviceCounts.set(d, {
      label: deviceLabels[d] || d,
      count: (deviceCounts.get(d)?.count ?? 0) + 1,
    });

    const b = sessionBrowser.get(sid) || "Outro";
    browserCounts.set(b, {
      label: b,
      count: (browserCounts.get(b)?.count ?? 0) + 1,
    });

    const o = sessionOs.get(sid) || "Outro";
    osCounts.set(o, {
      label: o,
      count: (osCounts.get(o)?.count ?? 0) + 1,
    });

    const loc = sessionLocation.get(sid) || "Localização não informada";
    locationCounts.set(loc, {
      label: loc,
      count: (locationCounts.get(loc)?.count ?? 0) + 1,
    });

    const src = sessionSource.get(sid) || "Direto / Sem Origem";
    sourceCounts.set(src, {
      label: src,
      count: (sourceCounts.get(src)?.count ?? 0) + 1,
    });
  }

  const campaigns: CampaignRow[] = Array.from(campaignAgg.values())
    .map((c) => {
      const sCount = c.sessions.size;
      return {
        source: c.source,
        medium: c.medium,
        campaign: c.campaign,
        sessions: sCount,
        clicks: c.clicks,
        checkouts: c.checkouts,
        orders: c.orders,
        revenue: Number(c.revenue.toFixed(2)),
        conversionRate:
          sCount > 0 ? Number(((c.orders / sCount) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.sessions - a.sessions);

  const methodConfigs = [
    { method: "pix", label: "Pix (-5%)" },
    { method: "credit_card", label: "Cartão de Crédito" },
    { method: "boleto", label: "Boleto Bancário" },
  ];

  const paymentMethods = methodConfigs.map((cfg) => {
    const matching = realOrders.filter((o) => o.paymentMethod === cfg.method);
    const matchingApproved = matching.filter((o) => o.status === "approved");
    return {
      method: cfg.method,
      label: cfg.label,
      selections: paymentClickMap.get(cfg.method) ?? 0,
      orders: matching.length,
      approvedOrders: matchingApproved.length,
      revenue: Number(
        matchingApproved
          .reduce((s, o) => s + Number(o.pricing?.total || 0), 0)
          .toFixed(2)
      ),
    };
  });

  return {
    range,
    generatedAt: new Date().toISOString(),
    overview: {
      uniqueVisitors: visitorIds.size,
      sessions: totalSessions,
      pageviews,
      totalClicks,
      productClicks,
      buyNowClicks,
      addToCartClicks,
      checkoutsStarted,
      checkoutsPaymentStep,
      ordersTotal: realOrders.length,
      ordersApproved: approvedOrders.length,
      ordersPending: pendingOrders.length,
      demoOrdersCount: demoOrders.length,
      revenueApproved: Number(revenueApproved.toFixed(2)),
      avgTicket: Number(avgTicket.toFixed(2)),
      conversionRate,
      avgSessionDurationSec,
      bounceRate,
    },
    timeline,
    funnel,
    scrollDepth: {
      totalSessions: totalSessions,
      p25,
      p50,
      p75,
      p100,
    },
    productBreakdown,
    topCtas: toBreakdownRows(ctaMap, totalClicks, 15),
    categoryClicks: toBreakdownRows(categoryMap, totalClicks, 10),
    searchTerms: toBreakdownRows(searchMap, Math.max(1, pageviews), 15),
    couponStats: toBreakdownRows(
      couponMap,
      Math.max(1, realOrders.length || totalClicks),
      10
    ),
    trafficSources: toBreakdownRows(sourceCounts, totalSessions, 12),
    campaigns,
    devices: toBreakdownRows(deviceCounts, totalSessions, 5),
    browsers: toBreakdownRows(browserCounts, totalSessions, 10),
    osBreakdown: toBreakdownRows(osCounts, totalSessions, 8),
    locations: toBreakdownRows(locationCounts, totalSessions, 15),
    paymentMethods,
    recentEvents: events.slice(0, 60),
  };
}
