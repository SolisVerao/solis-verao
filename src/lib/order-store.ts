import crypto from "node:crypto";
import {
  ensureDatabaseSchema,
  getDb,
  getDbBackend,
  isTursoConfigured,
  type DbBackend,
} from "@/lib/db";
import type { Order, OrderStatus } from "@/types/store";

export type StoreBackend = DbBackend;

export function getStoreBackend(): StoreBackend {
  return getDbBackend();
}

export function isPersistentStoreConfigured(): boolean {
  return isTursoConfigured();
}

export function generateOrderId(): string {
  return crypto.randomUUID();
}

function hydrateOrderRow(row: Record<string, unknown>): Order | null {
  const rawJson = row.payload_json;
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(String(rawJson)) as Order;
    const totalCents =
      Number(row.total_cents || 0) ||
      parsed.totalCents ||
      parsed.pricing?.totalCents ||
      Math.round(Number(parsed.pricing?.total || 0) * 100);

    return {
      ...parsed,
      status: (String(row.status || parsed.status || "pending") as OrderStatus),
      fulfillmentStatus:
        (String(
          row.fulfillment_status || parsed.fulfillmentStatus || "aguardando"
        ) as Order["fulfillmentStatus"]),
      trackingCode:
        row.tracking_code !== undefined
          ? String(row.tracking_code || "")
          : parsed.trackingCode,
      totalCents,
      mpPaymentId:
        String(row.mp_payment_id || parsed.mpPaymentId || parsed.paymentData?.mpPaymentId || "") ||
        undefined,
      mpStatus: String(row.mp_status || parsed.mpStatus || "") || undefined,
      paidAt: String(row.paid_at || parsed.paidAt || "") || undefined,
      lastMpSyncAt:
        String(row.last_mp_sync_at || parsed.lastMpSyncAt || "") || undefined,
    };
  } catch {
    return null;
  }
}

export async function saveOrder(order: Order): Promise<Order> {
  await ensureDatabaseSchema();
  const db = getDb();
  const totalCents =
    order.totalCents ??
    order.pricing?.totalCents ??
    Math.round(Number(order.pricing?.total || 0) * 100);
  const mpPaymentId =
    order.mpPaymentId || order.paymentData?.mpPaymentId || "";

  const normalizedOrder: Order = {
    ...order,
    totalCents,
    mpPaymentId: mpPaymentId || undefined,
  };

  await db.execute({
    sql: `INSERT INTO orders (
      id, status, fulfillment_status, tracking_code, total, total_cents,
      payment_method, mp_payment_id, mp_status, paid_at, last_mp_sync_at,
      created_at, updated_at, payload_json
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
    ON CONFLICT(id) DO UPDATE SET
      status = excluded.status,
      fulfillment_status = excluded.fulfillment_status,
      tracking_code = excluded.tracking_code,
      total = excluded.total,
      total_cents = excluded.total_cents,
      payment_method = excluded.payment_method,
      mp_payment_id = excluded.mp_payment_id,
      mp_status = excluded.mp_status,
      paid_at = excluded.paid_at,
      last_mp_sync_at = excluded.last_mp_sync_at,
      updated_at = excluded.updated_at,
      payload_json = excluded.payload_json`,
    args: [
      normalizedOrder.id,
      normalizedOrder.status,
      normalizedOrder.fulfillmentStatus ?? "aguardando",
      normalizedOrder.trackingCode ?? "",
      Number(normalizedOrder.pricing.total || 0),
      totalCents,
      normalizedOrder.paymentMethod,
      mpPaymentId,
      normalizedOrder.mpStatus ?? "",
      normalizedOrder.paidAt ?? "",
      normalizedOrder.lastMpSyncAt ?? "",
      normalizedOrder.createdAt,
      normalizedOrder.updatedAt,
      JSON.stringify(normalizedOrder),
    ],
  });

  return normalizedOrder;
}

