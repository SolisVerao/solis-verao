import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAnalyticsEvent } from "@/lib/analytics-store";
import { getRequestGeo } from "@/lib/geo";
import type { AnalyticsEventType } from "@/types/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TrackSchema = z.object({
  eventType: z.enum([
    "page_view",
    "scroll_depth",
    "session_engagement",
    "category_filter",
    "search_query",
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
    "purchase_approved",
    "cta_click",
  ]),
  sessionId: z.string().trim().max(100).optional().default(""),
  visitorId: z.string().trim().max(100).optional().default(""),
  path: z.string().trim().max(200).optional().default("/"),
  productId: z.string().trim().max(80).optional().default(""),
  productName: z.string().trim().max(160).optional().default(""),
  variantLabel: z.string().trim().max(100).optional().default(""),
  category: z.string().trim().max(60).optional().default(""),
  label: z.string().trim().max(160).optional().default(""),
  section: z.string().trim().max(80).optional().default(""),
  value: z.number().finite().optional().default(0),
  utmSource: z.string().trim().max(80).optional().default(""),
  utmMedium: z.string().trim().max(80).optional().default(""),
  utmCampaign: z.string().trim().max(120).optional().default(""),
  referrer: z.string().trim().max(260).optional().default(""),
  meta: z
    .record(z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .default({}),
});

function parseUserAgent(uaRaw: string): {
  deviceType: "mobile" | "tablet" | "desktop";
  browser: string;
  os: string;
} {
  const ua = uaRaw.toLowerCase();

  let deviceType: "mobile" | "tablet" | "desktop" = "desktop";
  if (/ipad|tablet|playbook|silk/.test(ua)) {
    deviceType = "tablet";
  } else if (/mobi|android|iphone|ipod|blackberry|iemobile|opera mini/.test(ua)) {
    deviceType = "mobile";
  }

  let browser = "Outro";
  if (ua.includes("instagram")) browser = "Instagram In-App";
  else if (ua.includes("musical_ly") || ua.includes("tiktok") || ua.includes("bytedance"))
    browser = "TikTok In-App";
  else if (ua.includes("fban") || ua.includes("fbav") || ua.includes("fb_iab"))
    browser = "Facebook In-App";
  else if (ua.includes("whatsapp")) browser = "WhatsApp In-App";
  else if (ua.includes("edg/")) browser = "Edge";
  else if (ua.includes("opr/") || ua.includes("opera")) browser = "Opera";
  else if (ua.includes("chrome/") && !ua.includes("edg/")) browser = "Chrome";
  else if (ua.includes("firefox/")) browser = "Firefox";
  else if (ua.includes("safari/") && !ua.includes("chrome/")) browser = "Safari";

  let os = "Outro";
  if (ua.includes("android")) os = "Android";
  else if (/iphone|ipad|ipod/.test(ua)) os = "iOS";
  else if (ua.includes("windows")) os = "Windows";
  else if (ua.includes("mac os") || ua.includes("macintosh")) os = "macOS";
  else if (ua.includes("linux")) os = "Linux";

  return { deviceType, browser, os };
}

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => ({}));
    const parsed = TrackSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const d = parsed.data;
    const ua = request.headers.get("user-agent") || "";
    const parsedUa = parseUserAgent(ua);
    const geo = getRequestGeo(request);

    const sessionId =
      d.sessionId || `srv_${Date.now().toString(36)}`;
    const visitorId =
      d.visitorId || sessionId;

    await recordAnalyticsEvent({
      eventType: d.eventType as AnalyticsEventType,
      sessionId,
      visitorId,
      path: d.path || "/",
      productId: d.productId,
      productName: d.productName,
      variantLabel: d.variantLabel,
      category: d.category,
      label: d.label,
      section: d.section,
      value: Number(d.value || 0),
      utmSource: d.utmSource,
      utmMedium: d.utmMedium,
      utmCampaign: d.utmCampaign,
      referrer: d.referrer,
      deviceType: parsedUa.deviceType,
      browser: parsedUa.browser,
      os: parsedUa.os,
      city: geo.city,
      region: geo.region,
      country: geo.country,
      meta: d.meta,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
