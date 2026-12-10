import fs from "node:fs";
import path from "node:path";
import { getCloudflareD1 } from "@/lib/cloudflare-d1";
import type { Order } from "@/types/store";

const memoryFallback = new Map<string, Order>();

const ORDER_KEY_PREFIX = "solis:order:";
const ORDERS_INDEX_KEY = "solis:orders:idx";

export type StoreBackend = "cloudflare-d1" | "redis-kv" | "local";

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL?.trim() ||
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    "";
  const token =
    process.env.KV_REST_API_TOKEN?.trim() ||
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    "";

  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

export function getStoreBackend(): StoreBackend {
  if (getCloudflareD1()) return "cloudflare-d1";
  if (getRedisConfig()) return "redis-kv";
  return "local";
}

export function isPersistentStoreConfigured(): boolean {
  return getStoreBackend() !== "local";
}

async function redisFetch<T>(
  endpoint: string,
  method: "GET" | "POST" = "POST",
  body?: unknown
): Promise<T | null> {
  const cfg = getRedisConfig();
  if (!cfg) return null;

  try {
    const res = await fetch(`${cfg.url}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function getOrdersPaths(): { dataDir: string; ordersFile: string } | null {
  try {
    const cwd = typeof process.cwd === "function" ? process.cwd() : "";
    if (!cwd) return null;
    const dataDir = path.join(cwd, "data");
    return {
      dataDir,
      ordersFile: path.join(dataDir, "orders.json"),
    };
  } catch {
    return null;
  }
}

function ensureDataFile(): string | null {
  try {
    const paths = getOrdersPaths();
    if (!paths) return null;
    if (!fs.existsSync(/*turbopackIgnore: true*/ paths.dataDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ paths.dataDir, { recursive: true });
    }
    if (!fs.existsSync(/*turbopackIgnore: true*/ paths.ordersFile)) {
      fs.writeFileSync(/*turbopackIgnore: true*/ paths.ordersFile, "[]", "utf8");
    }
    return paths.ordersFile;
  } catch {
    return null;
  }
}

function readAllOrdersFromDisk(): Order[] {
  const ordersFile = ensureDataFile();
  if (!ordersFile) {
    return Array.from(memoryFallback.values());
  }
  try {
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ ordersFile, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return Array.from(memoryFallback.values());
  }
}

function writeAllOrdersToDisk(orders: Order[]): void {
  for (const order of orders) {
    memoryFallback.set(order.id, order);
  }
  const ordersFile = ensureDataFile();
  if (!ordersFile) return;
  try {
    fs.writeFileSync(
      /*turbopackIgnore: true*/ ordersFile,
      JSON.stringify(orders, null, 2),
      "utf8"
    );
  } catch {
    // Fallback em memória já atualizado (serverless read-only)
  }
}

export function generateOrderId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const year = new Date().getFullYear();
  return `SV-${year}-${num}`;
}

export async function saveOrder(order: Order): Promise<Order> {
  memoryFallback.set(order.id, order);

  const d1 = getCloudflareD1();
  if (d1) {
    try {
      await d1
        .prepare(
          `INSERT INTO orders (id, status, fulfillment_status, tracking_code, total, payment_method, created_at, updated_at, payload_json)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
           ON CONFLICT(id) DO UPDATE SET
             status = excluded.status,
             fulfillment_status = excluded.fulfillment_status,
             tracking_code = excluded.tracking_code,
             total = excluded.total,
             payment_method = excluded.payment_method,
             updated_at = excluded.updated_at,
             payload_json = excluded.payload_json`
        )
        .bind(
          order.id,
          order.status,
          order.fulfillmentStatus ?? "aguardando",
          order.trackingCode ?? "",
          order.pricing.total,
          order.paymentMethod,
          order.createdAt,
          order.updatedAt,
          JSON.stringify(order)
        )
        .run();
      return order;
    } catch {
      // Continua para próximos backends se houver falha transitória
    }
  }

  if (getRedisConfig()) {
    const score = new Date(order.createdAt).getTime() || Date.now();
    await redisFetch("/pipeline", "POST", [
      ["SET", `${ORDER_KEY_PREFIX}${order.id}`, JSON.stringify(order)],
      ["ZADD", ORDERS_INDEX_KEY, String(score), order.id],
    ]);
  }

  const existing = readAllOrdersFromDisk();
  const idx = existing.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    existing[idx] = order;
  } else {
    existing.unshift(order);
  }
  writeAllOrdersToDisk(existing.slice(0, 500));
  return order;
}

export async function getOrderById(id: string): Promise<Order | null> {
  const d1 = getCloudflareD1();
  if (d1) {
    try {
      const row = await d1
        .prepare("SELECT payload_json FROM orders WHERE id = ?1 LIMIT 1")
        .bind(id)
        .first<{ payload_json?: string }>();
      if (row?.payload_json) {
        const parsed = JSON.parse(row.payload_json) as Order;
        memoryFallback.set(parsed.id, parsed);
        return parsed;
      }
    } catch {
      // Continua para fallback
    }
  }

  if (getRedisConfig()) {
    const res = await redisFetch<{ result?: string | null }>(
      `/get/${encodeURIComponent(`${ORDER_KEY_PREFIX}${id}`)}`,
      "GET"
    );
    if (res?.result) {
      try {
        const parsed = JSON.parse(res.result) as Order;
        memoryFallback.set(parsed.id, parsed);
        return parsed;
      } catch {
        // Segue para fallback
      }
    }
  }

  const fromDisk = readAllOrdersFromDisk().find((o) => o.id === id);
  return fromDisk ?? memoryFallback.get(id) ?? null;
}

export async function updateOrder(
  id: string,
  updater: (current: Order) => Order
): Promise<Order | null> {
  const current = await getOrderById(id);
  if (!current) return null;
  const updated = updater({
    ...current,
    updatedAt: new Date().toISOString(),
  });
  return saveOrder(updated);
}

export async function listOrders(limit = 150): Promise<Order[]> {
  const safeLimit = Math.max(1, Math.min(300, limit));

  const d1 = getCloudflareD1();
  if (d1) {
    try {
      const res = await d1
        .prepare(
          "SELECT payload_json FROM orders ORDER BY created_at DESC LIMIT ?1"
        )
        .bind(safeLimit)
        .all<{ payload_json?: string }>();
      const parsed: Order[] = [];
      for (const row of res.results ?? []) {
        if (!row.payload_json) continue;
        try {
          parsed.push(JSON.parse(row.payload_json) as Order);
        } catch {
          // Ignora registro inválido
        }
      }
      return parsed;
    } catch {
      // Continua para fallback
    }
  }

  if (getRedisConfig()) {
    const idsRes = await redisFetch<{ result?: string[] }>(
      `/zrevrange/${encodeURIComponent(ORDERS_INDEX_KEY)}/0/${safeLimit - 1}`,
      "GET"
    );
    const ids = Array.isArray(idsRes?.result) ? idsRes.result : [];
    if (ids.length > 0) {
      const mgetRes = await redisFetch<{ result?: (string | null)[] }>(
        "/mget",
        "POST",
        ids.map((id) => `${ORDER_KEY_PREFIX}${id}`)
      );
      const parsed: Order[] = [];
      for (const raw of mgetRes?.result ?? []) {
        if (!raw) continue;
        try {
          parsed.push(JSON.parse(raw) as Order);
        } catch {
          // Ignora registro corrompido
        }
      }
      if (parsed.length > 0) {
        return parsed;
      }
    }
  }

  const ordersFile = ensureDataFile();
  if (ordersFile) {
    return readAllOrdersFromDisk()
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, safeLimit);
  }

  return Array.from(memoryFallback.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, safeLimit);
}

export async function clearOrders(
  scope: "demo" | "all" = "demo"
): Promise<void> {
  if (scope === "all") {
    memoryFallback.clear();
  } else {
    for (const [id, ord] of memoryFallback.entries()) {
      if (ord.mode !== "mercadopago") {
        memoryFallback.delete(id);
      }
    }
  }

  const d1 = getCloudflareD1();
  if (d1) {
    try {
      if (scope === "all") {
        await d1.prepare("DELETE FROM orders").run();
      } else {
        await d1
          .prepare("DELETE FROM orders WHERE payload_json LIKE ?1")
          .bind('%"mode":"demo"%')
          .run();
      }
    } catch {
      // Continua para limpeza local
    }
  }

  const ordersFile = ensureDataFile();
  if (ordersFile) {
    try {
      const diskOrders = readAllOrdersFromDisk();
      const remaining =
        scope === "all"
          ? []
          : diskOrders.filter((o) => o.mode === "mercadopago");
      fs.writeFileSync(
        /*turbopackIgnore: true*/ ordersFile,
        JSON.stringify(remaining, null, 2),
        "utf8"
      );
    } catch {
      // Fallback em memória já atualizado
    }
  }
}
