import { seedMockPorrasSync, shouldSeedPorrasMock } from "./mock-seed";

export interface PorrasKv {
  readonly isInMemory?: boolean;
  getSync?(key: string): string | null;
  setSync?(key: string, value: string, ttlSeconds?: number): void;
  hsetSync?(key: string, fields: Record<string, string>): void;
  zaddSync?(key: string, score: number, member: string): number;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(...keys: string[]): Promise<number>;
  hget(key: string, field: string): Promise<string | null>;
  hset(key: string, fields: Record<string, string>): Promise<void>;
  hdel(key: string, ...fields: string[]): Promise<number>;
  hgetall(key: string): Promise<Record<string, string>>;
  hlen(key: string): Promise<number>;
  sadd(key: string, ...members: string[]): Promise<number>;
  srem(key: string, ...members: string[]): Promise<number>;
  smembers(key: string): Promise<string[]>;
  zadd(key: string, score: number, member: string): Promise<number>;
  zrem(key: string, ...members: string[]): Promise<number>;
  zrevrange(key: string, start: number, stop: number): Promise<string[]>;
  /** Incrementa un contador y asegura TTL (en segundos) para rate limiting. */
  incrWithTtl(key: string, ttlSeconds: number): Promise<{ count: number; ttlSeconds: number }>;
}

interface MemoryEntry {
  value: string;
  expiresAtMs: number | null;
}

/**
 * Almacén en memoria compatible con Upstash Redis para tests y desarrollo local sin credenciales.
 */
export class MemoryPorrasKv implements PorrasKv {
  readonly isInMemory = true;
  private readonly strings = new Map<string, MemoryEntry>();
  private readonly hashes = new Map<string, Map<string, string>>();
  private readonly sets = new Map<string, Set<string>>();
  private readonly zsets = new Map<string, Map<string, number>>();
  private readonly nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  private pruneString(key: string): MemoryEntry | null {
    const entry = this.strings.get(key);
    if (!entry) return null;
    if (entry.expiresAtMs !== null && this.nowFn() >= entry.expiresAtMs) {
      this.strings.delete(key);
      return null;
    }
    return entry;
  }

  getSync(key: string): string | null {
    return this.pruneString(key)?.value ?? null;
  }

  setSync(key: string, value: string, ttlSeconds?: number): void {
    const expiresAtMs =
      ttlSeconds !== undefined && ttlSeconds > 0 ? this.nowFn() + ttlSeconds * 1_000 : null;
    this.strings.set(key, { value, expiresAtMs });
  }

  async get(key: string): Promise<string | null> {
    return this.getSync(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    this.setSync(key, value, ttlSeconds);
  }

  async del(...keys: string[]): Promise<number> {
    let deleted = 0;
    for (const key of keys) {
      const removed =
        this.strings.delete(key) ||
        this.hashes.delete(key) ||
        this.sets.delete(key) ||
        this.zsets.delete(key);
      if (removed) deleted += 1;
    }
    return deleted;
  }

  async hget(key: string, field: string): Promise<string | null> {
    return this.hashes.get(key)?.get(field) ?? null;
  }

  hsetSync(key: string, fields: Record<string, string>): void {
    let hash = this.hashes.get(key);
    if (!hash) {
      hash = new Map<string, string>();
      this.hashes.set(key, hash);
    }
    for (const [k, v] of Object.entries(fields)) {
      hash.set(k, v);
    }
  }

  async hset(key: string, fields: Record<string, string>): Promise<void> {
    this.hsetSync(key, fields);
  }

  async hdel(key: string, ...fields: string[]): Promise<number> {
    const hash = this.hashes.get(key);
    if (!hash) return 0;
    let deleted = 0;
    for (const f of fields) {
      if (hash.delete(f)) deleted += 1;
    }
    return deleted;
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const hash = this.hashes.get(key);
    if (!hash) return {};
    return Object.fromEntries(hash.entries());
  }

  async hlen(key: string): Promise<number> {
    return this.hashes.get(key)?.size ?? 0;
  }

  async sadd(key: string, ...members: string[]): Promise<number> {
    let set = this.sets.get(key);
    if (!set) {
      set = new Set<string>();
      this.sets.set(key, set);
    }
    let added = 0;
    for (const m of members) {
      if (!set.has(m)) {
        set.add(m);
        added += 1;
      }
    }
    return added;
  }

  async srem(key: string, ...members: string[]): Promise<number> {
    const set = this.sets.get(key);
    if (!set) return 0;
    let removed = 0;
    for (const m of members) {
      if (set.delete(m)) removed += 1;
    }
    return removed;
  }

  async smembers(key: string): Promise<string[]> {
    return Array.from(this.sets.get(key) ?? []);
  }

  zaddSync(key: string, score: number, member: string): number {
    let zset = this.zsets.get(key);
    if (!zset) {
      zset = new Map<string, number>();
      this.zsets.set(key, zset);
    }
    const isNew = !zset.has(member);
    zset.set(member, score);
    return isNew ? 1 : 0;
  }

  async zadd(key: string, score: number, member: string): Promise<number> {
    return this.zaddSync(key, score, member);
  }

  async zrem(key: string, ...members: string[]): Promise<number> {
    const zset = this.zsets.get(key);
    if (!zset) return 0;
    let removed = 0;
    for (const m of members) {
      if (zset.delete(m)) removed += 1;
    }
    return removed;
  }

  async zrevrange(key: string, start: number, stop: number): Promise<string[]> {
    const zset = this.zsets.get(key);
    if (!zset || zset.size === 0) return [];
    const sorted = Array.from(zset.entries())
      .sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))
      .map(([member]) => member);
    const len = sorted.length;
    const s = start < 0 ? Math.max(0, len + start) : start;
    const e = stop < 0 ? len + stop : Math.min(len - 1, stop);
    if (s > e || s >= len) return [];
    return sorted.slice(s, e + 1);
  }

  async incrWithTtl(
    key: string,
    ttlSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    const existing = this.pruneString(key);
    if (!existing) {
      const expiresAtMs = this.nowFn() + ttlSeconds * 1_000;
      this.strings.set(key, { value: "1", expiresAtMs });
      return { count: 1, ttlSeconds };
    }
    const next = Number(existing.value) + 1;
    existing.value = String(next);
    const remaining =
      existing.expiresAtMs !== null
        ? Math.max(1, Math.ceil((existing.expiresAtMs - this.nowFn()) / 1_000))
        : ttlSeconds;
    return { count: next, ttlSeconds: remaining };
  }
}

