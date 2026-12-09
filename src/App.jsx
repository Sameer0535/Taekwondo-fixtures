import kyorixLogo from './assets/kyorix-logo.png';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import CompetitorList from './components/CompetitorList';
import BracketView from './components/BracketView';
import ResultsView from './components/ResultsView';
import AccessGateScreen from './components/AccessGateScreen';
import AdminAccessPanel from './components/AdminAccessPanel';
import { generateBracket } from './utils/bracketBuilder';
import { SEED_DASARA_COMPETITORS, SEED_DASARA_BRACKETS } from './data/seedData';
import { getCompetitorDivision, EVENT_TYPES } from './data/tournamentCategories';
import { exportTournamentJson } from './utils/downloadUtils';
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
  saveRoomToLocalStorage
} from './utils/syncEngine';
import './App.css';

const SAMPLE_COMPETITORS = [
  // === KYORUGI - REGULAR ===
  // Division: Male Over 17 Under 68kg (5 players - tests walkovers & bye propagation)
  { id: 'c1', name: 'Lee Dae-hoon', club: 'Seoul TKD', country: 'KOR', seed: 1, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 68kg', rank: '3rd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c2', name: 'Alexei Denisenko', club: 'Rostov Club', country: 'RUS', seed: 2, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 68kg', rank: '2nd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c3', name: 'Joel Gonzalez', club: 'Madrid High Performance', country: 'ESP', seed: 3, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 68kg', rank: '4th Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c4', name: 'Servet Tazegul', club: 'Istanbul Warriors', country: 'TUR', seed: 4, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 68kg', rank: '3rd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c5', name: 'Ahmad Abughaush', club: 'Amman Lions', country: 'JOR', seed: null, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 68kg', rank: '1st Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },

  // Division: Female Over 17 Under 57kg (4 players - perfect power of 2)
  { id: 'c6', name: 'Jade Jones', club: 'Manchester Elite', country: 'GBR', seed: 1, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Under 57kg', rank: '3rd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c7', name: 'Eva Calvo', club: 'Madrid High Performance', country: 'ESP', seed: 2, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Under 57kg', rank: '2nd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c8', name: 'Hedaya Malak', club: 'Cairo TKD Academy', country: 'EGY', seed: 3, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Under 57kg', rank: '1st Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c9', name: 'Kimia Alizadeh', club: 'Karaj Club', country: 'IRI', seed: 4, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Under 57kg', rank: '2nd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },

  // Division: Male Junior Under 59kg (3 players - tests single bye)
  { id: 'c10', name: 'Marc-Andre', club: 'Montreal Peak', country: 'CAN', seed: 1, gender: 'Male', ageCategory: 'Junior', weightClass: 'Under 59kg', rank: '1st Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c11', name: 'Park Tae-joon', club: 'Incheon High', country: 'KOR', seed: 2, gender: 'Male', ageCategory: 'Junior', weightClass: 'Under 59kg', rank: '1st Poom', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c12', name: 'Vito Dell\'Aquila', club: 'Roma Warriors', country: 'ITA', seed: null, gender: 'Male', ageCategory: 'Junior', weightClass: 'Under 59kg', rank: '1st Poom', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },

  // Division: Male Over 17 Under 80kg (4 players)
  { id: 'c13', name: 'Cheick Sallah Cisse', club: 'Abidjan Elite', country: 'IND', seed: 1, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 80kg', rank: '4th Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c14', name: 'Lutalo Muhammad', club: 'London Academy', country: 'GBR', seed: 2, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 80kg', rank: '3rd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c15', name: 'Milad Beigi', club: 'Baku Warriors', country: 'IND', seed: 3, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 80kg', rank: '3rd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },
  { id: 'c16', name: 'Albert Gaun', club: 'Moscow Club', country: 'RUS', seed: 4, gender: 'Male', ageCategory: 'Over 17', weightClass: 'Under 80kg', rank: '2nd Dan', event: 'Kyorugi', categoryType: 'Regular', subCategory: 'Individual' },

  // === KYORUGI - FRESHERS (Separate Divisions) ===
  // Division: Male Children Under 22kg (Freshers)
  { id: 'kf_c1', name: 'Aarav Gupta', club: 'Delhi TKD', country: 'IND', seed: 1, gender: 'Male', ageCategory: 'Children', weightClass: 'Under 22kg', rank: 'Yellow Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_c2', name: 'Reyansh Sharma', club: 'Mumbai TKD', country: 'IND', seed: 2, gender: 'Male', ageCategory: 'Children', weightClass: 'Under 22kg', rank: 'Yellow Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_c3', name: 'Vivaan Jain', club: 'Bangalore Center', country: 'IND', seed: null, gender: 'Male', ageCategory: 'Children', weightClass: 'Under 22kg', rank: 'Green Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_c4', name: 'Atharv Joshi', club: 'Pune TKD', country: 'IND', seed: null, gender: 'Male', ageCategory: 'Children', weightClass: 'Under 22kg', rank: 'Yellow Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },

  // Division: Female Sub Junior Under 24kg (Freshers)
  { id: 'kf_sj1', name: 'Ananya Singh', club: 'Delhi TKD', country: 'IND', seed: 1, gender: 'Female', ageCategory: 'Sub Junior', weightClass: 'Under 24kg', rank: 'Green Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_sj2', name: 'Diya Verma', club: 'Jaipur TKD', country: 'IND', seed: 2, gender: 'Female', ageCategory: 'Sub Junior', weightClass: 'Under 24kg', rank: 'Yellow Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_sj3', name: 'Myra Patel', club: 'Ahmedabad Strikers', country: 'IND', seed: null, gender: 'Female', ageCategory: 'Sub Junior', weightClass: 'Under 24kg', rank: 'Yellow Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_sj4', name: 'Kavya Nair', club: 'Kerala TKD', country: 'IND', seed: null, gender: 'Female', ageCategory: 'Sub Junior', weightClass: 'Under 24kg', rank: 'Green Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },

  // Division: Male Cadet Under 45kg (Freshers)
  { id: 'kf_cd1', name: 'Kabir Rao', club: 'Hyderabad Center', country: 'IND', seed: 1, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Under 45kg', rank: 'Blue Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_cd2', name: 'Aditya Mehta', club: 'Mumbai TKD', country: 'IND', seed: 2, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Under 45kg', rank: 'Green Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_cd3', name: 'Rohan Kapoor', club: 'Chandigarh TKD', country: 'IND', seed: null, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Under 45kg', rank: 'Blue Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'kf_cd4', name: 'Arjun Reddy', club: 'Bangalore Center', country: 'IND', seed: null, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Under 45kg', rank: 'Red Belt', event: 'Kyorugi', categoryType: 'Freshers', subCategory: 'Individual' },

  // === POOMSAE - FRESHERS & REGULAR ===
  // Freshers: Mix Pair Children
  { id: 'pm_f1', name: 'Aryan & Ishita', club: 'KTA', country: 'IND', seed: 1, gender: 'Mix Pair', ageCategory: 'Children', weightClass: 'Mix Pair', rank: '1st Poom', event: 'Poomsae', categoryType: 'Freshers', subCategory: 'Recognised Mix Pair' },
  { id: 'pm_f2', name: 'Rishi & Tanvi', club: 'Prince Tkd', country: 'IND', seed: 2, gender: 'Mix Pair', ageCategory: 'Children', weightClass: 'Mix Pair', rank: '1st Poom', event: 'Poomsae', categoryType: 'Freshers', subCategory: 'Recognised Mix Pair' },
  { id: 'pm_f3', name: 'Dhruv & Meera', club: 'Dominant', country: 'IND', seed: null, gender: 'Mix Pair', ageCategory: 'Children', weightClass: 'Mix Pair', rank: '1st Poom', event: 'Poomsae', categoryType: 'Freshers', subCategory: 'Recognised Mix Pair' },

  // Regular: Female Junior II (Under 15 Years) Recognised Individual
  { id: 'pm_r1', name: 'Chen Wei', club: 'Taipei Elite', country: 'TPE', seed: 1, gender: 'Female', ageCategory: 'Junior II (Under 15 Years)', weightClass: 'Individual', rank: '2nd Poom', event: 'Poomsae', categoryType: 'Regular', subCategory: 'Recognised Individual' },
  { id: 'pm_r2', name: 'Yuki Saito', club: 'Tokyo Academy', country: 'JPN', seed: 2, gender: 'Female', ageCategory: 'Junior II (Under 15 Years)', weightClass: 'Individual', rank: '2nd Poom', event: 'Poomsae', categoryType: 'Regular', subCategory: 'Recognised Individual' },
  { id: 'pm_r3', name: 'Sunita Rao', club: 'KTA', country: 'IND', seed: null, gender: 'Female', ageCategory: 'Junior II (Under 15 Years)', weightClass: 'Individual', rank: '1st Poom', event: 'Poomsae', categoryType: 'Regular', subCategory: 'Recognised Individual' },

  // === SPEED KICKING ===
  // Freshers: Junior Male Front Kick
  { id: 'sk_f1', name: 'Alex Miller', club: 'London Academy', country: 'GBR', seed: 1, gender: 'Male', ageCategory: 'Junior', weightClass: 'Front Kick', rank: '1st Dan', event: 'Speed Kicking', categoryType: 'Freshers', subCategory: 'Front Kick' },
  { id: 'sk_f2', name: 'Ryan Clark', club: 'Manchester Elite', country: 'GBR', seed: 2, gender: 'Male', ageCategory: 'Junior', weightClass: 'Front Kick', rank: '1st Dan', event: 'Speed Kicking', categoryType: 'Freshers', subCategory: 'Front Kick' },
  { id: 'sk_f3', name: 'Liam Davis', club: 'Dublin TKD', country: 'IRL', seed: null, gender: 'Male', ageCategory: 'Junior', weightClass: 'Front Kick', rank: '1st Dan', event: 'Speed Kicking', categoryType: 'Freshers', subCategory: 'Front Kick' },

  // Regular: Female Over 17 Round House Kick
  { id: 'sk_r1', name: 'Elena Rostova', club: 'Moscow Club', country: 'RUS', seed: 1, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Round House Kick', rank: '3rd Dan', event: 'Speed Kicking', categoryType: 'Regular', subCategory: 'Round House Kick' },
  { id: 'sk_r2', name: 'Clara Martin', club: 'Paris Elite', country: 'FRA', seed: 2, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Round House Kick', rank: '2nd Dan', event: 'Speed Kicking', categoryType: 'Regular', subCategory: 'Round House Kick' },
  { id: 'sk_r3', name: 'Maria Rossi', club: 'Roma Warriors', country: 'ITA', seed: null, gender: 'Female', ageCategory: 'Over 17', weightClass: 'Round House Kick', rank: '2nd Dan', event: 'Speed Kicking', categoryType: 'Regular', subCategory: 'Round House Kick' },

  // === BREAKING (E-BREAKING) ===
  // Freshers: Male Cadet Knife Hand
  { id: 'brk_f1', name: 'David Kim', club: 'Seoul TKD', country: 'KOR', seed: 1, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Knife Hand', rank: '1st Poom', event: 'Breaking', categoryType: 'Freshers', subCategory: 'Knife Hand' },
  { id: 'brk_f2', name: 'Kenji Sato', club: 'Osaka Center', country: 'JPN', seed: 2, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Knife Hand', rank: '1st Poom', event: 'Breaking', categoryType: 'Freshers', subCategory: 'Knife Hand' },
  { id: 'brk_f3', name: 'Lucas Silva', club: 'Rio Club', country: 'BRA', seed: null, gender: 'Male', ageCategory: 'Cadet', weightClass: 'Knife Hand', rank: '1st Poom', event: 'Breaking', categoryType: 'Freshers', subCategory: 'Knife Hand' },

  // Regular: Female Junior Side Kick
  { id: 'brk_r1', name: 'Chloe Dupont', club: 'Lyon TKD', country: 'FRA', seed: 1, gender: 'Female', ageCategory: 'Junior', weightClass: 'Side Kick', rank: '2nd Dan', event: 'Breaking', categoryType: 'Regular', subCategory: 'Side Kick' },
  { id: 'brk_r2', name: 'Anna Schmidt', club: 'Berlin TKD', country: 'GER', seed: 2, gender: 'Female', ageCategory: 'Junior', weightClass: 'Side Kick', rank: '2nd Dan', event: 'Breaking', categoryType: 'Regular', subCategory: 'Side Kick' },
  { id: 'brk_r3', name: 'Sophie Brown', club: 'London Academy', country: 'GBR', seed: null, gender: 'Female', ageCategory: 'Junior', weightClass: 'Side Kick', rank: '1st Dan', event: 'Breaking', categoryType: 'Regular', subCategory: 'Side Kick' },

  // === VIRTUAL TAEKWONDO ===
  // Freshers: Male Junior Individual
  { id: 'vt_f1', name: 'Tyler Vance', club: 'Cyber TKD', country: 'USA', seed: 1, gender: 'Male', ageCategory: 'Junior', weightClass: 'Individual', rank: '1st Dan', event: 'Virtual Taekwondo', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'vt_f2', name: 'Leo Sparks', club: 'Virtua Sports', country: 'KOR', seed: 2, gender: 'Male', ageCategory: 'Junior', weightClass: 'Individual', rank: '1st Dan', event: 'Virtual Taekwondo', categoryType: 'Freshers', subCategory: 'Individual' },
  { id: 'vt_f3', name: 'Mason Reed', club: 'Pixel Strikers', country: 'IND', seed: null, gender: 'Male', ageCategory: 'Junior', weightClass: 'Individual', rank: '1st Dan', event: 'Virtual Taekwondo', categoryType: 'Freshers', subCategory: 'Individual' },

  // Regular: Mix Gender Senior Individual
  { id: 'vt_r1', name: 'Jordan Lee', club: 'Meta Fighters', country: 'KOR', seed: 1, gender: 'Mix Gender', ageCategory: 'Senior', weightClass: 'Mix Gender', rank: '3rd Dan', event: 'Virtual Taekwondo', categoryType: 'Regular', subCategory: 'Mix Gender' },
  { id: 'vt_r2', name: 'Sam Rivera', club: 'Holo TKD', country: 'MEX', seed: 2, gender: 'Mix Gender', ageCategory: 'Senior', weightClass: 'Mix Gender', rank: '2nd Dan', event: 'Virtual Taekwondo', categoryType: 'Regular', subCategory: 'Mix Gender' },
  { id: 'vt_r3', name: 'Taylor Swift', club: 'Virtual Arena', country: 'USA', seed: null, gender: 'Mix Gender', ageCategory: 'Senior', weightClass: 'Mix Gender', rank: '2nd Dan', event: 'Virtual Taekwondo', categoryType: 'Regular', subCategory: 'Mix Gender' }
];

const SAMPLE_GROUP4_COMPETITORS = [
  // Male U-10 (10 players -> 3 groups of max 4 players)
  { id: 'g4_1', name: 'Rahul Sharma', club: 'Delhi TKD', country: 'IND', seed: 1, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_2', name: 'Aarav Patel', club: 'Mumbai TKD', country: 'IND', seed: 2, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Green Belt' },
  { id: 'g4_3', name: 'Kabir Singh', club: 'Punjab Academy', country: 'IND', seed: 3, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_4', name: 'Vivaan Joshi', club: 'Delhi TKD', country: 'IND', seed: 4, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Blue Belt' },
  { id: 'g4_5', name: 'Rohan Gupta', club: 'Bangalore Center', country: 'IND', seed: null, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_6', name: 'Aditya Verma', club: 'Pune TKD', country: 'IND', seed: null, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Green Belt' },
  { id: 'g4_7', name: 'Arjun Mehta', club: 'Jaipur TKD', country: 'IND', seed: null, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_8', name: 'Reyansh Deshmukh', club: 'Nagpur Club', country: 'IND', seed: null, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Green Belt' },
  { id: 'g4_9', name: 'Atharv Kulkarni', club: 'Nashik Academy', country: 'IND', seed: null, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_10', name: 'Vihaan Saxena', club: 'Lucknow Center', country: 'IND', seed: null, gender: 'Male', ageCategory: 'U-10', weightClass: '', rank: 'Blue Belt' },

  // Female U-8 (8 players -> 2 groups of 4 players)
  { id: 'g4_11', name: 'Ananya Roy', club: 'Kolkata Strikers', country: 'IND', seed: 1, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_12', name: 'Diya Kumar', club: 'Chennai Lions', country: 'IND', seed: 2, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_13', name: 'Sanya Malhotra', club: 'Delhi TKD', country: 'IND', seed: 3, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Green Belt' },
  { id: 'g4_14', name: 'Myra Kapoor', club: 'Mumbai TKD', country: 'IND', seed: 4, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_15', name: 'Isha Bhatia', club: 'Chandigarh TKD', country: 'IND', seed: null, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_16', name: 'Kavya Sharma', club: 'Agra Strikers', country: 'IND', seed: null, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Green Belt' },
  { id: 'g4_17', name: 'Riya Sen', club: 'Ranchi Center', country: 'IND', seed: null, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Yellow Belt' },
  { id: 'g4_18', name: 'Avani Reddy', club: 'Hyderabad Center', country: 'IND', seed: null, gender: 'Female', ageCategory: 'U-8', weightClass: '', rank: 'Yellow Belt' }
];

const OFFICIAL_SAMPLE_IDS = new Set([...SEED_DASARA_COMPETITORS, ...SAMPLE_COMPETITORS].map(c => c.id));
const GROUP4_SAMPLE_IDS = new Set(SAMPLE_GROUP4_COMPETITORS.map(c => c.id));

function buildSeedState(roomId) {
  const existing = loadRoomFromLocalStorage(roomId);
  if (existing) {
    return existing;
  }
  // Initial seed has timestamp 0 so any live remote room data always wins on first join
  const initial = normalizeStateShape({
    competitors: [...SEED_DASARA_COMPETITORS, ...SAMPLE_COMPETITORS],
    brackets: { ...SEED_DASARA_BRACKETS },
    divisionCourts: {},
    totalCourts: 4,
    tournamentMode: 'official',
    resetAt: 0,
    competitorsUpdatedAt: 0,
    bracketUpdatedAt: {},
    courtUpdatedAt: {},
    settingsUpdatedAt: 0
  });
  saveRoomToLocalStorage(roomId, initial);
  return initial;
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

  // Sync UI state
  const [syncStatus, setSyncStatus] = useState('syncing'); // 'synced' | 'syncing' | 'local' | 'error'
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
  const isPushingRef = useRef(false);
  const broadcastRef = useRef(null);

  const { competitors, brackets, divisionCourts, totalCourts, tournamentMode } = tournamentState;

  const [activeTab, setActiveTab] = useState('brackets');
  const [regenerateToast, setRegenerateToast] = useState(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState('Male_Dasara_Under_56kg');

  // Filter state for Divisions tab and Brackets tab
  const [divFilterTier, setDivFilterTier] = useState('all'); // 'all' | 'Regular' | 'Freshers'
  const [divFilterEvent, setDivFilterEvent] = useState('all'); // 'all' | Event Name

  // Broadcast to same-device tabs & parent/opener frames
  const broadcastLocalUpdate = useCallback((nextState, targetRoom) => {
    saveRoomToLocalStorage(targetRoom, nextState);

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
      const payload = {
        type: 'TKD_DRAWS_UPDATED',
        room: targetRoom,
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
      }, 250);
    }
  }, [roomId, flushPushToServer]);

  // Apply a local state mutation with automatic timestamping + local broadcast + server push
  const applyLocalMutation = useCallback((updater, { immediatePush = false } = {}) => {
    const next = normalizeStateShape(updater(stateRef.current));
    stateRef.current = next;
    setTournamentState(next);
    broadcastLocalUpdate(next, roomId);
    scheduleServerPush(roomId, immediatePush);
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
    const reloadFromLocal = () => {
      const stored = loadRoomFromLocalStorage(roomId);
      if (!stored) return;
      const { merged, changed } = mergeTournamentState(stateRef.current, stored);
      if (changed) {
        stateRef.current = merged;
        setTournamentState(merged);
      }
    };

    const handleMessage = (e) => {
      if (!e || !e.data) return;
      if (e.data.type === 'TKD_RELOAD_BRACKETS' || e.data.type === 'TKD_SYNC_ROSTER' || e.data.type === 'TKD_DRAWS_RELOAD') {
        reloadFromLocal();
        pullFromServer(roomId, true);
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
        pullFromServer(roomId, false);
      }
    };

    const handleOnline = () => {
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

    // 3. Initial pull on mount / room switch
    pullFromServer(roomId, true);

    // 4. Periodic live sync poll (every 2.5s when visible)
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible' && !isPushingRef.current) {
        pullFromServer(roomId, false);
      }
    }, 2500);

    return () => {
      clearInterval(pollInterval);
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

  // Wrapped setters passed to children (automatically stamp timestamps & trigger sync)
  const setCompetitors = useCallback((updater) => {
    const now = Date.now();
    applyLocalMutation(prev => {
      const nextComps = typeof updater === 'function' ? updater(prev.competitors) : updater;
      return {
        ...prev,
        competitors: Array.isArray(nextComps) ? nextComps : [],
        competitorsUpdatedAt: now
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
    }, { immediatePush: true });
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
    const curComps = stateRef.current.competitors || [];
    const isPureOfficialSample = curComps.length > 0 && curComps.every(c => OFFICIAL_SAMPLE_IDS.has(c.id));
    const isPureGroup4Sample = curComps.length > 0 && curComps.every(c => GROUP4_SAMPLE_IDS.has(c.id));

    if (newMode === 'group4' && isPureOfficialSample) {
      applyLocalMutation(prev => ({
        ...prev,
        tournamentMode: newMode,
        competitors: SAMPLE_GROUP4_COMPETITORS,
        brackets: {},
        resetAt: now,
        competitorsUpdatedAt: now,
        bracketUpdatedAt: {},
        settingsUpdatedAt: now
      }));
      setSelectedDivisionId('');
      return;
    }

    if (newMode === 'official' && isPureGroup4Sample) {
      applyLocalMutation(prev => ({
        ...prev,
        tournamentMode: newMode,
        competitors: [...SEED_DASARA_COMPETITORS, ...SAMPLE_COMPETITORS],
        brackets: { ...SEED_DASARA_BRACKETS },
        resetAt: now,
        competitorsUpdatedAt: now,
        bracketUpdatedAt: {},
        settingsUpdatedAt: now
      }));
      setSelectedDivisionId('Male_Dasara_Under_56kg');
      return;
    }

    applyLocalMutation(prev => ({
      ...prev,
      tournamentMode: newMode,
      settingsUpdatedAt: now
    }));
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
  const divisions = useMemo(() => {
    const divs = {};
    if (tournamentMode === 'group4') {
      const categories = {};
      const ageMap = {
        'Senior': 'A-18',
        'Over 17': 'A-18',
        'Junior': 'U-18',
        'Cadet': 'U-15',
        'Sub-Junior': 'U-12',
        'Sub Junior': 'U-12',
        'Children': 'U-8'
      };

      competitors.forEach(c => {
        const ageCat = ageMap[c.ageCategory] || c.ageCategory;
        const catKey = `${c.gender}_${ageCat}`.replace(/\s+/g, '_');
        if (!categories[catKey]) {
          categories[catKey] = {
            gender: c.gender,
            ageCategory: ageCat,
            competitors: []
          };
        }
        categories[catKey].competitors.push(c);
      });

      Object.entries(categories).forEach(([catKey, cat]) => {
        const comps = cat.competitors;
        const groupSize = 4;
        const totalGroups = Math.ceil(comps.length / groupSize);

        for (let i = 0; i < totalGroups; i++) {
          const groupComps = comps.slice(i * groupSize, (i + 1) * groupSize);
          const groupSuffix = totalGroups > 1 ? ` (Group ${i + 1})` : '';
          const divId = `${catKey}_g${i + 1}`;
          const divName = `${cat.gender} ${cat.ageCategory}${groupSuffix}`;

          divs[divId] = {
            id: divId,
            name: divName,
            event: 'Kyorugi',
            categoryType: 'Regular',
            count: groupComps.length,
            competitors: groupComps
          };
        }
      });
    } else {
      competitors.forEach(c => {
        const { divId, divName, event: compEvent, categoryType: compTier } = getCompetitorDivision(c);
        if (!divs[divId]) {
          divs[divId] = { 
            id: divId, 
            name: divName, 
            event: compEvent,
            categoryType: compTier,
            count: 0, 
            competitors: [] 
          };
        }
        divs[divId].count++;
        divs[divId].competitors.push(c);
      });
    }
    return divs;
  }, [competitors, tournamentMode]);

  // Filtered divisions list based on active filters
  const filteredDivisionsList = useMemo(() => {
    return Object.values(divisions).filter(div => {
      if (divFilterTier !== 'all' && (div.categoryType || 'Regular') !== divFilterTier) return false;
      if (divFilterEvent !== 'all' && (div.event || 'Kyorugi') !== divFilterEvent) return false;
      return true;
    });
  }, [divisions, divFilterTier, divFilterEvent]);

  // Counts for filter pills
  const totalDivCount = Object.keys(divisions).length;
  const regularDivCount = Object.values(divisions).filter(d => (d.categoryType || 'Regular') === 'Regular').length;
  const freshersDivCount = Object.values(divisions).filter(d => d.categoryType === 'Freshers').length;

  // Keep selectedDivisionId aligned with active filters and available divisions
  useEffect(() => {
    const filteredIds = filteredDivisionsList.map(d => d.id);
    if (filteredIds.length > 0) {
      if (!selectedDivisionId || !filteredIds.includes(selectedDivisionId)) {
        if (filteredIds.includes('Male_Dasara_Under_56kg')) {
          setSelectedDivisionId('Male_Dasara_Under_56kg');
        } else {
          setSelectedDivisionId(filteredIds[0]);
        }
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
    if (divComps.length < 2) {
      alert('A division needs at least 2 competitors to generate a bracket.');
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
        if (divComps.length >= 2) {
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
    alert('Brackets generated/reset for all valid divisions!');
  };

  const handleClearAllData = () => {
    if (window.confirm('Are you sure you want to clear ALL competitors and tournament brackets?')) {
      const now = Date.now();
      applyLocalMutation(prev => ({
        ...prev,
        competitors: [],
        brackets: {},
        divisionCourts: {},
        resetAt: now,
        competitorsUpdatedAt: now,
        bracketUpdatedAt: {},
        courtUpdatedAt: {},
        settingsUpdatedAt: now
      }), { immediatePush: true });
      setSelectedDivisionId('');
    }
  };

  const handleLoadSampleData = () => {
    if (window.confirm('Load sample competitors with separate Regular and Freshers divisions? (This will reset current data)')) {
      const now = Date.now();
      const samples = tournamentMode === 'group4'
        ? SAMPLE_GROUP4_COMPETITORS
        : [...SEED_DASARA_COMPETITORS, ...SAMPLE_COMPETITORS];
      const sampleBrackets = tournamentMode === 'group4' ? {} : { ...SEED_DASARA_BRACKETS };
      const bracketTs = {};
      Object.keys(sampleBrackets).forEach(k => { bracketTs[k] = now; });

      applyLocalMutation(prev => ({
        ...prev,
        competitors: samples,
        brackets: sampleBrackets,
        divisionCourts: {},
        resetAt: now,
        competitorsUpdatedAt: now,
        bracketUpdatedAt: bracketTs,
        courtUpdatedAt: {},
        settingsUpdatedAt: now
      }), { immediatePush: true });
      setSelectedDivisionId(tournamentMode === 'group4' ? '' : 'Male_Dasara_Under_56kg');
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
            onLoadSamples={handleLoadSampleData}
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
              <span>Active Divisions ({totalDivCount})</span>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.75rem' }} className="no-print">
                <button className="btn btn-primary btn-sm" onClick={handleGenerateAllBrackets}>
                  Generate All Brackets
                </button>
              </div>
            </div>

            {/* Quick Filter Bar for Divisions */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginTop: '0.5rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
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
                                disabled={div.count < 2}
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

        {activeTab === 'brackets' && (
          <div className="card">
            {/* Filter Pills for Brackets */}
            <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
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

            <div className="card-title no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {selectedDivisionId && divisions[selectedDivisionId] && (
                  <span className={`badge ${divisions[selectedDivisionId].categoryType === 'Freshers' ? 'badge-green' : 'badge-blue'}`}>
                    {divisions[selectedDivisionId].categoryType === 'Freshers' ? 'Freshers' : 'Regular'}
                  </span>
                )}
                <span>{selectedDivisionId && divisions[selectedDivisionId] ? divisions[selectedDivisionId].name : 'Bracket Viewer'}</span>
              </div>

              <select 
                value={selectedDivisionId}
                onChange={(e) => setSelectedDivisionId(e.target.value)}
                className="form-control"
                style={{ width: 'auto', minWidth: '280px' }}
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
              
              {selectedDivisionId && !brackets[selectedDivisionId] && (
                <button 
                  className="btn btn-primary btn-sm"
                  onClick={() => handleGenerateBracket(selectedDivisionId)}
                  disabled={(divisions[selectedDivisionId]?.count || 0) < 2}
                >
                  Generate Bracket
                </button>
              )}
            </div>

            {selectedDivisionId && brackets[selectedDivisionId] ? (
              <BracketView 
                divisionId={selectedDivisionId}
                divisionName={divisions[selectedDivisionId]?.name}
                courtNo={divisionCourts[selectedDivisionId]}
                rounds={brackets[selectedDivisionId]}
                setBrackets={setBrackets}
                onRegenerate={() => handleGenerateBracket(selectedDivisionId)}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
                {selectedDivisionId 
                  ? "This division has no generated bracket. Click 'Generate Bracket' above." 
                  : "Please select a division to view its bracket."}
              </div>
            )}
          </div>
        )}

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
                    {syncStorageMode === 'kv' ? 'Cloud KV' : syncStorageMode === 'relay' ? 'Live Server Relay' : 'Local Only'}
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

              {syncStorageMode === 'relay' && (
                <div style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '6px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  color: '#1e40af',
                  fontSize: '0.76rem',
                  lineHeight: 1.45
                }}>
                  <strong>Tip for Production Multi-Region Cloud Sync:</strong> For 100% persistent cloud sync across Vercel cold starts, add <code>UPSTASH_REDIS_REST_URL</code> &amp; <code>UPSTASH_REDIS_REST_TOKEN</code> (or Vercel KV) in your Vercel project Environment Variables. The app auto-detects it with zero code changes.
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
  const [isAdminRoute, setIsAdminRoute] = useState(() => isAdminHashRoute());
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

  // Verify ?key= URL parameter or stored session on startup (skipping when in /#/admin)
  useEffect(() => {
    if (isAdminRoute) return;
    if (urlKey) {
      activateKeyWithServer(urlKey, { fromStartup: true });
      return;
    }
    const stored = loadStoredAccessSession();
    if (stored?.key) {
      activateKeyWithServer(stored.key, { fromStartup: true });
    }
  }, [isAdminRoute, urlKey, activateKeyWithServer]);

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
    if (isAdminRoute || !accessSession?.key) return;
    const hbInterval = setInterval(() => {
      runHeartbeat();
    }, 30000);
    return () => clearInterval(hbInterval);
  }, [isAdminRoute, accessSession?.key, runHeartbeat]);

  // Server-adjusted 1-second countdown timer; triggers immediate heartbeat confirmation at 0
  useEffect(() => {
    if (isAdminRoute || !accessSession) {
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
  }, [isAdminRoute, accessSession, serverOffsetMs, runHeartbeat]);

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
