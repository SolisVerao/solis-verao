import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/admin-auth";
import {
  buildAnalyticsDashboard,
  clearAnalyticsEvents,
  listAnalyticsEvents,
} from "@/lib/analytics-store";
import {
  clearOrders,
  getStoreBackend,
  isPersistentStoreConfigured,
  listOrders,
} from "@/lib/order-store";
import { getAdminPaymentMode } from "@/lib/payment-gateway";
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
  try {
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
        paymentMode: getAdminPaymentMode(),
        storeBackend: getStoreBackend(),
        persistentStore: isPersistentStoreConfigured(),
        isDefaultPassword: auth.isDefaultPassword,
      },
    });
  } catch (err) {
    console.error("[Admin Analytics GET] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao carregar analytics.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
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
  } catch (err) {
    console.error("[Admin Analytics DELETE] Erro:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao limpar analytics.",
      },
      { status: 500 }
    );
  }
}
