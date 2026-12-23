// Multi-Device & Multi-Tab Conflict-Free Tournament Sync Engine
import { mergeDivisionRounds, hasBracketResult } from './bracketBuilder.js';

const CLIENT_ID_KEY = 'tkd_sync_client_id_v1';
const ROOM_ID_KEY = 'tkd_sync_room_v1';

export function getClientId() {
  try {
    let id = sessionStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function sanitizeRoomId(raw) {
  const cleaned = String(raw || 'default')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || 'default';
}

export function getInitialRoomId() {
  if (typeof window === 'undefined') return 'default';
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('room');
    if (fromUrl) {
      const clean = sanitizeRoomId(fromUrl);
      localStorage.setItem(ROOM_ID_KEY, clean);
      return clean;
    }
    const saved = localStorage.getItem(ROOM_ID_KEY);
    if (saved) return sanitizeRoomId(saved);
  } catch {
    // ignore
  }
  return 'default';
}

export function persistRoomId(roomId) {
  const clean = sanitizeRoomId(roomId);
  try {
    localStorage.setItem(ROOM_ID_KEY, clean);
    if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
      const url = new URL(window.location.href);
      if (clean === 'default') {
        url.searchParams.delete('room');
      } else {
        url.searchParams.set('room', clean);
      }
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // ignore
  }
  return clean;
}

export function buildRoomShareUrl(roomId) {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('room', sanitizeRoomId(roomId));
    return url.toString();
  } catch {
    return '';
  }
}

/**
 * Deterministic conflict-free merge between local tournament state and remote state.
 * - Full reset / import / clear wins via `resetAt`
 * - Per-division bracket & court timestamps allow simultaneous multi-court scoring
 */
