function cleanEnv(value: string | undefined): string {
  return value ? value.trim() : "";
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

export function getAdminPassword(): string {
  return cleanEnv(process.env.ADMIN_PASSWORD);
}

export function validateProductionEnv(options?: { throwOnError?: boolean }): {
  ok: boolean;
  missing: string[];
} {
  const checks: Array<[string, string]> = [
    ["SITE_URL", cleanEnv(process.env.SITE_URL) || cleanEnv(process.env.URL)],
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
