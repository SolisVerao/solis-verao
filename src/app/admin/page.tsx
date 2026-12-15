"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  CreditCard,
  Database,
  Download,
  Flame,
  Globe,
  Lock,
  LogOut,
  MessageCircle,
  MousePointerClick,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import {
  ConversionFunnelChart,
  HorizontalBreakdownCard,
  ScrollDepthWidget,
  TimelineChart,
} from "@/components/admin/AdminCharts";
import { formatBRL, onlyDigits } from "@/lib/format";
import type {
  AnalyticsDashboardResponse,
  AnalyticsEventType,
  AnalyticsRange,
  ProductAnalyticsRow,
} from "@/types/analytics";
import type { FulfillmentStatus, Order } from "@/types/store";

interface AdminMeta {
  paymentMode: "whatsapp";
  storeBackend?: "netlify-blobs" | "local-json";
  persistentStore: boolean;
  isDefaultPassword: boolean;
}

async function parseJsonSafe(
  res: Response
): Promise<Record<string, unknown> | null> {
  const raw = await res.text().catch(() => "");
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

type AdminTab = "overview" | "products" | "traffic" | "realtime" | "orders";
type ProductSortKey =
  | "totalClicks"
  | "buyNowClicks"
  | "addToCartClicks"
  | "views"
  | "unitsSold"
  | "revenue";

const SESSION_KEY = "solis_admin_pw";

const PAYMENT_STATUS_BADGE: Record<
  Order["status"],
  { label: string; cls: string }
> = {
  approved: {
    label: "Pago",
    cls: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]",
  },
  pending: {
    label: "Aguardando Pagamento",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  rejected: {
    label: "Recusado",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
  cancelled: {
    label: "Cancelado",
    cls: "bg-slate-100 text-slate-600 border-slate-200",
  },
  refunded: {
    label: "Reembolsado",
    cls: "bg-purple-50 text-purple-800 border-purple-200",
  },
};

const EVENT_LABELS: Record<
  AnalyticsEventType,
  { label: string; badgeCls: string; group: "product" | "cta" | "checkout" | "nav" }
> = {
  page_view: {
    label: "Visita na Página",
    badgeCls: "bg-slate-100 text-slate-700",
    group: "nav",
  },
  scroll_depth: {
    label: "Rolagem (Scroll)",
    badgeCls: "bg-slate-100 text-slate-600",
    group: "nav",
  },
  session_engagement: {
    label: "Tempo na Página",
    badgeCls: "bg-slate-100 text-slate-600",
    group: "nav",
  },
  category_filter: {
    label: "Filtro de Categoria",
    badgeCls: "bg-sky-50 text-sky-700",
    group: "cta",
  },
  search_query: {
    label: "Busca no Catálogo",
    badgeCls: "bg-sky-50 text-sky-700",
    group: "cta",
  },
  product_view: {
    label: "Abriu Detalhes",
    badgeCls: "bg-teal-50 text-teal-700",
    group: "product",
  },
  variant_select: {
    label: "Trocou Opção/Variante",
    badgeCls: "bg-teal-50 text-teal-700",
    group: "product",
  },
  product_buy_now_click: {
    label: "Clique Comprar Agora",
    badgeCls: "bg-orange-100 text-orange-800",
    group: "product",
  },
  add_to_cart: {
    label: "Adicionou ao Carrinho",
    badgeCls: "bg-amber-50 text-amber-800",
    group: "product",
  },
  cart_open: {
    label: "Abriu Carrinho",
    badgeCls: "bg-indigo-50 text-indigo-700",
    group: "checkout",
  },
  coupon_apply: {
    label: "Aplicou Cupom",
    badgeCls: "bg-emerald-50 text-emerald-700",
    group: "cta",
  },
  checkout_open: {
    label: "Abriu Checkout",
    badgeCls: "bg-indigo-100 text-indigo-800",
    group: "checkout",
  },
  checkout_step_payment: {
    label: "Avançou p/ Pagamento",
    badgeCls: "bg-purple-100 text-purple-800",
    group: "checkout",
  },
  payment_method_select: {
    label: "Escolheu Pagamento",
    badgeCls: "bg-purple-50 text-purple-700",
    group: "checkout",
  },
  checkout_submit: {
    label: "Enviou Pedido",
    badgeCls: "bg-orange-100 text-orange-900",
    group: "checkout",
  },
  purchase_approved: {
    label: "Venda Aprovada!",
    badgeCls: "bg-[#DCFCE7] text-[#15803D]",
    group: "checkout",
  },
  cta_click: {
    label: "Clique em Botão/CTA",
    badgeCls: "bg-sky-100 text-sky-800",
    group: "cta",
  },
};

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

export default function AdminDashboardPage() {
  const [passwordInput, setPasswordInput] = useState("");
  const [activePassword, setActivePassword] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const [liveRefresh, setLiveRefresh] = useState(false);

  const [dashboard, setDashboard] =
    useState<AnalyticsDashboardResponse | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [meta, setMeta] = useState<AdminMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Estado da aba Produtos
  const [productSearch, setProductSearch] = useState("");
  const [productSort, setProductSort] = useState<ProductSortKey>("totalClicks");

  // Estado da aba Tempo Real
  const [eventGroupFilter, setEventGroupFilter] = useState<
    "all" | "product" | "cta" | "checkout" | "nav"
  >("all");

  // Estado da aba Pedidos
  const [orderFilter, setOrderFilter] = useState<
    "all" | "approved" | "pending" | "aguardando" | "demo"
  >("all");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { fulfillmentStatus: FulfillmentStatus; trackingCode: string }>
  >({});

  const fetchAllData = useCallback(
    async (pw: string, chosenRange: AnalyticsRange) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [analyticsRes, ordersRes] = await Promise.all([
          fetch(`/api/admin/analytics?range=${chosenRange}`, {
            headers: { "x-admin-password": pw },
            cache: "no-store",
          }),
          fetch("/api/admin/orders", {
            headers: { "x-admin-password": pw },
            cache: "no-store",
          }),
        ]);

        const [analyticsData, ordersData] = await Promise.all([
          parseJsonSafe(analyticsRes),
          parseJsonSafe(ordersRes),
        ]);

        if (!analyticsRes.ok || !ordersRes.ok || !analyticsData || !ordersData) {
          if (analyticsRes.status === 401 || ordersRes.status === 401) {
            setActivePassword(null);
            try {
              window.sessionStorage.removeItem(SESSION_KEY);
            } catch {}
          }
          const badStatus = !analyticsRes.ok
            ? analyticsRes.status
            : !ordersRes.ok
              ? ordersRes.status
              : 500;
          throw new Error(
            (typeof analyticsData?.error === "string" && analyticsData.error) ||
              (typeof ordersData?.error === "string" && ordersData.error) ||
              `Erro HTTP ${badStatus} ao carregar o painel (verifique se o deploy mais recente já foi enviado).`
          );
        }

        setDashboard(
          (analyticsData.dashboard as AnalyticsDashboardResponse | undefined) ??
            null
        );
        setMeta(
          ((analyticsData.meta ?? ordersData.meta) as AdminMeta | undefined) ??
            null
        );
        const fetchedOrders: Order[] = Array.isArray(ordersData.orders)
          ? ordersData.orders
          : [];
        setOrders(fetchedOrders);
        setActivePassword(pw);
        try {
          window.sessionStorage.setItem(SESSION_KEY, pw);
        } catch {}

        setDrafts((prev) => {
          const next = { ...prev };
          for (const ord of fetchedOrders) {
            if (!next[ord.id]) {
              next[ord.id] = {
                fulfillmentStatus: ord.fulfillmentStatus ?? "aguardando",
                trackingCode: ord.trackingCode ?? "",
              };
            }
          }
          return next;
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Erro ao carregar painel."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(SESSION_KEY);
      if (stored) {
        fetchAllData(stored, range);
      }
    } catch {}
  }, [fetchAllData, range]);

  useEffect(() => {
    if (!liveRefresh || !activePassword) return;
    const id = setInterval(() => {
      fetchAllData(activePassword, range);
    }, 15000);
    return () => clearInterval(id);
  }, [liveRefresh, activePassword, range, fetchAllData]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    fetchAllData(passwordInput.trim(), range);
  };

  const handleLogout = () => {
    setActivePassword(null);
    setDashboard(null);
    setOrders([]);
    setPasswordInput("");
    setLiveRefresh(false);
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {}
  };

  const handleClearAnalytics = async () => {
    if (!activePassword) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/analytics?scope=demo", {
        method: "DELETE",
        headers: { "x-admin-password": activePassword },
      });
      if (!res.ok) throw new Error("Erro ao limpar dados.");
      setConfirmClear(false);
      await fetchAllData(activePassword, range);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao limpar.");
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!dashboard) return;
    const header =
      "Produto,Categoria,Preco,Visualizacoes,Trocas_Opcao,Cliques_Comprar_Agora,Cliques_Carrinho,Total_Cliques,Vendas_Pagas,Receita_BRL,Taxa_Conversao_%";
    const lines = dashboard.productBreakdown.map((p) =>
      [
        `"${p.name.replace(/"/g, '""')}"`,
        p.category,
        p.price.toFixed(2),
        p.views,
        p.variantChanges,
        p.buyNowClicks,
        p.addToCartClicks,
        p.totalClicks,
        p.unitsSold,
        p.revenue.toFixed(2),
        p.conversionRate.toFixed(1),
      ].join(",")
    );
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solis-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveOrder = async (orderId: string) => {
    if (!activePassword) return;
    const draft = drafts[orderId];
    if (!draft) return;

    setSavingId(orderId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": activePassword,
        },
        body: JSON.stringify(draft),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(
          (typeof data?.error === "string" && data.error) ||
            "Erro ao atualizar pedido."
        );
      }
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? (data.order as Order) : o))
        );
      }
      setSavedId(orderId);
      setTimeout(() => setSavedId(null), 2000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao salvar alterações."
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: Order["status"]
  ) => {
    if (!activePassword) return;
    setSavingId(orderId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": activePassword,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(
          (typeof data?.error === "string" && data.error) ||
            "Erro ao atualizar status do pedido."
        );
      }
      await fetchAllData(activePassword, range);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar status do pedido."
      );
    } finally {
      setSavingId(null);
    }
  };

  const sortedProducts = useMemo<ProductAnalyticsRow[]>(() => {
    if (!dashboard) return [];
    const q = productSearch.trim().toLowerCase();
    return dashboard.productBreakdown
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => b[productSort] - a[productSort]);
  }, [dashboard, productSearch, productSort]);

  const filteredRealtimeEvents = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.recentEvents.filter((ev) => {
      if (eventGroupFilter === "all") return true;
      const metaEv = EVENT_LABELS[ev.eventType];
      return metaEv?.group === eventGroupFilter;
    });
  }, [dashboard, eventGroupFilter]);

  const orderStats = useMemo(() => {
    const realOrders = orders.filter((o) => (o.mode as string) === "whatsapp");
    const demoOrders = orders.filter((o) => (o.mode as string) !== "whatsapp");
    const approved = realOrders.filter((o) => o.status === "approved");
    const pending = realOrders.filter((o) => o.status === "pending");
    const revenue = approved.reduce((sum, o) => sum + o.pricing.total, 0);
    return {
      totalCount: realOrders.length,
      approvedCount: approved.length,
      pendingCount: pending.length,
      revenue,
      demoCount: demoOrders.length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === "demo") {
      return orders.filter((o) => (o.mode as string) !== "whatsapp");
    }
    const realOrders = orders.filter((o) => (o.mode as string) === "whatsapp");
    return realOrders.filter((o) => {
      if (orderFilter === "approved") return o.status === "approved";
      if (orderFilter === "pending") return o.status === "pending";
      if (orderFilter === "aguardando") {
        return (
          o.status === "approved" &&
          (o.fulfillmentStatus ?? "aguardando") === "aguardando"
        );
      }
      return true;
    });
  }, [orders, orderFilter]);

  if (!activePassword) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E7E1D7] rounded-3xl shadow-xl max-w-md w-full p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0B2545] text-white flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-xl text-[#0B2545]">
                Analytics &amp; Pedidos
              </h1>
              <p className="text-xs text-[#64748B]">
                Solis Verão — Painel Executivo
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-3.5 py-2.5 rounded-xl">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                Senha do Administrador
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Digite sua ADMIN_PASSWORD"
                className="w-full px-3.5 py-3 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0E9AA7]"
                autoFocus
              />
              <p className="text-[11px] text-[#64748B] mt-1.5">
                Se <code className="font-semibold">ADMIN_PASSWORD</code> não
                estiver configurada no ambiente, a senha padrão é{" "}
                <code className="bg-[#FAF7F2] px-1.5 py-0.5 rounded font-bold text-[#0B2545]">
                  solis2026
                </code>
                .
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm transition-colors cursor-pointer"
            >
              {loading ? "Carregando painel..." : "Acessar Dashboards"}
            </button>
          </form>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0B2545]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar para a loja
          </Link>
        </div>
      </div>
    );
  }

  const ov = dashboard?.overview;
  const backendLabel =
    meta?.storeBackend === "netlify-blobs"
      ? "Netlify Blobs Ativo"
      : "Armazenamento Local (.data)";

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#0B2545]">
      {/* Header Executivo */}
      <header className="bg-white border-b border-[#E7E1D7] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-xs font-bold text-[#475569] hover:text-[#0B2545] inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Loja</span>
            </Link>
            <span className="text-[#CBD5E1]">|</span>
            <h1 className="font-display font-extrabold text-base sm:text-lg text-[#0B2545]">
              Central Solis Verão
            </h1>
            {meta && (
              <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]">
                  <ShieldCheck className="w-3 h-3" />
                  WhatsApp (11) 96440-9573
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                    meta.persistentStore
                      ? "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  <Database className="w-3 h-3" />
                  {backendLabel}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro de Período */}
            <div className="inline-flex bg-[#FAF7F2] border border-[#E7E1D7] rounded-xl p-0.5 text-xs font-bold">
              {(
                [
                  { id: "24h", label: "24h" },
                  { id: "7d", label: "7d" },
                  { id: "30d", label: "30d" },
                  { id: "all", label: "Tudo" },
                ] as { id: AnalyticsRange; label: string }[]
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRange(r.id)}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    range === r.id
                      ? "bg-[#0B2545] text-white"
                      : "text-[#475569] hover:text-[#0B2545]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLiveRefresh((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                liveRefresh
                  ? "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]"
                  : "bg-[#FAF7F2] text-[#475569] border-[#E7E1D7]"
              }`}
              title="Atualizar automaticamente a cada 15 segundos"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveRefresh ? "bg-[#15803D] animate-pulse" : "bg-[#94A3B8]"
                }`}
              />
              <span className="hidden sm:inline">Ao Vivo</span>
            </button>

            <button
              type="button"
              onClick={() => fetchAllData(activePassword, range)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 bg-[#FAF7F2] hover:bg-[#E2E8F0] border border-[#E7E1D7] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Atualizar</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 bg-[#FAF7F2] hover:bg-[#E2E8F0] border border-[#E7E1D7] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
              title="Baixar planilha CSV dos produtos e cliques"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">CSV</span>
            </button>

            {confirmClear ? (
              <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 px-2 py-1 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={handleClearAnalytics}
                  className="font-bold text-red-700 hover:underline px-1.5 cursor-pointer"
                >
                  Confirmar zerar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-slate-500 px-1 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                title="Zerar eventos de cliques e pedidos antigos de teste — pedidos WhatsApp não são apagados"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Zerar Testes</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 bg-[#0B2545] text-white px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        {/* Navegação em 5 Abas */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[#F1ECE3] py-2">
          {[
            { id: "overview", label: "Visão Geral", icon: BarChart3 },
            {
              id: "products",
              label: "Produtos & Cliques",
              icon: MousePointerClick,
            },
            { id: "traffic", label: "Tráfego & Campanhas", icon: Globe },
            { id: "realtime", label: "Tempo Real", icon: Activity },
            {
              id: "orders",
              label: `Pedidos & Envios (${orderStats.totalCount})`,
              icon: Package,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as AdminTab)}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#0B2545] text-white"
                    : "text-[#475569] hover:bg-[#FAF7F2] hover:text-[#0B2545]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-2xl">
            {errorMsg}
          </div>
        )}

        {/* ==================== ABA 1: VISÃO GERAL ==================== */}
        {activeTab === "overview" && dashboard && ov && (
          <div className="space-y-6">
            {/* 8 KPIs Executivos */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Visitantes Únicos</span>
                  <Users className="w-4 h-4 text-[#0E9AA7]" />
                </div>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {ov.uniqueVisitors}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  {ov.sessions} sessões • {ov.pageviews} pageviews
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Cliques Totais no Site</span>
                  <MousePointerClick className="w-4 h-4 text-[#0284C7]" />
                </div>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {ov.totalClicks}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  {ov.productClicks} cliques em produtos
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Cliques Comprar Agora</span>
                  <Flame className="w-4 h-4 text-[#F97316]" />
                </div>
                <p className="font-display text-2xl font-extrabold text-[#F97316] tabular-nums">
                  {ov.buyNowClicks}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  +{ov.addToCartClicks} cliques em Carrinho
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Checkouts Iniciados</span>
                  <ShoppingCart className="w-4 h-4 text-[#6366F1]" />
                </div>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {ov.checkoutsStarted}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  {ov.checkoutsPaymentStep} chegaram ao pagamento
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#15803D]">
                  <span>Vendas Pagas</span>
                  <Check className="w-4 h-4 text-[#15803D]" />
                </div>
                <p className="font-display text-2xl font-extrabold text-[#15803D] tabular-nums">
                  {ov.ordersApproved}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  {ov.ordersTotal === 0
                    ? "Nenhum pedido enviado ainda"
                    : `${ov.ordersTotal} pedido(s) WhatsApp (${ov.ordersPending} aguardando)`}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#15803D]">
                  <span>Faturamento Pago</span>
                  <TrendingUp className="w-4 h-4 text-[#15803D]" />
                </div>
                <p className="font-display text-2xl font-extrabold text-[#15803D] tabular-nums">
                  {formatBRL(ov.revenueApproved)}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  Ticket médio: {formatBRL(ov.avgTicket)}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Taxa de Conversão</span>
                  <BarChart3 className="w-4 h-4 text-[#0E9AA7]" />
                </div>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {ov.conversionRate}%
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Vendas pagas / sessões
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
                  <span>Engajamento</span>
                  <Clock className="w-4 h-4 text-[#0B2545]" />
                </div>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {formatDuration(ov.avgSessionDurationSec)}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  Rejeição estimada: {ov.bounceRate}%
                </p>
              </div>
            </div>

            {/* Gráficos principais */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7">
                <TimelineChart data={dashboard.timeline} />
              </div>
              <div className="lg:col-span-5">
                <ConversionFunnelChart steps={dashboard.funnel} />
              </div>
            </div>

            <ScrollDepthWidget scrollDepth={dashboard.scrollDepth} />

            {/* Resumo rápido de produtos e botões */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <HorizontalBreakdownCard
                title="Top Produtos Mais Clicados"
                subtitle="Soma de aberturas, trocas de opção, Comprar Agora e Carrinho"
                rows={dashboard.productBreakdown
                  .filter((p) => p.totalClicks > 0)
                  .slice(0, 6)
                  .map((p) => ({
                    key: p.productId,
                    label: p.shortName,
                    count: p.totalClicks,
                    percent:
                      ov.productClicks > 0
                        ? Number(
                            ((p.totalClicks / ov.productClicks) * 100).toFixed(
                              1
                            )
                          )
                        : 0,
                    extra: `${p.buyNowClicks} comprar`,
                  }))}
                emptyLabel="Nenhum clique em produto registrado neste período."
                barColor="bg-[#F97316]"
              />

              <HorizontalBreakdownCard
                title="Botões & CTAs Mais Clicados"
                subtitle="Inclui botões do Hero, Kits, FAQ, WhatsApp e Comprar Agora"
                rows={dashboard.topCtas.slice(0, 6)}
                emptyLabel="Nenhum clique em CTA registrado neste período."
                barColor="bg-[#0B2545]"
              />
            </div>
          </div>
        )}

        {/* ==================== ABA 2: PRODUTOS & CLIQUES ==================== */}
        {activeTab === "products" && dashboard && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#0B2545]">
                    Desempenho Detalhado de Todos os{" "}
                    {dashboard.productBreakdown.length} Produtos
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Acompanhe exatamente quais produtos recebem cliques e quais
                    convertem em vendas
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filtrar produto..."
                    className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs w-full sm:w-48"
                  />
                  <select
                    value={productSort}
                    onChange={(e) =>
                      setProductSort(e.target.value as ProductSortKey)
                    }
                    className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold bg-white"
                  >
                    <option value="totalClicks">Ordenar: Total Cliques</option>
                    <option value="buyNowClicks">Ordenar: Comprar Agora</option>
                    <option value="addToCartClicks">Ordenar: + Carrinho</option>
                    <option value="views">Ordenar: Visualizações</option>
                    <option value="unitsSold">Ordenar: Vendas Pagas</option>
                    <option value="revenue">Ordenar: Receita</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E1D7] text-[#64748B] uppercase tracking-wider">
                      <th className="py-3 pr-3 font-bold">Produto</th>
                      <th className="py-3 px-2 font-bold text-right">Preço</th>
                      <th className="py-3 px-2 font-bold text-right">
                        Detalhes
                      </th>
                      <th className="py-3 px-2 font-bold text-right">
                        Variantes
                      </th>
                      <th className="py-3 px-2 font-bold text-right text-[#EA580C]">
                        Comprar Agora
                      </th>
                      <th className="py-3 px-2 font-bold text-right">
                        + Carrinho
                      </th>
                      <th className="py-3 px-2 font-bold text-right text-[#0B2545]">
                        Cliques Total
                      </th>
                      <th className="py-3 px-2 font-bold text-right text-[#15803D]">
                        Vendas
                      </th>
                      <th className="py-3 px-2 font-bold text-right text-[#15803D]">
                        Receita
                      </th>
                      <th className="py-3 pl-2 font-bold text-right">Conv.%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1ECE3]">
                    {sortedProducts.map((p) => (
                      <tr key={p.productId} className="hover:bg-[#FAF7F2]/70">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5 min-w-[210px]">
                            <img
                              src={p.image}
                              alt={p.shortName}
                              className="w-10 h-10 rounded-lg object-cover bg-[#FAF7F2] shrink-0"
                            />
                            <div>
                              <p className="font-bold text-[#0B2545] leading-snug">
                                {p.shortName}
                              </p>
                              <p className="text-[11px] text-[#64748B] capitalize">
                                {p.category}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums font-medium">
                          {formatBRL(p.price)}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums">
                          {p.views}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums">
                          {p.variantChanges}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums font-bold text-[#EA580C]">
                          {p.buyNowClicks}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums">
                          {p.addToCartClicks}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums font-extrabold text-[#0B2545]">
                          {p.totalClicks}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums font-bold text-[#15803D]">
                          {p.unitsSold}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums font-bold text-[#15803D]">
                          {formatBRL(p.revenue)}
                        </td>
                        <td className="py-3 pl-2 text-right tabular-nums font-semibold">
                          {p.conversionRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <HorizontalBreakdownCard
                title="Ranking de Cliques em Botões / CTAs"
                subtitle="Onde o lead clica fora dos cards"
                rows={dashboard.topCtas}
                barColor="bg-[#0B2545]"
              />
              <HorizontalBreakdownCard
                title="Categorias Mais Clicadas"
                subtitle="Cliques nas abas do catálogo"
                rows={dashboard.categoryClicks}
                barColor="bg-[#0E9AA7]"
              />
              <HorizontalBreakdownCard
                title="Cupons Aplicados"
                subtitle="Cupons digitados ou clicados no site"
                rows={dashboard.couponStats}
                barColor="bg-[#15803D]"
              />
              <HorizontalBreakdownCard
                title="Termos Buscados na Loja"
                subtitle="O que os visitantes procuram na barra de busca"
                rows={dashboard.searchTerms}
                barColor="bg-[#F97316]"
              />
            </div>
          </div>
        )}

        {/* ==================== ABA 3: TRÁFEGO & CAMPANHAS ==================== */}
        {activeTab === "traffic" && dashboard && (
          <div className="space-y-6">
            {/* Campanhas UTM */}
            <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B2545]">
                  Campanhas de Tráfego Pago (UTMs)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Use parâmetros como{" "}
                  <code className="bg-[#FAF7F2] px-1.5 py-0.5 rounded">
                    ?utm_source=instagram&amp;utm_campaign=natal50
                  </code>{" "}
                  nos seus anúncios para medir o retorno exato por campanha
                </p>
              </div>

              {dashboard.campaigns.length === 0 ? (
                <p className="text-xs text-[#64748B] py-6 text-center bg-[#FAF7F2] rounded-xl">
                  Nenhuma visita com parâmetros UTM registrada ainda neste
                  período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E7E1D7] text-[#64748B] uppercase">
                        <th className="py-2.5 pr-3">Origem (utm_source)</th>
                        <th className="py-2.5 px-2">Mídia</th>
                        <th className="py-2.5 px-2">Campanha</th>
                        <th className="py-2.5 px-2 text-right">Sessões</th>
                        <th className="py-2.5 px-2 text-right">Cliques</th>
                        <th className="py-2.5 px-2 text-right">Checkouts</th>
                        <th className="py-2.5 px-2 text-right text-[#15803D]">
                          Vendas
                        </th>
                        <th className="py-2.5 px-2 text-right text-[#15803D]">
                          Receita
                        </th>
                        <th className="py-2.5 pl-2 text-right">Conv.%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1ECE3]">
                      {dashboard.campaigns.map((c) => (
                        <tr
                          key={`${c.source}-${c.medium}-${c.campaign}`}
                          className="hover:bg-[#FAF7F2]"
                        >
                          <td className="py-2.5 pr-3 font-bold">{c.source}</td>
                          <td className="py-2.5 px-2 text-[#64748B]">
                            {c.medium}
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-[#0E9AA7]">
                            {c.campaign}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {c.sessions}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums font-bold">
                            {c.clicks}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {c.checkouts}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums font-bold text-[#15803D]">
                            {c.orders}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums font-bold text-[#15803D]">
                            {formatBRL(c.revenue)}
                          </td>
                          <td className="py-2.5 pl-2 text-right tabular-nums font-semibold">
                            {c.conversionRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Formas de Pagamento */}
            <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#0E9AA7]" />
                <h3 className="font-display font-bold text-base text-[#0B2545]">
                  Preferência por Forma de Pagamento
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {dashboard.paymentMethods.map((pm) => (
                  <div
                    key={pm.method}
                    className="rounded-xl bg-[#FAF7F2] border border-[#E7E1D7] p-4 space-y-1.5"
                  >
                    <p className="font-display font-bold text-sm text-[#0B2545]">
                      {pm.label}
                    </p>
                    <div className="flex justify-between text-xs text-[#475569]">
                      <span>Cliques selecionando:</span>
                      <strong className="tabular-nums">{pm.selections}</strong>
                    </div>
                    <div className="flex justify-between text-xs text-[#475569]">
                      <span>Pedidos gerados / pagos:</span>
                      <strong className="tabular-nums">
                        {pm.orders} /{" "}
                        <span className="text-[#15803D]">
                          {pm.approvedOrders}
                        </span>
                      </strong>
                    </div>
                    <div className="flex justify-between text-xs text-[#15803D] font-bold pt-1 border-t border-[#E7E1D7]">
                      <span>Receita aprovada:</span>
                      <span className="tabular-nums">
                        {formatBRL(pm.revenue)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Origens, Dispositivos, Navegadores, SO e Geo */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <HorizontalBreakdownCard
                title="Fontes de Tráfego"
                rows={dashboard.trafficSources}
                barColor="bg-[#0B2545]"
              />
              <HorizontalBreakdownCard
                title="Dispositivos"
                rows={dashboard.devices}
                barColor="bg-[#0E9AA7]"
              />
              <HorizontalBreakdownCard
                title="Navegadores (incl. In-App)"
                rows={dashboard.browsers}
                barColor="bg-[#F97316]"
              />
              <HorizontalBreakdownCard
                title="Sistemas Operacionais"
                rows={dashboard.osBreakdown}
                barColor="bg-[#0284C7]"
              />
              <div className="lg:col-span-2">
                <HorizontalBreakdownCard
                  title="Cidades / Regiões dos Visitantes"
                  subtitle="Preenchido automaticamente no Cloudflare em produção"
                  rows={dashboard.locations}
                  barColor="bg-[#15803D]"
                />
              </div>
            </div>
          </div>
        )}

        {/* ==================== ABA 4: TEMPO REAL ==================== */}
        {activeTab === "realtime" && dashboard && (
          <div className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B2545]">
                  Feed ao Vivo de Eventos &amp; Cliques (Últimos 60)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Registro cronológico exato de cada interação na sua página
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Todos" },
                  { id: "product", label: "Produtos" },
                  { id: "cta", label: "Botões & Filtros" },
                  { id: "checkout", label: "Checkout & Vendas" },
                  { id: "nav", label: "Visitas & Scroll" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setEventGroupFilter(f.id as typeof eventGroupFilter)
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                      eventGroupFilter === f.id
                        ? "bg-[#0B2545] text-white"
                        : "bg-[#FAF7F2] text-[#475569] border border-[#E7E1D7]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRealtimeEvents.length === 0 ? (
              <p className="text-xs text-[#64748B] py-8 text-center">
                Nenhum evento registrado para este filtro ainda.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E1D7] text-[#64748B] uppercase">
                      <th className="py-2.5 pr-3">Horário</th>
                      <th className="py-2.5 px-2">Ação</th>
                      <th className="py-2.5 px-2">Alvo / Produto / Botão</th>
                      <th className="py-2.5 px-2">Origem / UTM</th>
                      <th className="py-2.5 px-2">Dispositivo</th>
                      <th className="py-2.5 pl-2">Local</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1ECE3]">
                    {filteredRealtimeEvents.map((ev, idx) => {
                      const info = EVENT_LABELS[ev.eventType] ?? {
                        label: ev.eventType,
                        badgeCls: "bg-slate-100 text-slate-700",
                      };
                      const targetDesc =
                        [
                          ev.productName,
                          ev.variantLabel ? `(${ev.variantLabel})` : "",
                          ev.label && ev.label !== ev.productName
                            ? ev.label
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" ") || ev.path;
                      const originDesc =
                        ev.utmSource || ev.utmCampaign
                          ? `${ev.utmSource || "utm"}${
                              ev.utmCampaign ? ` / ${ev.utmCampaign}` : ""
                            }`
                          : "Direto";
                      const locDesc =
                        [ev.city, ev.region || ev.country]
                          .filter(Boolean)
                          .join(", ") || "—";

                      return (
                        <tr key={`${ev.id}-${idx}`} className="hover:bg-[#FAF7F2]/60">
                          <td className="py-2.5 pr-3 tabular-nums text-[#64748B] whitespace-nowrap">
                            {new Date(ev.createdAt).toLocaleString("pt-BR")}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${info.badgeCls}`}
                            >
                              {info.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-[#0B2545] max-w-xs truncate">
                            {targetDesc}
                            {ev.value > 0 &&
                              ev.eventType !== "scroll_depth" &&
                              ev.eventType !== "session_engagement" && (
                                <span className="ml-1.5 text-[#15803D] tabular-nums">
                                  ({formatBRL(ev.value)})
                                </span>
                              )}
                          </td>
                          <td className="py-2.5 px-2 text-[#475569]">
                            {originDesc}
                          </td>
                          <td className="py-2.5 px-2 text-[#475569] whitespace-nowrap">
                            {ev.deviceType} • {ev.browser}
                          </td>
                          <td className="py-2.5 pl-2 text-[#64748B] whitespace-nowrap">
                            {locDesc}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================== ABA 5: PEDIDOS & ENVIOS ==================== */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4">
                <p className="text-xs text-[#64748B] font-semibold">
                  Total de Pedidos
                </p>
                <p className="font-display text-2xl font-extrabold mt-1 tabular-nums">
                  {orderStats.totalCount}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4">
                <p className="text-xs text-[#15803D] font-semibold">
                  Pagos / Aprovados
                </p>
                <p className="font-display text-2xl font-extrabold text-[#15803D] mt-1 tabular-nums">
                  {orderStats.approvedCount}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4">
                <p className="text-xs text-[#64748B] font-semibold">
                  Faturamento Pago
                </p>
                <p className="font-display text-2xl font-extrabold mt-1 tabular-nums">
                  {formatBRL(orderStats.revenue)}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-4">
                <p className="text-xs text-amber-700 font-semibold">
                  Pendentes
                </p>
                <p className="font-display text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                  {orderStats.pendingCount}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: `Todos Reais (${orderStats.totalCount})` },
                { id: "approved", label: `Pagos (${orderStats.approvedCount})` },
                {
                  id: "pending",
                  label: `Pendentes (${orderStats.pendingCount})`,
                },
                { id: "aguardando", label: "Prontos para Envio" },
                ...(orderStats.demoCount > 0
                  ? [
                      {
                        id: "demo",
                        label: `Testes Demo (${orderStats.demoCount})`,
                      },
                    ]
                  : []),
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrderFilter(tab.id as typeof orderFilter)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    orderFilter === tab.id
                      ? "bg-[#0B2545] text-white"
                      : "bg-white border border-[#E7E1D7] text-[#334155] hover:border-[#0E9AA7]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E7E1D7] p-12 text-center space-y-2">
                <Package className="w-8 h-8 text-[#94A3B8] mx-auto" />
                <p className="font-display font-bold text-base text-[#0B2545]">
                  Nenhum pedido encontrado nesta visualização
                </p>
                <p className="text-xs text-[#64748B]">
                  Quando clientes finalizarem compras na loja, eles aparecerão
                  aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const badge = PAYMENT_STATUS_BADGE[order.status];
                  const draft = drafts[order.id] ?? {
                    fulfillmentStatus: order.fulfillmentStatus ?? "aguardando",
                    trackingCode: order.trackingCode ?? "",
                  };
                  const phoneDigits = onlyDigits(order.customer.phone || "");
                  const waLink =
                    phoneDigits.length >= 10
                      ? `https://wa.me/55${phoneDigits.replace(/^55/, "")}?text=${encodeURIComponent(
                          `Olá ${order.customer.name || ""}! Sobre o seu pedido #${order.id} na Solis Verão...`
                        )}`
                      : null;

                  return (
                    <article
                      key={order.id}
                      className="bg-white rounded-2xl border border-[#E7E1D7] p-5 space-y-4 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1ECE3]">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-display font-extrabold text-base text-[#0B2545]">
                            #{order.id}
                          </span>
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-xs font-semibold text-[#64748B] uppercase">
                            Pedido WhatsApp
                          </span>
                          {(order.mode as string) !== "whatsapp" && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              TESTE / DEMO (fora do faturamento)
                            </span>
                          )}
                          {order.tracking?.utmSource && (
                            <span className="text-[11px] font-bold bg-sky-50 text-sky-700 px-2 py-0.5 rounded-full">
                              Origem: {order.tracking.utmSource}
                              {order.tracking.utmCampaign
                                ? ` (${order.tracking.utmCampaign})`
                                : ""}
                            </span>
                          )}
                        </div>

                        <div className="text-right">
                          <span className="font-display font-extrabold text-lg text-[#0B2545] tabular-nums">
                            {formatBRL(order.pricing.total)}
                          </span>
                          <span className="block text-[11px] text-[#64748B]">
                            {new Date(order.createdAt).toLocaleString("pt-BR")}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-sm">
                        <div className="lg:col-span-5 space-y-2">
                          <div>
                            <p className="font-bold text-[#0B2545]">
                              {order.customer.name || "Cliente sem nome"}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {order.customer.email || "Sem e-mail"} •{" "}
                              {order.customer.phone || "Sem WhatsApp"} • CPF:{" "}
                              {order.customer.cpf || "Não informado"}
                            </p>
                          </div>
                          <p className="text-xs text-[#475569] bg-[#FAF7F2] p-3 rounded-xl border border-[#E7E1D7]">
                            {[
                              [order.address.street, order.address.number]
                                .filter(Boolean)
                                .join(", "),
                              order.address.complement,
                              order.address.neighborhood,
                              [order.address.city, order.address.state]
                                .filter(Boolean)
                                .join("/"),
                              order.address.cep
                                ? `CEP ${order.address.cep}`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" • ") || "Endereço não informado"}
                            <span className="block mt-1 font-semibold text-[#0E9AA7]">
                              {order.pricing.shippingLabel}
                            </span>
                          </p>
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] hover:underline"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Chamar cliente no WhatsApp
                            </a>
                          )}
                        </div>

                        <div className="lg:col-span-4 space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                            Produtos ({order.items.length})
                          </p>
                          <ul className="space-y-1.5 text-xs">
                            {order.items.map((item) => (
                              <li
                                key={`${item.productId}-${item.variantId}`}
                                className="flex justify-between gap-2 text-[#334155]"
                              >
                                <span>
                                  <strong>{item.quantity}x</strong>{" "}
                                  {item.shortName}{" "}
                                  <span className="text-[#64748B]">
                                    ({item.variantLabel})
                                  </span>
                                </span>
                                <span className="font-bold tabular-nums shrink-0">
                                  {formatBRL(item.lineTotal)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="lg:col-span-3 space-y-2.5 bg-[#FAF7F2] p-3.5 rounded-xl border border-[#E7E1D7]">
                          <p className="text-xs font-bold text-[#0B2545]">
                            Confirmação de Pagamento
                          </p>
                          <div className="flex gap-1.5">
                            {order.status !== "approved" && (
                              <button
                                type="button"
                                disabled={savingId === order.id}
                                onClick={() =>
                                  handleUpdateOrderStatus(order.id, "approved")
                                }
                                className="flex-1 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-[11px] font-bold py-2 px-2.5 rounded-lg cursor-pointer"
                              >
                                Confirmar Pago
                              </button>
                            )}
                            {order.status === "pending" && (
                              <button
                                type="button"
                                disabled={savingId === order.id}
                                onClick={() =>
                                  handleUpdateOrderStatus(order.id, "cancelled")
                                }
                                className="bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-60 text-red-700 text-[11px] font-bold py-2 px-2.5 rounded-lg cursor-pointer"
                              >
                                Cancelar
                              </button>
                            )}
                          </div>

                          <p className="text-xs font-bold text-[#0B2545] flex items-center gap-1.5 pt-1 border-t border-[#E7E1D7]">
                            <Truck className="w-3.5 h-3.5 text-[#0E9AA7]" />
                            Status do Envio
                          </p>

                          <select
                            value={draft.fulfillmentStatus}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...draft,
                                  fulfillmentStatus: e.target
                                    .value as FulfillmentStatus,
                                },
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold"
                          >
                            <option value="aguardando">
                              Aguardando separação
                            </option>
                            <option value="enviado">Enviado / Postado</option>
                            <option value="entregue">Entregue</option>
                          </select>

                          <input
                            type="text"
                            value={draft.trackingCode}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...draft,
                                  trackingCode: e.target.value,
                                },
                              }))
                            }
                            placeholder="Código de rastreio (ex: BR123...)"
                            className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                          />

                          <button
                            type="button"
                            disabled={savingId === order.id}
                            onClick={() => handleSaveOrder(order.id)}
                            className="w-full inline-flex items-center justify-center gap-1.5 bg-[#0B2545] hover:bg-[#133866] disabled:opacity-60 text-white text-xs font-bold py-2 rounded-lg cursor-pointer"
                          >
                            {savedId === order.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                                Salvo!
                              </>
                            ) : savingId === order.id ? (
                              "Salvando..."
                            ) : (
                              "Salvar Envio"
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
