import { createClient, type Client } from "@libsql/client";

export type DbBackend = "turso" | "sqlite-local";

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    fulfillment_status TEXT NOT NULL DEFAULT 'aguardando',
    tracking_code TEXT NOT NULL DEFAULT '',
    total REAL NOT NULL DEFAULT 0,
    total_cents INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL,
    mp_payment_id TEXT NOT NULL DEFAULT '',
    mp_status TEXT NOT NULL DEFAULT '',
    paid_at TEXT NOT NULL DEFAULT '',
    last_mp_sync_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    payload_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
  `CREATE TABLE IF NOT EXISTS analytics_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    session_id TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    path TEXT NOT NULL DEFAULT '/',
    product_id TEXT NOT NULL DEFAULT '',
    product_name TEXT NOT NULL DEFAULT '',
    variant_label TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    label TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL DEFAULT '',
    value REAL NOT NULL DEFAULT 0,
    utm_source TEXT NOT NULL DEFAULT '',
    utm_medium TEXT NOT NULL DEFAULT '',
    utm_campaign TEXT NOT NULL DEFAULT '',
    referrer TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL DEFAULT 'desktop',
    browser TEXT NOT NULL DEFAULT 'Outro',
    os TEXT NOT NULL DEFAULT 'Outro',
    city TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_analytics_created_at ON analytics_events(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_analytics_event_type ON analytics_events(event_type)`,
  `CREATE INDEX IF NOT EXISTS idx_analytics_product_id ON analytics_events(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_analytics_session_id ON analytics_events(session_id)`,
  `CREATE TABLE IF NOT EXISTS payment_events (
    id TEXT PRIMARY KEY,
    mp_payment_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    request_id TEXT NOT NULL DEFAULT '',
    payload_hash TEXT NOT NULL DEFAULT '',
    received_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payment_events_mp_id ON payment_events(mp_payment_id)`,
];

const ORDERS_MIGRATION_COLUMNS: Array<{ name: string; definition: string }> = [
  { name: "total_cents", definition: "INTEGER NOT NULL DEFAULT 0" },
  { name: "mp_payment_id", definition: "TEXT NOT NULL DEFAULT ''" },
  { name: "mp_status", definition: "TEXT NOT NULL DEFAULT ''" },
  { name: "paid_at", definition: "TEXT NOT NULL DEFAULT ''" },
  { name: "last_mp_sync_at", definition: "TEXT NOT NULL DEFAULT ''" },
];

let cachedClient: Client | null = null;
let cachedConfigKey = "";
let schemaReadyPromise: Promise<void> | null = null;

function resolveDbConfig(): {
  url: string;
  authToken?: string;
  isRemote: boolean;
} {
  const rawUrl = process.env.TURSO_DATABASE_URL?.trim() || "";
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || "";

  if (rawUrl) {
    const isFile = rawUrl.startsWith("file:");
    if (!isFile && !authToken && process.env.NODE_ENV === "production") {
      throw new Error(
        "Variável TURSO_AUTH_TOKEN é obrigatória em produção quando TURSO_DATABASE_URL é remoto."
      );
    }
    return {
      url: rawUrl,
      authToken: authToken || undefined,
      isRemote: !isFile,
    };
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "TURSO_DATABASE_URL e TURSO_AUTH_TOKEN são obrigatórias em produção."
    );
  }

  return {
    url: "file:local.db",
    authToken: undefined,
    isRemote: false,
  };
}

export function isTursoConfigured(): boolean {
  const rawUrl = process.env.TURSO_DATABASE_URL?.trim() || "";
  return Boolean(rawUrl && !rawUrl.startsWith("file:"));
}

export function getDbBackend(): DbBackend {
  return isTursoConfigured() ? "turso" : "sqlite-local";
}

export function getDb(): Client {
  const cfg = resolveDbConfig();
  const key = `${cfg.url}|${cfg.authToken ?? ""}`;
  if (!cachedClient || cachedConfigKey !== key) {
    cachedClient = createClient({
      url: cfg.url,
      ...(cfg.authToken ? { authToken: cfg.authToken } : {}),
    });
    cachedConfigKey = key;
    schemaReadyPromise = null;
  }
  return cachedClient;
}

export async function ensureDatabaseSchema(): Promise<void> {
  if (schemaReadyPromise) {
    return schemaReadyPromise;
  }

  schemaReadyPromise = (async () => {
    const db = getDb();
    await db.batch(
      SCHEMA_STATEMENTS.map((sql) => ({ sql })),
      "write"
    );

    const colRes = await db.execute({ sql: "PRAGMA table_info(orders)" });
    const existingCols = new Set(
      colRes.rows.map((row) => String(row.name || "").toLowerCase())
    );

    for (const col of ORDERS_MIGRATION_COLUMNS) {
      if (!existingCols.has(col.name)) {
        await db.execute({
          sql: `ALTER TABLE orders ADD COLUMN ${col.name} ${col.definition}`,
        });
      }
    }

    await db.execute({
      sql: "CREATE INDEX IF NOT EXISTS idx_orders_mp_payment_id ON orders(mp_payment_id)",
    });
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}
