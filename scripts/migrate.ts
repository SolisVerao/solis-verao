import fs from "node:fs";
import path from "node:path";
import { ensureDatabaseSchema, getDb, getDbBackend } from "../src/lib/db";

function loadLocalEnvFiles(): void {
  for (const fileName of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), fileName);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;

      const key = line.slice(0, eqIdx).trim();
      if (!key || process.env[key] !== undefined) continue;

      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

async function main() {
  loadLocalEnvFiles();

  const backend = getDbBackend();
  console.log(`[db:migrate] Aplicando schema idempotente no backend: ${backend}`);

  await ensureDatabaseSchema();

  const db = getDb();
  const tablesRes = await db.execute({
    sql: "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  });
  const tableNames = tablesRes.rows.map((r) => String(r.name));
  console.log(`[db:migrate] Tabelas ativas (${tableNames.length}): ${tableNames.join(", ")}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(
    "[db:migrate] Falha ao aplicar schema:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
