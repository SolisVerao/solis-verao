import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getStore, type SetOptions, type Store } from "@netlify/blobs";

export type StorageBackend = "netlify-blobs" | "local-json";

export interface JsonEntryWithEtag<T> {
  data: T;
  etag: string;
}

export interface StorageSetOptions {
  onlyIfNew?: boolean;
  onlyIfMatch?: string;
}

export interface StorageSetResult {
  modified: boolean;
  etag?: string;
}

export interface StorageAdapter {
  backend: StorageBackend;
  getJson<T>(key: string): Promise<T | null>;
  getJsonWithEtag<T>(key: string): Promise<JsonEntryWithEtag<T> | null>;
  setJson(
    key: string,
    value: unknown,
    options?: StorageSetOptions
  ): Promise<StorageSetResult>;
  listKeys(prefix?: string): Promise<string[]>;
  deleteKey(key: string): Promise<void>;
  deleteKeys(keys: string[]): Promise<void>;
}

const SAFE_KEY_REGEX = /^[a-zA-Z0-9/_.:-]+$/;
const localWriteQueues = new Map<string, Promise<unknown>>();

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function isMissingBlobsEnvError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "MissingBlobsEnvironmentError" ||
    err.message.includes("MissingBlobsEnvironmentError") ||
    err.message.includes("has not been configured to use Netlify Blobs")
  );
}

function createNetlifyStore(name: string): Store {
  const siteID = process.env.NETLIFY_SITE_ID?.trim();
  const token = process.env.NETLIFY_AUTH_TOKEN?.trim();
  if (siteID && token) {
    return getStore({ name, consistency: "strong", siteID, token });
  }
  return getStore({ name, consistency: "strong" });
}

function createNetlifyAdapter(store: Store): StorageAdapter {
  return {
    backend: "netlify-blobs",
    async getJson<T>(key: string): Promise<T | null> {
      const value = await store.get(key, { type: "json" });
      return (value as T | null) ?? null;
    },
    async getJsonWithEtag<T>(key: string): Promise<JsonEntryWithEtag<T> | null> {
      const entry = await store.getWithMetadata(key, { type: "json" });
      if (
        !entry ||
        entry.data === null ||
        entry.data === undefined ||
        !entry.etag
      ) {
        return null;
      }
      return {
        data: entry.data as T,
        etag: entry.etag,
      };
    },
    async setJson(
      key: string,
      value: unknown,
      options?: StorageSetOptions
    ): Promise<StorageSetResult> {
      let setOptions: SetOptions | undefined;
      if (options?.onlyIfNew) {
        setOptions = { onlyIfNew: true };
      } else if (options?.onlyIfMatch !== undefined) {
        setOptions = { onlyIfMatch: options.onlyIfMatch };
      }
      const res = await store.setJSON(key, value, setOptions);
      return {
        modified: Boolean(res.modified),
        etag: res.etag,
      };
    },
    async listKeys(prefix?: string): Promise<string[]> {
      const keys: string[] = [];
      for await (const page of store.list({
        ...(prefix ? { prefix } : {}),
        paginate: true,
      })) {
        for (const blob of page.blobs) {
          keys.push(blob.key);
        }
      }
      return keys;
    },
    async deleteKey(key: string): Promise<void> {
      await store.delete(key);
    },
    async deleteKeys(keys: string[]): Promise<void> {
      await mapWithConcurrency(keys, 20, (key) => store.delete(key));
    },
  };
}

function encodeLocalKey(key: string): string {
  return key.replace(/%/g, "%25").replace(/:/g, "%3A");
}

function decodeLocalKey(rel: string): string {
  return rel.replace(/%3A/g, ":").replace(/%25/g, "%");
}

function resolveSafeLocalPath(baseDir: string, key: string): string {
  if (
    !key ||
    key.startsWith("/") ||
    key.includes("..") ||
    !SAFE_KEY_REGEX.test(key)
  ) {
    throw new Error(`Chave de armazenamento inválida: "${key}"`);
  }
  const normalized = encodeLocalKey(
    key.replace(/\/+/g, "/").replace(/\/$/, "")
  );
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, `${normalized}.json`);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error(`Chave fora do diretório de dados: "${key}"`);
  }
  return target;
}

