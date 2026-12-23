import kyorixLogo from './assets/kyorix-logo.png';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import CompetitorList from './components/CompetitorList';
import BracketView from './components/BracketView';
import ResultsView from './components/ResultsView';
import AddPlayersModal from './components/AddPlayersModal';
import ManageBracketPlayersModal from './components/ManageBracketPlayersModal';
import AccessGateScreen from './components/AccessGateScreen';
import AdminAccessPanel from './components/AdminAccessPanel';
import {
  generateBracket,
  insertCompetitorsIntoBracket,
  hasRealCompletedMatches,
  placeCompetitorInBracket,
  swapOrMoveCompetitorInBracket,
  removeCompetitorFromBracket,
  swapCompetitorsAcrossBrackets,
  replaceCompetitorInBracket,
  reconcileDivisionBracket
} from './utils/bracketBuilder';
import {
  getCompetitorDivision,
  EVENT_TYPES,
  splitIntoBalancedGroups,
  buildGroup4Pools,
  AGE_ORDER_MAP
} from './data/tournamentCategories';
import { exportTournamentJson, exportAllBracketsPdf } from './utils/downloadUtils';
import {
  loadStoredAccessSession,
  saveStoredAccessSession,
  clearStoredAccessSession,
  verifyAccessKey,
  heartbeatAccessKey,
  formatRemainingDuration
} from './services/accessService';
import {
  getClientId,
  getInitialRoomId,
  persistRoomId,
  buildRoomShareUrl,
  mergeTournamentState,
  normalizeStateShape,
  statesDeepEqual,
  pullSyncState,
  pushSyncState,
  loadRoomFromLocalStorage,
  saveRoomToLocalStorage,
  ensureUniqueCompetitors
} from './utils/syncEngine';
import './App.css';

function isEmbeddedEvtMgr() {
  if (typeof window === 'undefined') return false;
  try {
    const host = (window.location.hostname || '').toLowerCase();
    const path = window.location.pathname || '';
    if (host.includes('tkdfixture')) return false;
    if (/\/draws-app(\/|$)/i.test(path)) return true;
    if (window.location.protocol === 'file:' && /draws-app/i.test(path)) return true;
  } catch {
    // ignore
  }
  return false;
}

const DEMO_COMPETITOR_NAME_SET = new Set([
  'lee dae-hoon', 'alexei denisenko', 'joel gonzalez', 'servet tazegul', 'ahmad abughaush',
  'jade jones', 'eva calvo', 'hedaya malak', 'kimia alizadeh', 'marc-andre', 'park tae-joon',
  "vito dell'aquila", 'cheick sallah cisse', 'lutalo muhammad', 'milad beigi', 'albert gaun',
  'aarav gupta', 'reyansh sharma', 'vivaan jain', 'atharv joshi',
  'ananya singh', 'diya verma', 'myra patel', 'kavya nair',
  'kabir rao', 'aditya mehta', 'rohan kapoor', 'arjun reddy',
  'aryan & ishita', 'rishi & tanvi', 'dhruv & meera',
  'chen wei', 'yuki saito', 'alex miller', 'ryan clark', 'liam davis',
  'elena rostova', 'clara martin', 'maria rossi',
  'david kim', 'kenji sato', 'lucas silva', 'chloe dupont', 'anna schmidt', 'sophie brown',
  'tyler vance', 'leo sparks', 'mason reed', 'jordan lee', 'sam rivera', 'taylor swift'
]);

function isDemoSeedCompetitor(c) {
  if (!c) return false;
  const id = String(c.id || '').trim().toLowerCase();
  const athId = String(c.athleteId || '').trim().toLowerCase();
  const name = String(c.name || '').trim().toLowerCase();
  if (/^dasara_\d+$/i.test(id) || /^ind-5600\d+$/i.test(athId)) return true;
  if (/^c\d+$/i.test(id) || /^(kf|pm|sk|brk|vt|g4)_/i.test(id) || /^c_large_/i.test(id)) return true;
  if (/^ath-demo-/i.test(id) || /^ath-1082/i.test(athId) || id === 'ath-405901' || athId === 'ath-405901') return true;
  if (DEMO_COMPETITOR_NAME_SET.has(name)) return true;
  return false;
}

function stripDemoDataFromState(rawState) {
  const norm = normalizeStateShape(rawState);
  const realCompetitors = norm.competitors.filter(c => !isDemoSeedCompetitor(c));
  if (realCompetitors.length === norm.competitors.length) {
    return { state: norm, stripped: false };
  }

  const realIdSet = new Set(realCompetitors.map(c => c.id).filter(Boolean));
  const cleanedBrackets = {};
  const cleanedBracketTs = {};
  Object.entries(norm.brackets || {}).forEach(([divId, rounds]) => {
    if (!Array.isArray(rounds)) return;
    let hasDemo = false;
    let hasReal = false;
    rounds.forEach(round => {
      if (!Array.isArray(round)) return;
      round.forEach(m => {
        if (m?.p1) {
          if (isDemoSeedCompetitor(m.p1)) hasDemo = true;
          else if (realIdSet.has(m.p1.id)) hasReal = true;
        }
        if (m?.p2) {
          if (isDemoSeedCompetitor(m.p2)) hasDemo = true;
          else if (realIdSet.has(m.p2.id)) hasReal = true;
        }
      });
    });
    if (!hasDemo || hasReal) {
      cleanedBrackets[divId] = rounds;
      if (norm.bracketUpdatedAt?.[divId]) {
        cleanedBracketTs[divId] = norm.bracketUpdatedAt[divId];
      }
    }
  });

  return {
    stripped: true,
    state: normalizeStateShape({
      ...norm,
      competitors: realCompetitors,
      brackets: cleanedBrackets,
      bracketUpdatedAt: cleanedBracketTs
    })
  };
}

function computeDivisionsMap(competitorsList, mode, customGroupCountsMap) {
  const baseDivs = {};
  (competitorsList || []).forEach(c => {
    const {
      divId,
      divName,
      event: compEvent,
      categoryType: compTier,
      gender: compGender,
      ageCategory: compAge,
      subCategory: compSubCat,
      weightClass: compWeight
    } = getCompetitorDivision(c);
    if (!baseDivs[divId]) {
      baseDivs[divId] = {
        id: divId,
        baseDivId: divId,
        name: divName,
        event: compEvent,
        categoryType: compTier,
        gender: compGender || 'Male',
        ageCategory: compAge || 'Senior',
        subCategory: compSubCat || 'Individual',
        weightClass: compWeight || '',
        count: 0,
        competitors: []
      };
    }
    baseDivs[divId].count++;
    baseDivs[divId].competitors.push(c);
  });

  if (mode !== 'group4') {
    return { baseDivs, divisions: baseDivs };
  }

  const groupedDivs = {};
  Object.values(baseDivs).forEach(div => {
    const minGroupCount = Number(customGroupCountsMap?.[div.id]) || 0;
    const { pools, usesManualGroups } = buildGroup4Pools(div.competitors, 4, minGroupCount);
    if (pools.length <= 1) {
      groupedDivs[div.id] = {
        ...div,
        groupIndex: 1,
        totalGroups: 1,
        usesManualGroups
      };
      return;
    }
    pools.forEach(pool => {
      const gId = `${div.id}_g${pool.groupIndex}`;
      groupedDivs[gId] = {
        id: gId,
        baseDivId: div.id,
        groupIndex: pool.groupIndex,
        totalGroups: pools.length,
        usesManualGroups,
        name: `${div.name} (Group ${pool.groupIndex})`,
        event: div.event,
        categoryType: div.categoryType,
        gender: div.gender,
        ageCategory: div.ageCategory,
        subCategory: div.subCategory,
        weightClass: div.weightClass,
        count: pool.competitors.length,
        competitors: pool.competitors
      };
    });
  });

  return { baseDivs, divisions: groupedDivs };
}

function reconcileBracketsWithDivisions(baseDivs, divisionsMap, bracketsMap, bracketUpdatedAtMap, mode, now) {
  const nextBrackets = { ...(bracketsMap || {}) };
  const nextUpdatedAt = { ...(bracketUpdatedAtMap || {}) };
  let changed = false;

  // First handle collapsed or orphaned brackets
  for (const bId of Object.keys(nextBrackets)) {
    if (bId.endsWith('_repechage')) {
      const baseKey = bId.slice(0, -'_repechage'.length);
      if (!divisionsMap[baseKey] && !baseDivs[baseKey]) {
        delete nextBrackets[bId];
        changed = true;
      }
      continue;
    }

    if (divisionsMap[bId]) continue;

    const grpMatch = bId.match(/^(.*)_g\d+$/);
    const rootId = grpMatch ? grpMatch[1] : bId;

    // If category has 0 athletes total or its Group-4 pool vanished/collapsed, migrate or clean up
    if (!baseDivs[rootId]) {
      delete nextBrackets[bId];
      nextUpdatedAt[bId] = now;
      changed = true;
    } else if (mode === 'group4' && grpMatch) {
      if (bId === `${rootId}_g1` && divisionsMap[rootId] && !nextBrackets[rootId]) {
        nextBrackets[rootId] = nextBrackets[bId];
        nextUpdatedAt[rootId] = now;
      }
      delete nextBrackets[bId];
      nextUpdatedAt[bId] = now;
      changed = true;
    } else if (mode === 'group4' && !grpMatch && divisionsMap[`${rootId}_g1`] && !nextBrackets[`${rootId}_g1`]) {
      nextBrackets[`${rootId}_g1`] = nextBrackets[bId];
      nextUpdatedAt[`${rootId}_g1`] = now;
      delete nextBrackets[bId];
      nextUpdatedAt[bId] = now;
      changed = true;
    }
  }

  // Reconcile every active division that has a generated bracket against its exact athlete roster
  for (const divId of Object.keys(divisionsMap)) {
    const div = divisionsMap[divId];
    const existing = nextBrackets[divId];
    if (!Array.isArray(existing) || existing.length === 0) continue;

    if (div.count === 0) {
      delete nextBrackets[divId];
      delete nextBrackets[divId + '_repechage'];
      nextUpdatedAt[divId] = now;
      changed = true;
      continue;
    }

    const rec = reconcileDivisionBracket(existing, div.competitors);
    if (rec.changed) {
      changed = true;
      nextUpdatedAt[divId] = now;
      if (Array.isArray(rec.rounds) && rec.rounds.length > 0) {
        nextBrackets[divId] = rec.rounds;
      } else {
        delete nextBrackets[divId];
      }
    }
  }

  return { changed, brackets: nextBrackets, bracketUpdatedAt: nextUpdatedAt };
}

function buildSeedState(roomId) {
  const existing = loadRoomFromLocalStorage(roomId);
  if (existing) {
    const { state, stripped } = stripDemoDataFromState(existing);
    if (stripped) {
      saveRoomToLocalStorage(roomId, state);
    }
    return state;
  }
  const empty = normalizeStateShape({
    competitors: [],
    brackets: {},
    divisionCourts: {},
    customGroupCounts: {},
    totalCourts: 4,
    tournamentMode: 'official',
    resetAt: 0,
    competitorsUpdatedAt: 0,
    bracketUpdatedAt: {},
    courtUpdatedAt: {},
    customGroupCountsUpdatedAt: {},
    settingsUpdatedAt: 0
  });
  saveRoomToLocalStorage(roomId, empty);
  return empty;
}

function getLatestStateTimestamp(state) {
  if (!state) return 0;
  let maxTs = Math.max(
    Number(state.resetAt) || 0,
    Number(state.competitorsUpdatedAt) || 0,
    Number(state.settingsUpdatedAt) || 0
  );
  for (const ts of Object.values(state.bracketUpdatedAt || {})) {
    if (Number(ts) > maxTs) maxTs = Number(ts);
  }
  for (const ts of Object.values(state.courtUpdatedAt || {})) {
    if (Number(ts) > maxTs) maxTs = Number(ts);
  }
  for (const ts of Object.values(state.customGroupCountsUpdatedAt || {})) {
    if (Number(ts) > maxTs) maxTs = Number(ts);
  }
  return maxTs;
}

