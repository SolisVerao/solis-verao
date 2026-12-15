import crypto from "node:crypto";
import {
  getStorageBackend,
  isPersistentStorageAvailable,
  mapWithConcurrency,
  openStore,
  type StorageBackend,
} from "@/lib/storage";
import type { Order, OrderStatus } from "@/types/store";

export type StoreBackend = StorageBackend;

const ORDERS_STORE_NAME = "solis-orders";
const PAYMENT_EVENTS_STORE_NAME = "solis-payment-events";

function sanitizeSegment(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:-]/g, "_");
  return cleaned || "unknown";
}

function orderKey(id: string): string {
  return `order/${sanitizeSegment(id)}`;
}

function sleepRandom(minMs: number, maxMs: number): Promise<void> {
  const ms = Math.floor(minMs + Math.random() * (maxMs - minMs));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeOrder(order: Order): Order {
  const totalCents =
    order.totalCents ??
    order.pricing?.totalCents ??
    Math.round(Number(order.pricing?.total || 0) * 100);
  const mpPaymentId = order.mpPaymentId || "";

  return {
    ...order,
    totalCents,
    mpPaymentId: mpPaymentId || undefined,
    fulfillmentStatus: order.fulfillmentStatus ?? "aguardando",
    trackingCode: order.trackingCode ?? "",
  };
}

export function getStoreBackend(): StoreBackend {
  return getStorageBackend();
}

export function isPersistentStoreConfigured(): boolean {
  return isPersistentStorageAvailable();
}

export function generateOrderId(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SV-${suffix}`;
}

export async function saveOrder(order: Order): Promise<Order> {
  const store = openStore(ORDERS_STORE_NAME);
  const normalizedOrder = normalizeOrder(order);
  await store.setJson(orderKey(normalizedOrder.id), normalizedOrder);
  return normalizedOrder;
}

export async function getOrderById(id: string): Promise<Order | null> {
  const store = openStore(ORDERS_STORE_NAME);
  const found = await store.getJson<Order>(orderKey(id));
  return found ? normalizeOrder(found) : null;
}

export async function updateOrder(
  id: string,
  updater: (current: Order) => Order
): Promise<Order | null> {
  const store = openStore(ORDERS_STORE_NAME);
  const key = orderKey(id);

  for (let attempt = 0; attempt < 4; attempt++) {
    const entry = await store.getJsonWithEtag<Order>(key);
    if (!entry) return null;

    const current = normalizeOrder(entry.data);
    const updated = normalizeOrder(
      updater({
        ...current,
        updatedAt: new Date().toISOString(),
      })
    );

    const res = await store.setJson(key, updated, { onlyIfMatch: entry.etag });
    if (res.modified) {
      return updated;
    }

    await sleepRandom(15, 45);
  }

  return getOrderById(id);
}

export async function touchOrderMpSync(
  id: string,
  syncIso = new Date().toISOString()
): Promise<void> {
  const store = openStore(ORDERS_STORE_NAME);
  const key = orderKey(id);

  for (let attempt = 0; attempt < 3; attempt++) {
    const entry = await store.getJsonWithEtag<Order>(key);
    if (!entry) return;

    const updated = normalizeOrder({
      ...entry.data,
      lastMpSyncAt: syncIso,
    });

    const res = await store.setJson(key, updated, { onlyIfMatch: entry.etag });
    if (res.modified) return;

    await sleepRandom(10, 35);
  }
}

export async function applyPaymentStatusUpdate(params: {
  orderId: string;
  nextStatus: OrderStatus;
  mpPaymentId: string;
  mpStatus: string;
  paidAt?: string;
}): Promise<{ updated: Order | null; transitionedToApproved: boolean }> {
  const store = openStore(ORDERS_STORE_NAME);
  const key = orderKey(params.orderId);

  for (let attempt = 0; attempt < 5; attempt++) {
    const entry = await store.getJsonWithEtag<Order>(key);
    if (!entry) {
      return { updated: null, transitionedToApproved: false };
    }

    const current = normalizeOrder(entry.data);
    const nowIso = new Date().toISOString();
    const effectivePaidAt =
      params.nextStatus === "approved"
        ? current.paidAt || params.paidAt || nowIso
        : current.paidAt || "";

    const baseUpdated: Order = {
      ...current,
      mpPaymentId: params.mpPaymentId || current.mpPaymentId,
      mpStatus: params.mpStatus,
      paidAt: effectivePaidAt || undefined,
      lastMpSyncAt: nowIso,
      updatedAt: nowIso,
    };

    if (params.nextStatus === "approved") {
      if (current.status === "approved") {
        return { updated: current, transitionedToApproved: false };
      }
      const nextOrder: Order = { ...baseUpdated, status: "approved" };
      const res = await store.setJson(key, nextOrder, {
        onlyIfMatch: entry.etag,
      });
      if (res.modified) {
        return { updated: nextOrder, transitionedToApproved: true };
      }
    } else if (params.nextStatus === "refunded") {
      if (current.status === "refunded") {
        return { updated: current, transitionedToApproved: false };
      }
      const nextOrder: Order = { ...baseUpdated, status: "refunded" };
      const res = await store.setJson(key, nextOrder, {
        onlyIfMatch: entry.etag,
      });
      if (res.modified) {
        return { updated: nextOrder, transitionedToApproved: false };
      }
    } else if (
      params.nextStatus === "rejected" ||
      params.nextStatus === "cancelled"
    ) {
      if (current.status === "approved" || current.status === "refunded") {
        return { updated: current, transitionedToApproved: false };
      }
      const nextOrder: Order = { ...baseUpdated, status: params.nextStatus };
      const res = await store.setJson(key, nextOrder, {
        onlyIfMatch: entry.etag,
      });
      if (res.modified) {
        return { updated: nextOrder, transitionedToApproved: false };
      }
    } else {
      if (current.status !== "pending") {
        return { updated: current, transitionedToApproved: false };
      }
      const nextOrder: Order = { ...baseUpdated, status: "pending" };
      const res = await store.setJson(key, nextOrder, {
        onlyIfMatch: entry.etag,
      });
      if (res.modified) {
        return { updated: nextOrder, transitionedToApproved: false };
      }
    }

    await sleepRandom(15, 55);
  }

  return {
    updated: await getOrderById(params.orderId),
    transitionedToApproved: false,
  };
}

export async function recordPaymentEvent(event: {
  id: string;
  mpPaymentId: string;
  eventType: string;
  requestId?: string;
  payloadHash?: string;
}): Promise<boolean> {
  const store = openStore(PAYMENT_EVENTS_STORE_NAME);
  const key = `evt/${sanitizeSegment(event.id)}`;
  const res = await store.setJson(
    key,
    {
      ...event,
      receivedAt: new Date().toISOString(),
    },
    { onlyIfNew: true }
  );
  return res.modified;
}

export async function listOrders(limit = 150): Promise<Order[]> {
  const safeLimit = Math.max(1, Math.min(300, limit));
  const store = openStore(ORDERS_STORE_NAME);
  const keys = await store.listKeys("order/");
  if (keys.length === 0) return [];

  const entries = await mapWithConcurrency(keys, 20, (key) =>
    store.getJson<Order>(key)
  );

  return entries
    .filter((item): item is Order => Boolean(item && item.id))
    .map(normalizeOrder)
    .sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    )
    .slice(0, safeLimit);
}

export async function clearOrders(
  scope: "demo" | "all" = "demo"
): Promise<void> {
  const store = openStore(ORDERS_STORE_NAME);
  const keys = await store.listKeys("order/");
  if (keys.length === 0) return;

  if (scope === "all") {
    await store.deleteKeys(keys);
    return;
  }

  const demoKeys: string[] = [];
  await mapWithConcurrency(keys, 20, async (key) => {
    const order = await store.getJson<Order>(key);
    if (order && (order.mode as string) !== "whatsapp") {
      demoKeys.push(key);
    }
  });

  if (demoKeys.length > 0) {
    await store.deleteKeys(demoKeys);
  }
}
