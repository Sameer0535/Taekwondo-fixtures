import { useState, useMemo, useEffect, useRef } from 'react';
import BracketView from './BracketView';
import kyorixLogo from '../assets/kyorix-logo.png';
import { nocToIso } from '../utils/countries';
import { EVENT_TYPES, AGE_ORDER_MAP } from '../data/tournamentCategories';
import { exportResultsCsv, exportResultsPdf, exportResultsWord } from '../utils/downloadUtils';

// Clean SVG Icons
const TrophyIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: '6px' }}>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16" />
    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </svg>
);

const MedalIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: '6px' }}>
    <circle cx="12" cy="8" r="6" />
    <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
  </svg>
);

const CourtIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: '4px' }}>
    <rect width="20" height="14" x="2" y="5" rx="2" />
    <line x1="12" x2="12" y1="5" y2="19" />
  </svg>
);

const KyorixSeriesEmblem = () => (
  <svg width="24" height="24" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <polygon points="24,3 41,11 45,27 33,43 15,43 3,27 7,11" fill="#17153b" stroke="#f5c451" strokeWidth="2.4" />
    <path d="M14 11 L20 11 L20 22 L31 11 L37 11 L24 24 L37 37 L30 37 L20 26 L20 37 L14 37 Z" fill="#f5c451" />
    <circle cx="34" cy="11" r="2.6" fill="#f43f5e" />
  </svg>
);

const KyorixMedalCrest = () => (
  <svg width="22" height="22" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <polygon points="20,2 32,7 38,20 32,33 20,38 8,33 2,20 8,7" stroke="currentColor" strokeWidth="1.8" strokeOpacity="0.45" fill="none" />
    <path d="M12.5 10.5 L17.2 10.5 L17.2 18.8 L25.6 10.5 L30.8 10.5 L20.8 20.2 L31 30.2 L25.2 30.2 L17.2 21.8 L17.2 30.2 L12.5 30.2 Z" fill="currentColor" />
    <path d="M10 14.5 L29 14.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.35" />
  </svg>
);

const PodiumKickerSilhouettes = () => (
  <div className="kyorix-podium-silhouette" aria-hidden="true">
    <svg width="102" height="42" viewBox="0 0 180 90" fill="none">
      <path d="M18 88 L42 54 L35 34 L54 22 L66 36 L108 16 L114 23 L72 48 L78 88 L64 88 L59 57 L32 88 Z" fill="rgba(245, 196, 81, 0.35)" />
      <circle cx="52" cy="15" r="7" fill="rgba(245, 196, 81, 0.45)" />
    </svg>
    <svg width="102" height="42" viewBox="0 0 180 90" fill="none">
      <path d="M162 88 L138 54 L145 34 L126 22 L114 36 L72 16 L66 23 L108 48 L102 88 L116 88 L121 57 L148 88 Z" fill="rgba(244, 63, 94, 0.28)" />
      <circle cx="128" cy="15" r="7" fill="rgba(244, 63, 94, 0.36)" />
    </svg>
  </div>
);

function sortStatsComparator(a, b) {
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
}