function FixturesWorkspace({
  accessSession,
  accessRemainingMs,
  isExpiringSoon,
  accessOfflineNotice,
  onSwitchKey
}) {
  const clientIdRef = useRef(getClientId());
  const [roomId, setRoomId] = useState(() => getInitialRoomId());
  const [tournamentState, setTournamentState] = useState(() => buildSeedState(getInitialRoomId()));

  const embeddedMode = isEmbeddedEvtMgr();
  // Sync UI state
  const [syncStatus, setSyncStatus] = useState(() => (embeddedMode ? 'synced' : 'syncing')); // 'synced' | 'syncing' | 'local' | 'error'
  const [syncStorageMode, setSyncStorageMode] = useState('relay'); // 'kv' | 'relay' | 'local'
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [roomInput, setRoomInput] = useState(roomId);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Sync Refs (avoid stale closures and echo loops)
  const stateRef = useRef(tournamentState);
  stateRef.current = tournamentState;
  const serverVersionRef = useRef(0);
  const serverUpdatedAtRef = useRef(0);
  const hasPendingPushRef = useRef(false);
  const pushTimerRef = useRef(null);
  const localSaveTimerRef = useRef(null);
  const isPushingRef = useRef(false);
  const broadcastRef = useRef(null);

  const { competitors, brackets, divisionCourts, customGroupCounts = {}, totalCourts, tournamentMode } = tournamentState;

  const [activeTab, setActiveTab] = useState('brackets');
  const [regenerateToast, setRegenerateToast] = useState(null);
  const [pdfExportMode, setPdfExportMode] = useState(null); // null | 'all' | 'filtered' | divId
  const [addPlayersModalDivId, setAddPlayersModalDivId] = useState('');
  const [managePlayersModalDivId, setManagePlayersModalDivId] = useState('');
  const [dragTargetGroupId, setDragTargetGroupId] = useState('');
  const [groupShiftMode, setGroupShiftMode] = useState(false);
  const [groupShiftSource, setGroupShiftSource] = useState(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState('');

  // Filter state for Divisions tab and Brackets tab (auto-follows tournamentMode: Official=Regular, Group-4=Freshers)
  const [divFilterTier, setDivFilterTier] = useState(() => (tournamentMode === 'group4' ? 'Freshers' : 'Regular')); // 'all' | 'Regular' | 'Freshers'
  const [divFilterEvent, setDivFilterEvent] = useState('all'); // 'all' | Event Name
  const [divFilterSubCategory, setDivFilterSubCategory] = useState('all'); // 'all' | SubCategory / Format
  const [divFilterAge, setDivFilterAge] = useState('all'); // 'all' | Age Division
  const [divFilterGender, setDivFilterGender] = useState('all'); // 'all' | Gender
  const prevTournamentModeRef = useRef(tournamentMode);

  useEffect(() => {
    setGroupShiftMode(false);
    setGroupShiftSource(null);
  }, [activeTab, tournamentMode]);

  useEffect(() => {
    if (prevTournamentModeRef.current !== tournamentMode) {
      prevTournamentModeRef.current = tournamentMode;
      setDivFilterTier(tournamentMode === 'group4' ? 'Freshers' : 'Regular');
    }
  }, [tournamentMode]);

  // Broadcast to same-device tabs & parent/opener frames (deferring synchronous localStorage stringify)
  const broadcastLocalUpdate = useCallback((nextState, targetRoom) => {
    clearTimeout(localSaveTimerRef.current);
    localSaveTimerRef.current = setTimeout(() => {
      saveRoomToLocalStorage(targetRoom, stateRef.current);
    }, 120);

    if (broadcastRef.current) {
      try {
        broadcastRef.current.postMessage({
          type: 'TKD_SYNC_STATE',
          room: targetRoom,
          clientId: clientIdRef.current,
          state: nextState
        });
      } catch {
        // ignore
      }
    }

    if (typeof window !== 'undefined') {
      const isClearState = Boolean(
        Number(nextState.resetAt) > 0 &&
        Array.isArray(nextState.competitors) &&
        nextState.competitors.length === 0 &&
        Object.keys(nextState.brackets || {}).length === 0
      );
      const payload = {
        type: 'TKD_DRAWS_UPDATED',
        room: targetRoom,
        clearAll: isClearState,
        competitors: nextState.competitors,
        brackets: nextState.brackets,
        courts: nextState.divisionCourts
      };
      if (window.parent && window.parent !== window) {
        try { window.parent.postMessage(payload, '*'); } catch { /* ignore */ }
      }
      if (window.opener && !window.opener.closed) {
        try { window.opener.postMessage(payload, '*'); } catch { /* ignore */ }
      }
    }
  }, []);

  // Push local changes to server sync endpoint
  const flushPushToServer = useCallback(async (targetRoom = roomId) => {
    if (isPushingRef.current) return;
    isPushingRef.current = true;
    hasPendingPushRef.current = false;
    setSyncStatus('syncing');

    try {
      const result = await pushSyncState(
        targetRoom,
        clientIdRef.current,
        stateRef.current,
        serverVersionRef.current
      );

      if (!result.available) {
        setSyncStatus('local');
        setSyncStorageMode('local');
        hasPendingPushRef.current = true;
        return;
      }

      serverVersionRef.current = Math.max(serverVersionRef.current, result.version || 0);
      serverUpdatedAtRef.current = result.updatedAt || serverUpdatedAtRef.current;
      setSyncStorageMode(result.storageMode || 'relay');
      setSyncStatus('synced');
      setLastSyncedAt(Date.now());

      // If another device wrote to another division concurrently, adopt the merged result
      if (result.state) {
        const { merged, changed } = mergeTournamentState(stateRef.current, result.state);
        if (changed) {
          stateRef.current = merged;
          setTournamentState(merged);
          saveRoomToLocalStorage(targetRoom, merged);
        }
      }
    } finally {
      isPushingRef.current = false;
      // If more local edits happened while pushing, schedule another push
      if (hasPendingPushRef.current && navigator.onLine !== false) {
        clearTimeout(pushTimerRef.current);
        pushTimerRef.current = setTimeout(() => {
          flushPushToServer(targetRoom);
        }, 350);
      }
    }
  }, [roomId]);

  const scheduleServerPush = useCallback((targetRoom = roomId, immediate = false) => {
    hasPendingPushRef.current = true;
    clearTimeout(pushTimerRef.current);
    if (immediate) {
      flushPushToServer(targetRoom);
    } else {
      pushTimerRef.current = setTimeout(() => {
        flushPushToServer(targetRoom);
      }, 650);
    }
  }, [roomId, flushPushToServer]);

  // Apply a local state mutation with automatic timestamping + local broadcast + server push
  const applyLocalMutation = useCallback((updater, { immediatePush = false } = {}) => {
    const next = normalizeStateShape(updater(stateRef.current));
    stateRef.current = next;
    setTournamentState(next);
    broadcastLocalUpdate(next, roomId);
    if (!isEmbeddedEvtMgr()) {
      scheduleServerPush(roomId, immediatePush);
    }
  }, [roomId, broadcastLocalUpdate, scheduleServerPush]);

  // Pull from server and merge without echoing back
  const pullFromServer = useCallback(async (targetRoom = roomId, forceFull = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSyncStatus('local');
      return;
    }

    const since = forceFull ? 0 : serverVersionRef.current;
    const sinceTs = forceFull ? 0 : serverUpdatedAtRef.current;
    const result = await pullSyncState(targetRoom, since, sinceTs);

    if (!result.available) {
      setSyncStatus('local');
      setSyncStorageMode('local');
      return;
    }

    setSyncStorageMode(result.storageMode || 'relay');

    // Cold server or brand-new room: hydrate server if this device has real edits
    if (result.version === 0 || !result.state) {
      if (getLatestStateTimestamp(stateRef.current) > 0 || hasPendingPushRef.current) {
        await flushPushToServer(targetRoom);
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      }
      return;
    }

    serverVersionRef.current = result.version || 0;
    serverUpdatedAtRef.current = result.updatedAt || 0;
    setSyncStatus('synced');
    setLastSyncedAt(Date.now());

    if (result.unchanged || !result.state) {
      return;
    }

    // Ignore echoes of our own last write if nothing changed
    const { merged, changed } = mergeTournamentState(stateRef.current, result.state);
    if (changed) {
      stateRef.current = merged;
      setTournamentState(merged);
      saveRoomToLocalStorage(targetRoom, merged);
    }

    // If our local state had offline edits not yet on the server, push the merged result back
    const hasLocalEdits = getLatestStateTimestamp(stateRef.current) > 0;
    const differsFromServer = !statesDeepEqual(stateRef.current, normalizeStateShape(result.state));
    if ((hasLocalEdits && differsFromServer) || hasPendingPushRef.current) {
      scheduleServerPush(targetRoom, false);
    }
  }, [roomId, flushPushToServer, scheduleServerPush]);

  // Setup BroadcastChannel, storage listener, iframe postMessage, and polling loop per roomId
  useEffect(() => {
    serverVersionRef.current = 0;
    serverUpdatedAtRef.current = 0;
    setRoomInput(roomId);

    // 1. BroadcastChannel for instant multi-tab sync on same device
    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(`tkd_fixtures_sync_v2_${roomId}`);
      broadcastRef.current = bc;
      bc.onmessage = (event) => {
        const msg = event?.data;
        if (!msg || msg.type !== 'TKD_SYNC_STATE' || msg.room !== roomId) return;
        if (msg.clientId === clientIdRef.current) return;
        const { merged, changed } = mergeTournamentState(stateRef.current, msg.state);
        if (changed) {
          stateRef.current = merged;
          setTournamentState(merged);
        }
      };
    }

    // 2. Fallback localStorage & postMessage listeners (same-device & EvtMgr iframe)
    const reloadFromLocal = (incomingPayload = null) => {
      if (isEmbeddedEvtMgr() && incomingPayload) {
        const now = Date.now();
        const prev = stateRef.current;
        const nextComps = Array.isArray(incomingPayload.competitors)
          ? incomingPayload.competitors.filter(c => !isDemoSeedCompetitor(c))
          : null;
        const nextBrks = (incomingPayload.brackets && typeof incomingPayload.brackets === 'object')
          ? incomingPayload.brackets
          : null;
        const nextCourts = (incomingPayload.courts && typeof incomingPayload.courts === 'object')
          ? incomingPayload.courts
          : null;
        const candidate = normalizeStateShape({
          ...prev,
          competitors: nextComps !== null ? nextComps : prev.competitors,
          brackets: nextBrks !== null ? nextBrks : prev.brackets,
          divisionCourts: nextCourts !== null ? nextCourts : prev.divisionCourts,
          competitorsUpdatedAt: nextComps !== null ? now : prev.competitorsUpdatedAt
        });
        if (!statesDeepEqual(prev, candidate)) {
          saveRoomToLocalStorage(roomId, candidate);
          stateRef.current = candidate;
          setTournamentState(candidate);
        }
        return;
      }

      const rawStored = loadRoomFromLocalStorage(roomId);
      if (!rawStored) return;
      const { state: stored } = stripDemoDataFromState(rawStored);
      if (isEmbeddedEvtMgr()) {
        if (!statesDeepEqual(stateRef.current, stored)) {
          stateRef.current = stored;
          setTournamentState(stored);
        }
        return;
      }
      const { merged, changed } = mergeTournamentState(stateRef.current, stored);
      if (changed) {
        stateRef.current = merged;
        setTournamentState(merged);
      }
    };

    const handleMessage = (e) => {
      if (!e || !e.data) return;
      if (e.data.type === 'TKD_CLEAR_ALL_DATA' || e.data.clearAll === true) {
        const now = Date.now();
        const cleared = normalizeStateShape({
          ...stateRef.current,
          competitors: [],
          brackets: {},
          divisionCourts: {},
          resetAt: now,
          competitorsUpdatedAt: now,
          bracketUpdatedAt: {},
          courtUpdatedAt: {},
          settingsUpdatedAt: now
        });
        saveRoomToLocalStorage(roomId, cleared);
        stateRef.current = cleared;
        setTournamentState(cleared);
        setSelectedDivisionId('');
        return;
      }
      if (e.data.type === 'TKD_RELOAD_BRACKETS' || e.data.type === 'TKD_SYNC_ROSTER' || e.data.type === 'TKD_DRAWS_RELOAD') {
        reloadFromLocal(e.data);
        if (!isEmbeddedEvtMgr()) {
          pullFromServer(roomId, true);
        }
      }
    };

    const handleStorageEvent = (e) => {
      if (!e || !e.key) return;
      const relevant =
        e.key === 'tkd_competitors_v3' ||
        e.key === 'tkd_brackets_v3' ||
        e.key === 'tkd_tournament_mode_v1' ||
        e.key === 'tkd_division_courts_v1' ||
        e.key === 'tkd_total_courts_v1' ||
        e.key === 'tkd_sync_meta_v3' ||
        e.key === 'tkd_match_updated' ||
        e.key === `tkd_room_${roomId}_state_v1`;
      if (relevant) {
        reloadFromLocal();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        if (isEmbeddedEvtMgr()) {
          reloadFromLocal();
        } else {
          pullFromServer(roomId, false);
        }
      }
    };

    const handleOnline = () => {
      if (isEmbeddedEvtMgr()) return;
      if (hasPendingPushRef.current) {
        flushPushToServer(roomId);
      } else {
        pullFromServer(roomId, true);
      }
    };

    const handleOffline = () => {
      setSyncStatus('local');
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorageEvent);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const isEmbedded = isEmbeddedEvtMgr();
    let pollInterval = null;
    if (!isEmbedded) {
      // 3. Initial pull on mount / room switch (standalone mode only; EvtMgr hosts sync when embedded)
      pullFromServer(roomId, true);

      // 4. Periodic live sync poll (every 15s when visible; server checks tiny meta ETag first)
      pollInterval = setInterval(() => {
        if (document.visibilityState === 'visible' && !isPushingRef.current) {
          pullFromServer(roomId, false);
        }
      }, 15000);
    } else {
      setSyncStatus('synced');
    }

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      clearTimeout(pushTimerRef.current);
      if (bc) {
        bc.close();
        if (broadcastRef.current === bc) broadcastRef.current = null;
      }
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorageEvent);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [roomId, pullFromServer, flushPushToServer]);

  // Wrapped setters passed to children (automatically stamp timestamps, enforce unique IDs, reconcile deleted/edited athletes & trigger sync)
  const setCompetitors = useCallback((updater) => {
    const now = Date.now();
    applyLocalMutation(prev => {
      const rawNext = typeof updater === 'function' ? updater(prev.competitors) : updater;
      const nextComps = ensureUniqueCompetitors(Array.isArray(rawNext) ? rawNext : []);
      const prevIds = new Set((prev.competitors || []).map(c => c?.id).filter(Boolean));
      const nextIds = new Set(nextComps.map(c => c?.id).filter(Boolean));
      const hasDeletions = [...prevIds].some(id => !nextIds.has(id));

      if (!hasDeletions && (prev.competitors || []).length === nextComps.length) {
        return {
          ...prev,
          competitors: nextComps,
          competitorsUpdatedAt: now
        };
      }

      const { baseDivs: nextBaseDivs, divisions: nextDivs } = computeDivisionsMap(
        nextComps,
        prev.tournamentMode,
        prev.customGroupCounts
      );

      // Clean customGroupCounts for emptied categories
      const nextCustomCounts = { ...(prev.customGroupCounts || {}) };
      const nextCustomCountsTs = { ...(prev.customGroupCountsUpdatedAt || {}) };
      for (const bId of Object.keys(nextCustomCounts)) {
        if (!nextBaseDivs[bId]) {
          delete nextCustomCounts[bId];
          nextCustomCountsTs[bId] = now;
        }
      }

      const { changed: recChanged, brackets: reconciledBrackets, bracketUpdatedAt: reconciledTs } = reconcileBracketsWithDivisions(
        nextBaseDivs,
        nextDivs,
        prev.brackets,
        prev.bracketUpdatedAt,
        prev.tournamentMode,
        now
      );

      return {
        ...prev,
        competitors: nextComps,
        competitorsUpdatedAt: now,
        brackets: recChanged ? reconciledBrackets : prev.brackets,
        bracketUpdatedAt: recChanged ? reconciledTs : prev.bracketUpdatedAt,
        customGroupCounts: nextCustomCounts,
        customGroupCountsUpdatedAt: nextCustomCountsTs
      };
    });
  }, [applyLocalMutation]);

  const setBrackets = useCallback((updater) => {
    const now = Date.now();
    applyLocalMutation(prev => {
      const nextBrackets = typeof updater === 'function' ? updater(prev.brackets) : updater;
      const safeNext = nextBrackets && typeof nextBrackets === 'object' ? nextBrackets : {};
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };

      const allKeys = new Set([...Object.keys(prev.brackets || {}), ...Object.keys(safeNext)]);
      for (const divId of allKeys) {
        if (prev.brackets?.[divId] !== safeNext[divId]) {
          nextBracketUpdatedAt[divId] = now;
        }
      }

      return {
        ...prev,
        brackets: safeNext,
        bracketUpdatedAt: nextBracketUpdatedAt
      };
    }, { immediatePush: false });
  }, [applyLocalMutation]);

  const setTotalCourts = useCallback((val) => {
    const now = Date.now();
    applyLocalMutation(prev => ({
      ...prev,
      totalCourts: Number(val) || 4,
      settingsUpdatedAt: now
    }));
  }, [applyLocalMutation]);

  const handleAssignCourt = useCallback((divId, courtNo) => {
    const now = Date.now();
    applyLocalMutation(prev => ({
      ...prev,
      divisionCourts: {
        ...prev.divisionCourts,
        [divId]: courtNo
      },
      courtUpdatedAt: {
        ...(prev.courtUpdatedAt || {}),
        [divId]: now
      }
    }));
  }, [applyLocalMutation]);

  const handleSetTournamentMode = useCallback((newMode) => {
    const now = Date.now();
    applyLocalMutation(prev => ({
      ...prev,
      tournamentMode: newMode,
      settingsUpdatedAt: now
    }));
    setDivFilterTier(newMode === 'group4' ? 'Freshers' : 'Regular');
  }, [applyLocalMutation]);

  // Switch multi-device sync room
  const handleSwitchRoom = (e) => {
    e.preventDefault();
    const clean = persistRoomId(roomInput);
    setRoomInput(clean);
    if (clean === roomId) {
      pullFromServer(clean, true);
      return;
    }
    const nextState = buildSeedState(clean);
    stateRef.current = nextState;
    setTournamentState(nextState);
    setRoomId(clean);
    setSelectedDivisionId('');
  };

  const handleCopySyncLink = async () => {
    const shareUrl = buildRoomShareUrl(roomId);
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2000);
    } catch {
      window.prompt('Copy this live sync link to open on other devices:', shareUrl);
    }
  };

  // Compute divisions dynamically — Strictly separating Regular and Freshers
  // In Group-4 mode, all categories (including all Freshers categories) split into max-4 pools
  const { baseDivs: baseDivisionsMap, divisions } = useMemo(
    () => computeDivisionsMap(competitors, tournamentMode, customGroupCounts),
    [competitors, tournamentMode, customGroupCounts]
  );

  // Self-heal any pre-existing or synced stale brackets so bracket names & rosters always match 1:1
  useEffect(() => {
    const now = Date.now();
    const { changed, brackets: reconciledBrackets, bracketUpdatedAt: reconciledTs } = reconcileBracketsWithDivisions(
      baseDivisionsMap,
      divisions,
      brackets,
      tournamentState.bracketUpdatedAt,
      tournamentMode,
      now
    );
    if (!changed) return;
    applyLocalMutation(prev => ({
      ...prev,
      brackets: reconciledBrackets,
      bracketUpdatedAt: reconciledTs
    }), { immediatePush: false });
  }, [baseDivisionsMap, divisions, brackets, tournamentState.bracketUpdatedAt, tournamentMode, applyLocalMutation]);

  // Cascading filter options derived from active divisions
  const tierAndEventDivs = useMemo(() => {
    return Object.values(divisions).filter(div => {
      if (divFilterTier !== 'all' && (div.categoryType || 'Regular') !== divFilterTier) return false;
      if (divFilterEvent !== 'all' && (div.event || 'Kyorugi') !== divFilterEvent) return false;
      return true;
    });
  }, [divisions, divFilterTier, divFilterEvent]);

  const availableSubCategories = useMemo(() => {
    const counts = {};
    tierAndEventDivs.forEach(d => {
      const key = d.subCategory || 'Individual';
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([value, count]) => ({ value, count }));
  }, [tierAndEventDivs]);

  const activeSubCategoryFilter = (divFilterSubCategory === 'all' || availableSubCategories.some(s => s.value === divFilterSubCategory))
    ? divFilterSubCategory
    : 'all';

  const categoryScopedDivs = useMemo(() => {
    if (activeSubCategoryFilter === 'all') return tierAndEventDivs;
    return tierAndEventDivs.filter(d => (d.subCategory || 'Individual') === activeSubCategoryFilter);
  }, [tierAndEventDivs, activeSubCategoryFilter]);

  const availableAgeDivisions = useMemo(() => {
    const counts = {};
    categoryScopedDivs.forEach(d => {
      const key = d.ageCategory || 'Senior';
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => {
        const oa = AGE_ORDER_MAP[a[0]] ?? 99;
        const ob = AGE_ORDER_MAP[b[0]] ?? 99;
        if (oa !== ob) return oa - ob;
        return a[0].localeCompare(b[0], undefined, { numeric: true, sensitivity: 'base' });
      })
      .map(([value, count]) => ({ value, count }));
  }, [categoryScopedDivs]);

  const activeAgeFilter = (divFilterAge === 'all' || availableAgeDivisions.some(a => a.value === divFilterAge))
    ? divFilterAge
    : 'all';

  const ageScopedDivs = useMemo(() => {
    if (activeAgeFilter === 'all') return categoryScopedDivs;
    return categoryScopedDivs.filter(d => (d.ageCategory || 'Senior') === activeAgeFilter);
  }, [categoryScopedDivs, activeAgeFilter]);

  const availableGenders = useMemo(() => {
    const counts = {};
    ageScopedDivs.forEach(d => {
      const key = d.gender || 'Male';
      counts[key] = (counts[key] || 0) + 1;
    });
    const order = ['Male', 'Female', 'Mix Pair', 'Male Team', 'Female Team', 'Senior Boys', 'Senior Girls', 'Mix Gender'];
    return Object.entries(counts)
      .sort((a, b) => {
        const ia = order.indexOf(a[0]);
        const ib = order.indexOf(b[0]);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a[0].localeCompare(b[0]);
      })
      .map(([value, count]) => ({ value, count }));
  }, [ageScopedDivs]);

  const activeGenderFilter = (divFilterGender === 'all' || availableGenders.some(g => g.value === divFilterGender))
    ? divFilterGender
    : 'all';

  // Filtered & sorted divisions list based on active Tier, Event, Category, Division, and Gender filters
  const filteredDivisionsList = useMemo(() => {
    return ageScopedDivs
      .filter(div => {
        if (activeGenderFilter !== 'all' && (div.gender || 'Male') !== activeGenderFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const tierCmp = (a.categoryType || 'Regular').localeCompare(b.categoryType || 'Regular');
        if (tierCmp !== 0) return tierCmp;
        const evCmp = (a.event || 'Kyorugi').localeCompare(b.event || 'Kyorugi');
        if (evCmp !== 0) return evCmp;
        const subCmp = (a.subCategory || 'Individual').localeCompare(b.subCategory || 'Individual');
        if (subCmp !== 0) return subCmp;
        const ageA = AGE_ORDER_MAP[a.ageCategory] ?? 99;
        const ageB = AGE_ORDER_MAP[b.ageCategory] ?? 99;
        if (ageA !== ageB) return ageA - ageB;
        return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
      });
  }, [ageScopedDivs, activeGenderFilter]);

  const hasNarrowingFilters = (
    divFilterEvent !== 'all' ||
    activeSubCategoryFilter !== 'all' ||
    activeAgeFilter !== 'all' ||
    activeGenderFilter !== 'all' ||
    divFilterTier !== 'all'
  );

  const resetDivisionFilters = () => {
    setDivFilterTier('all');
    setDivFilterEvent('all');
    setDivFilterSubCategory('all');
    setDivFilterAge('all');
    setDivFilterGender('all');
  };

  const renderDivisionFilterBar = () => (
    <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.5rem', marginBottom: '1rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border-color)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
        <div className="filter-pills-container">
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Tier:</span>
          <button
            type="button"
            className={`filter-pill ${divFilterTier === 'all' ? 'active' : ''}`}
            onClick={() => setDivFilterTier('all')}
          >
            All ({totalDivCount})
          </button>
          <button
            type="button"
            className={`filter-pill ${divFilterTier === 'Regular' ? 'active-blue' : ''}`}
            onClick={() => setDivFilterTier('Regular')}
          >
            Regular ({regularDivCount})
          </button>
          <button
            type="button"
            className={`filter-pill ${divFilterTier === 'Freshers' ? 'active-green' : ''}`}
            onClick={() => setDivFilterTier('Freshers')}
          >
            Freshers ({freshersDivCount})
          </button>
        </div>

        <div style={{ width: '1px', height: '20px', backgroundColor: 'var(--border-color)' }} />

        <div className="filter-pills-container">
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Event:</span>
          <button
            type="button"
            className={`filter-pill ${divFilterEvent === 'all' ? 'active' : ''}`}
            onClick={() => setDivFilterEvent('all')}
          >
            All Events
          </button>
          {EVENT_TYPES.map(ev => {
            const count = Object.values(divisions).filter(d => (d.event || 'Kyorugi') === ev).length;
            if (count === 0 && divFilterEvent !== ev) return null;
            return (
              <button
                key={ev}
                type="button"
                className={`filter-pill ${divFilterEvent === ev ? 'active' : ''}`}
                onClick={() => setDivFilterEvent(ev)}
              >
                {ev} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Category:</span>
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px', fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}
            value={activeSubCategoryFilter}
            onChange={(e) => setDivFilterSubCategory(e.target.value)}
          >
            <option value="all">All Categories ({tierAndEventDivs.length})</option>
            {availableSubCategories.map(sc => (
              <option key={sc.value} value={sc.value}>{sc.value} ({sc.count})</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Division:</span>
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '160px', fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}
            value={activeAgeFilter}
            onChange={(e) => setDivFilterAge(e.target.value)}
          >
            <option value="all">All Divisions ({categoryScopedDivs.length})</option>
            {availableAgeDivisions.map(ad => (
              <option key={ad.value} value={ad.value}>{ad.value} ({ad.count})</option>
            ))}
          </select>
        </div>

        <div className="filter-pills-container">
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Gender:</span>
          <button
            type="button"
            className={`filter-pill ${activeGenderFilter === 'all' ? 'active' : ''}`}
            onClick={() => setDivFilterGender('all')}
          >
            All ({ageScopedDivs.length})
          </button>
          {availableGenders.map(g => (
            <button
              key={g.value}
              type="button"
              className={`filter-pill ${activeGenderFilter === g.value ? 'active-blue' : ''}`}
              onClick={() => setDivFilterGender(g.value)}
            >
              {g.value} ({g.count})
            </button>
          ))}
        </div>

        {hasNarrowingFilters && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ marginLeft: 'auto', fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
            onClick={resetDivisionFilters}
          >
            Reset Filters
          </button>
        )}
      </div>
    </div>
  );

  // Counts for filter pills
  const totalDivCount = Object.keys(divisions).length;
  const regularDivCount = Object.values(divisions).filter(d => (d.categoryType || 'Regular') === 'Regular').length;
  const freshersDivCount = Object.values(divisions).filter(d => d.categoryType === 'Freshers').length;

  // Keep selectedDivisionId aligned with active filters and available divisions
  useEffect(() => {
    const filteredIds = filteredDivisionsList.map(d => d.id);
    if (filteredIds.length > 0) {
      if (!selectedDivisionId || !filteredIds.includes(selectedDivisionId)) {
        setSelectedDivisionId(filteredIds[0]);
      }
    } else {
      const allKeys = Object.keys(divisions);
      if (allKeys.length === 0) {
        if (selectedDivisionId !== '') setSelectedDivisionId('');
      } else if (!filteredIds.includes(selectedDivisionId)) {
        setSelectedDivisionId('');
      }
    }
  }, [divisions, filteredDivisionsList, selectedDivisionId]);

  const handleGenerateBracket = (divId) => {
    const divComps = divisions[divId]?.competitors || [];
    if (divComps.length === 0) {
      alert('A division needs at least 1 competitor to generate a bracket.');
      return;
    }
    const newBracket = generateBracket(divComps);
    setBrackets(prev => {
      const nextBrackets = {
        ...prev,
        [divId]: newBracket
      };
      delete nextBrackets[divId + '_repechage'];
      return nextBrackets;
    });
  };

  const handleGenerateAllBrackets = () => {
    const now = Date.now();
    applyLocalMutation(prev => {
      const nextBrackets = { ...prev.brackets };
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
      Object.keys(divisions).forEach(divId => {
        const divComps = divisions[divId].competitors;
        if (divComps.length >= 1) {
          nextBrackets[divId] = generateBracket(divComps);
          delete nextBrackets[divId + '_repechage'];
          nextBracketUpdatedAt[divId] = now;
        }
      });
      return {
        ...prev,
        brackets: nextBrackets,
        bracketUpdatedAt: nextBracketUpdatedAt
      };
    }, { immediatePush: true });
    alert('Brackets generated/reset for all active divisions (including single-athlete categories)!');
  };

  const handleAddPlayersToDivision = (targetDiv, entries) => {
    if (!targetDiv || !Array.isArray(entries) || entries.length === 0) {
      return { ok: false, message: 'No players provided.' };
    }

    const newComps = entries.map(entry => ({
      id: 'c_' + Math.random().toString(36).slice(2, 11),
      name: String(entry.name || '').trim(),
      club: String(entry.club || 'Independent').trim() || 'Independent',
      country: entry.country || 'IND',
      event: targetDiv.event || 'Kyorugi',
      categoryType: targetDiv.categoryType || 'Regular',
      subCategory: targetDiv.subCategory || 'Individual',
      gender: targetDiv.gender || 'Male',
      ageCategory: targetDiv.ageCategory || 'Senior',
      weightClass: targetDiv.weightClass || '',
      rank: '',
      seed: null
    })).filter(c => Boolean(c.name));

    if (newComps.length === 0) {
      return { ok: false, message: 'Please enter at least one valid player name.' };
    }

    const now = Date.now();
    const baseId = targetDiv.baseDivId || targetDiv.id;

    if (tournamentMode === 'group4') {
      const siblingDivs = Object.values(divisions)
        .filter(d => (d.baseDivId || d.id) === baseId)
        .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1));

      // If adding to a specific group pool that still fits <= 4, keep existing group memberships intact
      if (siblingDivs.length > 1 && targetDiv.groupIndex && (targetDiv.count + newComps.length <= 4)) {
        const groupNoByCompId = {};
        siblingDivs.forEach(sib => {
          sib.competitors.forEach(c => {
            groupNoByCompId[c.id] = sib.groupIndex || 1;
          });
        });
        const stampedNewComps = newComps.map(c => ({ ...c, groupNo: targetDiv.groupIndex }));
        const existingTargetRounds = brackets[targetDiv.id];
        let insertRes = insertCompetitorsIntoBracket(existingTargetRounds, targetDiv.competitors, stampedNewComps);
        if (insertRes.mode === 'needs_regenerate') {
          if (!window.confirm('This group bracket already has scored matches. Regenerate this group bracket to include the new player(s)?')) {
            return { ok: false, cancelled: true };
          }
          insertRes = insertCompetitorsIntoBracket(existingTargetRounds, targetDiv.competitors, stampedNewComps, true);
        }

        applyLocalMutation(prev => ({
          ...prev,
          competitors: [
            ...prev.competitors.map(c => (
              groupNoByCompId[c.id] !== undefined ? { ...c, groupNo: groupNoByCompId[c.id] } : c
            )),
            ...stampedNewComps
          ],
          competitorsUpdatedAt: now,
          brackets: {
            ...prev.brackets,
            [targetDiv.id]: insertRes.rounds
          },
          bracketUpdatedAt: {
            ...(prev.bracketUpdatedAt || {}),
            [targetDiv.id]: now
          }
        }), { immediatePush: true });
        return { ok: true };
      }

      const baseExisting = competitors.filter(c => getCompetitorDivision(c).divId === baseId);
      const nextBaseList = [...baseExisting, ...newComps].map(c => {
        const clone = { ...c };
        delete clone.groupNo;
        return clone;
      });
      const nextGroups = splitIntoBalancedGroups(nextBaseList, 4);

      if (nextGroups.length <= 1) {
        const existingRounds = brackets[baseId];
        let insertRes = insertCompetitorsIntoBracket(existingRounds, baseExisting, newComps);
        if (insertRes.mode === 'needs_regenerate') {
          if (!window.confirm('This bracket already has scored matches and no open BYE slots remain. Regenerate this bracket to include the new player(s)?')) {
            return { ok: false, cancelled: true };
          }
          insertRes = insertCompetitorsIntoBracket(existingRounds, baseExisting, newComps, true);
        }

        applyLocalMutation(prev => ({
          ...prev,
          competitors: [...prev.competitors, ...newComps],
          competitorsUpdatedAt: now,
          brackets: {
            ...prev.brackets,
            [baseId]: insertRes.rounds
          },
          bracketUpdatedAt: {
            ...(prev.bracketUpdatedAt || {}),
            [baseId]: now
          }
        }), { immediatePush: true });
        return { ok: true };
      }

      const anyScored = nextGroups.some((_, i) => hasRealCompletedMatches(brackets[`${baseId}_g${i + 1}`])) ||
        hasRealCompletedMatches(brackets[baseId]);
      if (anyScored && !window.confirm('Adding player(s) will rebalance Group-4 pools (up to 4 per pool). Regenerate affected pool brackets?')) {
        return { ok: false, cancelled: true };
      }

      applyLocalMutation(prev => {
        const nextBrackets = { ...prev.brackets };
        const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
        delete nextBrackets[baseId];
        delete nextBrackets[baseId + '_repechage'];
        siblingDivs.forEach(sib => {
          delete nextBrackets[sib.id];
          delete nextBrackets[sib.id + '_repechage'];
        });

        nextGroups.forEach((groupComps, i) => {
          const gId = `${baseId}_g${i + 1}`;
          nextBrackets[gId] = generateBracket(groupComps);
          delete nextBrackets[gId + '_repechage'];
          nextBracketUpdatedAt[gId] = now;
        });

        const nextCustomCounts = { ...(prev.customGroupCounts || {}) };
        delete nextCustomCounts[baseId];

        return {
          ...prev,
          competitors: [
            ...prev.competitors.map(c => {
              if (getCompetitorDivision(c).divId !== baseId) return c;
              const clone = { ...c };
              delete clone.groupNo;
              return clone;
            }),
            ...newComps
          ],
          competitorsUpdatedAt: now,
          brackets: nextBrackets,
          bracketUpdatedAt: nextBracketUpdatedAt,
          customGroupCounts: nextCustomCounts,
          customGroupCountsUpdatedAt: {
            ...(prev.customGroupCountsUpdatedAt || {}),
            [baseId]: now
          }
        };
      }, { immediatePush: true });

      const preferredGroupId = `${baseId}_g1`;
      if (targetDiv.id === baseId) {
        setSelectedDivisionId(preferredGroupId);
        if (addPlayersModalDivId === baseId) {
          setAddPlayersModalDivId(preferredGroupId);
        }
      }
      return { ok: true };
    }

    const existingRounds = brackets[targetDiv.id];
    let insertRes = insertCompetitorsIntoBracket(existingRounds, targetDiv.competitors, newComps);
    if (insertRes.mode === 'needs_regenerate') {
      if (!window.confirm('This bracket already has scored matches and no open BYE slots remain. Regenerate this division bracket to include the new player(s)?')) {
        return { ok: false, cancelled: true };
      }
      insertRes = insertCompetitorsIntoBracket(existingRounds, targetDiv.competitors, newComps, true);
    }

    applyLocalMutation(prev => {
      const nextBrackets = {
        ...prev.brackets,
        [targetDiv.id]: insertRes.rounds
      };
      delete nextBrackets[targetDiv.id + '_repechage'];
      return {
        ...prev,
        competitors: [...prev.competitors, ...newComps],
        competitorsUpdatedAt: now,
        brackets: nextBrackets,
        bracketUpdatedAt: {
          ...(prev.bracketUpdatedAt || {}),
          [targetDiv.id]: now
        }
      };
    }, { immediatePush: true });

    return { ok: true };
  };

  const handlePlacePlayerInDivision = (divId, compId, targetMatchId, targetSide) => {
    const existingRounds = brackets[divId];
    if (!Array.isArray(existingRounds) || existingRounds.length === 0) {
      return { ok: false, error: 'Generate this bracket first before placing players into slots.' };
    }
    let placed = placeCompetitorInBracket(existingRounds, compId, targetMatchId, targetSide, { allowResetCompleted: false });
    if (placed.needsConfirm) {
      if (!window.confirm(`${placed.error}\n\nContinue and reset that match result?`)) {
        return { ok: false, cancelled: true };
      }
      placed = placeCompetitorInBracket(existingRounds, compId, targetMatchId, targetSide, { allowResetCompleted: true });
    }
    if (!placed.ok) {
      return { ok: false, error: placed.error || 'Could not place athlete in that slot.' };
    }
    const now = Date.now();
    applyLocalMutation(prev => {
      const nextBrackets = {
        ...prev.brackets,
        [divId]: placed.rounds
      };
      delete nextBrackets[divId + '_repechage'];
      return {
        ...prev,
        brackets: nextBrackets,
        bracketUpdatedAt: {
          ...(prev.bracketUpdatedAt || {}),
          [divId]: now
        }
      };
    }, { immediatePush: true });
    return { ok: true };
  };

  const handleDeletePlayerFromDivision = (divId, compId) => {
    const targetDiv = divisions[divId];
    if (!targetDiv) return { ok: false, error: 'Division not found.' };

    const existingRounds = brackets[divId];
    const remainingInTarget = targetDiv.competitors.filter(c => c.id !== compId);
    let removeRes = { ok: true, rounds: null };

    if (Array.isArray(existingRounds) && existingRounds.length > 0 && remainingInTarget.length > 0) {
      removeRes = removeCompetitorFromBracket(existingRounds, targetDiv.competitors, compId, false);
      if (removeRes.mode === 'needs_regenerate') {
        if (!window.confirm('Removing this athlete affects a completed match. Regenerate the bracket without this athlete?')) {
          return { ok: false, cancelled: true };
        }
        removeRes = removeCompetitorFromBracket(existingRounds, targetDiv.competitors, compId, true);
      }
      if (!removeRes.ok) {
        return { ok: false, error: removeRes.error || 'Could not update bracket.' };
      }
    }

    const now = Date.now();
    const baseId = targetDiv.baseDivId || targetDiv.id;
    let nextSelectedId = selectedDivisionId;

    if (tournamentMode === 'group4') {
      const currentSiblings = Object.values(divisions)
        .filter(d => (d.baseDivId || d.id) === baseId)
        .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1));

      // Preserve explicit group memberships across surviving sibling pools
      const groupNoByCompId = {};
      currentSiblings.forEach(sib => {
        sib.competitors.forEach(c => {
          if (c.id !== compId) groupNoByCompId[c.id] = sib.groupIndex || 1;
        });
      });

      const updatedBaseComps = competitors
        .filter(c => c.id !== compId && getCompetitorDivision(c).divId === baseId)
        .map(c => ({ ...c, groupNo: groupNoByCompId[c.id] }));

      const { pools: nextPools } = buildGroup4Pools(updatedBaseComps, 4, Number(customGroupCounts?.[baseId]) || 0);

      applyLocalMutation(prev => {
        let removedOne = false;
        const nextCompsRaw = prev.competitors.filter(c => {
          if (!removedOne && c.id === compId) {
            removedOne = true;
            return false;
          }
          return true;
        });

        const nextBrackets = { ...prev.brackets };
        const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
        const nextCustomCounts = { ...(prev.customGroupCounts || {}) };
        const nextCustomCountsTs = { ...(prev.customGroupCountsUpdatedAt || {}) };

        if (remainingInTarget.length === 0 && nextCustomCounts[baseId]) {
          const nonEmptyRemaining = nextPools.filter(p => p.competitors.length > 0).length;
          if (nonEmptyRemaining <= 1) {
            delete nextCustomCounts[baseId];
          } else {
            nextCustomCounts[baseId] = nonEmptyRemaining;
          }
          nextCustomCountsTs[baseId] = now;
        }

        // Map old groupNo -> old divId so surviving unaffected pools keep their brackets
        const oldDivIdByOrigGroupNo = {};
        currentSiblings.forEach(sib => {
          oldDivIdByOrigGroupNo[sib.groupIndex || 1] = sib.id;
        });

        delete nextBrackets[baseId];
        delete nextBrackets[baseId + '_repechage'];
        nextBracketUpdatedAt[baseId] = now;
        currentSiblings.forEach(sib => {
          delete nextBrackets[sib.id];
          delete nextBrackets[sib.id + '_repechage'];
          nextBracketUpdatedAt[sib.id] = now;
        });

        const finalPools = buildGroup4Pools(updatedBaseComps, 4, Number(nextCustomCounts[baseId]) || 0).pools;
        const compactGroupNo = {};
        finalPools.forEach(pool => {
          pool.competitors.forEach(c => {
            compactGroupNo[c.id] = pool.groupIndex;
          });
        });

        const nextComps = nextCompsRaw.map(c => (
          compactGroupNo[c.id] !== undefined ? { ...c, groupNo: compactGroupNo[c.id] } : c
        ));

        if (finalPools.length === 1) {
          const singlePool = finalPools[0];
          const oldId = oldDivIdByOrigGroupNo[singlePool.originalGroupNo];
          const rounds = oldId === divId
            ? removeRes.rounds
            : (Array.isArray(prev.brackets[oldId]) && prev.brackets[oldId].length > 0 ? prev.brackets[oldId] : null);
          if (rounds && Array.isArray(rounds) && rounds.length > 0) {
            nextBrackets[baseId] = rounds;
            nextBracketUpdatedAt[baseId] = now;
          }
        } else if (finalPools.length > 1) {
          finalPools.forEach(pool => {
            const newGId = `${baseId}_g${pool.groupIndex}`;
            const oldId = oldDivIdByOrigGroupNo[pool.originalGroupNo];
            const rounds = oldId === divId
              ? removeRes.rounds
              : (Array.isArray(prev.brackets[oldId]) && prev.brackets[oldId].length > 0 ? prev.brackets[oldId] : null);
            if (rounds && Array.isArray(rounds) && rounds.length > 0) {
              nextBrackets[newGId] = rounds;
              nextBracketUpdatedAt[newGId] = now;
            }
          });
        }

        return {
          ...prev,
          competitors: nextComps,
          competitorsUpdatedAt: now,
          brackets: nextBrackets,
          bracketUpdatedAt: nextBracketUpdatedAt,
          customGroupCounts: nextCustomCounts,
          customGroupCountsUpdatedAt: nextCustomCountsTs
        };
      }, { immediatePush: true });

      if (nextPools.length === 0) {
        if (selectedDivisionId === divId) nextSelectedId = '';
      } else if (nextPools.length === 1) {
        nextSelectedId = baseId;
      } else if (remainingInTarget.length === 0) {
        nextSelectedId = `${baseId}_g${nextPools[0].groupIndex}`;
      }
      if (nextSelectedId !== selectedDivisionId) {
        setSelectedDivisionId(nextSelectedId);
      }
      return { ok: true, emptied: remainingInTarget.length === 0 };
    }

    applyLocalMutation(prev => {
      const nextComps = prev.competitors.filter(c => c.id !== compId);
      const nextBrackets = { ...prev.brackets };
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };

      if (remainingInTarget.length === 0 || !removeRes.rounds) {
        delete nextBrackets[divId];
        delete nextBrackets[divId + '_repechage'];
      } else {
        nextBrackets[divId] = removeRes.rounds;
        delete nextBrackets[divId + '_repechage'];
        nextBracketUpdatedAt[divId] = now;
      }

      return {
        ...prev,
        competitors: nextComps,
        competitorsUpdatedAt: now,
        brackets: nextBrackets,
        bracketUpdatedAt: nextBracketUpdatedAt
      };
    }, { immediatePush: true });

    if (remainingInTarget.length === 0 && selectedDivisionId === divId) {
      setSelectedDivisionId('');
    }
    return { ok: true, emptied: remainingInTarget.length === 0 };
  };

  const handleCrossGroupDrop = ({
    sourceDivisionId,
    sourceCompetitorId,
    targetDivisionId,
    targetCompetitorId = null,
    targetMatchId = null,
    targetSide = null
  }) => {
    const sourceDiv = divisions[sourceDivisionId];
    const targetDiv = divisions[targetDivisionId];
    if (!sourceDiv || !targetDiv || sourceDivisionId === targetDivisionId) {
      return { ok: false, error: 'Select a different group to move or swap.' };
    }

    const sourceBaseId = sourceDiv.baseDivId || sourceDiv.id;
    const targetBaseId = targetDiv.baseDivId || targetDiv.id;
    if (sourceBaseId !== targetBaseId) {
      return { ok: false, error: 'Athletes can only be dragged between groups of the same category.' };
    }

    const siblingDivs = Object.values(divisions)
      .filter(d => (d.baseDivId || d.id) === targetBaseId)
      .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1));

    // Stamp current groupIndex on every athlete in this category so group memberships persist
    const groupNoByCompId = {};
    siblingDivs.forEach(sib => {
      sib.competitors.forEach(c => {
        groupNoByCompId[c.id] = sib.groupIndex || 1;
      });
    });

    const sourceComp = sourceDiv.competitors.find(c => c.id === sourceCompetitorId);
    if (!sourceComp) return { ok: false, error: 'Source athlete not found.' };

    const now = Date.now();

    // SWAP when dropped onto a specific opponent in another group
    if (targetCompetitorId) {
      const targetComp = targetDiv.competitors.find(c => c.id === targetCompetitorId);
      if (!targetComp) return { ok: false, error: 'Target athlete not found.' };

      const roundsA = brackets[sourceDivisionId];
      const roundsB = brackets[targetDivisionId];
      let nextRoundsA = roundsA;
      let nextRoundsB = roundsB;

      if (Array.isArray(roundsA) && roundsA.length > 0 && Array.isArray(roundsB) && roundsB.length > 0) {
        const swapRes = swapCompetitorsAcrossBrackets(roundsA, roundsB, sourceCompetitorId, targetCompetitorId);
        if (!swapRes.ok) {
          alert(swapRes.error || 'Cannot swap athletes between these groups.');
          return { ok: false, error: swapRes.error };
        }
        nextRoundsA = swapRes.roundsA;
        nextRoundsB = swapRes.roundsB;
      } else {
        if (hasRealCompletedMatches(roundsA) || hasRealCompletedMatches(roundsB)) {
          if (!window.confirm('Swapping across groups will reset affected scored matches in these pools. Continue?')) {
            return { ok: false, cancelled: true };
          }
          nextRoundsA = Array.isArray(roundsA) && roundsA.length > 0
            ? generateBracket(sourceDiv.competitors.map(c => (c.id === sourceCompetitorId ? { ...targetComp, groupNo: sourceDiv.groupIndex || 1 } : c)))
            : undefined;
          nextRoundsB = Array.isArray(roundsB) && roundsB.length > 0
            ? generateBracket(targetDiv.competitors.map(c => (c.id === targetCompetitorId ? { ...sourceComp, groupNo: targetDiv.groupIndex || 1 } : c)))
            : undefined;
        } else {
          nextRoundsA = Array.isArray(roundsA) && roundsA.length > 0
            ? replaceCompetitorInBracket(roundsA, sourceCompetitorId, { ...targetComp, groupNo: sourceDiv.groupIndex || 1 })
            : undefined;
          nextRoundsB = Array.isArray(roundsB) && roundsB.length > 0
            ? replaceCompetitorInBracket(roundsB, targetCompetitorId, { ...sourceComp, groupNo: targetDiv.groupIndex || 1 })
            : undefined;
        }
      }

      const srcGroupNo = sourceDiv.groupIndex || 1;
      const dstGroupNo = targetDiv.groupIndex || 1;
      groupNoByCompId[sourceCompetitorId] = dstGroupNo;
      groupNoByCompId[targetCompetitorId] = srcGroupNo;

      applyLocalMutation(prev => {
        const nextBrackets = { ...prev.brackets };
        const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
        if (nextRoundsA) {
          nextBrackets[sourceDivisionId] = nextRoundsA;
          nextBracketUpdatedAt[sourceDivisionId] = now;
        }
        if (nextRoundsB) {
          nextBrackets[targetDivisionId] = nextRoundsB;
          nextBracketUpdatedAt[targetDivisionId] = now;
        }
        return {
          ...prev,
          competitors: prev.competitors.map(c => (
            groupNoByCompId[c.id] !== undefined ? { ...c, groupNo: groupNoByCompId[c.id] } : c
          )),
          competitorsUpdatedAt: now,
          brackets: nextBrackets,
          bracketUpdatedAt: nextBracketUpdatedAt
        };
      }, { immediatePush: true });

      return { ok: true, message: `Swapped ${sourceComp.name} with ${targetComp.name}.` };
    }

    // MOVE into target group (allowed when target group currently has < 4 athletes)
    if ((targetDiv.count || 0) >= 4) {
      const msg = `Group ${targetDiv.groupIndex} already has 4 athletes. Drag directly onto an athlete in Group ${targetDiv.groupIndex} to swap.`;
      alert(msg);
      return { ok: false, error: msg };
    }

    const roundsSrc = brackets[sourceDivisionId];
    const roundsDst = brackets[targetDivisionId];
    const srcHasScored = Array.isArray(roundsSrc) && roundsSrc.some(r =>
      Array.isArray(r) && r.some(m => m && m.status === 'completed' && !m.isSingleCompetitor && !m.isPodiumPlaced && (m.p1?.id === sourceCompetitorId || m.p2?.id === sourceCompetitorId))
    );
    if (srcHasScored || hasRealCompletedMatches(roundsDst)) {
      if (!window.confirm(`Moving ${sourceComp.name} to Group ${targetDiv.groupIndex} will update affected scored brackets. Continue?`)) {
        return { ok: false, cancelled: true };
      }
    }

    const movedComp = { ...sourceComp, groupNo: targetDiv.groupIndex || 1 };
    groupNoByCompId[sourceCompetitorId] = targetDiv.groupIndex || 1;

    // Update target group bracket without randomly scrambling existing players
    let nextTargetRounds = null;
    const targetNextComps = [...targetDiv.competitors, movedComp];
    if (Array.isArray(roundsDst) && roundsDst.length > 0) {
      const ins = insertCompetitorsIntoBracket(roundsDst, targetDiv.competitors, [movedComp], srcHasScored || hasRealCompletedMatches(roundsDst));
      nextTargetRounds = ins.rounds || generateBracket(targetNextComps);
      if (nextTargetRounds && targetMatchId && targetSide) {
        const placed = placeCompetitorInBracket(nextTargetRounds, sourceCompetitorId, targetMatchId, targetSide, { allowResetCompleted: true });
        if (placed.ok) nextTargetRounds = placed.rounds;
      }
    } else if (targetNextComps.length >= 1) {
      nextTargetRounds = generateBracket(targetNextComps);
    }

    // Update source group bracket preserving remaining matchups unless scored match conflicted
    const sourceNextComps = sourceDiv.competitors.filter(c => c.id !== sourceCompetitorId);
    let nextSourceRounds = null;
    if (sourceNextComps.length > 0 && Array.isArray(roundsSrc) && roundsSrc.length > 0) {
      const rem = removeCompetitorFromBracket(roundsSrc, sourceDiv.competitors, sourceCompetitorId, srcHasScored);
      nextSourceRounds = rem.ok ? rem.rounds : generateBracket(sourceNextComps);
    } else if (sourceNextComps.length > 0) {
      nextSourceRounds = generateBracket(sourceNextComps);
    }

    const updatedBaseComps = competitors
      .filter(c => getCompetitorDivision(c).divId === targetBaseId)
      .map(c => ({ ...c, groupNo: groupNoByCompId[c.id] }));

    let nextMinPools = Number(customGroupCounts?.[targetBaseId]) || 0;
    const rawNonEmptyCount = new Set(updatedBaseComps.map(c => c.groupNo).filter(Boolean)).size;
    if (sourceNextComps.length === 0 && nextMinPools > rawNonEmptyCount) {
      nextMinPools = rawNonEmptyCount <= 1 ? 0 : rawNonEmptyCount;
    }

    const { pools: nextPools } = buildGroup4Pools(updatedBaseComps, 4, nextMinPools);
    const compactGroupNo = {};
    nextPools.forEach(pool => {
      pool.competitors.forEach(c => {
        compactGroupNo[c.id] = pool.groupIndex;
      });
    });

    applyLocalMutation(prev => {
      const nextComps = prev.competitors.map(c => (
        compactGroupNo[c.id] !== undefined
          ? { ...c, groupNo: compactGroupNo[c.id] }
          : (groupNoByCompId[c.id] !== undefined ? { ...c, groupNo: groupNoByCompId[c.id] } : c)
      ));

      const nextBrackets = { ...prev.brackets };
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
      const nextCustomCounts = { ...(prev.customGroupCounts || {}) };
      const nextCustomCountsTs = { ...(prev.customGroupCountsUpdatedAt || {}) };

      if (nextMinPools > 1) {
        nextCustomCounts[targetBaseId] = nextMinPools;
        nextCustomCountsTs[targetBaseId] = now;
      } else if (nextCustomCounts[targetBaseId]) {
        delete nextCustomCounts[targetBaseId];
        nextCustomCountsTs[targetBaseId] = now;
      }

      const oldDivIdByOrigGroupNo = {};
      siblingDivs.forEach(sib => {
        oldDivIdByOrigGroupNo[sib.groupIndex || 1] = sib.id;
      });

      delete nextBrackets[targetBaseId];
      delete nextBrackets[targetBaseId + '_repechage'];
      nextBracketUpdatedAt[targetBaseId] = now;
      siblingDivs.forEach(sib => {
        delete nextBrackets[sib.id];
        delete nextBrackets[sib.id + '_repechage'];
        nextBracketUpdatedAt[sib.id] = now;
      });

      const resolvePoolRounds = (oldId) => {
        if (oldId === sourceDivisionId) return nextSourceRounds;
        if (oldId === targetDivisionId) return nextTargetRounds;
        return Array.isArray(prev.brackets[oldId]) && prev.brackets[oldId].length > 0
          ? prev.brackets[oldId]
          : null;
      };

      if (nextPools.length === 1) {
        const singleRounds = resolvePoolRounds(oldDivIdByOrigGroupNo[nextPools[0].originalGroupNo]);
        if (singleRounds && singleRounds.length > 0) {
          nextBrackets[targetBaseId] = singleRounds;
          nextBracketUpdatedAt[targetBaseId] = now;
        }
      } else {
        nextPools.forEach(pool => {
          const newGId = `${targetBaseId}_g${pool.groupIndex}`;
          const poolRounds = resolvePoolRounds(oldDivIdByOrigGroupNo[pool.originalGroupNo]);
          if (poolRounds && poolRounds.length > 0) {
            nextBrackets[newGId] = poolRounds;
            nextBracketUpdatedAt[newGId] = now;
          }
        });
      }

      return {
        ...prev,
        competitors: nextComps,
        competitorsUpdatedAt: now,
        brackets: nextBrackets,
        bracketUpdatedAt: nextBracketUpdatedAt,
        customGroupCounts: nextCustomCounts,
        customGroupCountsUpdatedAt: nextCustomCountsTs
      };
    }, { immediatePush: true });

    if (nextPools.length === 1) {
      setSelectedDivisionId(targetBaseId);
    } else if (sourceNextComps.length === 0) {
      const targetPool = nextPools.find(p => p.competitors.some(c => c.id === sourceCompetitorId));
      if (targetPool) {
        setSelectedDivisionId(`${targetBaseId}_g${targetPool.groupIndex}`);
      }
    }

    return { ok: true, message: `Moved ${sourceComp.name} to Group ${targetDiv.groupIndex}.` };
  };

  const handleMovePlayerToGroup = (sourceDivId, compId, targetDivId) => {
    return handleCrossGroupDrop({
      sourceDivisionId: sourceDivId,
      sourceCompetitorId: compId,
      targetDivisionId: targetDivId,
      targetCompetitorId: null
    });
  };

  const handleToggleGroupShift = () => {
    setGroupShiftMode(prev => !prev);
    setGroupShiftSource(null);
  };

  const handleGroupShiftSelect = ({ divisionId: clickedDivId, competitor, matchId, side }) => {
    if (!groupShiftMode) return;

    if (!groupShiftSource) {
      if (!competitor) return;
      setGroupShiftSource({
        divisionId: clickedDivId,
        competitorId: competitor.id,
        competitorName: competitor.name
      });
      return;
    }

    if (competitor && competitor.id === groupShiftSource.competitorId && clickedDivId === groupShiftSource.divisionId) {
      setGroupShiftSource(null);
      return;
    }

    // Same group shift/swap
    if (clickedDivId === groupShiftSource.divisionId) {
      const currentRounds = brackets[clickedDivId];
      if (!Array.isArray(currentRounds) || currentRounds.length === 0) {
        setGroupShiftSource(null);
        return;
      }
      let res = swapOrMoveCompetitorInBracket(
        currentRounds,
        groupShiftSource.competitorId,
        competitor?.id || null,
        matchId,
        side,
        { allowResetCompleted: false }
      );
      if (res.needsConfirm) {
        if (!window.confirm(`${res.error}\n\nContinue and reset that match result?`)) {
          return;
        }
        res = swapOrMoveCompetitorInBracket(
          currentRounds,
          groupShiftSource.competitorId,
          competitor?.id || null,
          matchId,
          side,
          { allowResetCompleted: true }
        );
      }
      if (!res.ok) {
        if (res.error) alert(res.error);
        return;
      }
      if (res.rounds && res.rounds !== currentRounds) {
        setBrackets(prev => ({
          ...prev,
          [clickedDivId]: res.rounds
        }));
      }
      setGroupShiftSource(null);
      return;
    }

    // Cross-group shift/swap or move into empty pool
    const crossRes = handleCrossGroupDrop({
      sourceDivisionId: groupShiftSource.divisionId,
      sourceCompetitorId: groupShiftSource.competitorId,
      targetDivisionId: clickedDivId,
      targetCompetitorId: competitor?.id || null,
      targetMatchId: matchId || null,
      targetSide: side || null
    });
    if (crossRes?.ok) {
      setGroupShiftSource(null);
    }
  };

  const handleCreateNewGroup4Pool = (baseDivId) => {
    if (!baseDivId || tournamentMode !== 'group4') return;
    const currentSiblings = Object.values(divisions)
      .filter(d => (d.baseDivId || d.id) === baseDivId)
      .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1));

    if (currentSiblings.length === 0) return;

    const nextGroupTotal = Math.max(2, currentSiblings.length + 1);
    const newGroupId = `${baseDivId}_g${nextGroupTotal}`;
    const now = Date.now();
    const groupNoByCompId = {};
    currentSiblings.forEach(sib => {
      sib.competitors.forEach(c => {
        if (c?.id) groupNoByCompId[c.id] = sib.groupIndex || 1;
      });
    });

    applyLocalMutation(prev => {
      const nextBrackets = { ...prev.brackets };
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
      const nextCourts = { ...prev.divisionCourts };
      const nextCourtUpdatedAt = { ...(prev.courtUpdatedAt || {}) };

      // Ensure the brand new empty group never renders an old stale bracket
      delete nextBrackets[newGroupId];
      delete nextBrackets[newGroupId + '_repechage'];
      nextBracketUpdatedAt[newGroupId] = now;
      delete nextCourts[newGroupId];

      // If expanding from a single-pool division id -> `_g1`, migrate its bracket & court cleanly
      if (currentSiblings.length === 1 && currentSiblings[0].id === baseDivId) {
        const g1Id = `${baseDivId}_g1`;
        if (nextBrackets[baseDivId]) {
          nextBrackets[g1Id] = nextBrackets[baseDivId];
          nextBracketUpdatedAt[g1Id] = now;
          delete nextBrackets[baseDivId];
          nextBracketUpdatedAt[baseDivId] = now;
        }
        delete nextBrackets[baseDivId + '_repechage'];
        if (nextCourts[baseDivId] !== undefined) {
          nextCourts[g1Id] = nextCourts[baseDivId];
          nextCourtUpdatedAt[g1Id] = now;
          delete nextCourts[baseDivId];
          nextCourtUpdatedAt[baseDivId] = now;
        }
      }

      return {
        ...prev,
        competitors: prev.competitors.map(c => (
          c?.id && groupNoByCompId[c.id] !== undefined ? { ...c, groupNo: groupNoByCompId[c.id] } : c
        )),
        competitorsUpdatedAt: now,
        brackets: nextBrackets,
        bracketUpdatedAt: nextBracketUpdatedAt,
        divisionCourts: nextCourts,
        courtUpdatedAt: nextCourtUpdatedAt,
        customGroupCounts: {
          ...(prev.customGroupCounts || {}),
          [baseDivId]: nextGroupTotal
        },
        customGroupCountsUpdatedAt: {
          ...(prev.customGroupCountsUpdatedAt || {}),
          [baseDivId]: now
        }
      };
    }, { immediatePush: true });

    setGroupShiftSource(null);
    setSelectedDivisionId(newGroupId);
    setTimeout(() => {
      const el = document.getElementById(`group-panel-${newGroupId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleRemoveEmptyGroup4Pool = (emptyDivId) => {
    const emptyDiv = divisions[emptyDivId];
    if (!emptyDiv || emptyDiv.count > 0) return;
    const baseId = emptyDiv.baseDivId || emptyDiv.id;
    const currentSiblings = Object.values(divisions)
      .filter(d => (d.baseDivId || d.id) === baseId)
      .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1));

    const nextCount = Math.max(1, currentSiblings.length - 1);
    const now = Date.now();

    applyLocalMutation(prev => {
      const nextCustomCounts = { ...(prev.customGroupCounts || {}) };
      const nextBrackets = { ...prev.brackets };
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
      const nextCourts = { ...prev.divisionCourts };
      const nextCourtUpdatedAt = { ...(prev.courtUpdatedAt || {}) };

      if (nextCount <= 1) {
        delete nextCustomCounts[baseId];
        const g1Id = `${baseId}_g1`;
        if (nextBrackets[g1Id]) {
          nextBrackets[baseId] = nextBrackets[g1Id];
          nextBracketUpdatedAt[baseId] = now;
          delete nextBrackets[g1Id];
        }
        if (nextCourts[g1Id] !== undefined) {
          nextCourts[baseId] = nextCourts[g1Id];
          nextCourtUpdatedAt[baseId] = now;
          delete nextCourts[g1Id];
        }
      } else {
        nextCustomCounts[baseId] = nextCount;
      }

      return {
        ...prev,
        brackets: nextBrackets,
        bracketUpdatedAt: nextBracketUpdatedAt,
        divisionCourts: nextCourts,
        courtUpdatedAt: nextCourtUpdatedAt,
        customGroupCounts: nextCustomCounts,
        customGroupCountsUpdatedAt: {
          ...(prev.customGroupCountsUpdatedAt || {}),
          [baseId]: now
        }
      };
    }, { immediatePush: true });

    if (nextCount <= 1) {
      setSelectedDivisionId(baseId);
    } else if (selectedDivisionId === emptyDivId) {
      setSelectedDivisionId(`${baseId}_g1`);
    }
  };

  const handleRebalanceGroup4Category = (baseDivId) => {
    const siblingDivs = Object.values(divisions).filter(d => (d.baseDivId || d.id) === baseDivId);
    const anyScored = siblingDivs.some(sib => hasRealCompletedMatches(brackets[sib.id]));
    if (anyScored && !window.confirm('Rebalancing groups will reset custom group moves and regenerate pool brackets. Continue?')) {
      return;
    }

    const baseComps = competitors
      .filter(c => getCompetitorDivision(c).divId === baseDivId)
      .map(c => {
        const clone = { ...c };
        delete clone.groupNo;
        return clone;
      });
    const nextGroups = splitIntoBalancedGroups(baseComps, 4);
    const now = Date.now();

    applyLocalMutation(prev => {
      const nextComps = prev.competitors.map(c => {
        if (getCompetitorDivision(c).divId !== baseDivId) return c;
        const clone = { ...c };
        delete clone.groupNo;
        return clone;
      });

      const nextBrackets = { ...prev.brackets };
      const nextBracketUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };

      delete nextBrackets[baseDivId];
      delete nextBrackets[baseDivId + '_repechage'];
      siblingDivs.forEach(sib => {
        delete nextBrackets[sib.id];
        delete nextBrackets[sib.id + '_repechage'];
      });

      if (nextGroups.length <= 1) {
        if (baseComps.length >= 1) {
          nextBrackets[baseDivId] = generateBracket(baseComps);
          nextBracketUpdatedAt[baseDivId] = now;
        }
      } else {
        nextGroups.forEach((grp, idx) => {
          const gId = `${baseDivId}_g${idx + 1}`;
          nextBrackets[gId] = generateBracket(grp);
          nextBracketUpdatedAt[gId] = now;
        });
      }

      const nextCustomCounts = { ...(prev.customGroupCounts || {}) };
      delete nextCustomCounts[baseDivId];

      return {
        ...prev,
        competitors: nextComps,
        competitorsUpdatedAt: now,
        brackets: nextBrackets,
        bracketUpdatedAt: nextBracketUpdatedAt,
        customGroupCounts: nextCustomCounts,
        customGroupCountsUpdatedAt: {
          ...(prev.customGroupCountsUpdatedAt || {}),
          [baseDivId]: now
        }
      };
    }, { immediatePush: true });

    if (nextGroups.length <= 1) {
      setSelectedDivisionId(baseDivId);
    } else {
      setSelectedDivisionId(`${baseDivId}_g1`);
    }
  };

  const downloadDivisionsPdf = async (targetDivs, filenameLabel, exportKey) => {
    const sortedDivs = [...(targetDivs || [])]
      .filter(d => (d?.competitors?.length || 0) >= 1)
      .sort((a, b) => {
      const tierCmp = (a.categoryType || 'Regular').localeCompare(b.categoryType || 'Regular');
      if (tierCmp !== 0) return tierCmp;
      const evCmp = (a.event || 'Kyorugi').localeCompare(b.event || 'Kyorugi');
      if (evCmp !== 0) return evCmp;
      const ageA = AGE_ORDER_MAP[a.ageCategory] ?? 99;
      const ageB = AGE_ORDER_MAP[b.ageCategory] ?? 99;
      if (ageA !== ageB) return ageA - ageB;
      return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
    });

    if (sortedDivs.length === 0 || pdfExportMode) return;
    setPdfExportMode(exportKey);

    try {
      const now = Date.now();
      const completeBrackets = { ...brackets };
      const updatedTimestamps = { ...(tournamentState.bracketUpdatedAt || {}) };
      let generatedMissing = false;

      sortedDivs.forEach(div => {
        if ((!Array.isArray(completeBrackets[div.id]) || completeBrackets[div.id].length === 0) && div.competitors.length >= 1) {
          completeBrackets[div.id] = generateBracket(div.competitors);
          updatedTimestamps[div.id] = now;
          generatedMissing = true;
        }
      });

      if (generatedMissing) {
        applyLocalMutation(prev => ({
          ...prev,
          brackets: completeBrackets,
          bracketUpdatedAt: updatedTimestamps
        }), { immediatePush: true });
      }

      await exportAllBracketsPdf({
        divisionsList: sortedDivs,
        brackets: completeBrackets,
        divisionCourts,
        filenameLabel,
        logoSrc: kyorixLogo
      });
    } catch (err) {
      console.error('Failed to export brackets PDF:', err);
      alert('Failed to generate Brackets PDF. Please try again.');
    } finally {
      setPdfExportMode(null);
    }
  };

  const handleDownloadAllBracketsPdf = () => {
    const label = tournamentMode === 'group4' ? 'group4_all_brackets' : 'official_all_brackets';
    return downloadDivisionsPdf(Object.values(divisions), label, 'all');
  };

  const handleDownloadFilteredBracketsPdf = () => {
    const labelParts = ['brackets'];
    if (divFilterTier !== 'all') labelParts.push(divFilterTier);
    if (divFilterEvent !== 'all') labelParts.push(divFilterEvent);
    if (activeSubCategoryFilter !== 'all') labelParts.push(activeSubCategoryFilter);
    if (activeAgeFilter !== 'all') labelParts.push(activeAgeFilter);
    if (activeGenderFilter !== 'all') labelParts.push(activeGenderFilter);
    return downloadDivisionsPdf(filteredDivisionsList, labelParts.join('_'), 'filtered');
  };

  const handleClearAllData = () => {
    if (window.confirm('Are you sure you want to clear ALL competitors and tournament brackets?')) {
      const now = Date.now();
      if (isEmbeddedEvtMgr() && typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('tkd_last_clear_ts', String(now));
          localStorage.setItem('tkd_athletes', '[]');
          localStorage.setItem('tkd_competitors_v3', '[]');
          localStorage.setItem('tkd_competitors_v1', '[]');
          localStorage.setItem('tkd_brackets_v3', '{}');
          localStorage.setItem('tkd_draws', '{}');
          localStorage.setItem('tkd_division_courts_v1', '{}');
        } catch {
          // ignore
        }
      }
      applyLocalMutation(prev => ({
        ...prev,
        competitors: [],
        brackets: {},
        divisionCourts: {},
        customGroupCounts: {},
        resetAt: now,
        competitorsUpdatedAt: now,
        bracketUpdatedAt: {},
        courtUpdatedAt: {},
        customGroupCountsUpdatedAt: {},
        settingsUpdatedAt: now
      }), { immediatePush: true });
      if (typeof window !== 'undefined') {
        const clearPayload = { type: 'TKD_CLEAR_ALL_DATA', clearAt: now };
        if (window.parent && window.parent !== window) {
          try { window.parent.postMessage(clearPayload, '*'); } catch { /* ignore */ }
        }
        if (window.opener && !window.opener.closed) {
          try { window.opener.postMessage(clearPayload, '*'); } catch { /* ignore */ }
        }
      }
      setSelectedDivisionId('');
    }
  };

  const handleImportData = (e) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (data.competitors && Array.isArray(data.competitors)) {
          const now = Date.now();
          const importedBrackets = data.brackets && typeof data.brackets === 'object' ? data.brackets : {};
          const importedCourts = data.divisionCourts && typeof data.divisionCourts === 'object' ? data.divisionCourts : {};
          const bracketTs = {};
          Object.keys(importedBrackets).forEach(k => { bracketTs[k] = now; });
          const courtTs = {};
          Object.keys(importedCourts).forEach(k => { courtTs[k] = now; });

          applyLocalMutation(prev => ({
            ...prev,
            competitors: data.competitors,
            brackets: importedBrackets,
            divisionCourts: importedCourts,
            totalCourts: Number(data.totalCourts) || prev.totalCourts || 4,
            tournamentMode: data.tournamentMode || prev.tournamentMode || 'official',
            resetAt: now,
            competitorsUpdatedAt: now,
            bracketUpdatedAt: bracketTs,
            courtUpdatedAt: courtTs,
            settingsUpdatedAt: now
          }), { immediatePush: true });

          setSelectedDivisionId('');
          alert(`Tournament data imported successfully (${data.competitors.length} competitors)!`);
        } else {
          alert("Invalid data format. File must contain a 'competitors' list.");
        }
      } catch (err) {
        alert('Error reading file: ' + err.message);
      } finally {
        // Reset file input so re-importing the same file works every time
        inputEl.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleExportData = () => {
    exportTournamentJson({
      competitors,
      brackets,
      divisionCourts,
      totalCourts,
      tournamentMode,
      roomId
    });
  };

  // Group filtered divisions into Freshers and Regular for Brackets select
  const freshersDivisions = filteredDivisionsList.filter(d => d.categoryType === 'Freshers');
  const regularDivisions = filteredDivisionsList.filter(d => (d.categoryType || 'Regular') === 'Regular');

  const syncLabel =
    syncStatus === 'syncing'
      ? 'Syncing...'
      : syncStatus === 'synced'
        ? (roomId === 'default' ? 'Live Sync' : `Sync: ${roomId}`)
        : 'Local Only';

  return (
    <div className="app-layout">
      {/* Compact Server-Verified Pass Status Bar */}
      {accessSession && (
        <div
          className="no-print"
          style={{
            backgroundColor: isExpiringSoon ? '#fffbeb' : '#0f172a',
            color: isExpiringSoon ? '#92400e' : '#f8fafc',
            borderBottom: isExpiringSoon ? '1px solid #fde68a' : '1px solid #1e293b',
            padding: '0.4rem 1.5rem',
            fontSize: '0.78rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.6rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700 }}>{accessSession.label || 'Tournament Pass'}</span>
            <span style={{
              fontFamily: 'monospace',
              fontSize: '0.72rem',
              padding: '0.1rem 0.45rem',
              borderRadius: '4px',
              backgroundColor: isExpiringSoon ? '#fef3c7' : 'rgba(255,255,255,0.12)'
            }}>
              {accessSession.key}
            </span>
            {accessOfflineNotice && (
              <span style={{ color: '#fbbf24', fontWeight: 600 }}>({accessOfflineNotice})</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700 }}>
              {accessSession.validityMode === 'lifetime'
                ? 'Pass: Lifetime'
                : `Time Left: ${formatRemainingDuration(accessRemainingMs)}`}
              {isExpiringSoon ? ' — Expiring Soon!' : ''}
            </span>
            <button
              type="button"
              onClick={onSwitchKey}
              style={{
                backgroundColor: isExpiringSoon ? '#92400e' : 'rgba(255,255,255,0.15)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0.2rem 0.6rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Switch Key
            </button>
          </div>
        </div>
      )}

      <header className="app-header no-print">
        <div className="brand-section" onClick={() => setActiveTab('competitors')} style={{ cursor: 'pointer' }} title="Kyorix Tournament Manager">
          <img
            src={kyorixLogo}
            alt="Kyorix"
            className="brand-logo"
          />
        </div>

        <nav className="nav-tabs">
          <button
            className={`nav-tab ${activeTab === 'competitors' ? 'active' : ''}`}
            onClick={() => setActiveTab('competitors')}
          >
            Competitors
          </button>
          <button
            className={`nav-tab ${activeTab === 'divisions' ? 'active' : ''}`}
            onClick={() => setActiveTab('divisions')}
          >
            Divisions ({totalDivCount})
          </button>
          <button
            className={`nav-tab ${activeTab === 'brackets' ? 'active' : ''}`}
            onClick={() => setActiveTab('brackets')}
          >
            Brackets
          </button>
          <button
            className={`nav-tab ${activeTab === 'results' ? 'active' : ''}`}
            onClick={() => setActiveTab('results')}
          >
            Results
          </button>
        </nav>

        <div className="header-actions" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sync-pill"
            onClick={() => setShowSyncModal(true)}
            title="Multi-device live sync settings & room link"
          >
            <span className={`sync-dot ${syncStatus}`} />
            <span>{syncLabel}</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleExportData}>Export JSON</button>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
            Import JSON
            <input type="file" onChange={handleImportData} style={{ display: 'none' }} accept=".json,application/json" />
          </label>
        </div>
      </header>

      <main className="container">
        {activeTab === 'competitors' && (
          <CompetitorList
            competitors={competitors}
            setCompetitors={setCompetitors}
            onClearAll={handleClearAllData}
            tournamentMode={tournamentMode}
            setTournamentMode={handleSetTournamentMode}
            totalCourts={totalCourts}
            setTotalCourts={setTotalCourts}
          />
        )}

        {activeTab === 'divisions' && (
          <div className="card">
            {regenerateToast && (
              <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', backgroundColor: '#dbeafe', color: '#1e40af', borderRadius: '6px', fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>Bracket regenerated & shuffled for: <strong>{regenerateToast}</strong></span>
                <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>(Same academy players separated)</span>
              </div>
            )}

            <div className="card-title" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>
                Active Divisions ({filteredDivisionsList.length}
                {filteredDivisionsList.length !== totalDivCount ? ` of ${totalDivCount}` : ''})
              </span>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }} className="no-print">
                {filteredDivisionsList.length > 0 && filteredDivisionsList.length < totalDivCount && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ borderColor: '#2563eb', color: '#1d4ed8', backgroundColor: '#eff6ff' }}
                    onClick={handleDownloadFilteredBracketsPdf}
                    disabled={!!pdfExportMode}
                    title="Download all currently filtered divisions / categories / gender brackets as one multi-page PDF"
                  >
                    {pdfExportMode === 'filtered'
                      ? 'Building Filtered PDF...'
                      : `Download Filtered PDF (${filteredDivisionsList.length})`}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleDownloadAllBracketsPdf}
                  disabled={totalDivCount === 0 || !!pdfExportMode}
                  title="Download all active divisions and weight categories (including single-athlete categories) as one multi-page PDF"
                >
                  {pdfExportMode === 'all' ? 'Building PDF...' : `Download All Brackets PDF (${totalDivCount})`}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleGenerateAllBrackets}
                  disabled={totalDivCount === 0}
                >
                  Generate All Brackets
                </button>
              </div>
            </div>

            {/* Multi-Filter Bar for Divisions (Tier, Event, Category, Division, Gender) */}
            {renderDivisionFilterBar()}

            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Division Name</th>
                    <th>Category Tier</th>
                    <th>Competitors</th>
                    <th>Bracket Status</th>
                    <th>Court / Ring</th>
                    <th className="no-print" style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDivisionsList.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                        No divisions found matching the selected filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredDivisionsList.map(div => {
                      const isFreshers = div.categoryType === 'Freshers';
                      return (
                        <tr key={div.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span className="badge badge-purple">{div.event || 'Kyorugi'}</span>
                              <strong>{div.name}</strong>
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${isFreshers ? 'badge-green' : 'badge-blue'}`}>
                              {isFreshers ? 'Freshers' : 'Regular'}
                            </span>
                          </td>
                          <td>{div.count} Athletes</td>
                          <td>
                            {brackets[div.id] ? (
                              <span className="badge badge-blue">Generated ({brackets[div.id].length} Rounds)</span>
                            ) : (
                              <span className="badge badge-gray">Not Generated</span>
                            )}
                          </td>
                          <td>
                            <select
                              className="form-control"
                              style={{ width: 'auto', minWidth: '110px', fontSize: '0.85rem', padding: '0.3rem 0.5rem' }}
                              value={divisionCourts[div.id] || ''}
                              onChange={(e) => handleAssignCourt(div.id, e.target.value)}
                            >
                              <option value="">Unassigned</option>
                              {Array.from({ length: totalCourts }, (_, i) => i + 1).map(courtNum => (
                                <option key={courtNum} value={courtNum}>
                                  Court {courtNum}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="no-print" style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => downloadDivisionsPdf([div], div.name, div.id)}
                                disabled={div.count < 1 || !!pdfExportMode}
                                title={`Download ${div.name} bracket PDF`}
                              >
                                {pdfExportMode === div.id ? 'PDF...' : 'PDF'}
                              </button>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  const isAlreadyGenerated = !!brackets[div.id];
                                  handleGenerateBracket(div.id);
                                  if (!isAlreadyGenerated) {
                                    setSelectedDivisionId(div.id);
                                    setActiveTab('brackets');
                                  } else {
                                    setRegenerateToast(div.name);
                                    setTimeout(() => setRegenerateToast(null), 3000);
                                  }
                                }}
                                disabled={div.count < 1}
                              >
                                {brackets[div.id] ? 'Regenerate' : 'Generate'}
                              </button>
                              {brackets[div.id] && (
                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => {
                                    setSelectedDivisionId(div.id);
                                    setActiveTab('brackets');
                                  }}
                                >
                                  View Bracket
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {activeTab === 'brackets' && (() => {
          const activeViewingDiv = selectedDivisionId ? divisions[selectedDivisionId] : null;
          const activeBaseId = activeViewingDiv ? (activeViewingDiv.baseDivId || activeViewingDiv.id) : null;
          const activeSiblingGroups = (tournamentMode === 'group4' && activeBaseId)
            ? Object.values(divisions)
              .filter(d => (d.baseDivId || d.id) === activeBaseId)
              .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1))
            : [];
          const isMultiGroupViewing = tournamentMode === 'group4' && activeSiblingGroups.length > 1;
          const hasCustomGroupOverrides = activeSiblingGroups.some(g => g.usesManualGroups);

          return (
            <div className="card">
              {/* Multi-Filter Pills & Dropdowns for Brackets */}
              {renderDivisionFilterBar()}

              <div className="card-title no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {activeViewingDiv && (
                    <span className={`badge ${activeViewingDiv.categoryType === 'Freshers' ? 'badge-green' : 'badge-blue'}`}>
                      {activeViewingDiv.categoryType === 'Freshers' ? 'Freshers' : 'Regular'}
                    </span>
                  )}
                  <span>
                    {activeViewingDiv
                      ? (isMultiGroupViewing
                        ? `${activeViewingDiv.name.replace(/\s*\(Group \d+\)$/i, '')} (${activeSiblingGroups.length} Groups)`
                        : activeViewingDiv.name)
                      : 'Bracket Viewer'}
                  </span>
                </div>

                <select
                  value={selectedDivisionId}
                  onChange={(e) => {
                    setSelectedDivisionId(e.target.value);
                    setGroupShiftSource(null);
                  }}
                  className="form-control"
                  style={{ width: 'auto', minWidth: '260px' }}
                >
                  <option value="" disabled>Select a division</option>
                  {freshersDivisions.length > 0 && (
                    <optgroup label="Freshers Divisions">
                      {freshersDivisions.map(div => (
                        <option key={div.id} value={div.id}>
                          {div.name} ({div.count} players)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {regularDivisions.length > 0 && (
                    <optgroup label="Regular Divisions">
                      {regularDivisions.map(div => (
                        <option key={div.id} value={div.id}>
                          {div.name} ({div.count} players)
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>

                {selectedDivisionId && !isMultiGroupViewing && tournamentMode === 'group4' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ borderColor: '#16a34a', color: '#15803d', backgroundColor: '#f0fdf4' }}
                    onClick={() => handleCreateNewGroup4Pool(activeBaseId)}
                    title="Create a new empty Group pool in this category so you can split or move players"
                  >
                    + New Group
                  </button>
                )}

                {selectedDivisionId && !isMultiGroupViewing && !brackets[selectedDivisionId] && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ borderColor: '#16a34a', color: '#15803d', backgroundColor: '#f0fdf4' }}
                      onClick={() => setAddPlayersModalDivId(selectedDivisionId)}
                      title="Add player(s) directly to this division"
                    >
                      + Add Player
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ borderColor: '#2563eb', color: '#1d4ed8', backgroundColor: '#eff6ff' }}
                      onClick={() => setManagePlayersModalDivId(selectedDivisionId)}
                      title="Delete or manage athletes in this division"
                    >
                      Delete / Place
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleGenerateBracket(selectedDivisionId)}
                      disabled={(divisions[selectedDivisionId]?.count || 0) < 1}
                    >
                      Generate Bracket
                    </button>
                  </>
                )}

                {isMultiGroupViewing && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {activeSiblingGroups.some(grp => !brackets[grp.id]) && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          const now = Date.now();
                          applyLocalMutation(prev => {
                            const nextBrackets = { ...prev.brackets };
                            const nextUpdatedAt = { ...(prev.bracketUpdatedAt || {}) };
                            activeSiblingGroups.forEach(grp => {
                              if (!nextBrackets[grp.id] && grp.competitors.length >= 1) {
                                nextBrackets[grp.id] = generateBracket(grp.competitors);
                                nextUpdatedAt[grp.id] = now;
                              }
                            });
                            return {
                              ...prev,
                              brackets: nextBrackets,
                              bracketUpdatedAt: nextUpdatedAt
                            };
                          }, { immediatePush: true });
                        }}
                      >
                        Generate All {activeSiblingGroups.length} Groups
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ borderColor: '#16a34a', color: '#15803d', backgroundColor: '#f0fdf4' }}
                      onClick={() => handleCreateNewGroup4Pool(activeBaseId)}
                      title="Add a new empty Group pool in this category to move or add athletes"
                    >
                      + New Group
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => downloadDivisionsPdf(activeSiblingGroups, activeViewingDiv?.name?.replace(/\s*\(Group \d+\)$/i, '') || 'group4_category', `cat_${activeBaseId}`)}
                      disabled={!!pdfExportMode}
                      title="Download all groups of this category in one PDF"
                    >
                      {pdfExportMode === `cat_${activeBaseId}` ? 'Building PDF...' : `Category PDF (${activeSiblingGroups.length} Groups)`}
                    </button>
                    {hasCustomGroupOverrides && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleRebalanceGroup4Category(activeBaseId)}
                        title="Reset manual cross-group moves and auto-balance groups"
                      >
                        Rebalance Groups
                      </button>
                    )}
                  </div>
                )}

                <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {filteredDivisionsList.length > 0 && filteredDivisionsList.length < totalDivCount && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ borderColor: '#2563eb', color: '#1d4ed8', backgroundColor: '#eff6ff' }}
                      onClick={handleDownloadFilteredBracketsPdf}
                      disabled={!!pdfExportMode}
                      title="Download all currently filtered divisions / categories / gender brackets in one PDF"
                    >
                      {pdfExportMode === 'filtered'
                        ? 'Building Filtered PDF...'
                        : `Download Filtered PDF (${filteredDivisionsList.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleDownloadAllBracketsPdf}
                    disabled={totalDivCount === 0 || !!pdfExportMode}
                    title="Download all divisions & single-athlete categories in one PDF"
                  >
                    {pdfExportMode === 'all' ? 'Building PDF...' : `Download All PDF (${totalDivCount})`}
                  </button>
                </div>
              </div>

              {isMultiGroupViewing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div
                    className="no-print"
                    style={{
                      padding: '0.65rem 0.9rem',
                      borderRadius: '8px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      fontSize: '0.82rem',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <span>
                      <strong>All {activeSiblingGroups.length} Pools Shown Together:</strong> Drag any athlete onto an opponent in another group to swap pools, or drop onto a group header to move into an open slot (max 4 per pool).
                    </span>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {activeSiblingGroups.map(grp => (
                        <a
                          key={grp.id}
                          href={`#group-panel-${grp.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            setSelectedDivisionId(grp.id);
                            const el = document.getElementById(`group-panel-${grp.id}`);
                            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className={`btn btn-sm ${grp.id === selectedDivisionId ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem', textDecoration: 'none' }}
                        >
                          Group {grp.groupIndex} ({grp.count})
                        </a>
                      ))}
                    </div>
                  </div>

                  {activeSiblingGroups.map(grp => {
                    const grpRounds = grp.count > 0 ? brackets[grp.id] : null;
                    const isDropHovered = dragTargetGroupId === grp.id;
                    const isShiftMoveTarget = Boolean(
                      groupShiftMode &&
                      groupShiftSource &&
                      groupShiftSource.divisionId !== grp.id &&
                      grp.count < 4
                    );
                    return (
                      <div
                        key={grp.id}
                        id={`group-panel-${grp.id}`}
                        onClick={isShiftMoveTarget && !grpRounds ? () => handleGroupShiftSelect({ divisionId: grp.id, competitor: null }) : undefined}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragTargetGroupId !== grp.id) setDragTargetGroupId(grp.id);
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget)) {
                            setDragTargetGroupId('');
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragTargetGroupId('');
                          try {
                            const dataStr = e.dataTransfer?.getData('application/json') || e.dataTransfer?.getData('text/plain');
                            const parsed = dataStr ? JSON.parse(dataStr) : (typeof window !== 'undefined' ? window.__tkdDragPayload : null);
                            if (typeof window !== 'undefined') window.__tkdDragPayload = null;
                            if (parsed?.competitorId && parsed?.divisionId && parsed.divisionId !== grp.id) {
                              handleCrossGroupDrop({
                                sourceDivisionId: parsed.divisionId,
                                sourceCompetitorId: parsed.competitorId,
                                targetDivisionId: grp.id,
                                targetCompetitorId: null
                              });
                            }
                          } catch {
                            // ignore invalid drop payload
                          }
                        }}
                        style={{
                          border: isDropHovered || isShiftMoveTarget
                            ? '2px dashed #2563eb'
                            : grp.id === selectedDivisionId
                              ? '2px solid #93c5fd'
                              : '1px solid var(--border-color)',
                          borderRadius: '10px',
                          padding: '0.9rem',
                          backgroundColor: isDropHovered ? '#eff6ff' : '#ffffff',
                          cursor: isShiftMoveTarget && !grpRounds ? 'pointer' : 'default',
                          transition: 'border-color 0.15s ease, background-color 0.15s ease',
                          pageBreakAfter: 'always'
                        }}
                      >
                        <div
                          className="no-print"
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.6rem',
                            marginBottom: '0.65rem',
                            paddingBottom: '0.55rem',
                            borderBottom: '1px solid var(--border-color)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span className="badge badge-blue" style={{ fontSize: '0.8rem', padding: '0.25rem 0.6rem' }}>
                              Group {grp.groupIndex}
                            </span>
                            <strong style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}>{grp.name}</strong>
                            <span className={`badge ${grp.count < 4 ? 'badge-green' : 'badge-gray'}`}>
                              {grp.count} / 4 Athletes
                            </span>
                            {grp.count < 4 && (
                              <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 600 }}>
                                • Open drop slot
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <select
                              className="form-control"
                              style={{ width: 'auto', minWidth: '105px', fontSize: '0.8rem', padding: '0.25rem 0.45rem' }}
                              value={divisionCourts[grp.id] || ''}
                              onChange={(e) => handleAssignCourt(grp.id, e.target.value)}
                            >
                              <option value="">Unassigned</option>
                              {Array.from({ length: totalCourts }, (_, i) => i + 1).map(cNum => (
                                <option key={cNum} value={cNum}>Court {cNum}</option>
                              ))}
                            </select>

                            {!grpRounds && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{ borderColor: '#16a34a', color: '#15803d', backgroundColor: '#f0fdf4' }}
                                  onClick={() => setAddPlayersModalDivId(grp.id)}
                                >
                                  + Add Player
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{ borderColor: '#2563eb', color: '#1d4ed8', backgroundColor: '#eff6ff' }}
                                  onClick={() => setManagePlayersModalDivId(grp.id)}
                                >
                                  Delete / Place
                                </button>
                                {grp.count === 0 ? (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{ borderColor: '#ef4444', color: '#b91c1c', backgroundColor: '#fef2f2' }}
                                    onClick={() => handleRemoveEmptyGroup4Pool(grp.id)}
                                    title="Remove this empty group pool"
                                  >
                                    Remove Empty Group
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => handleGenerateBracket(grp.id)}
                                    disabled={grp.count < 1}
                                  >
                                    Generate Bracket
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {grpRounds ? (
                          <BracketView
                            divisionId={grp.id}
                            divisionName={grp.name}
                            courtNo={divisionCourts[grp.id]}
                            rounds={grpRounds}
                            event={grp.event}
                            categoryType={grp.categoryType}
                            competitorsCount={grp.count}
                            setBrackets={setBrackets}
                            onRegenerate={() => handleGenerateBracket(grp.id)}
                            onOpenAddPlayers={() => setAddPlayersModalDivId(grp.id)}
                            onOpenManagePlayers={() => setManagePlayersModalDivId(grp.id)}
                            onCrossDivisionDrop={handleCrossGroupDrop}
                            hideHeaderTitle={true}
                            sharedShiftMode={groupShiftMode}
                            sharedShiftSource={groupShiftSource}
                            onToggleSharedShift={handleToggleGroupShift}
                            onSharedShiftSelect={handleGroupShiftSelect}
                          />
                        ) : (
                          <div style={{ textAlign: 'center', padding: '1.75rem', color: isShiftMoveTarget ? '#1d4ed8' : 'var(--text-muted)', fontSize: '0.88rem', fontWeight: isShiftMoveTarget ? 600 : 400 }}>
                            {isShiftMoveTarget
                              ? `Click here to move ${groupShiftSource.competitorName} into Group ${grp.groupIndex} (${grp.count}/4 athletes)`
                              : grp.count === 0
                                ? `Group ${grp.groupIndex} is empty (0 / 4 athletes). Drag any athlete card from another group onto this box, click + Add Player, or open Delete / Place on another group to move players here.`
                                : `No bracket generated for Group ${grp.groupIndex} yet (${grp.count} ${grp.count === 1 ? 'athlete' : 'athletes'}: ${grp.competitors.map(c => c.name).join(', ')}).`}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : selectedDivisionId && brackets[selectedDivisionId] ? (
                <BracketView
                  divisionId={selectedDivisionId}
                  divisionName={divisions[selectedDivisionId]?.name}
                  courtNo={divisionCourts[selectedDivisionId]}
                  rounds={brackets[selectedDivisionId]}
                  event={divisions[selectedDivisionId]?.event}
                  categoryType={divisions[selectedDivisionId]?.categoryType}
                  competitorsCount={divisions[selectedDivisionId]?.count}
                  setBrackets={setBrackets}
                  onRegenerate={() => handleGenerateBracket(selectedDivisionId)}
                  onOpenAddPlayers={() => setAddPlayersModalDivId(selectedDivisionId)}
                  onOpenManagePlayers={() => setManagePlayersModalDivId(selectedDivisionId)}
                  onCrossDivisionDrop={handleCrossGroupDrop}
                />
              ) : (
                <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
                  {selectedDivisionId
                    ? "This division has no generated bracket. Click 'Generate Bracket' above."
                    : "Please select a division to view its bracket."}
                </div>
              )}
            </div>
          );
        })()}

        {activeTab === 'results' && (
          <ResultsView
            divisions={divisions}
            brackets={brackets}
            divisionCourts={divisionCourts}
            totalCourts={totalCourts}
            setBrackets={setBrackets}
          />
        )}
      </main>

      {/* Add Player Directly to Viewed Bracket Modal */}
      {addPlayersModalDivId && divisions[addPlayersModalDivId] && (
        <AddPlayersModal
          division={divisions[addPlayersModalDivId]}
          onClose={() => setAddPlayersModalDivId('')}
          onAddPlayers={handleAddPlayersToDivision}
        />
      )}

      {/* Manage (Delete / Place / Move Group) Players in Viewed Bracket Modal */}
      {managePlayersModalDivId && divisions[managePlayersModalDivId] && (
        <ManageBracketPlayersModal
          division={divisions[managePlayersModalDivId]}
          rounds={brackets[managePlayersModalDivId] || []}
          siblingGroups={
            tournamentMode === 'group4'
              ? Object.values(divisions)
                .filter(d => (d.baseDivId || d.id) === (divisions[managePlayersModalDivId].baseDivId || divisions[managePlayersModalDivId].id))
                .sort((a, b) => (a.groupIndex || 1) - (b.groupIndex || 1))
              : []
          }
          onClose={() => setManagePlayersModalDivId('')}
          onPlacePlayer={handlePlacePlayerInDivision}
          onMoveToGroup={handleMovePlayerToGroup}
          onDeletePlayer={handleDeletePlayerFromDivision}
        />
      )}

      {/* Multi-Device Live Sync Modal */}
      {showSyncModal && (
        <div className="modal-overlay no-print" onClick={(e) => e.target.classList.contains('modal-overlay') && setShowSyncModal(false)}>
          <div className="modal-content">
            <div className="modal-header">
              <h3>Multi-Device Live Sync</h3>
              <button type="button" className="modal-close" onClick={() => setShowSyncModal(false)}>&times;</button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{
                padding: '0.85rem 1rem',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.35rem',
                fontSize: '0.85rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className={`sync-dot ${syncStatus}`} />
                    {syncStatus === 'synced' ? 'Connected & Synced' : syncStatus === 'syncing' ? 'Syncing with server...' : 'Offline / Local Mode'}
                  </span>
                  <span className="badge badge-blue">
                    {syncStorageMode === 'blob'
                      ? 'Cloud Sync'
                      : syncStorageMode === 'postgres'
                        ? 'Cloud DB'
                        : syncStorageMode === 'kv'
                          ? 'Cloud KV'
                          : syncStorageMode === 'relay'
                            ? 'Live Server Relay'
                            : 'Local Only'}
                  </span>
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                  Active Room: <strong>{roomId}</strong>
                  {lastSyncedAt ? ` • Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}
                </div>
              </div>

              <form onSubmit={handleSwitchRoom} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label className="form-label">Tournament Sync Room Code</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    className="form-control"
                    value={roomInput}
                    onChange={e => setRoomInput(e.target.value)}
                    placeholder="e.g. kukkiwon-2026"
                  />
                  <button type="submit" className="btn btn-primary btn-sm" style={{ whiteSpace: 'nowrap' }}>
                    Join Room
                  </button>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Open the same room code (or share the link below) on tablets, phones, or court laptops to keep competitors, brackets, and match scores synced live. Different courts can score different divisions simultaneously without overwriting each other.
                </div>
              </form>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopySyncLink} style={{ flex: 1 }}>
                  {copyFeedback ? 'Link Copied!' : 'Copy Shareable Sync Link'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => pullFromServer(roomId, true)}
                >
                  Sync Now
                </button>
              </div>

              {(syncStorageMode === 'relay' || syncStorageMode === 'local') && (
                <div style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '6px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  color: '#1e40af',
                  fontSize: '0.76rem',
                  lineHeight: 1.45
                }}>
                  <strong>Tip for Production Multi-Region Cloud Sync:</strong> For 100% persistent cloud sync across Vercel cold starts, add <code>DATABASE_URL</code> (Neon Postgres) or <code>UPSTASH_REDIS_REST_URL</code> &amp; <code>UPSTASH_REDIS_REST_TOKEN</code> in your Vercel project Environment Variables. The app auto-detects it with zero code changes.
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowSyncModal(false)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function isAdminHashRoute() {
  if (typeof window === 'undefined') return false;
  return /^#\/?admin(\/|$|\?)/i.test(window.location.hash || '');
}

