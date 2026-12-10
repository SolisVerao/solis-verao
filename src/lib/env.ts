function cleanEnv(value: string | undefined): string {
  return value ? value.trim() : "";
}

export function getMpAccessToken(): string {
  return (
    cleanEnv(process.env.MP_ACCESS_TOKEN) ||
    cleanEnv(process.env.MERCADOPAGO_ACCESS_TOKEN)
  );
}

export function requireMpAccessToken(): string {
  const token = getMpAccessToken();
  if (!token) {
    throw new Error(
      "Variável de ambiente obrigatória ausente: MP_ACCESS_TOKEN."
    );
  }
  return token;
}

export function getMpWebhookSecret(): string {
  return (
    cleanEnv(process.env.MP_WEBHOOK_SECRET) ||
    cleanEnv(process.env.MERCADOPAGO_WEBHOOK_SECRET)
  );
}

export function requireMpWebhookSecret(): string {
  const secret = getMpWebhookSecret();
  if (!secret) {
    throw new Error(
      "Variável de ambiente obrigatória ausente: MP_WEBHOOK_SECRET."
    );
  }
  return secret;
}

export function getSiteUrl(): string {
  const raw =
    cleanEnv(process.env.SITE_URL) ||
    cleanEnv(process.env.URL) ||
    cleanEnv(process.env.DEPLOY_PRIME_URL) ||
    cleanEnv(process.env.NEXT_PUBLIC_APP_URL) ||
    "http://localhost:3000";

  return raw.replace(/\/+$/, "");
}

export function isPublicHttpsUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isTursoConfigured(): boolean {
  const url = cleanEnv(process.env.TURSO_DATABASE_URL);
  return Boolean(url && !url.startsWith("file:"));
}

export function getTursoConfig(): {
  url: string;
  authToken?: string;
  isRemote: boolean;
} {
  const rawUrl = cleanEnv(process.env.TURSO_DATABASE_URL);
  const authToken = cleanEnv(process.env.TURSO_AUTH_TOKEN);

  if (rawUrl) {
    const isFile = rawUrl.startsWith("file:");
    if (!isFile && !authToken && process.env.NODE_ENV === "production") {
      throw new Error(
        "Variável de ambiente obrigatória ausente: TURSO_AUTH_TOKEN (necessária em produção com TURSO_DATABASE_URL)."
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
      "Variáveis de ambiente obrigatórias ausentes em produção: TURSO_DATABASE_URL e TURSO_AUTH_TOKEN."
    );
  }

  return {
    url: "file:local.db",
    authToken: undefined,
    isRemote: false,
  };
}

export function getAdminPassword(): string {
  return cleanEnv(process.env.ADMIN_PASSWORD);
}

export function validateProductionEnv(options?: { throwOnError?: boolean }): {
  ok: boolean;
  missing: string[];
} {
  const checks: Array<[string, string]> = [
    ["MP_ACCESS_TOKEN", getMpAccessToken()],
    ["MP_WEBHOOK_SECRET", getMpWebhookSecret()],
    ["SITE_URL", cleanEnv(process.env.SITE_URL) || cleanEnv(process.env.URL)],
    ["TURSO_DATABASE_URL", cleanEnv(process.env.TURSO_DATABASE_URL)],
    ["TURSO_AUTH_TOKEN", cleanEnv(process.env.TURSO_AUTH_TOKEN)],
    ["ADMIN_PASSWORD", getAdminPassword()],
  ];

  const missing = checks
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0 && options?.throwOnError) {
    throw new Error(
      `Variáveis de ambiente obrigatórias ausentes: ${missing.join(", ")}`
    );
  }

  return { ok: missing.length === 0, missing };
}
