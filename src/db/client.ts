export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { last_row_id?: number; changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

let overrideDb: D1DatabaseLike | null = null;

export function setDbOverride(db: D1DatabaseLike | null): void {
  overrideDb = db;
}

export async function getDb(dbOverride?: D1DatabaseLike): Promise<D1DatabaseLike> {
  if (dbOverride) {
    return dbOverride;
  }
  if (overrideDb) {
    return overrideDb;
  }

  try {
    const cf = (await import('cloudflare:workers')) as {
      env?: { one_percent_db?: D1DatabaseLike; DB?: D1DatabaseLike };
    };
    const binding = cf.env?.one_percent_db ?? cf.env?.DB;
    if (binding) {
      return binding;
    }
  } catch {
    // Not running inside Cloudflare Workers runtime.
  }

  throw new Error('D1 database binding "one_percent_db" is not configured');
}

export async function getServerSecret(secretOverride?: string): Promise<string> {
  if (secretOverride) {
    return secretOverride;
  }

  if (typeof process !== 'undefined' && process.env?.ONE_PERCENT_SECRET) {
    return process.env.ONE_PERCENT_SECRET;
  }

  try {
    const cf = (await import('cloudflare:workers')) as {
      env?: { ONE_PERCENT_SECRET?: string };
    };
    if (cf.env?.ONE_PERCENT_SECRET) {
      return cf.env.ONE_PERCENT_SECRET;
    }
  } catch {
    // Not running inside Cloudflare Workers runtime.
  }

  return 'one-percent-dev-secret-local';
}
