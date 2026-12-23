import { useState, useRef, useEffect, useMemo } from 'react';
import MatchModal from './MatchModal';
import kyorixLogo from '../assets/kyorix-logo.png';
import { updateMatchScore, clearMatchScore, swapOrMoveCompetitorInBracket, setManualPodiumSlot } from '../utils/bracketBuilder';
import {
  CARD_H,
  COL_W,
  COL_STEP,
  MARGIN,
  P_CARD_H,
  P_COL_W,
  P_COL_STEP,
  P_INFO_BAR_H,
  P_MARGIN,
  P_ROW_H,
  computeBracketLayout,
  computeLargeBracketPages,
  getBracketPodium,
  getFeedingPlaceholderText,
  getRoundHeader
} from '../utils/bracketLayout';
import { exportBracketSvg, exportBracketPdf } from '../utils/downloadUtils';
import { nocToIso } from '../utils/countries';

// Shared module-level payload fallback so HTML5 drag-and-drop works reliably across
// CSS transforms, Chromium frames, and Group-4 pool brackets even when dataTransfer is restricted.
let activeDragPayload = null;

function BracketView({
  divisionId,
  divisionName,
  courtNo,
  rounds,
  event,
  categoryType,
  competitorsCount,
  setBrackets,
  onRegenerate,
  onOpenAddPlayers,
  onOpenManagePlayers,
  onCrossDivisionDrop,
  hideHeaderTitle = false,
  sharedShiftMode = null,
  sharedShiftSource = null,
  onToggleSharedShift = null,
  onSharedShiftSelect = null
}) {
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Hover Path Tracking & Drag-Drop / Shift State
  const [hoveredCompetitorId, setHoveredCompetitorId] = useState(null);
  const [dragOverPodiumSlot, setDragOverPodiumSlot] = useState(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState(null);
  const [isDraggingPlayer, setIsDraggingPlayer] = useState(false);
  const [shiftMode, setShiftMode] = useState(false);
  const [shiftSource, setShiftSource] = useState(null);
  const dragStartRafRef = useRef(null);
  const effectiveShiftMode = sharedShiftMode !== null ? Boolean(sharedShiftMode) : shiftMode;
  const effectiveShiftSource = sharedShiftMode !== null ? sharedShiftSource : shiftSource;

  // Zoom & Pan State
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const containerRef = useRef(null);

  const { processedRounds, columnHeight, containerWidth, lines: baseLines } = useMemo(
    () => computeBracketLayout(rounds),
    [rounds]
  );

  // Reset zoom & pan and automatically fit scale to device width
  useEffect(() => {
    setHoveredCompetitorId(null);
    setShiftMode(false);
    setShiftSource(null);
    setPosition({ x: 0, y: 0 });
    
    const screenWidth = window.innerWidth;
    const padding = 48;
    const availableWidth = screenWidth - padding;
    
    if (containerWidth > 0 && availableWidth < containerWidth) {
      const fitScale = Math.max(0.4, availableWidth / containerWidth);
      setScale(fitScale);
    } else {
      setScale(0.95);
    }
  }, [divisionId, containerWidth]);

  // Zoom Handler
  const handleZoom = (factor) => {
    setScale(prev => Math.max(0.4, Math.min(2.5, prev * factor)));
  };

  const handleResetZoom = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handlePrint = () => {
    setPosition({ x: 0, y: 0 });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  // Quick navigation jump for large brackets on screen
  const handleJumpTo = (target) => {
    if (target === 'all') {
      setScale(0.95);
      setPosition({ x: 0, y: 0 });
    } else if (target === 'poolA') {
      setScale(1.0);
      setPosition({ x: 0, y: 0 });
    } else if (target === 'poolB') {
      setScale(1.0);
      setPosition({ x: 0, y: -columnHeight / 2 + 60 });
    } else if (target === 'finals') {
      setScale(1.0);
      setPosition({ x: -(containerWidth - 920), y: -columnHeight / 4 });
    }
  };

  // Compute dynamic print zoom for small brackets
  const printZoom = useMemo(() => {
    if (!containerWidth || !columnHeight) return '1';
    const widthZoom = 1040 / containerWidth;
    const heightZoom = 660 / columnHeight;
    let zoomVal = Math.min(1.0, widthZoom);
    if (heightZoom >= 0.45) {
      zoomVal = Math.min(zoomVal, heightZoom);
    } else {
      zoomVal = Math.max(0.40, zoomVal);
    }
    return String(Math.round(zoomVal * 1000) / 1000);
  }, [containerWidth, columnHeight]);

  // Drag Handlers
  const handleMouseDown = (e) => {
    if (
      e.target.closest('.btn') ||
      e.target.closest('.match-card') ||
      e.target.closest('.standings-box') ||
      e.target.closest('select') ||
      e.target.closest('button')
    ) return;
    setIsDragging(true);
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e) => {
    if (e.target.closest('.btn') || e.target.closest('.match-card') || e.target.closest('select')) return;
    const touch = e.touches[0];
    if (!touch) return;
    setIsDragging(true);
    dragStart.current = { x: touch.clientX - position.x, y: touch.clientY - position.y };
  };

  const handleTouchMove = (e) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    if (!touch) return;
    setPosition({
      x: touch.clientX - dragStart.current.x,
      y: touch.clientY - dragStart.current.y
    });
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  const handleWheel = (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.05 : 0.95;
      handleZoom(zoomFactor);
    }
  };

  // Update score in main bracket
  const handleSaveScore = (winnerId, score1, score2, winType, roundScores) => {
    if (!selectedMatch) return;
    
    setBrackets(prev => {
      const currentRounds = prev[divisionId];
      if (!currentRounds) return prev;
      const updated = updateMatchScore(currentRounds, selectedMatch.id, winnerId, score1, score2, winType, roundScores);
      return {
        ...prev,
        [divisionId]: updated
      };
    });
    
    setSelectedMatch(null);
  };

  // Clear / undo a match score
  const handleClearScore = () => {
    if (!selectedMatch) return;
    setBrackets(prev => {
      const currentRounds = prev[divisionId];
      if (!currentRounds) return prev;
      const updated = clearMatchScore(currentRounds, selectedMatch.id);
      return {
        ...prev,
        [divisionId]: updated
      };
    });
    setSelectedMatch(null);
  };

  // Drag and Drop Player Seeding Swap & Standings Handlers
  const handleDragStart = (e, competitorId, compObj = null, sourcePodiumSlot = null) => {
    e.stopPropagation();
    const payloadObj = {
      competitorId,
      competitor: compObj || null,
      divisionId,
      sourcePodiumSlot: sourcePodiumSlot || null
    };
    activeDragPayload = payloadObj;
    if (typeof window !== 'undefined') window.__tkdDragPayload = payloadObj;
    const payloadStr = JSON.stringify(payloadObj);
    try {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", payloadStr);
      e.dataTransfer.setData("application/json", payloadStr);
    } catch {
      // ignore if restricted; activeDragPayload fallback handles drop
    }
    if (dragStartRafRef.current) cancelAnimationFrame(dragStartRafRef.current);
    dragStartRafRef.current = requestAnimationFrame(() => {
      setIsDraggingPlayer(true);
    });
  };

  const handleDragEnd = () => {
    if (dragStartRafRef.current) {
      cancelAnimationFrame(dragStartRafRef.current);
      dragStartRafRef.current = null;
    }
    activeDragPayload = null;
    if (typeof window !== 'undefined') window.__tkdDragPayload = null;
    setIsDraggingPlayer(false);
    setDragOverPodiumSlot(null);
    setDragOverSlotKey(null);
  };

  const readDragPayload = (e) => {
    try {
      const raw = e.dataTransfer?.getData("application/json") || e.dataTransfer?.getData("text/plain");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // fall back to in-memory payload
    }
    return activeDragPayload;
  };

  const handleSlotDragOver = (e, slotKey) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "move";
    }
    if (dragOverSlotKey !== slotKey) {
      setDragOverSlotKey(slotKey);
    }
  };

  const handleSlotDragLeave = (e, slotKey) => {
    if (e.currentTarget && e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) {
      return;
    }
    if (dragOverSlotKey === slotKey) {
      setDragOverSlotKey(null);
    }
  };

  const resolveCompetitorFromRounds = (roundsList, compId) => {
    if (!Array.isArray(roundsList) || !compId) return null;
    for (const rnd of roundsList) {
      for (const m of rnd) {
        if (m.p1?.id === compId) return m.p1;
        if (m.p2?.id === compId) return m.p2;
      }
    }
    return null;
  };

  const handlePodiumDragOver = (e, slotKey) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "move";
    }
    if (dragOverPodiumSlot !== slotKey) {
      setDragOverPodiumSlot(slotKey);
    }
  };

  const handlePodiumDrop = (e, targetSlotKey, targetCurrentComp = null) => {
    e.preventDefault();
    e.stopPropagation();
    const parsed = readDragPayload(e);
    handleDragEnd();

    try {
      if (!parsed) return;
      const sourceCompetitorId = parsed.competitorId;
      const sourceDivisionId = parsed.divisionId || divisionId;
      const sourcePodiumSlot = parsed.sourcePodiumSlot || null;

      if (sourceDivisionId !== divisionId) return;
      if (!sourceCompetitorId && !parsed.competitor) return;
      if (sourcePodiumSlot && sourcePodiumSlot === targetSlotKey) return;

      setBrackets(prev => {
        const currentRounds = prev[divisionId];
        if (!currentRounds) return prev;
        const compObj = parsed.competitor || resolveCompetitorFromRounds(currentRounds, sourceCompetitorId);
        if (!compObj) return prev;
        const updated = setManualPodiumSlot(
          currentRounds,
          targetSlotKey,
          compObj,
          sourcePodiumSlot,
          targetCurrentComp
        );
        return {
          ...prev,
          [divisionId]: updated
        };
      });
    } catch (err) {
      console.error("Podium drag-and-drop failed", err);
    }
  };

  const handleClearPodiumSlot = (slotKey) => {
    setBrackets(prev => {
      const currentRounds = prev[divisionId];
      if (!currentRounds) return prev;
      return {
        ...prev,
        [divisionId]: setManualPodiumSlot(currentRounds, slotKey, null)
      };
    });
  };

  const handleDrop = (e, targetCompetitorId, targetMatchId = null, targetSide = null) => {
    e.preventDefault();
    e.stopPropagation();
    const parsed = readDragPayload(e);
    handleDragEnd();

    try {
      if (!parsed) return;
      const sourceCompetitorId = parsed.competitorId;
      const sourceDivisionId = parsed.divisionId || divisionId;

      if (!sourceCompetitorId) return;

      if (sourceDivisionId !== divisionId) {
        if (onCrossDivisionDrop) {
          onCrossDivisionDrop({
            sourceDivisionId,
            sourceCompetitorId,
            targetDivisionId: divisionId,
            targetCompetitorId: targetCompetitorId || null,
            targetMatchId,
            targetSide
          });
        }
        return;
      }

      if (targetCompetitorId && sourceCompetitorId === targetCompetitorId) return;

      applyBracketSlotShift(sourceCompetitorId, targetCompetitorId || null, targetMatchId, targetSide);
    } catch (err) {
      console.error("Drag and drop swap failed", err);
    }
  };

  const applyBracketSlotShift = (sourceCompetitorId, targetCompetitorId, targetMatchId, targetSide) => {
    let res = swapOrMoveCompetitorInBracket(
      rounds,
      sourceCompetitorId,
      targetCompetitorId || null,
      targetMatchId,
      targetSide,
      { allowResetCompleted: false }
    );

    if (res.needsConfirm) {
      if (!window.confirm(`${res.error}\n\nContinue and reset that match result?`)) {
        return false;
      }
      res = swapOrMoveCompetitorInBracket(
        rounds,
        sourceCompetitorId,
        targetCompetitorId || null,
        targetMatchId,
        targetSide,
        { allowResetCompleted: true }
      );
    }

    if (!res.ok) {
      if (res.error) alert(res.error);
      return false;
    }

    if (res.rounds && res.rounds !== rounds) {
      setBrackets(prev => ({
        ...prev,
        [divisionId]: res.rounds
      }));
    }
    return true;
  };

  const handleShiftSlotClick = (e, comp, matchId, side) => {
    if (!effectiveShiftMode) return;
    e.preventDefault();
    e.stopPropagation();

    if (onSharedShiftSelect && sharedShiftMode !== null) {
      onSharedShiftSelect({
        divisionId,
        competitor: comp || null,
        matchId,
        side
      });
      return;
    }

    if (!shiftSource) {
      if (!comp) return;
      setShiftSource({ id: comp.id, name: comp.name });
      return;
    }

    if (comp && comp.id === shiftSource.id) {
      setShiftSource(null);
      return;
    }

    const moved = applyBracketSlotShift(shiftSource.id, comp?.id || null, matchId, side);
    if (moved) {
      setShiftSource(null);
    }
  };

  const getFlagCode = (comp) => {
    if (!comp) return null;
    if (comp.country) {
      return nocToIso(comp.country);
    }
    const clubName = comp.club || '';
    const club = clubName.toLowerCase();
    if (club.includes('seoul') || club.includes('incheon')) return 'kr';
    if (club.includes('madrid')) return 'es';
    if (club.includes('istanbul')) return 'tr';
    if (club.includes('amman')) return 'jo';
    if (club.includes('manchester')) return 'gb';
    if (club.includes('cairo')) return 'eg';
    if (club.includes('karaj')) return 'ir';
    if (club.includes('rostov')) return 'ru';
    if (club.includes('montreal')) return 'ca';
    if (club.includes('roma')) return 'it';
    if (club.includes('qatar') || club.includes('podar pearl')) return 'qa';
    if (club.includes('international') || club.includes('dubai')) return 'ae';
    return 'in';
  };

  const getFeedingPlaceholder = (isP1, match) => (
    getFeedingPlaceholderText(isP1, match, processedRounds)
  );

  const getMatchTooltip = (match) => {
    if (match.status !== 'completed') return 'Click to score match';
    if (!match.roundScores) return `${match.winType} Win (Score: ${match.score1}-${match.score2})`;
    const roundsStr = match.roundScores
      .map((r, i) => {
        if (r.blue === null || r.red === null) return null;
        return `R${i + 1}: ${r.blue}-${r.red}`;
      })
      .filter(Boolean)
      .join(', ');
    return `${match.winType} Win (${roundsStr || `${match.score1}-${match.score2}`})`;
  };

  const getCompetitorClass = (match, comp, corner) => {
    if (!comp) return `match-competitor ${corner}-corner`;
    let classes = `match-competitor competitor-row ${corner}-corner`;
    
    if (hoveredCompetitorId === comp.id) {
      classes += ' highlighted';
    }
    
    if (match.status === 'completed' || match.status === 'walkover') {
      if (match.winnerId === comp.id) {
        classes += ' winner winner-bold';
      } else if (match.winnerId) {
        classes += ' loser strikethrough-loser';
      }
    }
    return classes;
  };

  const podium = getBracketPodium(processedRounds);
  const semiRound = rounds[rounds.length - 2];
  const numSemiMatches = semiRound ? semiRound.filter(m => m.status !== 'walkover').length : 0;

  const lines = useMemo(() => {
    return baseLines.map((ln) => ({
      d: ln.d,
      highlighted: Boolean(
        hoveredCompetitorId && (
          (ln.match.p1?.id === hoveredCompetitorId && ln.match.winnerId === ln.match.p1.id) ||
          (ln.match.p2?.id === hoveredCompetitorId && ln.match.winnerId === ln.match.p2.id)
        )
      )
    }));
  }, [baseLines, hoveredCompetitorId]);

  const isLargeBracket = processedRounds.length > 0 && processedRounds[0].length > 8;

  const printPages = useMemo(
    () => (isLargeBracket ? computeLargeBracketPages(processedRounds) : []),
    [processedRounds, isLargeBracket]
  );

  const getPrintPlaceholder = (isP1, match, page) => (
    getFeedingPlaceholderText(isP1, match, processedRounds, page)
  );

  const handleDownloadSinglePdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportBracketPdf({
        divisionId,
        divisionName,
        courtNo,
        rounds,
        event,
        categoryType,
        competitorsCount,
        logoSrc: kyorixLogo
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div>
      <div className="no-print bracket-header" style={{ justifyContent: hideHeaderTitle ? 'flex-end' : 'space-between' }}>
        {!hideHeaderTitle && (
          <h4 style={{ color: 'var(--text-muted)', margin: 0 }}>{divisionName}{courtNo ? ` - Court ${courtNo}` : ''} Bracket</h4>
        )}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {isLargeBracket && (
            <div style={{ display: 'flex', gap: '0.25rem', marginRight: '0.25rem' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => handleJumpTo('all')} title="Full Bracket">All</button>
              <button className="btn btn-secondary btn-sm" onClick={() => handleJumpTo('poolA')} title="View Pool A">Pool A</button>
              <button className="btn btn-secondary btn-sm" onClick={() => handleJumpTo('poolB')} title="View Pool B">Pool B</button>
              <button className="btn btn-secondary btn-sm" onClick={() => handleJumpTo('finals')} title="View Finals">Finals</button>
            </div>
          )}
          {onOpenAddPlayers && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderColor: '#16a34a', color: '#15803d', backgroundColor: '#f0fdf4' }}
              onClick={onOpenAddPlayers}
              title="Add player(s) directly to this division and update bracket"
            >
              + Add Player
            </button>
          )}
          {onOpenManagePlayers && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderColor: '#2563eb', color: '#1d4ed8', backgroundColor: '#eff6ff' }}
              onClick={onOpenManagePlayers}
              title="Delete or place/move athletes in this viewed bracket"
            >
              Delete / Place
            </button>
          )}
          <button
            type="button"
            className={`btn btn-sm ${effectiveShiftMode ? 'btn-primary' : 'btn-secondary'}`}
            style={effectiveShiftMode ? { boxShadow: '0 0 0 2px rgba(79, 70, 229, 0.25)' } : { borderColor: '#6366f1', color: '#4338ca', backgroundColor: '#eef2ff' }}
            onClick={() => {
              if (onToggleSharedShift) {
                onToggleSharedShift();
              } else {
                setShiftMode(prev => !prev);
                setShiftSource(null);
              }
            }}
            title="Click two players (or a player and an open slot/group) to swap/shift without dragging"
          >
            {effectiveShiftMode
              ? (effectiveShiftSource
                ? `Moving: ${effectiveShiftSource.competitorName || effectiveShiftSource.name} (Click Target)`
                : 'Shift Mode: Pick Player')
              : 'Shift / Swap'}
          </button>
          {onRegenerate && (
            <button className="btn btn-secondary btn-sm" onClick={onRegenerate} title="Re-shuffle bracket and separate same-academy players">
              Regenerate / Shuffle
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={() => handleZoom(1.15)}>Zoom +</button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleZoom(0.85)}>Zoom -</button>
          <button className="btn btn-secondary btn-sm" onClick={handleResetZoom}>Reset View</button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => exportBracketSvg({
              divisionName,
              courtNo,
              processedRounds,
              lines,
              containerWidth,
              columnHeight,
              podium,
              numSemiMatches,
              getRoundHeader,
              getFeedingPlaceholder
            })}
            title="Download crisp vector tie-sheet (SVG)"
          >
            Download SVG
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleDownloadSinglePdf}
            disabled={isExportingPdf}
            title="Download multi-page crisp PDF for this division"
          >
            {isExportingPdf ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handlePrint}>Print</button>
        </div>
      </div>

      {/* Print-only header for small brackets (<= 16 players) */}
      {!isLargeBracket && (
        <div className="print-only-header">
          <div className="print-header-category">
            <h2 style={{ margin: 0, fontSize: '1.45rem', color: 'var(--primary)', fontWeight: 'bold' }}>
              {divisionName}{courtNo ? ` - Court ${courtNo}` : ''}
            </h2>
          </div>
          <div className="print-header-brand">
            <img 
              src={kyorixLogo} 
              alt="Kyorix Sport Technology" 
              className="print-company-logo" 
            />
          </div>
        </div>
      )}

      {/* Main Bracket Canvas (Interactive on screen, prints for small brackets) */}
      <div 
        className={`bracket-wrapper ${isLargeBracket ? 'hide-in-print-large' : ''}`}
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
      >
        <div 
          className="bracket-container"
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
            transformOrigin: '0 0',
            transition: isDragging ? 'none' : 'transform 0.1s ease',
            width: `${containerWidth}px`,
            height: `${columnHeight}px`,
            position: 'relative',
            padding: 0,
            '--print-zoom': printZoom
          }}
        >
          {/* SVG Bracket lines layer — same coordinate space as cards */}
          <svg 
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: `${containerWidth}px`,
              height: `${columnHeight}px`,
              pointerEvents: 'none',
              zIndex: 0
            }}
          >
            {lines.map((line, idx) => (
              <path 
                key={idx}
                d={line.d}
                stroke={line.highlighted ? 'var(--primary)' : '#cbd5e1'}
                strokeWidth={line.highlighted ? '2.5' : '2'}
                fill="none"
                style={{
                  transition: 'stroke 0.2s ease, stroke-width 0.2s ease',
                  filter: line.highlighted ? 'drop-shadow(0 0 3px var(--primary-glow))' : 'none'
                }}
              />
            ))}
          </svg>

          {processedRounds.map((round, rIndex) => (
            <div 
              key={rIndex} 
              className="bracket-round"
              style={{
                position: 'absolute',
                left: `${MARGIN + rIndex * COL_STEP}px`,
                top: 0,
                width: `${COL_W}px`,
                height: `${columnHeight}px`,
                zIndex: 1
              }}
            >
              <div className="round-header" style={{ position: 'absolute', top: `${MARGIN}px`, left: 0, width: '100%' }}>
                {getRoundHeader(rIndex, processedRounds.length)}
              </div>
              
              {round.map((match) => {
                const isWalkover = match.status === 'walkover';
                if (isWalkover) return null;

                const isTopBranch = match.matchIndex % 2 === 0;
                
                const hasHoveredComp = hoveredCompetitorId && (
                  match.p1?.id === hoveredCompetitorId || 
                  match.p2?.id === hoveredCompetitorId
                );

                const flagCodeP1 = getFlagCode(match.p1);
                const flagCodeP2 = getFlagCode(match.p2);

                return (
                  <div 
                    key={match.id}
                    className={`match-wrapper ${isTopBranch ? 'match-top' : 'match-bottom'} ${hasHoveredComp ? 'path-highlighted' : ''}`}
                    style={{ 
                      position: 'absolute',
                      top: `${match.y}px`,
                      left: 0,
                      width: `${COL_W}px`,
                      height: `${CARD_H}px`
                    }}
                  >
                    <div 
                      className={`match-card ${hasHoveredComp ? 'path-highlighted' : ''}`}
                      onClick={() => {
                        if (effectiveShiftMode) return;
                        setSelectedMatch(match);
                      }}
                      title={effectiveShiftMode ? 'Click an athlete or open slot to shift/swap' : getMatchTooltip(match)}
                    >
                      {/* Top label: Match Number + Round Name */}
                      <div className="match-info-bar">
                        <span>Match {match.matchNo} • {getRoundHeader(match.roundIndex, processedRounds.length)}</span>
                        {match.status === 'completed' && (
                          <span className="badge badge-blue" style={{ fontSize: '0.6rem', padding: '0 0.2rem' }}>
                            {match.winType}
                          </span>
                        )}
                      </div>
                      
                      <>
                        {/* Blue Corner Row */}
                        <div 
                          className={`${getCompetitorClass(match, match.p1, 'blue')} ${match.p1 !== null ? 'draggable-comp' : ''} ${dragOverSlotKey === `${match.id}|p1` ? 'drag-over-slot' : ''} ${effectiveShiftMode && effectiveShiftSource && (effectiveShiftSource.competitorId === match.p1?.id || effectiveShiftSource.id === match.p1?.id) && (!effectiveShiftSource.divisionId || effectiveShiftSource.divisionId === divisionId) ? 'shift-selected-slot' : ''} ${effectiveShiftMode ? 'shift-clickable-slot' : ''}`}
                          onClick={effectiveShiftMode ? (e) => handleShiftSlotClick(e, match.p1, match.id, 'p1') : undefined}
                          onMouseEnter={() => match.p1 && setHoveredCompetitorId(match.p1.id)}
                          onMouseLeave={() => setHoveredCompetitorId(null)}
                          draggable={match.p1 !== null}
                          onDragStart={match.p1 !== null ? (e) => handleDragStart(e, match.p1.id, match.p1) : undefined}
                          onDragEnd={match.p1 !== null ? handleDragEnd : undefined}
                          onDragEnter={(e) => handleSlotDragOver(e, `${match.id}|p1`)}
                          onDragOver={(e) => handleSlotDragOver(e, `${match.id}|p1`)}
                          onDragLeave={(e) => handleSlotDragLeave(e, `${match.id}|p1`)}
                          onDrop={(e) => handleDrop(e, match.p1?.id || null, match.id, 'p1')}
                        >
                          <div className="comp-bar blue-bar"></div>
                          
                          <div style={{ flex: 1, minWidth: 0, paddingLeft: '0.65rem', paddingRight: '0.25rem', overflow: 'hidden' }} title={match.p1 ? `${match.p1.name} (${match.p1.club || 'Independent'})` : ''}>
                            <div className="comp-name-line">
                              {match.p1 ? match.p1.name : getFeedingPlaceholder(true, match)}
                            </div>
                            {match.p1 && <div className="comp-club-line">{match.p1.club}</div>}
                          </div>

                          {match.p1 && flagCodeP1 && (
                            <div className="comp-flag-box">
                              <img 
                                src={`https://flagcdn.com/w40/${flagCodeP1}.png`} 
                                alt={flagCodeP1.toUpperCase()} 
                                draggable={false}
                                style={{ width: '18px', height: '12px', display: 'block', borderRadius: '1px', objectFit: 'cover' }}
                              />
                            </div>
                          )}

                          {match.status === 'completed' && match.score1 !== null && (
                            <span className="match-score blue-score">{match.score1}</span>
                          )}
                        </div>

                        {/* Red Corner Row */}
                        <div 
                          className={`${getCompetitorClass(match, match.p2, 'red')} ${match.p2 !== null ? 'draggable-comp' : ''} ${dragOverSlotKey === `${match.id}|p2` ? 'drag-over-slot' : ''} ${effectiveShiftMode && effectiveShiftSource && (effectiveShiftSource.competitorId === match.p2?.id || effectiveShiftSource.id === match.p2?.id) && (!effectiveShiftSource.divisionId || effectiveShiftSource.divisionId === divisionId) ? 'shift-selected-slot' : ''} ${effectiveShiftMode ? 'shift-clickable-slot' : ''}`}
                          onClick={effectiveShiftMode ? (e) => handleShiftSlotClick(e, match.p2, match.id, 'p2') : undefined}
                          onMouseEnter={() => match.p2 && setHoveredCompetitorId(match.p2.id)}
                          onMouseLeave={() => setHoveredCompetitorId(null)}
                          draggable={match.p2 !== null}
                          onDragStart={match.p2 !== null ? (e) => handleDragStart(e, match.p2.id, match.p2) : undefined}
                          onDragEnd={match.p2 !== null ? handleDragEnd : undefined}
                          onDragEnter={(e) => handleSlotDragOver(e, `${match.id}|p2`)}
                          onDragOver={(e) => handleSlotDragOver(e, `${match.id}|p2`)}
                          onDragLeave={(e) => handleSlotDragLeave(e, `${match.id}|p2`)}
                          onDrop={(e) => handleDrop(e, match.p2?.id || null, match.id, 'p2')}
                        >
                          <div className="comp-bar red-bar"></div>
                          
                          <div style={{ flex: 1, minWidth: 0, paddingLeft: '0.65rem', paddingRight: '0.25rem', overflow: 'hidden' }} title={match.p2 ? `${match.p2.name} (${match.p2.club || 'Independent'})` : ''}>
                            <div className="comp-name-line">
                              {match.p2 ? match.p2.name : getFeedingPlaceholder(false, match)}
                            </div>
                            {match.p2 && <div className="comp-club-line">{match.p2.club}</div>}
                          </div>

                          {match.p2 && flagCodeP2 && (
                            <div className="comp-flag-box">
                              <img 
                                src={`https://flagcdn.com/w40/${flagCodeP2}.png`} 
                                alt={flagCodeP2.toUpperCase()} 
                                draggable={false}
                                style={{ width: '18px', height: '12px', display: 'block', borderRadius: '1px', objectFit: 'cover' }}
                              />
                            </div>
                          )}

                          {match.status === 'completed' && match.score2 !== null && (
                            <span className="match-score red-score">{match.score2}</span>
                          )}
                        </div>
                      </>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Floating Standings block (Interactive view — supports Drag & Drop from bracket athletes) */}
        {podium && (
          <div
            className="standings-box standings-interactive no-print"
            onMouseDown={(e) => e.stopPropagation()}
            style={{ 
              position: 'absolute',
              bottom: '20px',
              right: '20px',
              width: '268px', 
              border: isDraggingPlayer ? '1.5px dashed #2563eb' : '1px solid var(--border-color)', 
              borderRadius: '6px', 
              backgroundColor: 'white',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-md)',
              zIndex: 10
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.28rem 0.6rem',
              backgroundColor: isDraggingPlayer ? '#eff6ff' : '#f1f5f9',
              borderBottom: '1px solid var(--border-color)',
              fontSize: '0.68rem',
              fontWeight: 700,
              color: isDraggingPlayer ? '#1d4ed8' : '#475569',
              letterSpacing: '0.04em'
            }}>
              <span>{isDraggingPlayer ? 'DROP ATHLETE ON PODIUM SLOT' : 'STANDINGS (DRAG TO PLACE)'}</span>
              {podium.hasManualPodium && (
                <button
                  type="button"
                  onClick={() => handleClearPodiumSlot('ALL')}
                  title="Clear manually dragged podium standings"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#dc2626',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '0 0.2rem'
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            <div style={{ fontSize: '0.8rem' }}>
              {[
                { key: 'first', label: '1st', comp: podium.first },
                { key: 'second', label: '2nd', comp: podium.second },
                ...((numSemiMatches >= 1 || podium.bronze1) ? [{ key: 'bronze1', label: '3rd', comp: podium.bronze1 }] : []),
                ...((numSemiMatches >= 2 || podium.bronze2) ? [{ key: 'bronze2', label: '3rd', comp: podium.bronze2 }] : [])
              ].map((slot, sIdx) => {
                const isHovered = dragOverPodiumSlot === slot.key;
                return (
                  <div
                    key={slot.key}
                    className="standings-drop-row"
                    draggable={Boolean(slot.comp)}
                    onDragStart={slot.comp ? (e) => handleDragStart(e, slot.comp.id, slot.comp, slot.key) : undefined}
                    onDragEnd={handleDragEnd}
                    onDragOver={(e) => handlePodiumDragOver(e, slot.key)}
                    onDragLeave={() => {
                      if (dragOverPodiumSlot === slot.key) setDragOverPodiumSlot(null);
                    }}
                    onDrop={(e) => handlePodiumDrop(e, slot.key, slot.comp)}
                    style={{
                      display: 'flex',
                      alignItems: 'stretch',
                      borderTop: sIdx > 0 ? '1px solid var(--border-color)' : 'none',
                      backgroundColor: isHovered ? '#dbeafe' : 'white',
                      cursor: slot.comp ? 'grab' : 'default',
                      transition: 'background-color 0.12s ease',
                      minHeight: '32px'
                    }}
                  >
                    <div style={{
                      width: '45px',
                      flexShrink: 0,
                      fontWeight: 'bold',
                      borderRight: '1px solid var(--border-color)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isHovered ? '#bfdbfe' : '#f8fafc',
                      userSelect: 'none'
                    }}>
                      {slot.label}
                    </div>
                    <div style={{
                      flex: 1,
                      minWidth: 0,
                      padding: '0.38rem 0.6rem',
                      fontWeight: slot.comp ? 'bold' : 'normal',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.35rem'
                    }}>
                      <span style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: slot.comp ? 'var(--text-main)' : '#94a3b8',
                        fontSize: slot.comp ? '0.8rem' : '0.72rem'
                      }}>
                        {slot.comp?.name || (isDraggingPlayer ? 'Drop here' : '')}
                      </span>
                      {slot.comp && (
                        <button
                          type="button"
                          draggable={false}
                          onMouseDown={(e) => e.stopPropagation()}
                          onDragStart={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleClearPodiumSlot(slot.key);
                          }}
                          title={`Remove ${slot.comp.name} from ${slot.label} place`}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#64748b',
                            cursor: 'pointer',
                            fontSize: '0.9rem',
                            lineHeight: 1,
                            padding: '0 3px',
                            flexShrink: 0
                          }}
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Duplicate copy for small bracket print layout */}
        {!isLargeBracket && podium && (
          <div className="standings-box standings-print" style={{ 
            width: '260px', 
            border: '1px solid var(--border-color)', 
            borderRadius: '6px', 
            backgroundColor: 'white',
            overflow: 'hidden'
          }}>
            <table className="custom-table" style={{ fontSize: '0.8rem' }}>
              <tbody>
                <tr>
                  <td style={{ width: '45px', fontWeight: 'bold', borderRight: '1px solid var(--border-color)', textAlign: 'center', backgroundColor: '#f8fafc' }}>1st</td>
                  <td style={{ padding: '0.4rem 0.75rem', fontWeight: podium.first ? 'bold' : 'normal' }}>{podium.first?.name || ''}</td>
                </tr>
                <tr>
                  <td style={{ fontWeight: 'bold', borderRight: '1px solid var(--border-color)', textAlign: 'center', backgroundColor: '#f8fafc' }}>2nd</td>
                  <td style={{ padding: '0.4rem 0.75rem' }}>{podium.second?.name || ''}</td>
                </tr>
                {(numSemiMatches >= 1 || podium.bronze1) && (
                  <tr>
                    <td style={{ fontWeight: 'bold', borderRight: '1px solid var(--border-color)', textAlign: 'center', backgroundColor: '#f8fafc' }}>3rd</td>
                    <td style={{ padding: '0.4rem 0.75rem' }}>{podium.bronze1?.name || ''}</td>
                  </tr>
                )}
                {(numSemiMatches >= 2 || podium.bronze2) && (
                  <tr>
                    <td style={{ fontWeight: 'bold', borderRight: '1px solid var(--border-color)', textAlign: 'center', backgroundColor: '#f8fafc' }}>3rd</td>
                    <td style={{ padding: '0.4rem 0.75rem' }}>{podium.bronze2?.name || ''}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print-only Multi-Page Layout for Large Brackets (Pool A, Pool B, Finals & Semifinals) */}
      {isLargeBracket && printPages.map((page, pIdx) => {
        const PRINT_SAFE_W = 1000;
        const PRINT_SAFE_H = 580;
        const scaleVal = Math.min(1.0, PRINT_SAFE_W / page.width, PRINT_SAFE_H / page.height);
        const scaledW = Math.ceil(page.width * scaleVal);
        const scaledH = Math.ceil(page.height * scaleVal);

        return (
          <div key={pIdx} className="print-only-page">
            {/* Header: Category Name on left, Company Logo on right */}
            <div className="print-page-header">
              <div className="print-header-category">
                <h2 style={{ margin: 0, fontSize: '1.35rem', color: 'var(--primary)', fontWeight: 'bold' }}>
                  {divisionName}{courtNo ? ` - Court ${courtNo}` : ''} — {page.name}
                </h2>
              </div>
              <div className="print-header-brand">
                <img 
                  src={kyorixLogo} 
                  alt="Kyorix Sport Technology" 
                  className="print-company-logo" 
                />
              </div>
            </div>

            {/* Layout-Constrained Subtree Container to prevent any page break slicing */}
            <div 
              style={{
                width: `${scaledW}px`,
                height: `${scaledH}px`,
                position: 'relative',
                overflow: 'hidden',
                margin: '0 auto'
              }}
            >
              {/* Subtree Canvas */}
              <div 
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: `${page.width}px`,
                  height: `${page.height}px`,
                  transform: `scale(${scaleVal})`,
                  transformOrigin: 'top left'
                }}
              >
                {/* High-Contrast SVG Connection Lines */}
                <svg 
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: `${page.width}px`,
                    height: `${page.height}px`,
                    pointerEvents: 'none',
                    zIndex: 0
                  }}
                >
                  {page.lines.map((line, lIdx) => (
                    <path 
                      key={lIdx}
                      d={line.d}
                      stroke="#334155"
                      strokeWidth="2.2"
                      vectorEffect="non-scaling-stroke"
                      fill="none"
                    />
                  ))}
                </svg>

                {/* Round Columns */}
                {page.rounds.map((round, rIndex) => {
                  const isPoolFinalRound = !page.isFinals && rIndex === page.rounds.length - 1;
                  const colX = page.isFinals 
                    ? (rIndex === 0 ? 40 : 360) 
                    : (P_MARGIN + rIndex * P_COL_STEP);

                  return (
                    <div 
                      key={rIndex}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: `${colX}px`,
                        width: `${P_COL_W}px`,
                        height: `${page.height}px`,
                        zIndex: 1
                      }}
                    >
                      <div style={{
                        position: 'absolute',
                        top: `${page.isFinals ? 40 : P_MARGIN}px`,
                        left: 0,
                        width: '100%',
                        fontWeight: 'bold',
                        fontSize: '0.72rem',
                        color: '#334155',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px'
                      }}>
                        {page.isFinals 
                          ? (rIndex === 0 ? "Semifinals" : "Championship Final") 
                          : getRoundHeader(round[0].roundIndex, page.totalRoundsCount)}
                      </div>

                      {round.map((match) => {
                        if (!page.isFinals && match.status === 'walkover') return null;

                        const flagCodeP1 = getFlagCode(match.p1);
                        const flagCodeP2 = getFlagCode(match.p2);

                        return (
                          <div 
                            key={match.id}
                            style={{
                              position: 'absolute',
                              top: `${match.py}px`,
                              left: 0,
                              width: `${P_COL_W}px`,
                              height: `${P_CARD_H}px`
                            }}
                          >
                            <div style={{
                              border: '1px solid #cbd5e1',
                              borderRadius: '5px',
                              overflow: 'hidden',
                              height: '100%',
                              display: 'flex',
                              flexDirection: 'column',
                              backgroundColor: 'white',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                            }}>
                              {/* Match Header Bar */}
                              <div style={{
                                height: `${P_INFO_BAR_H}px`,
                                padding: '0 8px',
                                fontSize: '0.62rem',
                                backgroundColor: '#f8fafc',
                                borderBottom: '1px solid #cbd5e1',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                color: '#334155',
                                fontWeight: '700'
                              }}>
                                <span>
                                  {match.matchNo ? `Match ${match.matchNo}` : 'Match'} • {page.isFinals ? (rIndex === 0 ? "Semifinal" : "Final") : getRoundHeader(match.roundIndex, page.totalRoundsCount)}
                                </span>
                                {match.status === 'completed' && match.winType && (
                                  <span style={{
                                    fontSize: '0.52rem',
                                    textTransform: 'uppercase',
                                    backgroundColor: '#dbeafe',
                                    color: '#1d4ed8',
                                    padding: '1px 5px',
                                    borderRadius: '3px',
                                    fontWeight: 'bold'
                                  }}>
                                    {match.winType}
                                  </span>
                                )}
                              </div>

                              {/* Blue Corner Row */}
                              <div style={{
                                height: `${P_ROW_H}px`,
                                padding: '0 8px',
                                display: 'flex',
                                alignItems: 'center',
                                borderBottom: '1px solid #e2e8f0',
                                position: 'relative',
                                backgroundColor: match.winnerId && match.p1?.id === match.winnerId ? '#eff6ff' : 'white'
                              }}>
                                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', backgroundColor: '#2563eb' }}></div>
                                <div style={{ flex: 1, overflow: 'hidden', paddingLeft: '6px', paddingRight: '4px' }}>
                                  <div style={{
                                    fontSize: '0.74rem',
                                    fontWeight: match.winnerId && match.p1?.id === match.winnerId ? '700' : '600',
                                    color: '#0f172a',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    lineHeight: '1.2',
                                    textDecoration: match.winnerId && match.p1?.id !== match.winnerId ? 'line-through' : 'none',
                                    opacity: match.winnerId && match.p1?.id !== match.winnerId ? 0.6 : 1
                                  }}>
                                    {match.p1 ? match.p1.name : getPrintPlaceholder(true, match, page)}
                                  </div>
                                  {match.p1?.club && (
                                    <div style={{ fontSize: '0.56rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: '1.1' }}>
                                      {match.p1.club}
                                    </div>
                                  )}
                                </div>

                                {match.p1 && flagCodeP1 && (
                                  <div style={{ marginLeft: '4px', flexShrink: 0 }}>
                                    <img 
                                      src={`https://flagcdn.com/w40/${flagCodeP1}.png`} 
                                      alt={flagCodeP1.toUpperCase()} 
                                      style={{ width: '17px', height: '11px', display: 'block', borderRadius: '1px', objectFit: 'cover' }}
                                    />
                                  </div>
                                )}

                                {match.status === 'completed' && match.score1 !== null && (
                                  <span style={{ fontWeight: '800', marginLeft: '6px', fontSize: '0.76rem', color: '#2563eb', fontFamily: 'monospace' }}>
                                    {match.score1}
                                  </span>
                                )}
                              </div>

                              {/* Red Corner Row */}
                              <div style={{
                                height: `${P_ROW_H}px`,
                                padding: '0 8px',
                                display: 'flex',
                                alignItems: 'center',
                                position: 'relative',
                                backgroundColor: match.winnerId && match.p2?.id === match.winnerId ? '#fef2f2' : 'white'
                              }}>
                                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px', backgroundColor: '#dc2626' }}></div>
                                <div style={{ flex: 1, overflow: 'hidden', paddingLeft: '6px', paddingRight: '4px' }}>
                                  <div style={{
                                    fontSize: '0.74rem',
                                    fontWeight: match.winnerId && match.p2?.id === match.winnerId ? '700' : '600',
                                    color: '#0f172a',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    lineHeight: '1.2',
                                    textDecoration: match.winnerId && match.p2?.id !== match.winnerId ? 'line-through' : 'none',
                                    opacity: match.winnerId && match.p2?.id !== match.winnerId ? 0.6 : 1
                                  }}>
                                    {match.p2 ? match.p2.name : getPrintPlaceholder(false, match, page)}
                                  </div>
                                  {match.p2?.club && (
                                    <div style={{ fontSize: '0.56rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: '1.1' }}>
                                      {match.p2.club}
                                    </div>
                                  )}
                                </div>

                                {match.p2 && flagCodeP2 && (
                                  <div style={{ marginLeft: '4px', flexShrink: 0 }}>
                                    <img 
                                      src={`https://flagcdn.com/w40/${flagCodeP2}.png`} 
                                      alt={flagCodeP2.toUpperCase()} 
                                      style={{ width: '17px', height: '11px', display: 'block', borderRadius: '1px', objectFit: 'cover' }}
                                    />
                                  </div>
                                )}

                                {match.status === 'completed' && match.score2 !== null && (
                                  <span style={{ fontWeight: '800', marginLeft: '6px', fontSize: '0.76rem', color: '#dc2626', fontFamily: 'monospace' }}>
                                    {match.score2}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Quarterfinal Exit Arrow Tags for Pool A & Pool B */}
                            {isPoolFinalRound && (
                              <div style={{
                                position: 'absolute',
                                left: `${P_COL_W + 8}px`,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                backgroundColor: '#0f172a',
                                color: 'white',
                                fontSize: '0.62rem',
                                fontWeight: '700',
                                padding: '4px 8px',
                                borderRadius: '4px',
                                whiteSpace: 'nowrap',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                zIndex: 5
                              }}>
                                <span>➔</span>
                                <span>
                                  {page.isPoolA 
                                    ? (match.localMatchIndex === 0 ? 'To SF 1 (Blue)' : 'To SF 1 (Red)')
                                    : (match.localMatchIndex === 0 ? 'To SF 2 (Blue)' : 'To SF 2 (Red)')
                                  }
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {/* Podium Box on Page 3 (Finals & Semifinals) - Clean and Minimalist matching website */}
                {page.isFinals && podium && (
                  <div style={{
                    position: 'absolute',
                    top: '60px',
                    left: '680px',
                    width: '260px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    backgroundColor: 'white',
                    overflow: 'hidden',
                    zIndex: 10
                  }}>
                    <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                      <tbody>
                        <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ width: '45px', fontWeight: 'bold', borderRight: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: '#f8fafc', padding: '0.4rem 0.75rem' }}>1st</td>
                          <td style={{ padding: '0.4rem 0.75rem', fontWeight: podium.first ? 'bold' : 'normal' }}>{podium.first?.name || ''}</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ width: '45px', fontWeight: 'bold', borderRight: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: '#f8fafc', padding: '0.4rem 0.75rem' }}>2nd</td>
                          <td style={{ padding: '0.4rem 0.75rem' }}>{podium.second?.name || ''}</td>
                        </tr>
                        {(numSemiMatches >= 1 || podium.bronze1) && (
                          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td style={{ width: '45px', fontWeight: 'bold', borderRight: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: '#f8fafc', padding: '0.4rem 0.75rem' }}>3rd</td>
                            <td style={{ padding: '0.4rem 0.75rem' }}>{podium.bronze1?.name || ''}</td>
                          </tr>
                        )}
                        {(numSemiMatches >= 2 || podium.bronze2) && (
                          <tr>
                            <td style={{ width: '45px', fontWeight: 'bold', borderRight: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: '#f8fafc', padding: '0.4rem 0.75rem' }}>3rd</td>
                            <td style={{ padding: '0.4rem 0.75rem' }}>{podium.bronze2?.name || ''}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* Main Bracket Scoring Modal */}
      {selectedMatch && (
        <MatchModal 
          match={selectedMatch}
          onClose={() => setSelectedMatch(null)}
          onSave={handleSaveScore}
          onClear={handleClearScore}
        />
      )}
    </div>
  );
}

export default BracketView;
