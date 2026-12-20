import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  getPostgresConnectionString,
  queryPostgresSql,
  ensureTableSchema
} from './_neonClient.js';
import {
  isBlobConfigured,
  readBlobJson,
  writeBlobJson,
  deleteBlobPath,
  listBlobPaths
} from './_blobClient.js';

const KEYS_HASH = 'tkd_fixtures_access:keys';
const BLOB_KEYS_PREFIX = 'tkd/access-keys/';
const LOCAL_FALLBACK_FILE = path.join(os.tmpdir(), 'tkd-fixtures-access-keys.json');
const localMemoryKeys = new Map();

const ACCESS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS tkd_access_keys (
    key TEXT PRIMARY KEY,
    data JSONB NOT NULL,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
  )
`;

const HEARTBEAT_WRITE_MIN_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function accessKeyBlobPath(cleanKey) {
  return `${BLOB_KEYS_PREFIX}${cleanKey}.json`;
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getCorsAndCacheHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
}

/**
 * Auto-detects Upstash Redis or Vercel KV REST credentials, including custom
 * Vercel integration prefixes such as STORAGE_KV_REST_API_URL, etc.
 */
export function getKvConfig() {
  const directPairs = [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN']
  ];

  for (const [urlKey, tokenKey] of directPairs) {
    const url = process.env[urlKey];
    const token = process.env[tokenKey];
    if (url && token) {
      return { url: url.replace(/\/+$/, ''), token };
    }
  }

  for (const envKey of Object.keys(process.env)) {
    if (envKey.endsWith('_KV_REST_API_URL')) {
      const prefix = envKey.slice(0, -'_KV_REST_API_URL'.length);
      const url = process.env[envKey];
      const token = process.env[`${prefix}_KV_REST_API_TOKEN`];
      if (url && token) {
        return { url: url.replace(/\/+$/, ''), token };
      }
    }
    if (envKey.endsWith('_REDIS_REST_URL')) {
      const prefix = envKey.slice(0, -'_REDIS_REST_URL'.length);
      const url = process.env[envKey];
      const token = process.env[`${prefix}_REDIS_REST_TOKEN`];
      if (url && token) {
        return { url: url.replace(/\/+$/, ''), token };
      }
    }
  }

  return null;
}

async function runKvCommand(kv, commandArgs) {
  const resp = await fetch(kv.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kv.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs)
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`KV REST error (${resp.status}): ${text || resp.statusText}`);
  }

  const data = await resp.json();
  if (data && data.error) {
    throw new Error(`KV command error: ${data.error}`);
  }
  return data?.result ?? null;
}

async function loadLocalFallbackMap() {
  if (localMemoryKeys.size > 0) return localMemoryKeys;
  try {
    const raw = await fs.readFile(LOCAL_FALLBACK_FILE, 'utf8');
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        localMemoryKeys.set(k, v);
      }
    }
  } catch {
    // No fallback file yet
  }
  return localMemoryKeys;
}

async function saveLocalFallbackMap() {
  try {
    const obj = Object.fromEntries(localMemoryKeys.entries());
    await fs.writeFile(LOCAL_FALLBACK_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch {
    // Ignore read-only fs errors in non-KV dev environments
  }
}

function getStorageBackend() {
  if (isBlobConfigured()) {
    return { mode: 'blob' };
  }
  const pgUrl = getPostgresConnectionString();
  if (pgUrl) {
    return { mode: 'postgres', pgUrl };
  }
  const kv = getKvConfig();
  if (kv) {
    return { mode: 'kv', kv };
  }
  if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
    return { mode: 'unconfigured' };
  }
  return { mode: 'local-tmp' };
}

function assertStorageConfigured(storage) {
  if (storage?.mode === 'blob' || storage?.mode === 'postgres' || storage?.mode === 'kv') return;
  if (storage?.mode === 'unconfigured' || process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
    const err = new Error('Database storage (Vercel Blob, Neon Postgres, or Upstash KV) is not configured in Vercel Environment Variables.');
    err.statusCode = 503;
    throw err;
  }
}

async function tryRecoverKeyFromSecondaryStores(cleanKey) {
  const kv = getKvConfig();
  if (kv) {
    try {
      const raw = await runKvCommand(kv, ['HGET', KEYS_HASH, cleanKey]);
      if (raw) {
        return typeof raw === 'string' ? JSON.parse(raw) : raw;
      }
    } catch {
      // Ignore secondary KV quota or network errors
    }
  }
  const pgUrl = getPostgresConnectionString();
  if (pgUrl) {
    try {
      await ensureTableSchema(pgUrl, 'access_keys', ACCESS_TABLE_SQL);
      const res = await queryPostgresSql(
        pgUrl,
        'SELECT data FROM tkd_access_keys WHERE key = $1 LIMIT 1',
        [cleanKey]
      );
      const raw = res.rows?.[0]?.data;
      if (raw) {
        return typeof raw === 'string' ? JSON.parse(raw) : raw;
      }
    } catch {
      // Ignore secondary Postgres quota errors (e.g., 402)
    }
  }
  return null;
}

async function getKeyRecord(storage, cleanKey, { maxMemoryCacheMs = 0 } = {}) {
  if (storage?.mode === 'blob') {
    const record = await readBlobJson(accessKeyBlobPath(cleanKey), { maxMemoryCacheMs });
    if (record) return record;
    const recovered = await tryRecoverKeyFromSecondaryStores(cleanKey);
    if (recovered && recovered.key) {
      await writeBlobJson(accessKeyBlobPath(cleanKey), recovered);
      return recovered;
    }
    return null;
  }
  if (storage?.mode === 'postgres') {
    await ensureTableSchema(storage.pgUrl, 'access_keys', ACCESS_TABLE_SQL);
    const res = await queryPostgresSql(
      storage.pgUrl,
      'SELECT data FROM tkd_access_keys WHERE key = $1 LIMIT 1',
      [cleanKey]
    );
    const raw = res.rows?.[0]?.data;
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }
  if (storage?.mode === 'kv') {
    const raw = await runKvCommand(storage.kv, ['HGET', KEYS_HASH, cleanKey]);
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }
  assertStorageConfigured(storage);
  const map = await loadLocalFallbackMap();
  return map.get(cleanKey) || null;
}

async function saveKeyRecord(storage, record) {
  if (storage?.mode === 'blob') {
    await writeBlobJson(accessKeyBlobPath(record.key), record);
    return;
  }
  if (storage?.mode === 'postgres') {
    await ensureTableSchema(storage.pgUrl, 'access_keys', ACCESS_TABLE_SQL);
    const nowTs = Date.now();
    await queryPostgresSql(
      storage.pgUrl,
      `INSERT INTO tkd_access_keys (key, data, created_at, updated_at)
       VALUES ($1, $2::jsonb, $3, $4)
       ON CONFLICT (key) DO UPDATE
       SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [
        record.key,
        JSON.stringify(record),
        Number(record.createdAt) || nowTs,
        Number(record.updatedAt) || nowTs
      ]
    );
    return;
  }
  if (storage?.mode === 'kv') {
    await runKvCommand(storage.kv, ['HSET', KEYS_HASH, record.key, JSON.stringify(record)]);
    return;
  }
  assertStorageConfigured(storage);
  const map = await loadLocalFallbackMap();
  map.set(record.key, record);
  await saveLocalFallbackMap();
}