export async function getOrderById(id: string): Promise<Order | null> {
  await ensureDatabaseSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT payload_json, status, fulfillment_status, tracking_code,
                 total_cents, mp_payment_id, mp_status, paid_at, last_mp_sync_at
          FROM orders WHERE id = ?1 LIMIT 1`,
    args: [id],
  });

  const row = res.rows[0] as Record<string, unknown> | undefined;
  return row ? hydrateOrderRow(row) : null;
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

export async function touchOrderMpSync(
  id: string,
  syncIso = new Date().toISOString()
): Promise<void> {
  await ensureDatabaseSchema();
  const db = getDb();
  await db.execute({
    sql: "UPDATE orders SET last_mp_sync_at = ?1 WHERE id = ?2",
    args: [syncIso, id],
  });
}

export async function applyPaymentStatusUpdate(params: {
  orderId: string;
  nextStatus: OrderStatus;
  mpPaymentId: string;
  mpStatus: string;
  paidAt?: string;
}): Promise<{ updated: Order | null; transitionedToApproved: boolean }> {
  await ensureDatabaseSchema();
  const db = getDb();
  const current = await getOrderById(params.orderId);
  if (!current) {
    return { updated: null, transitionedToApproved: false };
  }

  const nowIso = new Date().toISOString();
  const effectivePaidAt =
    params.nextStatus === "approved"
      ? current.paidAt || params.paidAt || nowIso
      : current.paidAt || "";

  const nextOrder: Order = {
    ...current,
    status: params.nextStatus,
    mpPaymentId: params.mpPaymentId || current.mpPaymentId,
    mpStatus: params.mpStatus,
    paidAt: effectivePaidAt || undefined,
    lastMpSyncAt: nowIso,
    updatedAt: nowIso,
    paymentData: {
      ...current.paymentData,
      mpPaymentId: params.mpPaymentId || current.paymentData?.mpPaymentId,
    },
  };

  if (params.nextStatus === "approved") {
    const res = await db.execute({
      sql: `UPDATE orders
            SET status = 'approved',
                mp_payment_id = ?1,
                mp_status = ?2,
                paid_at = ?3,
                last_mp_sync_at = ?4,
                updated_at = ?4,
                payload_json = ?5
            WHERE id = ?6 AND status != 'approved'`,
      args: [
        nextOrder.mpPaymentId ?? "",
        params.mpStatus,
        effectivePaidAt,
        nowIso,
        JSON.stringify(nextOrder),
        params.orderId,
      ],
    });
    const changed = Number(res.rowsAffected || 0) > 0;
    const latest = await getOrderById(params.orderId);
    return { updated: latest, transitionedToApproved: changed };
  }

  if (params.nextStatus === "refunded") {
    const res = await db.execute({
      sql: `UPDATE orders
            SET status = 'refunded',
                mp_payment_id = ?1,
                mp_status = ?2,
                last_mp_sync_at = ?3,
                updated_at = ?3,
                payload_json = ?4
            WHERE id = ?5 AND status != 'refunded'`,
      args: [
        nextOrder.mpPaymentId ?? "",
        params.mpStatus,
        nowIso,
        JSON.stringify(nextOrder),
        params.orderId,
      ],
    });
    void res;
    return {
      updated: await getOrderById(params.orderId),
      transitionedToApproved: false,
    };
  }

  if (params.nextStatus === "rejected" || params.nextStatus === "cancelled") {
    await db.execute({
      sql: `UPDATE orders
            SET status = ?1,
                mp_payment_id = ?2,
                mp_status = ?3,
                last_mp_sync_at = ?4,
                updated_at = ?4,
                payload_json = ?5
            WHERE id = ?6 AND status NOT IN ('approved', 'refunded')`,
      args: [
        params.nextStatus,
        nextOrder.mpPaymentId ?? "",
        params.mpStatus,
        nowIso,
        JSON.stringify(nextOrder),
        params.orderId,
      ],
    });
    return {
      updated: await getOrderById(params.orderId),
      transitionedToApproved: false,
    };
  }

  await db.execute({
    sql: `UPDATE orders
          SET mp_payment_id = ?1,
              mp_status = ?2,
              last_mp_sync_at = ?3,
              updated_at = ?3,
              payload_json = ?4
          WHERE id = ?5 AND status = 'pending'`,
    args: [
      nextOrder.mpPaymentId ?? "",
      params.mpStatus,
      nowIso,
      JSON.stringify(nextOrder),
      params.orderId,
    ],
  });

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
  await ensureDatabaseSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `INSERT OR IGNORE INTO payment_events
          (id, mp_payment_id, event_type, request_id, payload_hash, received_at)
          VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
    args: [
      event.id,
      event.mpPaymentId,
      event.eventType,
      event.requestId ?? "",
      event.payloadHash ?? "",
      new Date().toISOString(),
    ],
  });
  return Number(res.rowsAffected || 0) > 0;
}

export async function listOrders(limit = 150): Promise<Order[]> {
  await ensureDatabaseSchema();
  const safeLimit = Math.max(1, Math.min(300, limit));
  const db = getDb();

  const res = await db.execute({
    sql: `SELECT payload_json, status, fulfillment_status, tracking_code,
                 total_cents, mp_payment_id, mp_status, paid_at, last_mp_sync_at
          FROM orders ORDER BY created_at DESC LIMIT ?1`,
    args: [safeLimit],
  });

  const parsed: Order[] = [];
  for (const row of res.rows) {
    const hydrated = hydrateOrderRow(row as Record<string, unknown>);
    if (hydrated) parsed.push(hydrated);
  }
  return parsed;
}

export async function clearOrders(
  scope: "demo" | "all" = "demo"
): Promise<void> {
  await ensureDatabaseSchema();
  const db = getDb();

  if (scope === "all") {
    await db.execute({ sql: "DELETE FROM orders" });
    return;
  }

  await db.execute({
    sql: "DELETE FROM orders WHERE payload_json LIKE ?1",
    args: ['%"mode":"demo"%'],
  });
}