export class PorrasKvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PorrasKvError";
  }
}

/**
 * Cliente HTTP REST de Upstash Redis (sin conexiones persistentes, compatible con serverless).
 * Lanza `PorrasKvError` ante fallos de red/HTTP para que la autenticación falle en modo seguro (fail-closed).
 */
export class UpstashPorrasKv implements PorrasKv {
  private readonly url: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;

  constructor(url: string, token: string, fetchImpl: typeof fetch = fetch) {
    this.url = url.replace(/\/+$/, "");
    this.token = token;
    this.fetchImpl = fetchImpl;
  }

  private async command<T>(args: readonly (string | number)[]): Promise<T> {
    const response = await this.fetchImpl(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      throw new PorrasKvError(`Upstash Redis HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { result?: T; error?: string };
    if (payload.error) {
      throw new PorrasKvError(`Upstash Redis error: ${payload.error}`);
    }
    return payload.result as T;
  }

  async get(key: string): Promise<string | null> {
    const result = await this.command<string | null>(["GET", key]);
    return result ?? null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds !== undefined && ttlSeconds > 0) {
      await this.command(["SET", key, value, "EX", Math.ceil(ttlSeconds)]);
    } else {
      await this.command(["SET", key, value]);
    }
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    return (await this.command<number>(["DEL", ...keys])) ?? 0;
  }

  async hget(key: string, field: string): Promise<string | null> {
    const result = await this.command<string | null>(["HGET", key, field]);
    return result ?? null;
  }

  async hset(key: string, fields: Record<string, string>): Promise<void> {
    const entries = Object.entries(fields);
    if (entries.length === 0) return;
    const args: string[] = ["HSET", key];
    for (const [k, v] of entries) {
      args.push(k, v);
    }
    await this.command(args);
  }

  async hdel(key: string, ...fields: string[]): Promise<number> {
    if (fields.length === 0) return 0;
    return (await this.command<number>(["HDEL", key, ...fields])) ?? 0;
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const raw = await this.command<string[] | null>(["HGETALL", key]);
    if (!raw || raw.length === 0) return {};
    const out: Record<string, string> = {};
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const k = raw[i];
      const v = raw[i + 1];
      if (k !== undefined && v !== undefined) out[k] = v;
    }
    return out;
  }

  async hlen(key: string): Promise<number> {
    return (await this.command<number>(["HLEN", key])) ?? 0;
  }

  async sadd(key: string, ...members: string[]): Promise<number> {
    if (members.length === 0) return 0;
    return (await this.command<number>(["SADD", key, ...members])) ?? 0;
  }

  async srem(key: string, ...members: string[]): Promise<number> {
    if (members.length === 0) return 0;
    return (await this.command<number>(["SREM", key, ...members])) ?? 0;
  }

  async smembers(key: string): Promise<string[]> {
    return (await this.command<string[] | null>(["SMEMBERS", key])) ?? [];
  }

  async zadd(key: string, score: number, member: string): Promise<number> {
    return (await this.command<number>(["ZADD", key, score, member])) ?? 0;
  }

  async zrem(key: string, ...members: string[]): Promise<number> {
    if (members.length === 0) return 0;
    return (await this.command<number>(["ZREM", key, ...members])) ?? 0;
  }

  async zrevrange(key: string, start: number, stop: number): Promise<string[]> {
    return (await this.command<string[] | null>(["ZREVRANGE", key, start, stop])) ?? [];
  }

  async incrWithTtl(
    key: string,
    ttlSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    const count = await this.command<number>(["INCR", key]);
    if (count === 1) {
      await this.command(["EXPIRE", key, Math.ceil(ttlSeconds)]);
      return { count, ttlSeconds: Math.ceil(ttlSeconds) };
    }
    const remaining = await this.command<number>(["TTL", key]);
    if (remaining < 0) {
      await this.command(["EXPIRE", key, Math.ceil(ttlSeconds)]);
      return { count, ttlSeconds: Math.ceil(ttlSeconds) };
    }
    return { count, ttlSeconds: remaining };
  }
}

let cachedKv: PorrasKv | null = null;

export function resetPorrasKvForTest(): void {
  cachedKv = null;
}

export function getPorrasKv(env: Record<string, string | undefined> = process.env): PorrasKv {
  if (cachedKv) return cachedKv;

  const restUrl = env.KV_REST_API_URL?.trim() || env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = env.KV_REST_API_TOKEN?.trim() || env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (restUrl && restToken) {
    cachedKv = new UpstashPorrasKv(restUrl, restToken);
  } else {
    const memoryKv = new MemoryPorrasKv();
    if (shouldSeedPorrasMock(env)) {
      seedMockPorrasSync(memoryKv, env);
    }
    cachedKv = memoryKv;
  }
  return cachedKv;
}