export function mergeTournamentState(local, remote) {
  if (!remote || typeof remote !== 'object') {
    return { merged: local, changed: false };
  }
  if (!local || typeof local !== 'object') {
    return { merged: remote, changed: true };
  }

  const localResetAt = Number(local.resetAt) || 0;
  const remoteResetAt = Number(remote.resetAt) || 0;

  if (remoteResetAt > localResetAt) {
    const next = normalizeStateShape(remote);
    return { merged: next, changed: !statesDeepEqual(local, next) };
  }
  if (remoteResetAt < localResetAt) {
    return { merged: local, changed: false };
  }

  // Competitors merge
  const localCompTs = Number(local.competitorsUpdatedAt) || 0;
  const remoteCompTs = Number(remote.competitorsUpdatedAt) || 0;
  const competitors = (remoteCompTs > localCompTs && Array.isArray(remote.competitors))
    ? remote.competitors
    : (Array.isArray(local.competitors) ? local.competitors : []);
  const competitorsUpdatedAt = Math.max(localCompTs, remoteCompTs);

  // Per-division brackets merge
  const localBrackets = local.brackets || {};
  const remoteBrackets = remote.brackets || {};
  const localBTs = local.bracketUpdatedAt || {};
  const remoteBTs = remote.bracketUpdatedAt || {};

  const mergedBrackets = {};
  const mergedBracketUpdatedAt = {};
  const allDivIds = new Set([
    ...Object.keys(localBrackets),
    ...Object.keys(remoteBrackets),
    ...Object.keys(localBTs),
    ...Object.keys(remoteBTs)
  ]);

  for (const divId of allDivIds) {
    const lTs = Number(localBTs[divId]) || 0;
    const rTs = Number(remoteBTs[divId]) || 0;
    const lVal = localBrackets[divId];
    const rVal = remoteBrackets[divId];

    if (lVal && rVal) {
      mergedBrackets[divId] = mergeDivisionRounds(lVal, rVal, lTs, rTs);
      const maxTs = Math.max(lTs, rTs);
      if (maxTs > 0) mergedBracketUpdatedAt[divId] = maxTs;
    } else if (rTs > lTs) {
      if (rVal !== undefined && rVal !== null) {
        mergedBrackets[divId] = rVal;
      }
      if (rTs > 0) mergedBracketUpdatedAt[divId] = rTs;
    } else if (lTs > rTs) {
      if (lVal !== undefined && lVal !== null) {
        mergedBrackets[divId] = lVal;
      }
      if (lTs > 0) mergedBracketUpdatedAt[divId] = lTs;
    } else {
      const val = lVal !== undefined ? lVal : rVal;
      if (val !== undefined && val !== null) {
        mergedBrackets[divId] = val;
      }
      if (lTs > 0) mergedBracketUpdatedAt[divId] = lTs;
    }
  }

  // Guard against accidental bulk loss of >= 3 scored brackets during non-reset merges
  const lostLocalScored = [];
  for (const divId of Object.keys(localBrackets)) {
    const lVal = localBrackets[divId];
    if (lVal && hasBracketResult(lVal) && (!mergedBrackets[divId] || !hasBracketResult(mergedBrackets[divId]))) {
      lostLocalScored.push(divId);
    }
  }
  if (lostLocalScored.length >= 3) {
    for (const divId of lostLocalScored) {
      mergedBrackets[divId] = localBrackets[divId];
      if (Number(localBTs[divId]) > 0) mergedBracketUpdatedAt[divId] = Number(localBTs[divId]);
    }
  }

  // Per-division court assignments merge
  const localCourts = local.divisionCourts || {};
  const remoteCourts = remote.divisionCourts || {};
  const localCTs = local.courtUpdatedAt || {};
  const remoteCTs = remote.courtUpdatedAt || {};

  const mergedCourts = {};
  const mergedCourtUpdatedAt = {};
  const allCourtIds = new Set([
    ...Object.keys(localCourts),
    ...Object.keys(remoteCourts),
    ...Object.keys(localCTs),
    ...Object.keys(remoteCTs)
  ]);

  for (const divId of allCourtIds) {
    const lTs = Number(localCTs[divId]) || 0;
    const rTs = Number(remoteCTs[divId]) || 0;
    if (rTs > lTs) {
      if (remoteCourts[divId] !== undefined) mergedCourts[divId] = remoteCourts[divId];
      if (rTs > 0) mergedCourtUpdatedAt[divId] = rTs;
    } else if (lTs > rTs) {
      if (localCourts[divId] !== undefined) mergedCourts[divId] = localCourts[divId];
      if (lTs > 0) mergedCourtUpdatedAt[divId] = lTs;
    } else {
      const val = localCourts[divId] !== undefined ? localCourts[divId] : remoteCourts[divId];
      if (val !== undefined) mergedCourts[divId] = val;
      if (lTs > 0) mergedCourtUpdatedAt[divId] = lTs;
    }
  }

  // Per-division customGroupCounts merge
  const localCustomG = local.customGroupCounts || {};
  const remoteCustomG = remote.customGroupCounts || {};
  const localCG_Ts = local.customGroupCountsUpdatedAt || {};
  const remoteCG_Ts = remote.customGroupCountsUpdatedAt || {};

  const mergedCustomGroupCounts = {};
  const mergedCustomGroupCountsUpdatedAt = {};
  const allCustomGIds = new Set([
    ...Object.keys(localCustomG),
    ...Object.keys(remoteCustomG),
    ...Object.keys(localCG_Ts),
    ...Object.keys(remoteCG_Ts)
  ]);

  for (const baseId of allCustomGIds) {
    const lTs = Number(localCG_Ts[baseId]) || 0;
    const rTs = Number(remoteCG_Ts[baseId]) || 0;
    if (rTs > lTs) {
      if (Number(remoteCustomG[baseId]) > 0) mergedCustomGroupCounts[baseId] = Number(remoteCustomG[baseId]);
      if (rTs > 0) mergedCustomGroupCountsUpdatedAt[baseId] = rTs;
    } else if (lTs > rTs) {
      if (Number(localCustomG[baseId]) > 0) mergedCustomGroupCounts[baseId] = Number(localCustomG[baseId]);
      if (lTs > 0) mergedCustomGroupCountsUpdatedAt[baseId] = lTs;
    } else {
      const val = Number(localCustomG[baseId]) || Number(remoteCustomG[baseId]) || 0;
      if (val > 0) mergedCustomGroupCounts[baseId] = val;
      if (lTs > 0) mergedCustomGroupCountsUpdatedAt[baseId] = lTs;
    }
  }

  // Settings merge
  const localSetTs = Number(local.settingsUpdatedAt) || 0;
  const remoteSetTs = Number(remote.settingsUpdatedAt) || 0;
  const useRemoteSettings = remoteSetTs > localSetTs;

  const merged = {
    competitors,
    brackets: mergedBrackets,
    divisionCourts: mergedCourts,
    customGroupCounts: mergedCustomGroupCounts,
    totalCourts: useRemoteSettings && remote.totalCourts ? Number(remote.totalCourts) : (Number(local.totalCourts) || 4),
    tournamentMode: useRemoteSettings && remote.tournamentMode ? remote.tournamentMode : (local.tournamentMode || 'official'),
    resetAt: Math.max(localResetAt, remoteResetAt),
    competitorsUpdatedAt,
    bracketUpdatedAt: mergedBracketUpdatedAt,
    courtUpdatedAt: mergedCourtUpdatedAt,
    customGroupCountsUpdatedAt: mergedCustomGroupCountsUpdatedAt,
    settingsUpdatedAt: Math.max(localSetTs, remoteSetTs)
  };

  return { merged, changed: !statesDeepEqual(local, merged) };
}

