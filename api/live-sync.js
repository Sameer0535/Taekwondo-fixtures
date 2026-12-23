import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { mergeDivisionRounds, hasBracketResult } from '../src/utils/bracketBuilder.js';
import {
  getPostgresConnectionString,
  queryPostgresSql,
  ensureTableSchema
} from './_neonClient.js';
import {
  isBlobConfigured,
  readBlobJson,
  writeBlobJson
} from './_blobClient.js';

const SYNC_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS tkd_live_sync_rooms (
    room TEXT PRIMARY KEY,
    record JSONB NOT NULL,
    updated_at BIGINT NOT NULL
  )
`;

const BLOB_SYNC_PREFIX = 'tkd/live-sync/';
// In-memory cache (warm serverless instances & single-node environments)
const memoryStore = new Map();

function roomMetaBlobPath(room) {
  return `${BLOB_SYNC_PREFIX}${room}/meta.json`;
}

function roomStateBlobPath(room) {
  return `${BLOB_SYNC_PREFIX}${room}/state.json`;
}

function roomBackupBlobPath(room, name) {
  return `${BLOB_SYNC_PREFIX}${room}/backups/${name}.json`;
}

function sanitizeRoomId(raw) {
  const cleaned = String(raw || 'default')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
  return cleaned || 'default';
}

function getStorageConfig() {
  if (isBlobConfigured()) {
    return { mode: 'blob' };
  }
  const pgUrl = getPostgresConnectionString();
  if (pgUrl) {
    return { mode: 'postgres', pgUrl };
  }
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (redisUrl && redisToken) {
    return { mode: 'kv', redisUrl: redisUrl.replace(/\/+$/, ''), redisToken };
  }
  return { mode: 'relay' };
}

function getTempFilePath(room) {
  return path.join(os.tmpdir(), `tkd-fixtures-sync-${room}.json`);
}

function isVersionUnchanged(meta, since, sinceTs) {
  if (!meta) return false;
  const mVer = Number(meta.version) || 0;
  const mTs = Number(meta.updatedAt) || 0;
  return sinceTs > 0
    ? (mTs === sinceTs && mVer === since)
    : (since > 0 && mVer <= since);
}

/**
 * Lightweight header check (`meta.json` or integer columns only) before transferring
 * full multi-division state JSON on polling cycles.
 */
async function readRoomMetaFast(room) {
  const cfg = getStorageConfig();

  if (cfg.mode === 'blob') {
    try {
      const meta = await readBlobJson(roomMetaBlobPath(room), { maxMemoryCacheMs: 2500 });
      if (meta) return { meta, mode: 'blob', exists: true };
      const warm = memoryStore.get(room);
      if (warm) {
        return {
          meta: { version: warm.version, updatedAt: warm.updatedAt, updatedBy: warm.updatedBy },
          mode: 'blob',
          exists: true
        };
      }
      return { meta: null, mode: 'blob', exists: false };
    } catch (err) {
      console.error('[live-sync] Blob meta read failed, falling back:', err?.message);
    }
  }

  if (cfg.mode === 'postgres') {
    try {
      await ensureTableSchema(cfg.pgUrl, 'live_sync_rooms', SYNC_TABLE_SQL);
      const res = await queryPostgresSql(
        cfg.pgUrl,
        `SELECT updated_at, (record->>'version')::bigint AS version, (record->>'updatedBy') AS updated_by
         FROM tkd_live_sync_rooms WHERE room = $1 LIMIT 1`,
        [room]
      );
      const row = res.rows?.[0];
      if (!row) return { meta: null, mode: 'postgres', exists: false };
      return {
        meta: {
          version: Number(row.version) || 0,
          updatedAt: Number(row.updated_at) || 0,
          updatedBy: row.updated_by || 'unknown'
        },
        mode: 'postgres',
        exists: true
      };
    } catch (err) {
      console.error('[live-sync] Postgres meta read failed, falling back:', err?.message);
    }
  }

  return null;
}

async function readRoomRecord(room, { maxMemoryCacheMs = 2000 } = {}) {
  const cfg = getStorageConfig();

  if (cfg.mode === 'blob') {
    try {
      const parsed = await readBlobJson(roomStateBlobPath(room), { maxMemoryCacheMs });
      if (parsed) {
        memoryStore.set(room, parsed);
        return parsed;
      }
      return null;
    } catch (err) {
      console.error('[live-sync] Blob read failed, falling back to memory:', err?.message);
    }
  }

  if (cfg.mode === 'postgres') {
    try {
      await ensureTableSchema(cfg.pgUrl, 'live_sync_rooms', SYNC_TABLE_SQL);
      const res = await queryPostgresSql(
        cfg.pgUrl,
        'SELECT record FROM tkd_live_sync_rooms WHERE room = $1 LIMIT 1',
        [room]
      );
      const raw = res.rows?.[0]?.record;
      if (raw) {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        memoryStore.set(room, parsed);
        return parsed;
      }
      return null;
    } catch (err) {
      console.error('[live-sync] Postgres read failed, falling back to memory:', err?.message);
    }
  }

  if (cfg.mode === 'kv') {
    try {
      const key = `tkd_fixtures_room:${room}`;
      const resp = await fetch(`${cfg.redisUrl}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${cfg.redisToken}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.result) {
          const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
          memoryStore.set(room, parsed);
          return parsed;
        }
      }
    } catch (err) {
      console.error('[live-sync] KV read failed, falling back to memory:', err?.message);
    }
  }

  if (memoryStore.has(room)) {
    return memoryStore.get(room);
  }

  try {
    const raw = await fs.readFile(getTempFilePath(room), 'utf8');
    const parsed = JSON.parse(raw);
    memoryStore.set(room, parsed);
    return parsed;
  } catch {
    return null;
  }
}