async function withFileLock<T>(
  filePath: string,
  task: () => Promise<T>
): Promise<T> {
  const prev = localWriteQueues.get(filePath) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  const tracked = next.then(
    () => undefined,
    () => undefined
  );
  localWriteQueues.set(filePath, tracked);
  try {
    return await next;
  } finally {
    if (localWriteQueues.get(filePath) === tracked) {
      localWriteQueues.delete(filePath);
    }
  }
}

async function readLocalRaw(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

async function writeLocalAtomic(filePath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Math.random()
    .toString(36)
    .slice(2, 8)}.tmp`;
  try {
    await fs.writeFile(tmpPath, content, "utf8");
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    throw err;
  }
}

async function walkJsonFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      return [];
    }
    throw err;
  }

  const collected: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collected.push(...(await walkJsonFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      collected.push(full);
    }
  }
  return collected;
}

function createLocalJsonAdapter(storeName: string): StorageAdapter {
  const baseDir = path.join(process.cwd(), ".data", storeName);

  async function deleteOne(key: string): Promise<void> {
    const filePath = resolveSafeLocalPath(baseDir, key);
    await withFileLock(filePath, async () => {
      await fs.rm(filePath, { force: true });
    });
  }

  return {
    backend: "local-json",
    async getJson<T>(key: string): Promise<T | null> {
      const filePath = resolveSafeLocalPath(baseDir, key);
      const raw = await readLocalRaw(filePath);
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
    async getJsonWithEtag<T>(key: string): Promise<JsonEntryWithEtag<T> | null> {
      const filePath = resolveSafeLocalPath(baseDir, key);
      const raw = await readLocalRaw(filePath);
      if (raw === null) return null;
      try {
        return {
          data: JSON.parse(raw) as T,
          etag: sha256Hex(raw),
        };
      } catch {
        return null;
      }
    },
    async setJson(
      key: string,
      value: unknown,
      options?: StorageSetOptions
    ): Promise<StorageSetResult> {
      const filePath = resolveSafeLocalPath(baseDir, key);
      return withFileLock(filePath, async () => {
        const currentRaw = await readLocalRaw(filePath);
        if (options?.onlyIfNew && currentRaw !== null) {
          return { modified: false };
        }
        if (options?.onlyIfMatch !== undefined) {
          if (currentRaw === null || sha256Hex(currentRaw) !== options.onlyIfMatch) {
            return { modified: false };
          }
        }
        const serialized = JSON.stringify(value);
        await writeLocalAtomic(filePath, serialized);
        return {
          modified: true,
          etag: sha256Hex(serialized),
        };
      });
    },
    async listKeys(prefix?: string): Promise<string[]> {
      const resolvedBase = path.resolve(baseDir);
      const files = await walkJsonFiles(resolvedBase);
      const keys = files.map((filePath) =>
        decodeLocalKey(
          path
            .relative(resolvedBase, filePath)
            .replace(/\\/g, "/")
            .replace(/\.json$/, "")
        )
      );
      if (!prefix) return keys;
      return keys.filter((k) => k.startsWith(prefix));
    },
    deleteKey: deleteOne,
    async deleteKeys(keys: string[]): Promise<void> {
      await mapWithConcurrency(keys, 20, deleteOne);
    },
  };
}

export function openStore(name: string): StorageAdapter {
  try {
    const store = createNetlifyStore(name);
    return createNetlifyAdapter(store);
  } catch (err) {
    if (isMissingBlobsEnvError(err)) {
      if (process.env.NETLIFY === "true" || Boolean(process.env.CONTEXT)) {
        throw new Error(
          `Netlify Blobs indisponível no runtime da Netlify para o store "${name}". Verifique se o deploy usa Netlify Functions v2 / Next.js Runtime atual.`
        );
      }
      return createLocalJsonAdapter(name);
    }
    throw err;
  }
}

export function getStorageBackend(): StorageBackend {
  try {
    createNetlifyStore("solis-orders");
    return "netlify-blobs";
  } catch {
    return "local-json";
  }
}

export function isPersistentStorageAvailable(): boolean {
  return getStorageBackend() === "netlify-blobs";
}