function getKeyParamFromUrl() {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('key') || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

function stripKeyParamFromUrl() {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('key')) {
      url.searchParams.delete('key');
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // ignore
  }
}

function App() {
  const embeddedEvtMgr = useMemo(() => isEmbeddedEvtMgr(), []);
  const [isAdminRoute, setIsAdminRoute] = useState(() => (embeddedEvtMgr ? false : isAdminHashRoute()));
  const [urlKey] = useState(() => getKeyParamFromUrl());
  const [accessSession, setAccessSession] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [isVerifyingKey, setIsVerifyingKey] = useState(false);
  const [gateError, setGateError] = useState('');
  const [lockNotice, setLockNotice] = useState('');
  const [accessOfflineNotice, setAccessOfflineNotice] = useState('');
  const [remainingMs, setRemainingMs] = useState(null);

  const checkingRef = useRef(false);

  // Hash router for /#/admin
  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminRoute(isAdminHashRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const activateKeyWithServer = useCallback(async (rawKey, { fromStartup = false } = {}) => {
    const cleanKey = String(rawKey || '').trim().toUpperCase();
    if (!cleanKey) return false;

    setIsVerifyingKey(true);
    setGateError('');
    if (!fromStartup) setLockNotice('');

    try {
      const res = await verifyAccessKey(cleanKey);
      if (!res.ok || !res.valid || !res.key) {
        if (fromStartup && res.networkError) {
          // If server is temporarily unreachable on refresh for an already-verified session, check server-less fallback only if not expired
          setGateError(res.error || 'Unable to verify your saved pass. Please reconnect and try again.');
          return false;
        }
        clearStoredAccessSession();
        setAccessSession(null);
        setGateError(res.error || 'Invalid or expired access key.');
        return false;
      }

      if (res.serverTime) {
        setServerOffsetMs(res.serverTime - Date.now());
      }
      saveStoredAccessSession(res.key);
      setAccessSession(res.key);
      setAccessOfflineNotice('');
      setLockNotice('');
      stripKeyParamFromUrl();
      return true;
    } finally {
      setIsVerifyingKey(false);
    }
  }, []);

  // Verify ?key= URL parameter or stored session on startup (skipping when in /#/admin or embedded in EvtMgr)
  useEffect(() => {
    if (embeddedEvtMgr || isAdminRoute) return;
    if (urlKey) {
      activateKeyWithServer(urlKey, { fromStartup: true });
      return;
    }
    const stored = loadStoredAccessSession();
    if (stored?.key) {
      activateKeyWithServer(stored.key, { fromStartup: true });
    }
  }, [embeddedEvtMgr, isAdminRoute, urlKey, activateKeyWithServer]);

  // Lock helper (active tournament state is already saved in localStorage on every edit)
  const lockWithNotice = useCallback((reason) => {
    clearStoredAccessSession();
    setAccessSession(null);
    setRemainingMs(null);
    setAccessOfflineNotice('');
    setLockNotice(reason || 'Your tournament pass has expired or been revoked. Your local brackets and match data are safely preserved.');
  }, []);

  // 30-second server heartbeat poll during active session
  const runHeartbeat = useCallback(async () => {
    if (!accessSession?.key || checkingRef.current) return;
    checkingRef.current = true;
    try {
      const res = await heartbeatAccessKey(accessSession.key);
      if (res.networkError) {
        setAccessOfflineNotice('Offline check paused');
        return;
      }
      const rejectionCodes = ['EXPIRED', 'REVOKED', 'PAUSED', 'DEVICE_RESET', 'NOT_FOUND', 'DEVICE_LIMIT', 'MISSING_KEY', 'MISSING_DEVICE'];
      const isExplicitKeyRejection = rejectionCodes.includes(res.code) || [401, 403, 404].includes(Number(res.status));
      if (!isExplicitKeyRejection && (!res.ok || !res.valid || !res.key || Number(res.status) >= 500)) {
        setAccessOfflineNotice('Server check paused');
        return;
      }
      setAccessOfflineNotice('');
      if (!res.ok || !res.valid || !res.key) {
        const msgByCode = {
          EXPIRED: 'Your tournament pass has expired. Your brackets & scores are safely saved — enter a renewed or new key to continue.',
          REVOKED: 'This access key was revoked by the administrator. Your brackets & scores are safely saved.',
          PAUSED: 'This access key was paused by the administrator. Your brackets & scores are safely saved.',
          DEVICE_RESET: 'Your device session was reset by the administrator. Please re-enter the access key to continue.'
        };
        lockWithNotice(msgByCode[res.code] || res.error);
        return;
      }
      if (res.serverTime) {
        setServerOffsetMs(res.serverTime - Date.now());
      }
      saveStoredAccessSession(res.key);
      setAccessSession(res.key);
    } finally {
      checkingRef.current = false;
    }
  }, [accessSession, lockWithNotice]);

  useEffect(() => {
    if (embeddedEvtMgr || isAdminRoute || !accessSession?.key) return;
    const hbInterval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        runHeartbeat();
      }
    }, 180000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        runHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(hbInterval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [embeddedEvtMgr, isAdminRoute, accessSession?.key, runHeartbeat]);

  // Server-adjusted 1-second countdown timer; triggers immediate heartbeat confirmation at 0
  useEffect(() => {
    if (embeddedEvtMgr || isAdminRoute || !accessSession) {
      setRemainingMs(null);
      return;
    }
    if (accessSession.validityMode === 'lifetime' || !accessSession.expiresAt) {
      setRemainingMs(null);
      return;
    }

    let expiryConfirmed = false;
    const updateCountdown = () => {
      const approxServerNow = Date.now() + serverOffsetMs;
      const rem = Math.max(0, Number(accessSession.expiresAt) - approxServerNow);
      setRemainingMs(rem);
      if (rem <= 0 && !expiryConfirmed) {
        expiryConfirmed = true;
        runHeartbeat();
      }
    };

    updateCountdown();
    const tick = setInterval(updateCountdown, 1000);
    return () => clearInterval(tick);
  }, [embeddedEvtMgr, isAdminRoute, accessSession, serverOffsetMs, runHeartbeat]);

  if (embeddedEvtMgr) {
    return (
      <FixturesWorkspace
        accessSession={null}
        accessRemainingMs={null}
        isExpiringSoon={false}
        accessOfflineNotice=""
        onSwitchKey={() => { }}
      />
    );
  }

  if (isAdminRoute) {
    return (
      <AdminAccessPanel
        onExitAdmin={() => {
          window.location.hash = '';
          setIsAdminRoute(false);
        }}
      />
    );
  }

  if (!accessSession) {
    const fallbackStored = loadStoredAccessSession();
    return (
      <AccessGateScreen
        initialKey={urlKey || fallbackStored?.key || ''}
        initialError={gateError}
        lockNotice={lockNotice}
        isVerifying={isVerifyingKey}
        onVerifyKey={(k) => activateKeyWithServer(k, { fromStartup: false })}
        onOpenAdmin={() => {
          window.location.hash = '#/admin';
          setIsAdminRoute(true);
        }}
      />
    );
  }

  const isExpiringSoon = accessSession.validityMode !== 'lifetime' && remainingMs !== null && remainingMs > 0 && remainingMs <= 5 * 60 * 1000;

  return (
    <FixturesWorkspace
      accessSession={accessSession}
      accessRemainingMs={remainingMs}
      isExpiringSoon={isExpiringSoon}
      accessOfflineNotice={accessOfflineNotice}
      onSwitchKey={() => {
        clearStoredAccessSession();
        setAccessSession(null);
        setGateError('');
        setLockNotice('Switched out of previous pass. Your tournament brackets & data are safely preserved locally.');
      }}
    />
  );
}

export default App;