async function deleteKeyRecord(storage, cleanKey) {
  if (storage?.mode === 'blob') {
    const existing = await readBlobJson(accessKeyBlobPath(cleanKey));
    if (!existing) return false;
    await deleteBlobPath(accessKeyBlobPath(cleanKey));
    return true;
  }
  if (storage?.mode === 'postgres') {
    await ensureTableSchema(storage.pgUrl, 'access_keys', ACCESS_TABLE_SQL);
    const res = await queryPostgresSql(
      storage.pgUrl,
      'DELETE FROM tkd_access_keys WHERE key = $1 RETURNING key',
      [cleanKey]
    );
    return Array.isArray(res.rows) && res.rows.length > 0;
  }
  if (storage?.mode === 'kv') {
    const deleted = await runKvCommand(storage.kv, ['HDEL', KEYS_HASH, cleanKey]);
    return Number(deleted) > 0;
  }
  assertStorageConfigured(storage);
  const map = await loadLocalFallbackMap();
  const existed = map.delete(cleanKey);
  await saveLocalFallbackMap();
  return existed;
}

async function listAllKeyRecords(storage) {
  if (storage?.mode === 'blob') {
    const paths = await listBlobPaths(BLOB_KEYS_PREFIX);
    const items = await Promise.all(
      paths
        .filter(p => p.endsWith('.json'))
        .map(p => readBlobJson(p).catch(() => null))
    );
    const list = items.filter(Boolean);
    const known = new Set(list.map(r => r.key));

    // Also inspect legacy KV / Postgres once per admin_list if reachable without quota errors
    const kv = getKvConfig();
    if (kv) {
      try {
        const res = await runKvCommand(kv, ['HGETALL', KEYS_HASH]);
        const rawVals = Array.isArray(res)
          ? res.filter((_, idx) => idx % 2 === 1)
          : (res && typeof res === 'object' ? Object.values(res) : []);
        for (const rawVal of rawVals) {
          try {
            const parsed = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal;
            if (parsed?.key && !known.has(parsed.key)) {
              known.add(parsed.key);
              list.push(parsed);
              await writeBlobJson(accessKeyBlobPath(parsed.key), parsed);
            }
          } catch {
            // skip invalid entry
          }
        }
      } catch {
        // Ignore KV quota error
      }
    }
    return list;
  }
  if (storage?.mode === 'postgres') {
    await ensureTableSchema(storage.pgUrl, 'access_keys', ACCESS_TABLE_SQL);
    const res = await queryPostgresSql(
      storage.pgUrl,
      'SELECT data FROM tkd_access_keys ORDER BY created_at DESC',
      []
    );
    return (res.rows || [])
      .map(r => (typeof r?.data === 'string' ? JSON.parse(r.data) : r?.data))
      .filter(Boolean);
  }
  if (storage?.mode === 'kv') {
    const res = await runKvCommand(storage.kv, ['HGETALL', KEYS_HASH]);
    const list = [];
    if (Array.isArray(res)) {
      for (let i = 0; i < res.length; i += 2) {
        const rawVal = res[i + 1];
        if (!rawVal) continue;
        try {
          list.push(typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal);
        } catch {
          // skip corrupt entry
        }
      }
    } else if (res && typeof res === 'object') {
      for (const rawVal of Object.values(res)) {
        try {
          list.push(typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal);
        } catch {
          // skip
        }
      }
    }
    return list;
  }
  assertStorageConfigured(storage);
  const map = await loadLocalFallbackMap();
  return Array.from(map.values()).map(v => JSON.parse(JSON.stringify(v)));
}

