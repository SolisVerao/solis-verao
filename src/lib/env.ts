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

export function getMisticPayClientId(): string {
  return (
    cleanEnv(process.env.MISTICPAY_CLIENT_ID) ||
    cleanEnv(process.env.MITICPAY_CLIENT_ID)
  );
}

export function getMisticPayClientSecret(): string {
  return (
    cleanEnv(process.env.MISTICPAY_CLIENT_SECRET) ||
    cleanEnv(process.env.MITICPAY_CLIENT_SECRET)
  );
}

export function getMisticPayWebhookToken(): string {
  return (
    cleanEnv(process.env.MISTICPAY_WEBHOOK_TOKEN) ||
    cleanEnv(process.env.MITICPAY_WEBHOOK_TOKEN)
  );
}

export function getMisticPayApiBaseUrl(): string {
  const raw =
    cleanEnv(process.env.MISTICPAY_API_BASE_URL) ||
    cleanEnv(process.env.MITICPAY_API_BASE_URL) ||
    "https://api.misticpay.com";
  return raw.replace(/\/+$/, "");
}

export function isMisticPayConfigured(): boolean {
  return Boolean(getMisticPayClientId() && getMisticPayClientSecret());
}

export function getAdminPassword(): string {
  return cleanEnv(process.env.ADMIN_PASSWORD);
}

export function validateProductionEnv(options?: { throwOnError?: boolean }): {
  ok: boolean;
  missing: string[];
} {
  const mpConfigured = Boolean(getMpAccessToken());
  const misticConfigured = isMisticPayConfigured();

  const checks: Array<[string, string]> = [
    ["SITE_URL", cleanEnv(process.env.SITE_URL) || cleanEnv(process.env.URL)],
    ["ADMIN_PASSWORD", getAdminPassword()],
  ];

  if (mpConfigured && !misticConfigured) {
    checks.push(["MP_ACCESS_TOKEN", getMpAccessToken()]);
    checks.push(["MP_WEBHOOK_SECRET", getMpWebhookSecret()]);
  } else if (!misticConfigured) {
    checks.push(["MISTICPAY_CLIENT_ID", getMisticPayClientId()]);
    checks.push(["MISTICPAY_CLIENT_SECRET", getMisticPayClientSecret()]);
  }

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