const lastBackupTracker = new Map();

async function writeRoomRecord(room, record, backupOptions = {}) {
  const { previousRecord = null, forcePreChangeBackup = false } = backupOptions || {};
  const cfg = getStorageConfig();
  memoryStore.set(room, record);

  if (cfg.mode === 'blob') {
    try {
      const nowMs = Date.now();
      const prevTracker = lastBackupTracker.get(room) || { ts: 0, halfDayTag: '' };
      let lastBackupAt = prevTracker.ts;
      let lastHalfDayTag = prevTracker.halfDayTag;

      // Also check existing meta.json if container just cold-started
      if (lastBackupAt === 0 || !lastHalfDayTag) {
        try {
          const prevMeta = await readBlobJson(roomMetaBlobPath(room), { maxMemoryCacheMs: 60000 });
          if (prevMeta) {
            lastBackupAt = Number(prevMeta.lastBackupAt) || 0;
            lastHalfDayTag = String(prevMeta.lastHalfDayTag || '');
          }
        } catch {
          // ignore
        }
      }

      const dNow = new Date(nowMs);
      const curHalfDayTag = `${dNow.toISOString().slice(0, 10)}_${dNow.getUTCHours() < 12 ? 'AM' : 'PM'}`;
      const needsRollingBackup = (nowMs - lastBackupAt) >= 10 * 60 * 1000;
      const needsHalfDayBackup = curHalfDayTag !== lastHalfDayTag;

      const metaPayload = {
        version: Number(record?.version) || 0,
        updatedAt: Number(record?.updatedAt) || nowMs,
        updatedBy: record?.updatedBy || 'unknown',
        lastBackupAt: needsRollingBackup ? nowMs : lastBackupAt,
        lastHalfDayTag: needsHalfDayBackup ? curHalfDayTag : lastHalfDayTag
      };

      const writes = [
        writeBlobJson(roomStateBlobPath(room), record),
        writeBlobJson(roomMetaBlobPath(room), metaPayload)
      ];

      if (forcePreChangeBackup && previousRecord && previousRecord.state) {
        writes.push(writeBlobJson(roomBackupBlobPath(room, 'pre_reset'), previousRecord));
      }
      if (needsRollingBackup) {
        const slot = Math.floor(nowMs / (10 * 60 * 1000)) % 12;
        writes.push(writeBlobJson(roomBackupBlobPath(room, `slot_${slot}`), record));
      }
      if (needsHalfDayBackup) {
        writes.push(writeBlobJson(roomBackupBlobPath(room, `snapshot_${curHalfDayTag}`), record));
      }

      lastBackupTracker.set(room, {
        ts: metaPayload.lastBackupAt,
        halfDayTag: metaPayload.lastHalfDayTag
      });

      await Promise.all(writes);
      return 'blob';
    } catch (err) {
      console.error('[live-sync] Blob write failed, using temp file fallback:', err?.message);
    }
  }

  if (cfg.mode === 'postgres') {
    try {
      await ensureTableSchema(cfg.pgUrl, 'live_sync_rooms', SYNC_TABLE_SQL);
      await queryPostgresSql(
        cfg.pgUrl,
        `INSERT INTO tkd_live_sync_rooms (room, record, updated_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (room) DO UPDATE
         SET record = EXCLUDED.record, updated_at = EXCLUDED.updated_at`,
        [room, JSON.stringify(record), Number(record?.updatedAt) || Date.now()]
      );
      return 'postgres';
    } catch (err) {
      console.error('[live-sync] Postgres write failed, using temp file fallback:', err?.message);
    }
  }

  if (cfg.mode === 'kv') {
    try {
      const key = `tkd_fixtures_room:${room}`;
      const serialized = JSON.stringify(record);
      const resp = await fetch(`${cfg.redisUrl}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.redisToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(['SET', key, serialized])
      });
      if (!resp.ok) {
        throw new Error(`KV SET failed with status ${resp.status}`);
      }
      return 'kv';
    } catch (err) {
      console.error('[live-sync] KV write failed, using temp file fallback:', err?.message);
    }
  }

  try {
    await fs.writeFile(getTempFilePath(room), JSON.stringify(record), 'utf8');
  } catch {
    // Ignore read-only fs errors; memoryStore still holds the record
  }
  return 'relay';
}

/**
 * Conflict-free tournament state merge:
 * - Respects full reset / import (resetAt)
 * - Merges per-division brackets & court assignments by timestamp so multiple courts
 *   can score different divisions simultaneously without overwriting each other.
 */
export function mergeServerState(existing, incoming) {
  if (!existing || !existing.state) {
    return {
      version: Math.max(1, Number(incoming.version) || 1),
      updatedAt: Number(incoming.updatedAt) || Date.now(),
      updatedBy: incoming.clientId || 'unknown',
      state: incoming.state
    };
  }

  const cur = existing.state;
  const inc = incoming.state || {};

  const curResetAt = Number(cur.resetAt) || 0;
  const incResetAt = Number(inc.resetAt) || 0;

  // If incoming is a newer full reset / import / sample load, adopt it wholesale
  if (incResetAt > curResetAt) {
    return {
      version: (Number(existing.version) || 0) + 1,
      updatedAt: Math.max(Date.now(), Number(incoming.updatedAt) || 0),
      updatedBy: incoming.clientId || 'unknown',
      state: inc
    };
  }

  // If incoming predates a server full reset, keep server state
  if (incResetAt < curResetAt) {
    return existing;
  }

  // Merge competitors by competitorsUpdatedAt
  const curCompTs = Number(cur.competitorsUpdatedAt) || 0;
  const incCompTs = Number(inc.competitorsUpdatedAt) || 0;
  const competitors = incCompTs >= curCompTs && Array.isArray(inc.competitors)
    ? inc.competitors
    : cur.competitors;
  const competitorsUpdatedAt = Math.max(curCompTs, incCompTs);

  // Merge brackets per division by bracketUpdatedAt[divId]
  const curBrackets = (cur.brackets && typeof cur.brackets === 'object') ? cur.brackets : {};
  const incBrackets = (inc.brackets && typeof inc.brackets === 'object') ? inc.brackets : {};
  const curBTs = (cur.bracketUpdatedAt && typeof cur.bracketUpdatedAt === 'object') ? cur.bracketUpdatedAt : {};
  const incBTs = (inc.bracketUpdatedAt && typeof inc.bracketUpdatedAt === 'object') ? inc.bracketUpdatedAt : {};

  const mergedBrackets = {};
  const mergedBracketUpdatedAt = {};
  const allDivIds = new Set([
    ...Object.keys(curBrackets),
    ...Object.keys(incBrackets),
    ...Object.keys(curBTs),
    ...Object.keys(incBTs)
  ]);

  for (const divId of allDivIds) {
    const cTs = Number(curBTs[divId]) || 0;
    const iTs = Number(incBTs[divId]) || 0;
    const cVal = curBrackets[divId];
    const iVal = incBrackets[divId];

    if (cVal && iVal) {
      mergedBrackets[divId] = mergeDivisionRounds(cVal, iVal, cTs, iTs);
      const maxTs = Math.max(cTs, iTs);
      if (maxTs > 0) mergedBracketUpdatedAt[divId] = maxTs;
    } else if (iTs >= cTs) {
      if (iVal !== undefined && iVal !== null) {
        mergedBrackets[divId] = iVal;
      }
      if (iTs > 0) mergedBracketUpdatedAt[divId] = iTs;
    } else {
      if (cVal !== undefined && cVal !== null) {
        mergedBrackets[divId] = cVal;
      }
      if (cTs > 0) mergedBracketUpdatedAt[divId] = cTs;
    }
  }

  // Prevent any non-reset sync from accidentally wiping >= 3 existing scored brackets
  const droppedScoredKeys = [];
  for (const divId of Object.keys(curBrackets)) {
    const cVal = curBrackets[divId];
    if (cVal && hasBracketResult(cVal) && (!mergedBrackets[divId] || !hasBracketResult(mergedBrackets[divId]))) {
      droppedScoredKeys.push(divId);
    }
  }
  if (droppedScoredKeys.length >= 3) {
    console.warn(`[live-sync] Preserved ${droppedScoredKeys.length} scored brackets against accidental non-reset wipe`);
    for (const divId of droppedScoredKeys) {
      mergedBrackets[divId] = curBrackets[divId];
      if (Number(curBTs[divId]) > 0) mergedBracketUpdatedAt[divId] = Number(curBTs[divId]);
    }
  }

  // Merge divisionCourts per division by courtUpdatedAt[divId]
  const curCourts = (cur.divisionCourts && typeof cur.divisionCourts === 'object') ? cur.divisionCourts : {};
  const incCourts = (inc.divisionCourts && typeof inc.divisionCourts === 'object') ? inc.divisionCourts : {};
  const curCTs = (cur.courtUpdatedAt && typeof cur.courtUpdatedAt === 'object') ? cur.courtUpdatedAt : {};
  const incCTs = (inc.courtUpdatedAt && typeof inc.courtUpdatedAt === 'object') ? inc.courtUpdatedAt : {};

  const mergedCourts = {};
  const mergedCourtUpdatedAt = {};
  const allCourtIds = new Set([
    ...Object.keys(curCourts),
    ...Object.keys(incCourts),
    ...Object.keys(curCTs),
    ...Object.keys(incCTs)
  ]);

  for (const divId of allCourtIds) {
    const cTs = Number(curCTs[divId]) || 0;
    const iTs = Number(incCTs[divId]) || 0;
    if (iTs >= cTs) {
      if (incCourts[divId] !== undefined) mergedCourts[divId] = incCourts[divId];
      if (iTs > 0) mergedCourtUpdatedAt[divId] = iTs;
    } else {
      if (curCourts[divId] !== undefined) mergedCourts[divId] = curCourts[divId];
      if (cTs > 0) mergedCourtUpdatedAt[divId] = cTs;
    }
  }

  // Merge customGroupCounts per category baseId by customGroupCountsUpdatedAt[baseId]
  const curCustomG = (cur.customGroupCounts && typeof cur.customGroupCounts === 'object') ? cur.customGroupCounts : {};
  const incCustomG = (inc.customGroupCounts && typeof inc.customGroupCounts === 'object') ? inc.customGroupCounts : {};
  const curCG_Ts = (cur.customGroupCountsUpdatedAt && typeof cur.customGroupCountsUpdatedAt === 'object') ? cur.customGroupCountsUpdatedAt : {};
  const incCG_Ts = (inc.customGroupCountsUpdatedAt && typeof inc.customGroupCountsUpdatedAt === 'object') ? inc.customGroupCountsUpdatedAt : {};

  const mergedCustomGroupCounts = {};
  const mergedCustomGroupCountsUpdatedAt = {};
  const allCustomGIds = new Set([
    ...Object.keys(curCustomG),
    ...Object.keys(incCustomG),
    ...Object.keys(curCG_Ts),
    ...Object.keys(incCG_Ts)
  ]);

  for (const baseId of allCustomGIds) {
    const cTs = Number(curCG_Ts[baseId]) || 0;
    const iTs = Number(incCG_Ts[baseId]) || 0;
    if (iTs >= cTs) {
      if (Number(incCustomG[baseId]) > 0) mergedCustomGroupCounts[baseId] = Number(incCustomG[baseId]);
      if (iTs > 0) mergedCustomGroupCountsUpdatedAt[baseId] = iTs;
    } else {
      if (Number(curCustomG[baseId]) > 0) mergedCustomGroupCounts[baseId] = Number(curCustomG[baseId]);
      if (cTs > 0) mergedCustomGroupCountsUpdatedAt[baseId] = cTs;
    }
  }

  // Settings (totalCourts, tournamentMode) by settingsUpdatedAt
  const curSetTs = Number(cur.settingsUpdatedAt) || 0;
  const incSetTs = Number(inc.settingsUpdatedAt) || 0;
  const useIncSettings = incSetTs >= curSetTs;

  const mergedState = {
    competitors,
    brackets: mergedBrackets,
    divisionCourts: mergedCourts,
    customGroupCounts: mergedCustomGroupCounts,
    totalCourts: useIncSettings && inc.totalCourts ? Number(inc.totalCourts) : (Number(cur.totalCourts) || 4),
    tournamentMode: useIncSettings && inc.tournamentMode ? inc.tournamentMode : (cur.tournamentMode || 'official'),
    resetAt: Math.max(curResetAt, incResetAt),
    competitorsUpdatedAt,
    bracketUpdatedAt: mergedBracketUpdatedAt,
    courtUpdatedAt: mergedCourtUpdatedAt,
    customGroupCountsUpdatedAt: mergedCustomGroupCountsUpdatedAt,
    settingsUpdatedAt: Math.max(curSetTs, incSetTs)
  };

  return {
    version: (Number(existing.version) || 0) + 1,
    updatedAt: Math.max(Date.now(), Number(existing.updatedAt) || 0, Number(incoming.updatedAt) || 0),
    updatedBy: incoming.clientId || 'unknown',
    state: mergedState
  };
}

export default async function handler(req, res) {
  // CORS headers for cross-origin / embedded iframe sync
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const urlObj = new URL(req.url, 'http://localhost');
    const room = sanitizeRoomId(urlObj.searchParams.get('room'));
    const since = Number(urlObj.searchParams.get('since') || '0');
    const sinceTs = Number(urlObj.searchParams.get('sinceTs') || '0');
    const storageCfg = getStorageConfig();

    if (req.method === 'GET') {
      if (since > 0 || sinceTs > 0) {
        const fast = await readRoomMetaFast(room);
        if (fast) {
          if (!fast.exists) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
              ok: true,
              room,
              version: 0,
              updatedAt: 0,
              storageMode: fast.mode,
              state: null
            }));
            return;
          }
          if (isVersionUnchanged(fast.meta, since, sinceTs)) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
              ok: true,
              room,
              version: fast.meta.version,
              updatedAt: fast.meta.updatedAt,
              updatedBy: fast.meta.updatedBy,
              storageMode: fast.mode,
              unchanged: true
            }));
            return;
          }
        }
      }

      const record = await readRoomRecord(room, { maxMemoryCacheMs: since === 0 && sinceTs === 0 ? 0 : 2000 });
      if (!record) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          ok: true,
          room,
          version: 0,
          updatedAt: 0,
          storageMode: storageCfg.mode,
          state: null
        }));
        return;
      }

      const isUnchanged = isVersionUnchanged(record, since, sinceTs);

      if (isUnchanged) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          ok: true,
          room,
          version: record.version,
          updatedAt: record.updatedAt,
          updatedBy: record.updatedBy,
          storageMode: storageCfg.mode,
          unchanged: true
        }));
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        ok: true,
        room,
        version: record.version,
        updatedAt: record.updatedAt,
        updatedBy: record.updatedBy,
        storageMode: storageCfg.mode,
        unchanged: false,
        state: record.state
      }));
      return;
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') {
        body = body ? JSON.parse(body) : {};
      } else if (!body) {
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(chunk);
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        body = raw ? JSON.parse(raw) : {};
      }

      // Support both new structured { room, clientId, updatedAt, state } and legacy flat { competitors, brackets, divisionCourts }
      const targetRoom = sanitizeRoomId(body.room || room);
      const statePayload = body.state || {
        competitors: Array.isArray(body.competitors) ? body.competitors : [],
        brackets: body.brackets && typeof body.brackets === 'object' ? body.brackets : {},
        divisionCourts: body.divisionCourts && typeof body.divisionCourts === 'object' ? body.divisionCourts : {},
        customGroupCounts: body.customGroupCounts && typeof body.customGroupCounts === 'object' ? body.customGroupCounts : {},
        totalCourts: Number(body.totalCourts) || 4,
        tournamentMode: body.tournamentMode || 'official',
        resetAt: Number(body.resetAt) || 0,
        competitorsUpdatedAt: Number(body.updatedAt) || Date.now(),
        bracketUpdatedAt: body.bracketUpdatedAt || {},
        courtUpdatedAt: body.courtUpdatedAt || {},
        customGroupCountsUpdatedAt: body.customGroupCountsUpdatedAt || {},
        settingsUpdatedAt: Number(body.updatedAt) || Date.now()
      };

      const existing = await readRoomRecord(targetRoom, { maxMemoryCacheMs: 0 });
      const merged = mergeServerState(existing, {
        clientId: body.clientId || 'legacy',
        version: body.version,
        updatedAt: body.updatedAt || Date.now(),
        state: statePayload
      });

      const isResetOrDrop = Boolean(
        existing?.state && (
          Number(merged?.state?.resetAt || 0) > Number(existing.state.resetAt || 0) ||
          Object.keys(merged?.state?.brackets || {}).length + 2 < Object.keys(existing.state.brackets || {}).length
        )
      );
      const actualMode = await writeRoomRecord(targetRoom, merged, {
        previousRecord: existing,
        forcePreChangeBackup: isResetOrDrop
      });

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        ok: true,
        room: targetRoom,
        version: merged.version,
        updatedAt: merged.updatedAt,
        updatedBy: merged.updatedBy,
        storageMode: actualMode,
        state: merged.state
      }));
      return;
    }

    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: err?.message || 'Sync server error' }));
  }
}