export function ensureUniqueCompetitors(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  let changed = false;
  const out = list.map((c, idx) => {
    if (!c || typeof c !== 'object') return c;
    const rawId = typeof c.id === 'string' ? c.id.trim() : (c.id !== undefined && c.id !== null ? String(c.id).trim() : '');
    if (rawId && !seen.has(rawId)) {
      seen.add(rawId);
      if (rawId === c.id) return c;
      changed = true;
      return { ...c, id: rawId };
    }
    changed = true;
    let uniqueId = '';
    do {
      uniqueId = `c_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 8)}`;
    } while (seen.has(uniqueId));
    seen.add(uniqueId);
    return { ...c, id: uniqueId };
  });
  return changed ? out : list;
}

export function normalizeStateShape(raw) {
  return {
    competitors: ensureUniqueCompetitors(Array.isArray(raw?.competitors) ? raw.competitors : []),
    brackets: raw?.brackets && typeof raw.brackets === 'object' ? raw.brackets : {},
    divisionCourts: raw?.divisionCourts && typeof raw.divisionCourts === 'object' ? raw.divisionCourts : {},
    customGroupCounts: raw?.customGroupCounts && typeof raw.customGroupCounts === 'object' ? raw.customGroupCounts : {},
    totalCourts: Number(raw?.totalCourts) || 4,
    tournamentMode: raw?.tournamentMode || 'official',
    resetAt: Number(raw?.resetAt) || 0,
    competitorsUpdatedAt: Number(raw?.competitorsUpdatedAt) || 0,
    bracketUpdatedAt: raw?.bracketUpdatedAt && typeof raw.bracketUpdatedAt === 'object' ? raw.bracketUpdatedAt : {},
    courtUpdatedAt: raw?.courtUpdatedAt && typeof raw.courtUpdatedAt === 'object' ? raw.courtUpdatedAt : {},
    customGroupCountsUpdatedAt: raw?.customGroupCountsUpdatedAt && typeof raw.customGroupCountsUpdatedAt === 'object'
      ? raw.customGroupCountsUpdatedAt
      : {},
    settingsUpdatedAt: Number(raw?.settingsUpdatedAt) || 0
  };
}