function sanitizeAccessKey(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

function generateReadableKey() {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
    part2 += KEY_ALPHABET[bytes[i + 4] % KEY_ALPHABET.length];
  }
  return `FIX-${part1}-${part2}`;
}

function timingSafeStringEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const hashB = crypto.createHash('sha256').update(String(b ?? '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getAdminCredentials() {
  const adminId = process.env.ADMIN_ID;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminId || !adminPassword) {
    return null;
  }
  return { adminId, adminPassword };
}

function getTokenSecret(creds) {
  if (process.env.ACCESS_TOKEN_SECRET) {
    return process.env.ACCESS_TOKEN_SECRET;
  }
  return crypto
    .createHash('sha256')
    .update(`tkd-fixtures-admin:${creds.adminId}:${creds.adminPassword}`)
    .digest('hex');
}

function signAdminToken(adminId, now, creds) {
  const payloadObj = {
    adminId,
    iat: now,
    exp: now + TOKEN_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenSecret(creds))
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sig}`,
    expiresAt: payloadObj.exp
  };
}

function verifyAdminToken(token, now, creds) {
  if (!token || typeof token !== 'string' || !creds) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret(creds))
    .update(payloadB64)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.exp || now >= Number(payload.exp)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function computeKeyStatus(record, now = Date.now()) {
  if (record.revoked) return 'revoked';
  if (record.paused) return 'paused';
  if (record.validityMode !== 'lifetime' && record.expiresAt && now >= Number(record.expiresAt)) {
    return 'expired';
  }
  if (!record.firstActivatedAt) return 'unused';
  return 'active';
}

function computeRemainingMs(record, now = Date.now()) {
  if (record.validityMode === 'lifetime') return null;
  if (record.validityMode === 'on_first_use' && !record.firstActivatedAt) {
    return Math.max(0, Number(record.durationMinutes || 0) * 60 * 1000);
  }
  if (!record.expiresAt) return null;
  return Math.max(0, Number(record.expiresAt) - now);
}

function formatKeyForClient(record, now = Date.now()) {
  const status = computeKeyStatus(record, now);
  return {
    key: record.key,
    label: record.label || 'Tournament Pass',
    validityMode: record.validityMode,
    durationMinutes: record.durationMinutes ?? null,
    firstActivatedAt: record.firstActivatedAt ?? null,
    expiresAt: record.expiresAt ?? null,
    remainingMs: computeRemainingMs(record, now),
    maxDevices: Number(record.maxDevices) || 0,
    deviceCount: Array.isArray(record.devices) ? record.devices.length : 0,
    status
  };
}

function formatKeyForAdmin(record, now = Date.now()) {
  return {
    ...formatKeyForClient(record, now),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    paused: Boolean(record.paused),
    pausedAt: record.pausedAt ?? null,
    revoked: Boolean(record.revoked),
    revokedAt: record.revokedAt ?? null,
    devices: Array.isArray(record.devices) ? record.devices : []
  };
}

function requireAdminAuth(req, body, now) {
  const creds = getAdminCredentials();
  if (!creds) {
    return { ok: false, status: 503, error: 'ADMIN_ID and ADMIN_PASSWORD environment variables are not configured on the server.' };
  }
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const bearer = typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const token = bearer || body?.token || '';
  const payload = verifyAdminToken(token, now, creds);
  if (!payload) {
    return { ok: false, status: 401, error: 'Unauthorized or expired admin session. Please sign in again.' };
  }
  return { ok: true, admin: payload, creds };
}

async function readRequestBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    return body ? JSON.parse(body) : {};
  }
  if (body && typeof body === 'object') {
    return body;
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  getCorsAndCacheHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const now = Date.now();
  const storage = getStorageBackend();

  try {
    const urlObj = new URL(req.url, 'http://localhost');
    const queryAction = urlObj.searchParams.get('action');
    const body = req.method === 'POST' ? await readRequestBody(req) : {};
    const action = String(body?.action || queryAction || '').trim();

    if (action === 'ping') {
      const creds = getAdminCredentials();
      return sendJson(res, 200, {
        ok: true,
        serverTime: now,
        kvConfigured: storage.mode === 'blob' || storage.mode === 'postgres' || storage.mode === 'kv',
        blobConfigured: storage.mode === 'blob',
        postgresConfigured: storage.mode === 'postgres',
        adminConfigured: Boolean(creds),
        storageMode: storage.mode
      });
    }

    if (action === 'admin_login') {
      const creds = getAdminCredentials();
      if (!creds) {
        return sendJson(res, 503, {
          ok: false,
          error: 'Server admin credentials (ADMIN_ID and ADMIN_PASSWORD) are not configured.'
        });
      }
      const suppliedId = String(body?.adminId ?? '').trim();
      const suppliedPw = String(body?.password ?? '');
      if (!suppliedId || !suppliedPw) {
        return sendJson(res, 400, { ok: false, error: 'Both Admin ID and Admin Password are required.' });
      }
      const idOk = timingSafeStringEqual(suppliedId, creds.adminId);
      const pwOk = timingSafeStringEqual(suppliedPw, creds.adminPassword);
      if (!idOk || !pwOk) {
        return sendJson(res, 401, { ok: false, error: 'Invalid Admin ID or Password.' });
      }
      const signed = signAdminToken(creds.adminId, now, creds);
      return sendJson(res, 200, {
        ok: true,
        serverTime: now,
        adminId: creds.adminId,
        token: signed.token,
        expiresAt: signed.expiresAt
      });
    }

    if (action === 'verify' || action === 'heartbeat') {
      const cleanKey = sanitizeAccessKey(body?.key || urlObj.searchParams.get('key'));
      const deviceId = String(body?.deviceId || '').trim().slice(0, 128);
      const deviceLabel = String(body?.deviceLabel || 'Browser Device').trim().slice(0, 120);

      if (!cleanKey) {
        return sendJson(res, 400, { ok: false, code: 'MISSING_KEY', error: 'Please enter an access key.', serverTime: now });
      }
      if (!deviceId) {
        return sendJson(res, 400, { ok: false, code: 'MISSING_DEVICE', error: 'Missing device identifier.', serverTime: now });
      }

      const record = await getKeyRecord(storage, cleanKey, {
        maxMemoryCacheMs: action === 'heartbeat' ? 5000 : 0
      });
      if (!record) {
        return sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Invalid access key. Please check with the organizer.', serverTime: now });
      }

      if (record.revoked) {
        return sendJson(res, 403, { ok: false, code: 'REVOKED', error: 'This access key has been revoked.', serverTime: now });
      }
      if (record.paused) {
        return sendJson(res, 403, { ok: false, code: 'PAUSED', error: 'This access key is currently paused by the administrator.', serverTime: now });
      }
      if (record.validityMode !== 'lifetime' && record.expiresAt && now >= Number(record.expiresAt)) {
        return sendJson(res, 403, { ok: false, code: 'EXPIRED', error: 'This access key has expired.', serverTime: now });
      }

      const devices = Array.isArray(record.devices) ? [...record.devices] : [];
      const existingIdx = devices.findIndex(d => d.deviceId === deviceId);
      const maxDevices = Number(record.maxDevices) || 0;

      if (action === 'heartbeat') {
        if (existingIdx === -1) {
          return sendJson(res, 403, {
            ok: false,
            code: 'DEVICE_RESET',
            error: 'Device session was reset by administrator. Please re-enter the access key.',
            serverTime: now
          });
        }
        const prevDevice = devices[existingIdx];
        const nextLabel = deviceLabel || prevDevice.label;
        const labelChanged = nextLabel !== prevDevice.label;
        const staleLastSeen = (now - (Number(prevDevice.lastSeenAt) || 0)) >= HEARTBEAT_WRITE_MIN_INTERVAL_MS;

        devices[existingIdx] = {
          ...prevDevice,
          label: nextLabel,
          lastSeenAt: staleLastSeen || labelChanged ? now : prevDevice.lastSeenAt
        };
        const updatedRecord = {
          ...record,
          devices,
          updatedAt: staleLastSeen || labelChanged ? now : record.updatedAt
        };
        if (staleLastSeen || labelChanged) {
          await saveKeyRecord(storage, updatedRecord);
        }
        return sendJson(res, 200, {
          ok: true,
          valid: true,
          serverTime: now,
          key: formatKeyForClient(updatedRecord, now)
        });
      }

      // action === 'verify'
      if (existingIdx === -1 && maxDevices > 0 && devices.length >= maxDevices) {
        return sendJson(res, 403, {
          ok: false,
          code: 'DEVICE_LIMIT',
          error: `Device limit reached (${devices.length}/${maxDevices} devices bound). Ask the admin to reset devices.`,
          serverTime: now
        });
      }

      let firstActivatedAt = record.firstActivatedAt || null;
      let expiresAt = record.expiresAt || null;

      if (!firstActivatedAt) {
        firstActivatedAt = now;
        if (record.validityMode === 'on_first_use') {
          const durationMs = Math.max(1, Number(record.durationMinutes) || 60) * 60 * 1000;
          expiresAt = now + durationMs;
        }
      }

      if (existingIdx !== -1) {
        devices[existingIdx] = {
          ...devices[existingIdx],
          label: deviceLabel || devices[existingIdx].label,
          lastSeenAt: now
        };
      } else {
        devices.push({
          deviceId,
          label: deviceLabel || 'Browser Device',
          firstSeenAt: now,
          lastSeenAt: now
        });
      }

      const updatedRecord = {
        ...record,
        firstActivatedAt,
        expiresAt,
        devices,
        updatedAt: now
      };

      await saveKeyRecord(storage, updatedRecord);

      return sendJson(res, 200, {
        ok: true,
        valid: true,
        serverTime: now,
        key: formatKeyForClient(updatedRecord, now)
      });
    }

    // All admin_* actions require a valid HMAC-signed admin token
    if (action === 'admin_list') {
      const auth = requireAdminAuth(req, body, now);
      if (!auth.ok) return sendJson(res, auth.status, { ok: false, error: auth.error });

      const records = await listAllKeyRecords(storage);
      const formatted = records
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
        .map(r => formatKeyForAdmin(r, now));

      return sendJson(res, 200, {
        ok: true,
        serverTime: now,
        kvConfigured: storage.mode === 'blob' || storage.mode === 'postgres' || storage.mode === 'kv',
        blobConfigured: storage.mode === 'blob',
        postgresConfigured: storage.mode === 'postgres',
        storageMode: storage.mode,
        keys: formatted
      });
    }

    if (action === 'admin_create') {
      const auth = requireAdminAuth(req, body, now);
      if (!auth.ok) return sendJson(res, auth.status, { ok: false, error: auth.error });

      const label = String(body?.label || '').trim().slice(0, 100) || 'Tournament Organizer';
      const customKeyRaw = sanitizeAccessKey(body?.customKey || body?.key || '');
      const validityMode = ['on_first_use', 'fixed_expiry', 'lifetime'].includes(body?.validityMode)
        ? body.validityMode
        : 'on_first_use';
      const maxDevicesRaw = Number(body?.maxDevices);
      const maxDevices = Number.isFinite(maxDevicesRaw) && maxDevicesRaw >= 0 ? Math.floor(maxDevicesRaw) : 1;

      let durationMinutes = null;
      let expiresAt = null;

      if (validityMode === 'on_first_use') {
        const mins = Number(body?.durationMinutes);
        if (!Number.isFinite(mins) || mins < 1) {
          return sendJson(res, 400, { ok: false, error: 'Duration must be at least 1 minute.' });
        }
        durationMinutes = Math.round(mins);
      } else if (validityMode === 'fixed_expiry') {
        const expTs = Number(body?.expiresAt);
        if (!Number.isFinite(expTs) || expTs <= now) {
          return sendJson(res, 400, { ok: false, error: 'Fixed expiry date & time must be in the future.' });
        }
        expiresAt = Math.round(expTs);
      }

      let finalKey = customKeyRaw;
      if (finalKey) {
        if (finalKey.length < 4) {
          return sendJson(res, 400, { ok: false, error: 'Custom key must be at least 4 characters.' });
        }
        const existing = await getKeyRecord(storage, finalKey);
        if (existing) {
          return sendJson(res, 409, { ok: false, error: `Key "${finalKey}" already exists.` });
        }
      } else {
        for (let tries = 0; tries < 5; tries++) {
          const candidate = generateReadableKey();
          const existing = await getKeyRecord(storage, candidate);
          if (!existing) {
            finalKey = candidate;
            break;
          }
        }
        if (!finalKey) {
          return sendJson(res, 500, { ok: false, error: 'Failed to generate unique access key. Please retry.' });
        }
      }

      const record = {
        key: finalKey,
        label,
        validityMode,
        durationMinutes,
        firstActivatedAt: null,
        expiresAt,
        maxDevices,
        devices: [],
        paused: false,
        pausedAt: null,
        revoked: false,
        revokedAt: null,
        createdAt: now,
        updatedAt: now
      };

      await saveKeyRecord(storage, record);

      return sendJson(res, 200, {
        ok: true,
        serverTime: now,
        key: formatKeyForAdmin(record, now)
      });
    }

    if (action === 'admin_update') {
      const auth = requireAdminAuth(req, body, now);
      if (!auth.ok) return sendJson(res, auth.status, { ok: false, error: auth.error });

      const cleanKey = sanitizeAccessKey(body?.key);
      const op = String(body?.operation || body?.updateAction || body?.subAction || '').trim();
      if (!cleanKey || !op) {
        return sendJson(res, 400, { ok: false, error: 'Key and update operation are required.' });
      }

      const record = await getKeyRecord(storage, cleanKey, {
        maxMemoryCacheMs: action === 'heartbeat' ? 5000 : 0
      });
      if (!record) {
        return sendJson(res, 404, { ok: false, error: `Key "${cleanKey}" not found.` });
      }

      const next = { ...record, updatedAt: now };

      if (op === 'pause') {
        next.paused = true;
        next.pausedAt = now;
      } else if (op === 'resume') {
        next.paused = false;
        next.pausedAt = null;
      } else if (op === 'revoke') {
        next.revoked = true;
        next.revokedAt = now;
      } else if (op === 'restore') {
        next.revoked = false;
        next.revokedAt = null;
        next.paused = false;
        next.pausedAt = null;
      } else if (op === 'reset_devices') {
        next.devices = [];
      } else if (op === 'extend') {
        if (next.validityMode === 'lifetime') {
          return sendJson(res, 400, { ok: false, error: 'Lifetime keys do not need extension.' });
        }
        const addMins = Math.max(1, Number(body?.minutes) || 1440);
        const addMs = addMins * 60 * 1000;
        if (next.validityMode === 'on_first_use' && !next.firstActivatedAt) {
          next.durationMinutes = Math.max(1, Number(next.durationMinutes) || 0) + addMins;
        } else {
          next.expiresAt = Math.max(now, Number(next.expiresAt) || now) + addMs;
        }
      } else {
        return sendJson(res, 400, { ok: false, error: `Unsupported operation: ${op}` });
      }

      await saveKeyRecord(storage, next);

      return sendJson(res, 200, {
        ok: true,
        serverTime: now,
        key: formatKeyForAdmin(next, now)
      });
    }

    if (action === 'admin_delete') {
      const auth = requireAdminAuth(req, body, now);
      if (!auth.ok) return sendJson(res, auth.status, { ok: false, error: auth.error });

      const cleanKey = sanitizeAccessKey(body?.key);
      if (!cleanKey) {
        return sendJson(res, 400, { ok: false, error: 'Key is required.' });
      }

      const deleted = await deleteKeyRecord(storage, cleanKey);
      if (!deleted) {
        return sendJson(res, 404, { ok: false, error: `Key "${cleanKey}" not found.` });
      }

      return sendJson(res, 200, {
        ok: true,
        serverTime: now,
        deletedKey: cleanKey
      });
    }

    return sendJson(res, 400, { ok: false, error: `Unknown action: ${action || 'none'}` });
  } catch (err) {
    return sendJson(res, err?.statusCode || 500, {
      ok: false,
      error: err?.message || 'Access verification server error'
    });
  }
}
