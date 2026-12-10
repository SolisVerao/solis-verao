export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

interface CloudflareRuntimeContext {
  env?: {
    DB?: D1DatabaseLike;
  };
  cf?: {
    city?: string;
    region?: string;
    regionCode?: string;
    country?: string;
  };
}

const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for("__cloudflare-context__");

export function getCloudflareRuntimeContext(): CloudflareRuntimeContext | null {
  try {
    const g = globalThis as Record<symbol, unknown>;
    const ctx = g[CLOUDFLARE_CONTEXT_SYMBOL];
    if (ctx && typeof ctx === "object") {
      return ctx as CloudflareRuntimeContext;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCloudflareD1(): D1DatabaseLike | null {
  const ctx = getCloudflareRuntimeContext();
  const db = ctx?.env?.DB;
  if (db && typeof db.prepare === "function") {
    return db;
  }
  return null;
}

export function getCloudflareGeo(request?: Request): {
  city: string;
  region: string;
  country: string;
} {
  const ctx = getCloudflareRuntimeContext();
  const cfFromContext = ctx?.cf;
  const reqAny = request as (Request & { cf?: CloudflareRuntimeContext["cf"] }) | undefined;
  const cf = cfFromContext ?? reqAny?.cf;

  const headerCity = request?.headers.get("cf-ipcity") || "";
  const headerRegion = request?.headers.get("cf-region") || "";
  const headerCountry = request?.headers.get("cf-ipcountry") || "";

  return {
    city: String(cf?.city || headerCity || "").trim(),
    region: String(cf?.regionCode || cf?.region || headerRegion || "").trim(),
    country: String(cf?.country || headerCountry || "").trim(),
  };
}