export function statesDeepEqual(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function canUseServerSync() {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'http:' || window.location.protocol === 'https:';
}

function shouldBridgeLocalEvtMgr() {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname, port } = window.location;
  return protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1') && port !== '3000';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function pullSyncState(roomId, sinceVersion = 0, sinceTs = 0) {
  if (!canUseServerSync()) {
    return { available: false, reason: 'offline-protocol' };
  }
  const cleanRoom = sanitizeRoomId(roomId);
  const url = `/api/live-sync?room=${encodeURIComponent(cleanRoom)}&since=${encodeURIComponent(String(sinceVersion || 0))}&sinceTs=${encodeURIComponent(String(sinceTs || 0))}`;

  try {
    const resp = await fetchWithTimeout(url, { method: 'GET', cache: 'no-store' });
    const contentType = resp.headers.get('content-type') || '';
    if (!resp.ok || !contentType.includes('application/json')) {
      return { available: false, status: resp.status };
    }
    const data = await resp.json();
    if (!data || data.ok === false) {
      return { available: false, error: data?.error || 'Invalid response' };
    }
    return {
      available: true,
      room: data.room || cleanRoom,
      version: Number(data.version) || 0,
      updatedAt: Number(data.updatedAt) || 0,
      updatedBy: data.updatedBy || null,
      storageMode: data.storageMode || 'relay',
      unchanged: Boolean(data.unchanged),
      state: data.state || null
    };
  } catch (err) {
    return { available: false, error: err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network') };
  }
}

export async function pushSyncState(roomId, clientId, state, version = 0) {
  if (!canUseServerSync()) {
    return { available: false, reason: 'offline-protocol' };
  }
  const cleanRoom = sanitizeRoomId(roomId);
  const isClearAll = Boolean(
    Number(state?.resetAt) > 0 &&
    Array.isArray(state?.competitors) &&
    state.competitors.length === 0 &&
    Object.keys(state?.brackets || {}).length === 0
  );
  const payload = {
    room: cleanRoom,
    clientId,
    version,
    updatedAt: Date.now(),
    state,
    clearAll: isClearAll,
    // Keep flat fields for legacy EvtMgr listeners
    competitors: state.competitors,
    brackets: state.brackets,
    divisionCourts: state.divisionCourts
  };

  // Optional local EvtMgr bridge ONLY on local http://localhost (never from HTTPS production!)
  if (shouldBridgeLocalEvtMgr()) {
    fetchWithTimeout('http://localhost:3000/api/live-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 3000).catch(() => {});
  }

  try {
    const resp = await fetchWithTimeout(`/api/live-sync?room=${encodeURIComponent(cleanRoom)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!resp.ok || !contentType.includes('application/json')) {
      return { available: false, status: resp.status };
    }
    const data = await resp.json();
    if (!data || data.ok === false) {
      return { available: false, error: data?.error || 'Push failed' };
    }
    return {
      available: true,
      room: data.room || cleanRoom,
      version: Number(data.version) || 0,
      updatedAt: Number(data.updatedAt) || 0,
      storageMode: data.storageMode || 'relay',
      state: data.state || null
    };
  } catch (err) {
    return { available: false, error: err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network') };
  }
}

export function loadRoomFromLocalStorage(roomId) {
  const cleanRoom = sanitizeRoomId(roomId);
  try {
    if (cleanRoom === 'default') {
      const initialized = localStorage.getItem('tkd_initialized_v3') === '1';
      const savedComps = localStorage.getItem('tkd_competitors_v3');
      const savedBrackets = localStorage.getItem('tkd_brackets_v3');
      const savedCourts = localStorage.getItem('tkd_division_courts_v1');
      const savedTotalCourts = localStorage.getItem('tkd_total_courts_v1');
      const savedMode = localStorage.getItem('tkd_tournament_mode_v1');
      const savedMeta = localStorage.getItem('tkd_sync_meta_v3');

      if (!initialized && !savedComps && !savedBrackets) {
        return null;
      }

      const meta = savedMeta ? JSON.parse(savedMeta) : {};
      return normalizeStateShape({
        competitors: savedComps ? JSON.parse(savedComps) : [],
        brackets: savedBrackets ? JSON.parse(savedBrackets) : {},
        divisionCourts: savedCourts ? JSON.parse(savedCourts) : {},
        totalCourts: savedTotalCourts ? Number(savedTotalCourts) : 4,
        tournamentMode: savedMode || 'official',
        ...meta
      });
    } else {
      const raw = localStorage.getItem(`tkd_room_${cleanRoom}_state_v1`);
      if (!raw) return null;
      return normalizeStateShape(JSON.parse(raw));
    }
  } catch {
    return null;
  }
}

export function saveRoomToLocalStorage(roomId, state) {
  const cleanRoom = sanitizeRoomId(roomId);
  const norm = normalizeStateShape(state);
  try {
    if (cleanRoom === 'default') {
      localStorage.setItem('tkd_initialized_v3', '1');
      const compStr = JSON.stringify(norm.competitors);
      if (localStorage.getItem('tkd_competitors_v3') !== compStr) {
        localStorage.setItem('tkd_competitors_v3', compStr);
        localStorage.setItem('tkd_competitors_v1', compStr);
      }
      const brkStr = JSON.stringify(norm.brackets);
      if (localStorage.getItem('tkd_brackets_v3') !== brkStr) {
        localStorage.setItem('tkd_brackets_v3', brkStr);
        localStorage.setItem('tkd_match_updated', Date.now().toString());
      }
      localStorage.setItem('tkd_division_courts_v1', JSON.stringify(norm.divisionCourts));
      localStorage.setItem('tkd_total_courts_v1', String(norm.totalCourts));
      localStorage.setItem('tkd_tournament_mode_v1', norm.tournamentMode);
      localStorage.setItem('tkd_sync_meta_v3', JSON.stringify({
        resetAt: norm.resetAt,
        competitorsUpdatedAt: norm.competitorsUpdatedAt,
        bracketUpdatedAt: norm.bracketUpdatedAt,
        courtUpdatedAt: norm.courtUpdatedAt,
        customGroupCounts: norm.customGroupCounts,
        customGroupCountsUpdatedAt: norm.customGroupCountsUpdatedAt,
        settingsUpdatedAt: norm.settingsUpdatedAt
      }));
    } else {
      localStorage.setItem(`tkd_room_${cleanRoom}_state_v1`, JSON.stringify(norm));
    }
    return true;
  } catch (err) {
    console.warn('Failed to save to localStorage (quota or privacy mode):', err);
    return false;
  }
}
