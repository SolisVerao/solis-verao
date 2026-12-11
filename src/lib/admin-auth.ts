import crypto from "node:crypto";
import { getAdminPassword } from "@/lib/env";

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function verifyAdminPassword(providedPassword: string | null): {
  ok: boolean;
  reason?: string;
  isDefaultPassword: boolean;
} {
  const configured = getAdminPassword();
  const expected = configured || "solis2026";
  const isDefaultPassword = !configured;

  if (!providedPassword) {
    return {
      ok: false,
      reason: "Informe a senha de administrador.",
      isDefaultPassword,
    };
  }

  const matches = crypto.timingSafeEqual(
    sha256(providedPassword.trim()),
    sha256(expected)
  );

  return {
    ok: matches,
    reason: matches ? undefined : "Senha incorreta.",
    isDefaultPassword,
  };
}