function ResultsView({ divisions = {}, brackets = {}, divisionCourts = {}, totalCourts = 4, setBrackets }) {
  const [selectedCourt, setSelectedCourt] = useState('all');
  const [selectedDivisionId, setSelectedDivisionId] = useState('');
  const [viewMode, setViewMode] = useState('bracket'); // 'bracket' | 'podium'
  const [selectedTier, setSelectedTier] = useState('all'); // 'all' | 'Regular' | 'Freshers'
  const [selectedEvent, setSelectedEvent] = useState('all'); // 'all' | Event Name
  const [selectedSubCategory, setSelectedSubCategory] = useState('all');
  const [selectedAgeCategory, setSelectedAgeCategory] = useState('all');
  const [selectedGender, setSelectedGender] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [eventHeadline, setEventHeadline] = useState('KYORIX TAEKWONDO CHAMPIONSHIP');
  const [eventVenueLine, setEventVenueLine] = useState('Official Championship Series • Standings');
  const [exportBusy, setExportBusy] = useState(null); // null | 'pdf' | 'word' | 'allPdf' | 'allWord' | 'divPdf' | 'divWord'
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const downloadMenuRef = useRef(null);

  useEffect(() => {
    if (!showDownloadMenu) return;
    const handleOutside = (e) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
        setShowDownloadMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showDownloadMenu]);

  // 1. Gather all divisions with their brackets, court assignments, and calculate completion statistics
  const allDivisionStats = useMemo(() => {
    const list = Object.keys(divisions).map(id => {
      const division = divisions[id];
      const rounds = brackets[id];
      const courtNo = divisionCourts[id] ? String(divisionCourts[id]) : 'Unassigned';
      
      let status = 'Not Started';
      let totalMatches = 0;
      let completedMatches = 0;
      let podium = null;
      let matchHistory = [];

      if (rounds && rounds.length > 0) {
        rounds.forEach(round => {
          round.forEach(match => {
            if (match.status !== 'walkover') {
              totalMatches++;
              if (match.status === 'completed') {
                completedMatches++;
                matchHistory.push(match);
              }
            }
          });
        });

        const finalRound = rounds[rounds.length - 1];
        const finalMatch = finalRound?.[0];
        const isMainComplete = finalMatch?.status === 'completed';

        if (totalMatches === 0) {
          status = 'Not Started';
        } else if (isMainComplete) {
          status = 'Completed';
        } else {
          status = 'In Progress';
        }

        if (completedMatches > 0) {
          const first = (finalMatch?.status === 'completed' && finalMatch.winnerId) ? 
            (finalMatch.winnerId === finalMatch.p1?.id ? finalMatch.p1 : finalMatch.p2) : null;
          const second = (finalMatch?.status === 'completed' && finalMatch.winnerId) ? 
            (finalMatch.winnerId === finalMatch.p1?.id ? finalMatch.p2 : finalMatch.p1) : null;
          
          let bronze1 = null;
          let bronze2 = null;

          const semiRound = rounds[rounds.length - 2];
          if (semiRound) {
            const m1 = semiRound[0];
            const m2 = semiRound[1];
            if (m1 && m1.winnerId) {
              const loser = m1.winnerId === m1.p1?.id ? m1.p2 : m1.p1;
              if (loser && loser.name) {
                bronze1 = loser;
              }
            }
            if (m2 && m2.winnerId) {
              const loser = m2.winnerId === m2.p1?.id ? m2.p2 : m2.p1;
              if (loser && loser.name) {
                bronze2 = loser;
              }
            }
          }

          podium = { first, second, bronze1, bronze2 };
        }
      }

      return {
        id,
        name: division.name,
        event: division.event || 'Kyorugi',
        categoryType: division.categoryType || 'Regular',
        subCategory: division.subCategory || 'Individual',
        ageCategory: division.ageCategory || 'Senior',
        gender: division.gender || 'Male',
        weightClass: division.weightClass || '',
        competitorsCount: division.competitors?.length || 0,
        status,
        courtNo,
        totalMatches,
        completedMatches,
        podium,
        matchHistory: matchHistory.sort((a, b) => (a.matchNo || 0) - (b.matchNo || 0))
      };
    });

    return list.sort(sortStatsComparator);
  }, [divisions, brackets, divisionCourts]);

  // 2. Cascading filter scopes matching Divisions & Brackets tabs
  const baseScopedStats = useMemo(() => {
    return allDivisionStats.filter(d => {
      if (selectedCourt !== 'all') {
        if (selectedCourt === 'unassigned') {
          if (d.courtNo !== 'Unassigned') return false;
        } else if (String(d.courtNo) !== String(selectedCourt)) {
          return false;
        }
      }
      if (selectedTier !== 'all' && (d.categoryType || 'Regular') !== selectedTier) return false;
      if (selectedEvent !== 'all' && (d.event || 'Kyorugi') !== selectedEvent) return false;
      if (selectedStatus !== 'all' && d.status !== selectedStatus) return false;
      return true;
    });
  }, [allDivisionStats, selectedCourt, selectedTier, selectedEvent, selectedStatus]);

  const availableSubCategories = useMemo(() => {
    const counts = {};
    baseScopedStats.forEach(d => {
      const k = d.subCategory || 'Individual';
      counts[k] = (counts[k] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([value, count]) => ({ value, count }));
  }, [baseScopedStats]);

  const activeSubCategory = (selectedSubCategory === 'all' || availableSubCategories.some(s => s.value === selectedSubCategory))
    ? selectedSubCategory
    : 'all';

  const subCatScopedStats = useMemo(() => {
    if (activeSubCategory === 'all') return baseScopedStats;
    return baseScopedStats.filter(d => (d.subCategory || 'Individual') === activeSubCategory);
  }, [baseScopedStats, activeSubCategory]);

  const availableAgeDivisions = useMemo(() => {
    const counts = {};
    subCatScopedStats.forEach(d => {
      const k = d.ageCategory || 'Senior';
      counts[k] = (counts[k] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => {
        const oa = AGE_ORDER_MAP[a[0]] ?? 99;
        const ob = AGE_ORDER_MAP[b[0]] ?? 99;
        if (oa !== ob) return oa - ob;
        return a[0].localeCompare(b[0], undefined, { numeric: true, sensitivity: 'base' });
      })
      .map(([value, count]) => ({ value, count }));
  }, [subCatScopedStats]);

  const activeAgeCategory = (selectedAgeCategory === 'all' || availableAgeDivisions.some(a => a.value === selectedAgeCategory))
    ? selectedAgeCategory
    : 'all';

  const ageScopedStats = useMemo(() => {
    if (activeAgeCategory === 'all') return subCatScopedStats;
    return subCatScopedStats.filter(d => (d.ageCategory || 'Senior') === activeAgeCategory);
  }, [subCatScopedStats, activeAgeCategory]);

  const availableGenders = useMemo(() => {
    const counts = {};
    ageScopedStats.forEach(d => {
      const k = d.gender || 'Male';
      counts[k] = (counts[k] || 0) + 1;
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
  }, [ageScopedStats]);

  const activeGender = (selectedGender === 'all' || availableGenders.some(g => g.value === selectedGender))
    ? selectedGender
    : 'all';

  const filteredDivisionStats = useMemo(() => {
    return ageScopedStats
      .filter(d => activeGender === 'all' || (d.gender || 'Male') === activeGender)
      .sort(sortStatsComparator);
  }, [ageScopedStats, activeGender]);

  const hasActiveFilters = (
    selectedCourt !== 'all' ||
    selectedTier !== 'all' ||
    selectedEvent !== 'all' ||
    activeSubCategory !== 'all' ||
    activeAgeCategory !== 'all' ||
    activeGender !== 'all' ||
    selectedStatus !== 'all'
  );

  const resetAllFilters = () => {
    setSelectedCourt('all');
    setSelectedTier('all');
    setSelectedEvent('all');
    setSelectedSubCategory('all');
    setSelectedAgeCategory('all');
    setSelectedGender('all');
    setSelectedStatus('all');
  };

  const activeFilterSummary = useMemo(() => {
    const parts = [];
    if (selectedCourt === 'unassigned') parts.push('Court: Unassigned');
    else if (selectedCourt !== 'all') parts.push(`Court ${selectedCourt}`);
    if (selectedTier !== 'all') parts.push(`Tier: ${selectedTier}`);
    if (selectedEvent !== 'all') parts.push(`Event: ${selectedEvent}`);
    if (activeSubCategory !== 'all') parts.push(`Category: ${activeSubCategory}`);
    if (activeAgeCategory !== 'all') parts.push(`Division: ${activeAgeCategory}`);
    if (activeGender !== 'all') parts.push(`Gender: ${activeGender}`);
    if (selectedStatus !== 'all') parts.push(`Status: ${selectedStatus}`);
    return parts.length > 0 ? parts.join(' • ') : 'All Divisions';
  }, [selectedCourt, selectedTier, selectedEvent, activeSubCategory, activeAgeCategory, activeGender, selectedStatus]);

  const exportFileStem = useMemo(() => {
    const parts = ['podium_results'];
    if (selectedCourt !== 'all') parts.push(selectedCourt === 'unassigned' ? 'unassigned' : `court_${selectedCourt}`);
    if (selectedTier !== 'all') parts.push(selectedTier);
    if (selectedEvent !== 'all') parts.push(selectedEvent);
    if (activeSubCategory !== 'all') parts.push(activeSubCategory);
    if (activeAgeCategory !== 'all') parts.push(activeAgeCategory);
    if (activeGender !== 'all') parts.push(activeGender);
    if (selectedStatus !== 'all') parts.push(selectedStatus);
    return parts.join('_');
  }, [selectedCourt, selectedTier, selectedEvent, activeSubCategory, activeAgeCategory, activeGender, selectedStatus]);

  const handleDownloadResultsPdf = async (list, stem, key, customFilterSummary = null) => {
    if (!list || list.length === 0 || exportBusy) return;
    setShowDownloadMenu(false);
    setExportBusy(key);
    try {
      await exportResultsPdf({
        divisionStatsList: list,
        tournamentTitle: eventHeadline || 'Official Tournament Medal Standings',
        filterSummary: customFilterSummary || (list.length === 1 ? list[0].name : activeFilterSummary),
        filenameLabel: stem,
        logoSrc: kyorixLogo
      });
    } catch (err) {
      console.error('Failed to export results PDF:', err);
      alert('Failed to generate Results PDF. Please try again.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadResultsWord = async (list, stem, key, customFilterSummary = null) => {
    if (!list || list.length === 0 || exportBusy) return;
    setShowDownloadMenu(false);
    setExportBusy(key);
    try {
      await exportResultsWord({
        divisionStatsList: list,
        tournamentTitle: eventHeadline || 'Official Tournament Medal Standings',
        filterSummary: customFilterSummary || (list.length === 1 ? list[0].name : activeFilterSummary),
        filenameLabel: stem,
        logoSrc: kyorixLogo
      });
    } catch (err) {
      console.error('Failed to export results Word:', err);
      alert('Failed to generate Results Word document. Please try again.');
    } finally {
      setExportBusy(null);
    }
  };

  // Auto-select first division if current selection is invalid for filtered list
  useEffect(() => {
    if (filteredDivisionStats.length > 0) {
      const exists = filteredDivisionStats.some(d => d.id === selectedDivisionId);
      if (!exists) {
        setSelectedDivisionId(filteredDivisionStats[0].id);
      }
    } else {
      setSelectedDivisionId('');
    }
  }, [filteredDivisionStats, selectedDivisionId]);

  // Overall statistics for active court filter
  const statsSummary = useMemo(() => {
    const totalDivisions = filteredDivisionStats.length;
    const completedDivisions = filteredDivisionStats.filter(d => d.status === 'Completed').length;
    const inProgressDivisions = filteredDivisionStats.filter(d => d.status === 'In Progress').length;
    
    let totalM = 0;
    let completedM = 0;
    filteredDivisionStats.forEach(d => {
      totalM += d.totalMatches;
      completedM += d.completedMatches;
    });

    return {
      totalDivisions,
      completedDivisions,
      inProgressDivisions,
      totalMatches: totalM,
      completedMatches: completedM,
      matchPercent: totalM > 0 ? Math.round((completedM / totalM) * 100) : 0
    };
  }, [filteredDivisionStats]);

  const selectedDivision = allDivisionStats.find(d => d.id === selectedDivisionId);

  // Count unassigned divisions
  const unassignedCount = useMemo(() => {
    return allDivisionStats.filter(d => d.courtNo === 'Unassigned').length;
  }, [allDivisionStats]);

  const renderFlag = (countryCode) => {
    if (!countryCode || countryCode === 'none') return null;
    const iso = nocToIso(countryCode);
    if (!iso) return null;
    return (
      <img 
        src={'https://flagcdn.com/w40/' + iso + '.png'} 
        alt={countryCode} 
        style={{ width: '18px', height: '12px', borderRadius: '1px', objectFit: 'cover', display: 'inline-block', verticalAlign: 'middle', marginLeft: '6px' }}
      />
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      
      {/* 1. Court Selector & Quick Summary Bar */}
      <div className="card no-print" style={{ padding: '0.85rem 1.25rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          
          {/* Court Filter Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginRight: '0.25rem' }}>
              Court Filter:
            </span>

            <button
              className={('btn ' + (selectedCourt === 'all' ? 'btn-primary' : 'btn-secondary'))}
              style={{ fontSize: '0.85rem', padding: '0.35rem 0.85rem', borderRadius: '8px' }}
              onClick={() => setSelectedCourt('all')}
            >
              All Courts ({allDivisionStats.length})
            </button>
            
            {Array.from({ length: totalCourts }, (_, i) => i + 1).map(courtNum => {
              const courtStr = String(courtNum);
              const count = allDivisionStats.filter(d => String(d.courtNo) === courtStr).length;
              const isActive = selectedCourt === courtStr;
              return (
                <button
                  key={courtNum}
                  className={('btn ' + (isActive ? 'btn-primary' : 'btn-secondary'))}
                  style={{ 
                    fontSize: '0.85rem', 
                    padding: '0.35rem 0.85rem', 
                    borderRadius: '8px',
                    backgroundColor: isActive ? '#3b82f6' : undefined,
                    color: isActive ? '#ffffff' : undefined
                  }}
                  onClick={() => setSelectedCourt(courtStr)}
                >
                  <CourtIcon /> Court {courtNum} ({count})
                </button>
              );
            })}

            {unassignedCount > 0 && (
              <button
                className={('btn ' + (selectedCourt === 'unassigned' ? 'btn-primary' : 'btn-secondary'))}
                style={{ fontSize: '0.85rem', padding: '0.35rem 0.85rem', borderRadius: '8px' }}
                onClick={() => setSelectedCourt('unassigned')}
              >
                Unassigned ({unassignedCount})
              </button>
            )}
          </div>

          {/* Compact Court Statistics Badges */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
            <span style={{ padding: '0.25rem 0.6rem', borderRadius: '6px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontWeight: '600' }}>
              {statsSummary.totalDivisions} Divisions
            </span>
            <span style={{ padding: '0.25rem 0.6rem', borderRadius: '6px', backgroundColor: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.25)', color: 'var(--green-comp)', fontWeight: '600' }}>
              {statsSummary.completedDivisions} Completed
            </span>
            <span style={{ padding: '0.25rem 0.6rem', borderRadius: '6px', backgroundColor: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.25)', color: 'var(--blue-comp)', fontWeight: '600' }}>
              {statsSummary.inProgressDivisions} In Progress
            </span>
            <span style={{ padding: '0.25rem 0.6rem', borderRadius: '6px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', color: 'var(--text-muted)', fontWeight: '600' }}>
              {statsSummary.completedMatches}/{statsSummary.totalMatches} Matches ({statsSummary.matchPercent}%)
            </span>
            <div className="results-download-wrapper" ref={downloadMenuRef}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowDownloadMenu(prev => !prev)}
                disabled={allDivisionStats.length === 0 || !!exportBusy}
                title="Download podium standings for All categories, Filtered categories, or Selected division"
              >
                {exportBusy ? 'Preparing File...' : 'Download Results ▾'}
              </button>

              {showDownloadMenu && (
                <div className="results-download-menu">
                  <div className="results-download-section">
                    All Categories ({allDivisionStats.length})
                  </div>
                  <button
                    type="button"
                    className="results-download-item"
                    disabled={allDivisionStats.length === 0}
                    onClick={() => handleDownloadResultsPdf(allDivisionStats, 'all_podium_results', 'allPdf', `All Divisions (${allDivisionStats.length})`)}
                  >
                    <span>Download All (PDF)</span>
                    <span className="results-download-badge">{allDivisionStats.length}</span>
                  </button>
                  <button
                    type="button"
                    className="results-download-item"
                    disabled={allDivisionStats.length === 0}
                    onClick={() => handleDownloadResultsWord(allDivisionStats, 'all_podium_results', 'allWord', `All Divisions (${allDivisionStats.length})`)}
                  >
                    <span>Download All (Word .doc)</span>
                    <span className="results-download-badge">{allDivisionStats.length}</span>
                  </button>
                  <button
                    type="button"
                    className="results-download-item"
                    disabled={allDivisionStats.length === 0}
                    onClick={() => {
                      setShowDownloadMenu(false);
                      exportResultsCsv(allDivisionStats, 'all_tournament_results');
                    }}
                  >
                    <span>Download All (CSV)</span>
                    <span className="results-download-badge">{allDivisionStats.length}</span>
                  </button>

                  <div className="results-download-divider" />

                  <div className="results-download-section">
                    Filtered Full List ({filteredDivisionStats.length})
                  </div>
                  <button
                    type="button"
                    className="results-download-item"
                    disabled={filteredDivisionStats.length === 0}
                    onClick={() => handleDownloadResultsPdf(filteredDivisionStats, exportFileStem, 'pdf')}
                  >
                    <span>Download Filtered List (PDF)</span>
                    <span className="results-download-badge">{filteredDivisionStats.length}</span>
                  </button>
                  <button
                    type="button"
                    className="results-download-item"
                    disabled={filteredDivisionStats.length === 0}
                    onClick={() => handleDownloadResultsWord(filteredDivisionStats, exportFileStem, 'word')}
                  >
                    <span>Download Filtered List (Word .doc)</span>
                    <span className="results-download-badge">{filteredDivisionStats.length}</span>
                  </button>
                  <button
                    type="button"
                    className="results-download-item"
                    disabled={filteredDivisionStats.length === 0}
                    onClick={() => {
                      setShowDownloadMenu(false);
                      exportResultsCsv(filteredDivisionStats, exportFileStem);
                    }}
                  >
                    <span>Download Filtered List (CSV)</span>
                    <span className="results-download-badge">{filteredDivisionStats.length}</span>
                  </button>

                  {selectedDivision && (
                    <>
                      <div className="results-download-divider" />
                      <div className="results-download-section">
                        Selected Division Only
                      </div>
                      <button
                        type="button"
                        className="results-download-item"
                        onClick={() => handleDownloadResultsPdf([selectedDivision], `${selectedDivision.name}_podium`, 'divPdf')}
                      >
                        <span>Current Division (PDF)</span>
                        <span className="results-download-badge">1</span>
                      </button>
                      <button
                        type="button"
                        className="results-download-item"
                        onClick={() => handleDownloadResultsWord([selectedDivision], `${selectedDivision.name}_podium`, 'divWord')}
                      >
                        <span>Current Division (Word .doc)</span>
                        <span className="results-download-badge">1</span>
                      </button>
                      <button
                        type="button"
                        className="results-download-item"
                        onClick={() => {
                          setShowDownloadMenu(false);
                          exportResultsCsv([selectedDivision], selectedDivision.name);
                        }}
                      >
                        <span>Current Division (CSV)</span>
                        <span className="results-download-badge">1</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

        {/* Tier & Event Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', width: '100%', paddingTop: '0.65rem', borderTop: '1px solid var(--border-color)', marginTop: '0.5rem' }}>
          <div className="filter-pills-container">
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Tier:</span>
            <button 
              type="button" 
              className={`filter-pill ${selectedTier === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedTier('all')}
            >
              All
            </button>
            <button 
              type="button" 
              className={`filter-pill ${selectedTier === 'Regular' ? 'active-blue' : ''}`}
              onClick={() => setSelectedTier('Regular')}
            >
              Regular
            </button>
            <button 
              type="button" 
              className={`filter-pill ${selectedTier === 'Freshers' ? 'active-green' : ''}`}
              onClick={() => setSelectedTier('Freshers')}
            >
              Freshers
            </button>
          </div>

          <div style={{ width: '1px', height: '16px', backgroundColor: 'var(--border-color)' }} />

          <div className="filter-pills-container">
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Event:</span>
            <button 
              type="button" 
              className={`filter-pill ${selectedEvent === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedEvent('all')}
            >
              All Events
            </button>
            {EVENT_TYPES.map(ev => (
              <button 
                key={ev}
                type="button" 
                className={`filter-pill ${selectedEvent === ev ? 'active' : ''}`}
                onClick={() => setSelectedEvent(ev)}
              >
                {ev}
              </button>
            ))}
          </div>
        </div>

        {/* Category, Division, Gender & Status Dropdown Filters (matching Divisions & Brackets) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', width: '100%', paddingTop: '0.55rem', borderTop: '1px solid var(--border-color)', marginTop: '0.55rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Category:</span>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '145px', fontSize: '0.82rem', padding: '0.28rem 0.55rem' }}
              value={activeSubCategory}
              onChange={(e) => {
                setSelectedSubCategory(e.target.value);
                setSelectedAgeCategory('all');
                setSelectedGender('all');
              }}
            >
              <option value="all">All Categories ({baseScopedStats.length})</option>
              {availableSubCategories.map(item => (
                <option key={item.value} value={item.value}>
                  {item.value} ({item.count})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Division:</span>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '150px', fontSize: '0.82rem', padding: '0.28rem 0.55rem' }}
              value={activeAgeCategory}
              onChange={(e) => {
                setSelectedAgeCategory(e.target.value);
                setSelectedGender('all');
              }}
            >
              <option value="all">All Divisions ({subCatScopedStats.length})</option>
              {availableAgeDivisions.map(item => (
                <option key={item.value} value={item.value}>
                  {item.value} ({item.count})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Gender:</span>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '130px', fontSize: '0.82rem', padding: '0.28rem 0.55rem' }}
              value={activeGender}
              onChange={(e) => setSelectedGender(e.target.value)}
            >
              <option value="all">All Genders ({ageScopedStats.length})</option>
              {availableGenders.map(item => (
                <option key={item.value} value={item.value}>
                  {item.value} ({item.count})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Status:</span>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '125px', fontSize: '0.82rem', padding: '0.28rem 0.55rem' }}
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="Completed">Completed</option>
              <option value="In Progress">In Progress</option>
              <option value="Not Started">Not Started</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={resetAllFilters}
              style={{ marginLeft: 'auto', fontSize: '0.78rem' }}
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>
    </div>

      {/* 2. Main Results Card (Full Width) */}
      <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        
        {filteredDivisionStats.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: '1.1rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>
              No divisions found for {selectedCourt === 'all' ? 'any court' : selectedCourt === 'unassigned' ? 'unassigned courts' : ('Court ' + selectedCourt)}.
            </div>
            <div style={{ fontSize: '0.85rem' }}>
              Assign courts in the Home or Brackets tab to see them listed here.
            </div>
          </div>
        ) : (
          <div>
            {/* Division Selector & View Mode Switcher Header Bar */}
            <div className="no-print" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-color)' }}>
              
              {/* Left: Division Dropdown & Status */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label htmlFor="results-div-select" style={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Division:
                  </label>
                  <select
                    id="results-div-select"
                    value={selectedDivisionId}
                    onChange={(e) => setSelectedDivisionId(e.target.value)}
                    className="form-control"
                    style={{ fontWeight: '700', fontSize: '0.95rem', minWidth: '280px', width: 'auto' }}
                  >
                    {filteredDivisionStats.filter(d => d.categoryType === 'Freshers').length > 0 && (
                      <optgroup label="Freshers Divisions">
                        {filteredDivisionStats.filter(d => d.categoryType === 'Freshers').map(div => (
                          <option key={div.id} value={div.id}>
                            {div.name} ({div.competitorsCount} players) — {div.courtNo !== 'Unassigned' ? ('Court ' + div.courtNo) : 'Unassigned'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {filteredDivisionStats.filter(d => (d.categoryType || 'Regular') === 'Regular').length > 0 && (
                      <optgroup label="Regular Divisions">
                        {filteredDivisionStats.filter(d => (d.categoryType || 'Regular') === 'Regular').map(div => (
                          <option key={div.id} value={div.id}>
                            {div.name} ({div.competitorsCount} players) — {div.courtNo !== 'Unassigned' ? ('Court ' + div.courtNo) : 'Unassigned'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {selectedDivision && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className={`badge ${selectedDivision.categoryType === 'Freshers' ? 'badge-green' : 'badge-blue'}`}>
                      {selectedDivision.categoryType === 'Freshers' ? 'Freshers' : 'Regular'}
                    </span>
                    <span className="badge badge-purple">
                      {selectedDivision.event || 'Kyorugi'}
                    </span>
                    <span style={{
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '6px',
                      backgroundColor: selectedDivision.courtNo !== 'Unassigned' ? '#3b82f6' : '#9ca3af',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}>
                      <CourtIcon /> {selectedDivision.courtNo !== 'Unassigned' ? ('Court ' + selectedDivision.courtNo) : 'Unassigned'}
                    </span>

                    <span className={('badge ' + (selectedDivision.status === 'Completed' ? 'badge-blue' : selectedDivision.status === 'In Progress' ? 'badge-red' : 'badge-gray'))} style={{ fontSize: '0.75rem' }}>
                      {selectedDivision.status}
                    </span>

                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: '0.25rem' }}>
                      {selectedDivision.competitorsCount} Competitors • {selectedDivision.completedMatches} of {selectedDivision.totalMatches} Matches Completed
                    </span>
                  </div>
                )}
              </div>

              {/* Right: View Mode Toggle */}
              <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ display: 'flex', backgroundColor: 'var(--bg-tertiary)', padding: '0.25rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <button
                    onClick={() => setViewMode('bracket')}
                    style={{
                      padding: '0.4rem 0.9rem',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: viewMode === 'bracket' ? 'var(--primary)' : 'transparent',
                      color: viewMode === 'bracket' ? 'white' : 'var(--text-muted)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}
                  >
                    <TrophyIcon /> Updated Bracket
                  </button>
                  <button
                    onClick={() => setViewMode('podium')}
                    style={{
                      padding: '0.4rem 0.9rem',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: viewMode === 'podium' ? 'var(--primary)' : 'transparent',
                      color: viewMode === 'podium' ? 'white' : 'var(--text-muted)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}
                  >
                    <MedalIcon /> Standings & Podium
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Division Switcher Chips (when 2 to 10 divisions in current court) */}
            {filteredDivisionStats.length > 1 && filteredDivisionStats.length <= 10 && (
              <div className="no-print" style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', padding: '0.6rem 0', borderBottom: '1px solid var(--border-color)' }}>
                {filteredDivisionStats.map(div => {
                  const isSelected = div.id === selectedDivisionId;
                  return (
                    <button
                      key={div.id}
                      onClick={() => setSelectedDivisionId(div.id)}
                      style={{
                        padding: '0.3rem 0.7rem',
                        fontSize: '0.8rem',
                        fontWeight: isSelected ? '700' : '500',
                        borderRadius: '6px',
                        border: isSelected ? '1.5px solid var(--primary)' : '1px solid var(--border-color)',
                        backgroundColor: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-secondary)',
                        color: isSelected ? 'var(--primary)' : 'var(--text-main)',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>{div.name}</span>
                      <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>
                        ({div.completedMatches}/{div.totalMatches})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* MAIN CONTENT AREA */}
            <div style={{ marginTop: '1rem' }}>
              {selectedDivision && viewMode === 'bracket' && (
                <div>
                  {brackets[selectedDivision.id] && brackets[selectedDivision.id].length > 0 ? (
                    <BracketView
                      divisionId={selectedDivision.id}
                      divisionName={selectedDivision.name}
                      courtNo={selectedDivision.courtNo !== 'Unassigned' ? selectedDivision.courtNo : null}
                      rounds={brackets[selectedDivision.id]}
                      setBrackets={setBrackets}
                      hideHeaderTitle={true}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', padding: '4rem 1rem', backgroundColor: 'var(--bg-tertiary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', margin: 0 }}>
                        No bracket diagram generated yet for this division. Please generate the bracket in the <strong>Brackets</strong> tab.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {selectedDivision && viewMode === 'podium' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div className="print-only-header">
                    <div className="print-header-category">
                      <h2 style={{ margin: 0, fontSize: '1.45rem', color: 'var(--primary)', fontWeight: 'bold' }}>
                        {selectedDivision.name}{selectedDivision.courtNo !== 'Unassigned' ? ` - Court ${selectedDivision.courtNo}` : ''} — Results &amp; Podium
                      </h2>
                    </div>
                    <div className="print-header-brand">
                      <img src={kyorixLogo} alt="Kyorix Sport Technology" className="print-company-logo" />
                    </div>
                  </div>

                  {/* Toolbar & Editable Event Display Header for Podium View */}
                  <div
                    className="no-print"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      padding: '0.65rem 0.9rem',
                      backgroundColor: '#f8fafc',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', flex: 1 }}>
                      <input
                        type="text"
                        className="form-control"
                        value={eventHeadline}
                        onChange={(e) => setEventHeadline(e.target.value)}
                        placeholder="Championship Title"
                        aria-label="Championship Title"
                        style={{ minWidth: '260px', maxWidth: '340px', flex: '1 1 260px', fontSize: '0.8rem', padding: '0.28rem 0.55rem', fontWeight: 600 }}
                      />
                      <input
                        type="text"
                        className="form-control"
                        value={eventVenueLine}
                        onChange={(e) => setEventVenueLine(e.target.value)}
                        placeholder="Date / Venue Subtitle"
                        aria-label="Date or Venue Subtitle"
                        style={{ minWidth: '230px', maxWidth: '310px', flex: '1 1 240px', fontSize: '0.8rem', padding: '0.28rem 0.55rem' }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => window.print()}
                      >
                        Print Standings
                      </button>
                    </div>
                  </div>
                  
                  {/* 1. SCREEN-ONLY Kyorix Championship Podium Stage (Dark Midnight-Indigo/Crimson + Gold with 2 Bronze Standings) */}
                  {selectedDivision.podium ? (
                    <>
                      <div className="kyorix-podium-stage no-print">
                        <div className="kyorix-podium-beam-left" />
                        <div className="kyorix-podium-beam-right" />

                        <div className="kyorix-podium-topbar">
                          <div className="kyorix-podium-logo-badge">
                            <img src={kyorixLogo} alt="Kyorix Sport Technology" />
                          </div>
                          <div className="kyorix-podium-series-emblem">
                            <div>
                              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#f5c451', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                                KYORIX OFFICIAL
                              </div>
                              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                                MEDAL STANDINGS
                              </div>
                            </div>
                            <KyorixSeriesEmblem />
                          </div>
                        </div>

                        <div className="kyorix-podium-hero">
                          <div className="kyorix-podium-event-name">
                            {eventHeadline || 'KYORIX TAEKWONDO CHAMPIONSHIP'}
                          </div>
                          <div className="kyorix-podium-event-sub">
                            {selectedDivision.event || 'Kyorugi'} • {selectedDivision.categoryType || 'Regular'} Tier
                          </div>

                          <div className="kyorix-podium-hairline" />

                          <div className="kyorix-podium-division-headline">
                            {selectedDivision.name}
                          </div>

                          <div className="kyorix-podium-meta">
                            {eventVenueLine}
                            {selectedDivision.courtNo !== 'Unassigned' ? `  |  Court ${selectedDivision.courtNo}` : ''}
                            {`  |  ${selectedDivision.competitorsCount} Competitors`}
                          </div>

                          <div className="kyorix-podium-ribbon-wrap">
                            <div className="kyorix-podium-ribbon-line" />
                            <div className="kyorix-podium-ribbon">
                              <span>RESULTS</span>
                            </div>
                            <div className="kyorix-podium-ribbon-line right" />
                          </div>
                        </div>

                        <div className="kyorix-podium-bars">
                          {[
                            { key: 'gold', tierClass: 'kyorix-medal-gold', rank: '1ST', label: 'GOLD', comp: selectedDivision.podium.first, emptyText: 'Final Winner Pending' },
                            { key: 'silver', tierClass: 'kyorix-medal-silver', rank: '2ND', label: 'SILVER', comp: selectedDivision.podium.second, emptyText: 'Runner-Up Pending' },
                            { key: 'bronze1', tierClass: 'kyorix-medal-bronze', rank: '3RD', label: 'BRONZE', comp: selectedDivision.podium.bronze1, emptyText: '3rd Place (Semifinalist A)' },
                            { key: 'bronze2', tierClass: 'kyorix-medal-bronze', rank: '3RD', label: 'BRONZE', comp: selectedDivision.podium.bronze2, emptyText: '3rd Place (Semifinalist B)' }
                          ].map(slot => (
                            <div key={slot.key} className={`kyorix-medal-row ${slot.tierClass}`}>
                              <div className="kyorix-octagon-medal" title={`${slot.rank} • ${slot.label} MEDAL`}>
                                <div className="kyorix-octagon-inner">
                                  <KyorixMedalCrest />
                                  <span style={{ fontSize: '0.58rem', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1 }}>
                                    {slot.rank}
                                  </span>
                                </div>
                              </div>
                              <div className="kyorix-result-banner">
                                <div className="kyorix-result-content">
                                  <div className="kyorix-result-athlete" style={{ opacity: slot.comp?.name ? 1 : 0.48 }}>
                                    <span>{slot.comp?.name || slot.emptyText}</span>
                                    {slot.comp?.country && renderFlag(slot.comp.country)}
                                  </div>
                                  {slot.comp?.name && (
                                    <div className="kyorix-result-club">
                                      <span>{slot.comp.club || 'Independent'}</span>
                                      {slot.comp.rank ? <span>• {slot.comp.rank}</span> : null}
                                      <span style={{ fontWeight: 800, color: '#0f172a' }}>• {slot.label}</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <PodiumKickerSilhouettes />
                      </div>

                      {/* 2. FORMAL WHITE-PAPER PRINT-ONLY MEDAL STANDINGS TABLE */}
                      <div className="podium-print-only">
                        <h3 style={{ fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.85rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.45rem', display: 'flex', alignItems: 'center' }}>
                          <MedalIcon /> Official Medal Standings
                        </h3>
                        <table className="custom-table" style={{ fontSize: '0.9rem' }}>
                          <thead>
                            <tr>
                              <th style={{ width: '18%' }}>Standing</th>
                              <th style={{ width: '36%' }}>Athlete</th>
                              <th style={{ width: '32%' }}>Academy / Team</th>
                              <th style={{ width: '14%' }}>NOC</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              { rank: '1st Place (Gold)', comp: selectedDivision.podium.first },
                              { rank: '2nd Place (Silver)', comp: selectedDivision.podium.second },
                              { rank: '3rd Place (Bronze)', comp: selectedDivision.podium.bronze1 },
                              { rank: '3rd Place (Bronze)', comp: selectedDivision.podium.bronze2 }
                            ].map((r, idx) => (
                              <tr key={idx}>
                                <td style={{ fontWeight: 'bold' }}>{r.rank}</td>
                                <td style={{ fontWeight: r.comp?.name ? 'bold' : 'normal' }}>{r.comp?.name || '—'}</td>
                                <td>{r.comp?.club || '—'}</td>
                                <td>{r.comp?.country && r.comp.country !== 'none' ? r.comp.country : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '3rem 1rem', backgroundColor: 'var(--bg-tertiary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <div style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--text-main)', marginBottom: '0.4rem' }}>
                        Medal Standings Pending
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Complete semifinal and final matches in the <strong>Updated Bracket</strong> to determine gold, silver, and both bronze medalists.
                      </div>
                    </div>
                  )}

                  {/* Completed Matches Section (Screen Only — Excluded from Podium Print) */}
                  {selectedDivision.matchHistory.length > 0 && (
                    <div className="no-print">
                      <h3 style={{ fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
                        Completed Matches ({selectedDivision.matchHistory.length})
                      </h3>
                      
                      <div className="table-container">
                        <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                          <thead>
                            <tr>
                              <th>Match</th>
                              <th>Competitors & Scores</th>
                              <th>Winner</th>
                              <th>Result Type</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedDivision.matchHistory.map(m => {
                              const p1Winner = m.winnerId === m.p1?.id;
                              const p2Winner = m.winnerId === m.p2?.id;

                              return (
                                <tr key={m.id}>
                                  <td style={{ fontWeight: 'bold' }}>#{m.matchNo}</td>
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.15rem 0.4rem', borderRadius: '4px', backgroundColor: p1Winner ? 'var(--blue-comp-light)' : 'transparent', color: p1Winner ? 'var(--blue-comp)' : 'inherit', fontWeight: p1Winner ? 'bold' : 'normal' }}>
                                        <span>
                                          {m.p1?.name || 'TBD'}
                                          {m.p1 && renderFlag(m.p1.country)}
                                        </span>
                                        <span>{m.score1 !== null ? m.score1 : '-'}</span>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.15rem 0.4rem', borderRadius: '4px', backgroundColor: p2Winner ? 'var(--red-comp-light)' : 'transparent', color: p2Winner ? 'var(--red-comp)' : 'inherit', fontWeight: p2Winner ? 'bold' : 'normal' }}>
                                        <span>
                                          {m.p2?.name || 'TBD'}
                                          {m.p2 && renderFlag(m.p2.country)}
                                        </span>
                                        <span>{m.score2 !== null ? m.score2 : '-'}</span>
                                      </div>
                                      {m.roundScores && (
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem', paddingLeft: '0.4rem', fontStyle: 'italic' }}>
                                          Rounds: {m.roundScores.map((r, i) => r.blue !== null && r.red !== null ? 'R' + (i + 1) + ': ' + r.blue + '-' + r.red : null).filter(Boolean).join(', ')}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td style={{ fontWeight: 'bold', color: 'var(--primary)' }}>
                                    {m.winnerId === m.p1?.id ? m.p1?.name : (m.winnerId === m.p2?.id ? m.p2?.name : 'TBD')}
                                  </td>
                                  <td>
                                    <span className="badge badge-blue">
                                      {m.winType}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ResultsView;
