/**
 * Lightweight zero-dependency Neon Serverless Postgres HTTP SQL helper.
 * Reads DATABASE_URL / POSTGRES_URL (standard Vercel + Neon integration vars).
 */

const initializedSchemas = new Set();

export function getPostgresConnectionString() {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL_NON_POOLING
  ];
  for (const raw of candidates) {
    const val = String(raw || '').trim();
    if (val && /^postgres(ql)?:\/\//i.test(val)) {
      return val;
    }
  }
  return '';
}

function resolveNeonHttpSqlEndpoint(connStr) {
  const parsed = new URL(connStr);
  const protocol = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' ? 'http:' : 'https:';
  return `${protocol}//${parsed.hostname}/sql`;
}

export async function queryPostgresSql(connStr, query, params = []) {
  const endpoint = resolveNeonHttpSqlEndpoint(connStr);
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Neon-Connection-String': connStr,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query, params })
  });

  const text = await resp.text().catch(() => '');
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!resp.ok) {
    const msg = data?.message || data?.error || text || resp.statusText;
    throw new Error(`Postgres SQL error (${resp.status}): ${msg}`);
  }

  if (data && data.error) {
    throw new Error(`Postgres SQL error: ${data.error}`);
  }

  return data || { rows: [] };
}

export async function ensureTableSchema(connStr, schemaKey, createSql) {
  const cacheKey = `${connStr.slice(0, 48)}:${schemaKey}`;
  if (initializedSchemas.has(cacheKey)) return;
  await queryPostgresSql(connStr, createSql, []);
  initializedSchemas.add(cacheKey);
}
