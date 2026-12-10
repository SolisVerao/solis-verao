import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/admin-auth";
import {
  buildAnalyticsDashboard,
  clearAnalyticsEvents,
  listAnalyticsEvents,
} from "@/lib/analytics-store";
import { getMercadoPagoMode } from "@/lib/mercadopago";
import {
  clearOrders,
  getStoreBackend,
  isPersistentStoreConfigured,
  listOrders,
} from "@/lib/order-store";
import type { AnalyticsRange } from "@/types/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeRange(raw: string | null): AnalyticsRange {
  if (raw === "24h" || raw === "7d" || raw === "30d" || raw === "all") {
    return raw;
  }
  return "7d";
}

export async function GET(request: Request) {
  const provided = request.headers.get("x-admin-password");
  const auth = verifyAdminPassword(provided);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.reason || "Não autorizado." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const range = normalizeRange(url.searchParams.get("range"));

  const [events, orders] = await Promise.all([
    listAnalyticsEvents(range),
    listOrders(300),
  ]);

  const dashboard = buildAnalyticsDashboard(events, orders, range);

  return NextResponse.json({
    dashboard,
    meta: {
      paymentMode: getMercadoPagoMode(),
      storeBackend: getStoreBackend(),
      persistentStore: isPersistentStoreConfigured(),
      isDefaultPassword: auth.isDefaultPassword,
    },
  });
}

export async function DELETE(request: Request) {
  const provided = request.headers.get("x-admin-password");
  const auth = verifyAdminPassword(provided);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.reason || "Não autorizado." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");

  await clearAnalyticsEvents();
  if (scope === "demo") {
    await clearOrders("demo");
  } else if (scope === "all") {
    await clearOrders("all");
  }

  return NextResponse.json({
    ok: true,
    clearedOrders: scope === "demo" || scope === "all" ? scope : "none",
  });
}
