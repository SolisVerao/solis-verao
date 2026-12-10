import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function loadEnvFiles(): void {
  for (const name of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), name);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const idx = line.indexOf("=");
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      if (!key || process.env[key] !== undefined) continue;
      let val = line.slice(idx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

function buildMpSignatureHeader(params: {
  dataId: string;
  requestId: string;
  ts: string;
  secret: string;
}): string {
  const normalizedId = params.dataId.trim().toLowerCase();
  const manifest = `id:${normalizedId};request-id:${params.requestId};ts:${params.ts};`;
  const v1 = crypto
    .createHmac("sha256", params.secret)
    .update(manifest)
    .digest("hex");
  return `ts=${params.ts},v1=${v1}`;
}

async function sendSignedWebhook(params: {
  baseUrl: string;
  dataId: string;
  topic: string;
  secret: string;
  tamperSignature?: boolean;
}) {
  const requestId = crypto.randomUUID();
  const ts = String(Math.floor(Date.now() / 1000));
  const validSig = buildMpSignatureHeader({
    dataId: params.dataId,
    requestId,
    ts,
    secret: params.secret,
  });

  const signature = params.tamperSignature
    ? `${validSig.slice(0, -4)}0000`
    : validSig;

  const target = `${params.baseUrl}?data.id=${encodeURIComponent(
    params.dataId
  )}&type=${encodeURIComponent(params.topic)}`;

  const res = await fetch(target, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-request-id": requestId,
      "x-signature": signature,
    },
    body: JSON.stringify({
      action: `${params.topic}.updated`,
      api_version: "v1",
      type: params.topic,
      data: { id: params.dataId },
    }),
  });

  const text = await res.text();
  return { status: res.status, body: text };
}

async function main() {
  loadEnvFiles();

  const secret = (
    process.env.MP_WEBHOOK_SECRET ||
    process.env.MERCADOPAGO_WEBHOOK_SECRET ||
    ""
  ).trim();

  if (!secret) {
    console.error(
      "[test:webhook] Defina MP_WEBHOOK_SECRET (no .env.local ou na linha de comando) para executar o teste."
    );
    process.exit(1);
  }

  const baseUrl =
    process.env.WEBHOOK_TEST_URL?.trim() ||
    "http://localhost:3000/api/webhooks/mercadopago";

  console.log(`[test:webhook] Destino: ${baseUrl}`);

  let passed = true;

  // 1) Assinatura válida (ID fictício simulado -> API MP 404 tratada -> 200)
  const resValid = await sendSignedWebhook({
    baseUrl,
    dataId: "999999999999",
    topic: "payment",
    secret,
  });
  console.log("1) Assinatura VALIDA (payment):", resValid.status, resValid.body);
  if (resValid.status !== 200) passed = false;

  // 2) Assinatura inválida -> deve retornar 401
  const resInvalid = await sendSignedWebhook({
    baseUrl,
    dataId: "999999999999",
    topic: "payment",
    secret,
    tamperSignature: true,
  });
  console.log(
    "2) Assinatura INVALIDA (payment):",
    resInvalid.status,
    resInvalid.body
  );
  if (resInvalid.status !== 401) passed = false;

  // 3) Evento não-pagamento com ID alfanumérico maiúsculo/minúsculo + assinatura válida -> deve retornar 200
  const resOther = await sendSignedWebhook({
    baseUrl,
    dataId: "OrderAlpha9988",
    topic: "merchant_order",
    secret,
  });
  console.log(
    "3) Evento nao-pagamento com ID alfanumerico (assinatura valida):",
    resOther.status,
    resOther.body
  );
  if (resOther.status !== 200) passed = false;

  if (!passed) {
    console.error("[test:webhook] FALHOU: verifique os status acima.");
    process.exit(1);
  }

  console.log("[test:webhook] SUCESSO: todos os cenarios passaram!");
}

main().catch((err) => {
  console.error(
    "[test:webhook] Erro ao executar teste:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
