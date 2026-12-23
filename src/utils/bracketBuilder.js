/**
 * Generates the standard tournament seeding order for a given bracket size (power of 2).
 * e.g., for size 8: [1, 8, 5, 4, 3, 6, 7, 2]
 */
export function getSeedingOrder(size) {
  let order = [1];
  while (order.length < size) {
    const nextOrder = [];
    const target = order.length * 2 + 1;
    for (const x of order) {
      nextOrder.push(x);
      nextOrder.push(target - x);
    }
    order = nextOrder;
  }
  return order;
}

/**
 * Initializes a bracket structure from a list of competitors.
 * @param {Array} competitors - Array of competitor objects { id, name, seed, club, division }
 * @returns {Array} rounds - Array of rounds, where each round is an array of matches.
 */
/**
 * Distributes competitors across bracket slots such that competitors from the same
 * academy/club are placed as far apart as possible in opposite halves / quarters
 * of the bracket tree and never face each other in Round 1.
 */
export function buildAcademySeparatedSlots(competitors, bracketSize) {
  const slots = Array(bracketSize).fill(null);
  if (!competitors || competitors.length === 0) return slots;

  // 0. Initial random shuffle of competitors pool
  const pool = [...competitors];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // 1. Group competitors by club/academy
  const clubGroups = {};
  pool.forEach(c => {
    const clubName = (c.club || 'Independent').trim();
    const clubKey = clubName.toLowerCase();
    if (!clubGroups[clubKey]) {
      clubGroups[clubKey] = { name: clubName, members: [] };
    }
    clubGroups[clubKey].members.push(c);
  });

  // Shuffle members within each club group for randomness on regenerate
  Object.values(clubGroups).forEach(group => {
    const members = group.members;
    for (let i = members.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [members[i], members[j]] = [members[j], members[i]];
    }
  });

  // Sort clubs by number of members descending with a random tie-breaker for equal size clubs
  const sortedClubs = Object.values(clubGroups).sort((a, b) => {
    const diff = b.members.length - a.members.length;
    if (diff !== 0) return diff;
    return Math.random() - 0.5;
  });

  // Bit-reversed slot placement order (0, m/2, m/4, 3m/4, etc.)
  const numBits = Math.log2(bracketSize);
  const bitRevSlots = [];
  for (let i = 0; i < bracketSize; i++) {
    let rev = 0;
    for (let b = 0; b < numBits; b++) {
      if ((i >> b) & 1) {
        rev |= (1 << (numBits - 1 - b));
      }
    }
    bitRevSlots.push(rev);
  }

  // Randomize starting quadrant offset for bitRevSlots so regenerate doesn't always start at slot 0
  const randomSlotOffset = Math.floor(Math.random() * bracketSize);
  const randomizedBitRevSlots = bitRevSlots.map(s => (s + randomSlotOffset) % bracketSize);

  // Interleave members from clubs in round-robin fashion
  const orderedComps = [];
  let remaining = true;
  let memberIdx = 0;
  while (remaining) {
    remaining = false;
    sortedClubs.forEach(group => {
      if (memberIdx < group.members.length) {
        orderedComps.push(group.members[memberIdx]);
        remaining = true;
      }
    });
    memberIdx++;
  }

  // Assign competitors to max-distanced slots
  for (let i = 0; i < orderedComps.length; i++) {
    const slotIdx = randomizedBitRevSlots[i];
    slots[slotIdx] = orderedComps[i];
  }

  // 2. Post-processing pass: Fix any Round 1 same-academy matchups
  const numMatches = bracketSize / 2;
  for (let mIdx = 0; mIdx < numMatches; mIdx++) {
    const idx1 = mIdx * 2;
    const idx2 = mIdx * 2 + 1;
    const p1 = slots[idx1];
    const p2 = slots[idx2];

    const isSameClub = p1 && p2 &&
      p1.club && p2.club &&
      p1.club.trim().toLowerCase() === p2.club.trim().toLowerCase() &&
      p1.club.trim().toLowerCase() !== 'independent';

    if (isSameClub) {
      let swapped = false;
      for (let targetMatch = 0; targetMatch < numMatches; targetMatch++) {
        if (targetMatch === mIdx) continue;

        for (let targetPos of [0, 1]) {
          const targetIdx = targetMatch * 2 + targetPos;
          const targetComp = slots[targetIdx];
          const otherTargetComp = slots[targetMatch * 2 + (1 - targetPos)];

          const p1Club = p1.club.trim().toLowerCase();
          const targetClub = targetComp ? targetComp.club?.trim().toLowerCase() : null;
          const otherTargetClub = otherTargetComp ? otherTargetComp.club?.trim().toLowerCase() : null;
          const p2Club = p2.club.trim().toLowerCase();

          const match1Ok = !targetClub || targetClub !== p1Club;
          const match2Ok = !otherTargetClub || !p2Club || p2Club !== otherTargetClub;

          if (match1Ok && match2Ok) {
            slots[idx2] = targetComp;
            slots[targetIdx] = p2;
            swapped = true;
            break;
          }
        }
        if (swapped) break;
      }
    }
  }

  // 3. Random 50% coin-flip swap between p1 and p2 in each match to randomize red/blue sides on regenerate
  for (let mIdx = 0; mIdx < numMatches; mIdx++) {
    if (Math.random() < 0.5) {
      const idx1 = mIdx * 2;
      const idx2 = mIdx * 2 + 1;
      [slots[idx1], slots[idx2]] = [slots[idx2], slots[idx1]];
    }
  }

  return slots;
}

export function generateBracket(competitors) {
  if (!competitors || competitors.length === 0) return [];

  // Single-athlete weight category: create a visible 1-match Final auto-awarded via BYE
  if (competitors.length === 1) {
    const solo = competitors[0];
    return [[{
      id: 'match_0_0',
      p1: solo,
      p2: null,
      score1: null,
      score2: null,
      winnerId: solo.id,
      winType: 'BYE',
      status: 'completed',
      isSingleCompetitor: true,
      roundIndex: 0,
      matchIndex: 0,
      matchNo: 1,
      nextMatchId: null,
      nextMatchPosition: 'p1',
      drawId: `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    }]];
  }

  const n = competitors.length;
  // Find next power of 2
  let m = 2;
  while (m < n) {
    m *= 2;
  }

  // Generate slots with strict same-academy separation
  const slots = buildAcademySeparatedSlots(competitors, m);

  const rounds = [];
  let roundSize = m / 2;
  let roundIndex = 0;

  // Initialize all rounds with empty matches
  while (roundSize >= 1) {
    const roundMatches = [];
    for (let i = 0; i < roundSize; i++) {
      roundMatches.push({
        id: `match_${roundIndex}_${i}`,
        p1: null,
        p2: null,
        score1: null,
        score2: null,
        winnerId: null,
        winType: null, // 'PTS', 'PTG', 'SUP', 'WDR', 'DSQ'
        status: 'pending', // 'pending', 'walkover', 'completed'
        roundIndex,
        matchIndex: i,
        nextMatchId: roundSize > 1 ? `match_${roundIndex + 1}_${Math.floor(i / 2)}` : null,
        nextMatchPosition: i % 2 === 0 ? 'p1' : 'p2',
      });
    }
    rounds.push(roundMatches);
    roundSize /= 2;
    roundIndex++;
  }

  // Populate Round 0
  const round0 = rounds[0];
  for (let i = 0; i < round0.length; i++) {
    const match = round0[i];
    match.p1 = slots[i * 2];
    match.p2 = slots[i * 2 + 1];

    // Handle byes immediately
    if (match.p1 && !match.p2) {
      match.winnerId = match.p1.id;
      match.status = 'walkover';
    } else if (!match.p1 && match.p2) {
      match.winnerId = match.p2.id;
      match.status = 'walkover';
    } else if (!match.p1 && !match.p2) {
      match.status = 'walkover'; // double empty
    }
  }

  // Re-propagate walkovers and detect higher-round dead-ends
  rebuildBracketState(rounds);

  // Assign sequential match numbers ONLY to active fights
  assignActiveMatchNumbers(rounds);

  // Stamp drawId so multi-device sync distinguishes same-draw scoring from regenerations/swaps
  if (rounds[0]?.[0]) {
    rounds[0][0].drawId = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return rounds;
}

/**
 * Assigns sequential match numbers across the entire bracket, skipping byes (walkovers).
 */
export function assignActiveMatchNumbers(rounds) {
  let currentMatchNo = 1;
  for (let r = 0; r < rounds.length; r++) {
    for (let mIdx = 0; mIdx < rounds[r].length; mIdx++) {
      const match = rounds[r][mIdx];
      if (match.status !== 'walkover') {
        match.matchNo = currentMatchNo++;
      } else {
        match.matchNo = null;
      }
    }
  }
}

/**
 * Propagates winners of walkovers or completed matches to their next round slots.
 */
export function propagateWalkovers(rounds) {
  for (let r = 0; r < rounds.length - 1; r++) {
    const currentRound = rounds[r];
    const nextRound = rounds[r + 1];

    for (const match of currentRound) {
      if (match.winnerId) {
        const nextMatchIdx = Math.floor(match.matchIndex / 2);
        const nextMatch = nextRound[nextMatchIdx];
        const winnerObj = match.winnerId === match.p1?.id ? match.p1 : match.p2;

        if (match.matchIndex % 2 === 0) {
          nextMatch.p1 = winnerObj;
        } else {
          nextMatch.p2 = winnerObj;
        }
      }
    }
  }
}

/**
 * Updates a match with a winner and score, and propagates the winner.
 * @param {Array} rounds - Current rounds array
 * @param {string} matchId - ID of match to update
 * @param {string} winnerId - ID of winning competitor
 * @param {number} score1 - Score of player 1
 * @param {number} score2 - Score of player 2
 * @param {string} winType - Type of win
 * @returns {Array} New updated rounds array
 */
export function updateMatchScore(rounds, matchId, winnerId, score1, score2, winType, roundScores) {
  const newRounds = JSON.parse(JSON.stringify(rounds));
  
  // Find and update the match
  let targetMatch = null;
  let targetRoundIdx = -1;
  let targetMatchIdx = -1;

  for (let r = 0; r < newRounds.length; r++) {
    const idx = newRounds[r].findIndex(m => m.id === matchId);
    if (idx !== -1) {
      targetMatch = newRounds[r][idx];
      targetRoundIdx = r;
      targetMatchIdx = idx;
      break;
    }
  }

  if (!targetMatch) return rounds;

  targetMatch.winnerId = winnerId;
  targetMatch.score1 = score1;
  targetMatch.score2 = score2;
  targetMatch.winType = winType;
  targetMatch.roundScores = roundScores;
  targetMatch.status = 'completed';
  targetMatch.updatedAt = Date.now();
  delete targetMatch.isPodiumPlaced;

  // Clear subsequent path first (in case of score correction)
  clearSubsequentPath(newRounds, targetRoundIdx, targetMatchIdx);

  // Recalculate propagation from the bottom up
  rebuildBracketState(newRounds);

  // Recalculate active fight numbers
  assignActiveMatchNumbers(newRounds);

  return newRounds;
}

/**
 * Clears a completed match result and resets any downstream matches that depended on it.
 */
export function clearMatchScore(rounds, matchId) {
  const newRounds = JSON.parse(JSON.stringify(rounds));

  let targetMatch = null;
  let targetRoundIdx = -1;
  let targetMatchIdx = -1;

  for (let r = 0; r < newRounds.length; r++) {
    const idx = newRounds[r].findIndex(m => m.id === matchId);
    if (idx !== -1) {
      targetMatch = newRounds[r][idx];
      targetRoundIdx = r;
      targetMatchIdx = idx;
      break;
    }
  }

  if (!targetMatch) return rounds;

  const prevWinnerId = targetMatch.winnerId;
  const wasPodiumPlaced = Boolean(targetMatch.isPodiumPlaced);

  targetMatch.winnerId = null;
  targetMatch.score1 = null;
  targetMatch.score2 = null;
  targetMatch.winType = null;
  targetMatch.roundScores = null;
  targetMatch.status = 'pending';
  targetMatch.updatedAt = Date.now();
  delete targetMatch.isPodiumPlaced;

  if (wasPodiumPlaced && prevWinnerId && newRounds[0]?.[0]?.manualPodium) {
    const mp = { ...newRounds[0][0].manualPodium, updatedAt: Date.now() };
    for (const k of ['first', 'second', 'bronze1', 'bronze2']) {
      if (mp[k]?.id === prevWinnerId) mp[k] = null;
    }
    newRounds[0][0].manualPodium = mp;
  }

  clearSubsequentPath(newRounds, targetRoundIdx, targetMatchIdx);
  rebuildBracketState(newRounds);
  assignActiveMatchNumbers(newRounds);

  return newRounds;
}

/**
 * Clears subsequent matches if a result was updated/changed.
 */
function clearSubsequentPath(rounds, roundIdx, matchIdx) {
  let currentRoundIdx = roundIdx;
  let currentMatchIdx = matchIdx;
  const now = Date.now();

  while (currentRoundIdx < rounds.length - 1) {
    const nextMatchIdx = Math.floor(currentMatchIdx / 2);
    const nextMatch = rounds[currentRoundIdx + 1][nextMatchIdx];
    const wasCompleted = nextMatch.status === 'completed' || !!nextMatch.winnerId;

    if (currentMatchIdx % 2 === 0) {
      nextMatch.p1 = null;
    } else {
      nextMatch.p2 = null;
    }
    
    nextMatch.winnerId = null;
    nextMatch.score1 = null;
    nextMatch.score2 = null;
    nextMatch.winType = null;
    nextMatch.roundScores = null;
    nextMatch.status = 'pending';
    if (wasCompleted) {
      nextMatch.updatedAt = now;
    }

    currentRoundIdx++;
    currentMatchIdx = nextMatchIdx;
  }
}

/**
 * Re-propagates all winners and walkovers in the bracket.
 */
export function rebuildBracketState(rounds) {
  if (!rounds || rounds.length === 0) return;

  // Extract the original slots list from Round 0 matches
  const round0 = rounds[0];
  const slots = [];
  for (let i = 0; i < round0.length; i++) {
    slots.push(round0[i].p1);
    slots.push(round0[i].p2);
  }

  // Helper function to check if a feeding branch has any competitors in its sub-tree
  const hasCompetitorsInSubtree = (roundIdx, matchIdx) => {
    const rangeSize = Math.pow(2, roundIdx + 1);
    const startIdx = matchIdx * rangeSize;
    for (let i = startIdx; i < startIdx + rangeSize; i++) {
      if (slots[i] !== null && slots[i] !== undefined) {
        return true;
      }
    }
    return false;
  };

  // First, clear all non-round 0 player slots that depend on matches
  for (let r = 1; r < rounds.length; r++) {
    for (const match of rounds[r]) {
      match.p1 = null;
      match.p2 = null;
      if (match.status !== 'completed') {
        match.winnerId = null;
        match.status = 'pending';
      }
    }
  }

  // Re-propagate from round 0 upwards
  for (let r = 0; r < rounds.length; r++) {
    const currentRound = rounds[r];
    const nextRound = rounds[r + 1];

    for (const match of currentRound) {
      // If Round 0 has walkovers (byes) set them (except single-athlete unopposed finals)
      if (r === 0) {
        const isSoloFinal = rounds.length === 1 && currentRound.length === 1 && Boolean(match.p1 && !match.p2);
        if (isSoloFinal) {
          match.winnerId = match.p1.id;
          match.winType = match.winType || 'BYE';
          match.status = 'completed';
          match.isSingleCompetitor = true;
        } else if (match.p1 && !match.p2) {
          match.winnerId = match.p1.id;
          match.status = 'walkover';
        } else if (!match.p1 && match.p2) {
          match.winnerId = match.p2.id;
          match.status = 'walkover';
        } else if (!match.p1 && !match.p2) {
          match.winnerId = null;
          match.status = 'walkover';
        } else if (match.status === 'walkover') {
          match.winnerId = null;
          match.status = 'pending';
        }
      }

      // Propagate to next round if winner exists
      if (match.winnerId && nextRound) {
        const nextMatchIdx = Math.floor(match.matchIndex / 2);
        const nextMatch = nextRound[nextMatchIdx];
        const winnerObj = match.winnerId === match.p1?.id ? match.p1 : match.p2;

        if (match.matchIndex % 2 === 0) {
          nextMatch.p1 = winnerObj;
        } else {
          nextMatch.p2 = winnerObj;
        }
      }
    }
  }

  // Second pass: detect walkovers in higher rounds where one side is a dead end (no players possible)
  for (let r = 0; r < rounds.length - 1; r++) {
    const nextRound = rounds[r + 1];

    for (let i = 0; i < nextRound.length; i++) {
      const nextMatch = nextRound[i];
      
      const feed1HasPlayers = hasCompetitorsInSubtree(r, i * 2);
      const feed2HasPlayers = hasCompetitorsInSubtree(r, i * 2 + 1);

      if (nextMatch.status === 'pending') {
        if (nextMatch.p1 && !feed2HasPlayers) {
          nextMatch.winnerId = nextMatch.p1.id;
          nextMatch.status = 'walkover';
        } else if (nextMatch.p2 && !feed1HasPlayers) {
          nextMatch.winnerId = nextMatch.p2.id;
          nextMatch.status = 'walkover';
        } else if (!feed1HasPlayers && !feed2HasPlayers) {
          nextMatch.status = 'walkover';
        }
      }
    }
  }

  // Final propagation pass for newly found higher-round walkovers
  for (let r = 0; r < rounds.length - 1; r++) {
    const currentRound = rounds[r];
    const nextRound = rounds[r + 1];

    for (const match of currentRound) {
      if (match.winnerId && nextRound) {
        const nextMatchIdx = Math.floor(match.matchIndex / 2);
        const nextMatch = nextRound[nextMatchIdx];
        const winnerObj = match.winnerId === match.p1?.id ? match.p1 : match.p2;

        if (match.matchIndex % 2 === 0) {
          nextMatch.p1 = winnerObj;
        } else {
          nextMatch.p2 = winnerObj;
        }
      }
    }
  }
}

function getRound0Signature(rounds) {
  if (!Array.isArray(rounds) || !Array.isArray(rounds[0])) return '';
  return rounds[0].map(m => `${m?.p1?.id || ''}:${m?.p2?.id || ''}`).join('|');
}

/**
 * Conflict-free per-match merge for two copies of the same division bracket.
 * If draws differ (regenerated/swapped), picks the newer division timestamp.
 * If same draw, merges match outcomes by per-match updatedAt and rebuilds propagation.
 */
export function mergeDivisionRounds(aRounds, bRounds, aTs = 0, bTs = 0) {
  if (!Array.isArray(bRounds) || bRounds.length === 0) return aRounds;
  if (!Array.isArray(aRounds) || aRounds.length === 0) return bRounds;

  const aDrawId = aRounds[0]?.[0]?.drawId || '';
  const bDrawId = bRounds[0]?.[0]?.drawId || '';
  const aSig = getRound0Signature(aRounds);
  const bSig = getRound0Signature(bRounds);

  if (aRounds.length !== bRounds.length || aDrawId !== bDrawId || aSig !== bSig) {
    return bTs >= aTs ? bRounds : aRounds;
  }

  const base = JSON.parse(JSON.stringify(bTs >= aTs ? bRounds : aRounds));
  for (let r = 0; r < base.length; r++) {
    for (let m = 0; m < base[r].length; m++) {
      const mA = aRounds[r]?.[m];
      const mB = bRounds[r]?.[m];
      if (!mA || !mB) continue;

      const tsA = Number(mA.updatedAt) || (mA.status === 'completed' ? Number(aTs) || 0 : 0);
      const tsB = Number(mB.updatedAt) || (mB.status === 'completed' ? Number(bTs) || 0 : 0);

      if (tsA !== tsB) {
        const chosen = tsB > tsA ? mB : mA;
        base[r][m].winnerId = chosen.winnerId ?? null;
        base[r][m].score1 = chosen.score1 ?? null;
        base[r][m].score2 = chosen.score2 ?? null;
        base[r][m].winType = chosen.winType ?? null;
        base[r][m].roundScores = chosen.roundScores ?? null;
        base[r][m].status = chosen.status || 'pending';
        if (chosen.isPodiumPlaced) {
          base[r][m].isPodiumPlaced = true;
        } else {
          delete base[r][m].isPodiumPlaced;
        }
        if (chosen.updatedAt) base[r][m].updatedAt = chosen.updatedAt;
      }
    }
  }

  rebuildBracketState(base);
  assignActiveMatchNumbers(base);

  const mpA = aRounds[0]?.[0]?.manualPodium;
  const mpB = bRounds[0]?.[0]?.manualPodium;
  const mpTsA = Number(mpA?.updatedAt) || 0;
  const mpTsB = Number(mpB?.updatedAt) || 0;
  if (mpA || mpB) {
    const chosenMp = mpTsB > mpTsA ? mpB : mpA;
    if (base[0]?.[0] && chosenMp) {
      base[0][0].manualPodium = JSON.parse(JSON.stringify(chosenMp));
      applyManualPodiumPropagation(base);
    }
  }

  return base;
}

/**
 * Returns true if any match (other than an unopposed single-athlete auto-BYE or manual podium placement)
 * has already been scored/completed.
 */
export function hasRealCompletedMatches(rounds) {
  if (!Array.isArray(rounds)) return false;
  return rounds.some(round =>
    Array.isArray(round) && round.some(m => isRealScoredMatch(m))
  );
}

/**
 * Inserts one or more new competitors into an active bracket division:
 * - If no matches have been scored yet (or it was a 1-athlete auto-BYE),
 *   regenerates the bracket with optimal academy separation.
 * - If matches are already scored, places new players into open Round 1 BYE slots
 *   whose downstream match hasn't been scored yet, preserving existing scores.
 * - Otherwise returns { mode: 'needs_regenerate' } so the caller can confirm a full redraw.
 */
export function insertCompetitorsIntoBracket(existingRounds, existingComps, addedComps, forceRegenerate = false) {
  const safeExisting = Array.isArray(existingComps) ? existingComps : [];
  const safeAdded = Array.isArray(addedComps) ? addedComps : [];
  const combined = [...safeExisting, ...safeAdded];

  if (safeAdded.length === 0) {
    return { rounds: existingRounds || [], mode: 'noop' };
  }

  if (
    forceRegenerate ||
    !Array.isArray(existingRounds) ||
    existingRounds.length === 0 ||
    !hasRealCompletedMatches(existingRounds)
  ) {
    return { rounds: generateBracket(combined), mode: 'regenerated' };
  }

  const cloned = JSON.parse(JSON.stringify(existingRounds));
  const round0 = cloned[0] || [];
  const round1 = cloned[1] || [];

  // Collect open Round 1 BYE slots whose parent match is not yet completed
  const openSlots = [];
  for (let mIdx = 0; mIdx < round0.length; mIdx++) {
    const match = round0[mIdx];
    const nextMatch = round1[Math.floor(mIdx / 2)];
    if (!match || match.status === 'completed') continue;
    if (nextMatch && nextMatch.status === 'completed') continue;

    if (!match.p1) {
      openSlots.push({ mIdx, key: 'p1', partnerClub: match.p2?.club || '' });
    }
    if (!match.p2) {
      openSlots.push({ mIdx, key: 'p2', partnerClub: match.p1?.club || '' });
    }
  }

  if (openSlots.length < safeAdded.length) {
    return { rounds: null, mode: 'needs_regenerate' };
  }

  const remainingSlots = [...openSlots];
  for (const player of safeAdded) {
    const pClub = (player.club || 'Independent').trim().toLowerCase();
    // Prefer a slot whose Round 1 opponent is empty or from a different academy
    let chosenIdx = remainingSlots.findIndex(slot => {
      const otherKey = slot.key === 'p1' ? 'p2' : 'p1';
      const partner = round0[slot.mIdx]?.[otherKey];
      if (!partner) return true;
      const otherClub = (partner.club || 'Independent').trim().toLowerCase();
      return pClub === 'independent' || otherClub === 'independent' || otherClub !== pClub;
    });
    if (chosenIdx === -1) chosenIdx = 0;

    const picked = remainingSlots.splice(chosenIdx, 1)[0];
    round0[picked.mIdx][picked.key] = player;
  }

  rebuildBracketState(cloned);
  assignActiveMatchNumbers(cloned);
  if (cloned[0]?.[0]) {
    cloned[0][0].drawId = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return { rounds: cloned, mode: 'slotted' };
}

function isRealScoredMatch(match) {
  return Boolean(
    match &&
    match.status === 'completed' &&
    !match.isSingleCompetitor &&
    match.winType !== 'BYE' &&
    !match.isPodiumPlaced
  );
}

function getBranchCompletedMatches(rounds, r0MatchIdx) {
  const locked = [];
  if (!Array.isArray(rounds) || r0MatchIdx < 0) return locked;
  let idx = r0MatchIdx;
  for (let r = 0; r < rounds.length; r++) {
    const m = rounds[r]?.[idx];
    if (isRealScoredMatch(m)) {
      locked.push({ r, mIdx: idx, match: m });
    }
    idx = Math.floor(idx / 2);
  }
  return locked;
}

function resetBranchCompletedMatches(rounds, r0MatchIdx) {
  if (!Array.isArray(rounds) || r0MatchIdx < 0) return;
  const now = Date.now();
  let idx = r0MatchIdx;
  for (let r = 0; r < rounds.length; r++) {
    const m = rounds[r]?.[idx];
    if (m && isRealScoredMatch(m)) {
      m.winnerId = null;
      m.score1 = null;
      m.score2 = null;
      m.winType = null;
      m.roundScores = null;
      m.status = 'pending';
      m.updatedAt = now;
      delete m.isPodiumPlaced;
    }
    idx = Math.floor(idx / 2);
  }
}

/**
 * Returns Round 1 slot metadata for placing/swapping athletes in the bracket UI.
 */
export function getBracketSlotList(rounds) {
  if (!Array.isArray(rounds) || !Array.isArray(rounds[0])) return [];
  const round0 = rounds[0];
  const slots = [];

  for (let mIdx = 0; mIdx < round0.length; mIdx++) {
    const match = round0[mIdx];
    const branchLocked = getBranchCompletedMatches(rounds, mIdx);
    const isLocked = branchLocked.length > 0;
    const isWalkoverSlot = match?.status === 'walkover';
    const matchLabel = isWalkoverSlot
      ? `BYE Slot ${mIdx + 1}`
      : `M${match.matchNo || mIdx + 1}`;

    ['p1', 'p2'].forEach((side, sIdx) => {
      slots.push({
        slotIndex: mIdx * 2 + sIdx,
        matchId: match.id,
        matchIndex: mIdx,
        matchNo: match.matchNo || mIdx + 1,
        matchLabel,
        isWalkoverSlot,
        side,
        cornerLabel: side === 'p1' ? 'Blue (Top)' : 'Red (Bottom)',
        competitor: match[side] || null,
        isLocked
      });
    });
  }
  return slots;
}

/**
 * Swaps or moves a competitor cleanly into another slot or onto another athlete anywhere in the bracket.
 * Checks only the affected branches for scored matches instead of locking the entire bracket.
 */
export function swapOrMoveCompetitorInBracket(
  existingRounds,
  sourceCompetitorId,
  targetCompetitorId = null,
  targetMatchId = null,
  targetSide = null,
  { allowResetCompleted = false } = {}
) {
  if (!Array.isArray(existingRounds) || !Array.isArray(existingRounds[0])) {
    return { ok: false, error: 'Bracket has no matches.' };
  }
  if (!sourceCompetitorId) {
    return { ok: false, error: 'No source athlete provided.' };
  }
  if (targetCompetitorId && sourceCompetitorId === targetCompetitorId) {
    return { ok: true, rounds: existingRounds };
  }

  const cloned = JSON.parse(JSON.stringify(existingRounds));
  const round0 = cloned[0];

  const findSlotByCompId = (compId) => {
    if (!compId) return null;
    for (let i = 0; i < round0.length; i++) {
      const m = round0[i];
      if (m.p1?.id === compId) return { mIdx: i, key: 'p1', match: m };
      if (m.p2?.id === compId) return { mIdx: i, key: 'p2', match: m };
    }
    return null;
  };

  const sourceSlot = findSlotByCompId(sourceCompetitorId);
  if (!sourceSlot) {
    return { ok: false, error: 'Selected athlete was not found in this bracket.' };
  }

  let targetSlot = findSlotByCompId(targetCompetitorId);

  // If dropping onto an empty/placeholder slot in Round 0 or a later round
  if (!targetSlot && targetMatchId && (targetSide === 'p1' || targetSide === 'p2')) {
    const r0DirectIdx = round0.findIndex(m => m.id === targetMatchId);
    if (r0DirectIdx !== -1) {
      targetSlot = { mIdx: r0DirectIdx, key: targetSide, match: round0[r0DirectIdx] };
    } else {
      // Check later rounds (e.g. W1/W2 Quarter-Final or Semifinal open feeder slot)
      let foundRound = -1;
      let foundMIdx = -1;
      for (let r = 1; r < cloned.length; r++) {
        const idx = cloned[r].findIndex(m => m.id === targetMatchId);
        if (idx !== -1) {
          foundRound = r;
          foundMIdx = idx;
          break;
        }
      }
      if (foundRound !== -1) {
        const branchSpan = Math.pow(2, foundRound);
        const sideOffset = targetSide === 'p2' ? Math.pow(2, foundRound - 1) : 0;
        const startMIdx = foundMIdx * branchSpan + sideOffset;
        const endMIdx = Math.min(round0.length - 1, startMIdx + Math.pow(2, foundRound - 1) - 1);

        // Prefer a completely empty Round 0 BYE match first, then any open single slot
        let openCandidate = null;
        for (let mIdx = startMIdx; mIdx <= endMIdx; mIdx++) {
          const m = round0[mIdx];
          if (m && !m.p1 && !m.p2) {
            openCandidate = { mIdx, key: 'p1', match: m };
            break;
          }
        }
        if (!openCandidate) {
          for (let mIdx = startMIdx; mIdx <= endMIdx; mIdx++) {
            const m = round0[mIdx];
            if (m && !m.p1) {
              openCandidate = { mIdx, key: 'p1', match: m };
              break;
            }
            if (m && !m.p2) {
              openCandidate = { mIdx, key: 'p2', match: m };
              break;
            }
          }
        }
        if (openCandidate) {
          targetSlot = openCandidate;
        } else {
          return {
            ok: false,
            reason: 'subtree_full',
            error: 'That branch already has athletes assigned in Round 1. Drop directly onto a player name to swap positions.'
          };
        }
      }
    }
  }

  if (!targetSlot) {
    return { ok: false, error: 'Target slot not found.' };
  }

  if (sourceSlot.mIdx === targetSlot.mIdx && sourceSlot.key === targetSlot.key) {
    return { ok: true, rounds: existingRounds };
  }

  const branchLocked = [
    ...getBranchCompletedMatches(cloned, sourceSlot.mIdx),
    ...getBranchCompletedMatches(cloned, targetSlot.mIdx)
  ];

  if (branchLocked.length > 0 && !allowResetCompleted) {
    const matchLabels = [...new Set(branchLocked.map(x => `Match ${x.match.matchNo || x.mIdx + 1}`))];
    return {
      ok: false,
      needsConfirm: true,
      matchLabels,
      error: `${matchLabels.join(', ')} already has a completed result. Moving this athlete will reset that match result.`
    };
  }

  if (branchLocked.length > 0 && allowResetCompleted) {
    resetBranchCompletedMatches(cloned, sourceSlot.mIdx);
    resetBranchCompletedMatches(cloned, targetSlot.mIdx);
  }

  const movingPlayer = sourceSlot.match[sourceSlot.key];
  const displacedPlayer = targetSlot.match[targetSlot.key] || null;
  targetSlot.match[targetSlot.key] = movingPlayer;
  sourceSlot.match[sourceSlot.key] = displacedPlayer;

  rebuildBracketState(cloned);
  assignActiveMatchNumbers(cloned);
  if (cloned[0]?.[0]?.manualPodium) {
    applyManualPodiumPropagation(cloned);
  }
  if (cloned[0]?.[0]) {
    cloned[0][0].drawId = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return { ok: true, rounds: cloned };
}

/**
 * Places (or swaps) a competitor into a target Round 1 match slot cleanly.
 */
export function placeCompetitorInBracket(
  existingRounds,
  competitorId,
  targetMatchId,
  targetSide,
  options = {}
) {
  return swapOrMoveCompetitorInBracket(
    existingRounds,
    competitorId,
    null,
    targetMatchId,
    targetSide,
    options
  );
}

/**
 * Removes an athlete from a bracket cleanly, preserving scored matches if unscored in Round 1,
 * or regenerating cleanly otherwise.
 */
export function removeCompetitorFromBracket(existingRounds, existingComps, competitorId, forceRegenerate = false) {
  const safeExisting = Array.isArray(existingComps) ? existingComps : [];
  const remaining = safeExisting.filter(c => c.id !== competitorId);

  if (remaining.length === 0) {
    return { ok: true, rounds: [], mode: 'empty' };
  }

  if (
    forceRegenerate ||
    !Array.isArray(existingRounds) ||
    existingRounds.length === 0 ||
    !hasRealCompletedMatches(existingRounds) ||
    remaining.length === 1
  ) {
    return { ok: true, rounds: generateBracket(remaining), mode: 'regenerated' };
  }

  const hasScoredMatch = existingRounds.some(round =>
    Array.isArray(round) && round.some(m =>
      m && m.status === 'completed' && !m.isSingleCompetitor &&
      (m.p1?.id === competitorId || m.p2?.id === competitorId)
    )
  );
  if (hasScoredMatch) {
    return {
      ok: false,
      mode: 'needs_regenerate',
      error: 'This athlete has already completed a match in this bracket. Regenerate the bracket without them?'
    };
  }

  const cloned = JSON.parse(JSON.stringify(existingRounds));
  const round0 = cloned[0] || [];
  let cleared = false;
  for (const m of round0) {
    if (m.p1?.id === competitorId) {
      m.p1 = null;
      cleared = true;
    }
    if (m.p2?.id === competitorId) {
      m.p2 = null;
      cleared = true;
    }
  }

  if (!cleared) {
    return { ok: true, rounds: generateBracket(remaining), mode: 'regenerated' };
  }

  rebuildBracketState(cloned);
  assignActiveMatchNumbers(cloned);
  if (cloned[0]?.[0]) {
    cloned[0][0].drawId = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    if (cloned[0][0].manualPodium) {
      const mp = { ...cloned[0][0].manualPodium };
      let mpChanged = false;
      for (const k of ['first', 'second', 'bronze1', 'bronze2']) {
        if (mp[k]?.id === competitorId) {
          mp[k] = null;
          mpChanged = true;
        }
      }
      if (mpChanged) {
        mp.updatedAt = Date.now();
        cloned[0][0].manualPodium = mp;
      }
    }
  }

  return { ok: true, rounds: cloned, mode: 'walkover_updated' };
}

function compactPodiumCompetitor(comp) {
  if (!comp || !comp.name) return null;
  return {
    id: comp.id,
    name: comp.name,
    club: comp.club || 'Independent',
    country: comp.country || '',
    rank: comp.rank || ''
  };
}

/**
 * Propagates winners from `rounds[0][0].manualPodium` (`first`, `second`, `bronze1`, `bronze2`)
 * up through the bracket tree (`Match 1 -> Final`, etc.) without overwriting real scored matches.
 */
export function applyManualPodiumPropagation(rounds) {
  if (!Array.isArray(rounds) || rounds.length === 0) return rounds;

  // Reset matches previously populated strictly by manual podium placement
  for (let r = 0; r < rounds.length; r++) {
    for (const m of rounds[r]) {
      if (m && m.isPodiumPlaced) {
        m.winnerId = null;
        m.winType = null;
        m.score1 = null;
        m.score2 = null;
        m.status = 'pending';
        delete m.isPodiumPlaced;
      }
    }
  }

  rebuildBracketState(rounds);

  const mp = rounds[0]?.[0]?.manualPodium;
  const R = rounds.length;
  const priorityById = new Map();

  if (mp?.bronze1?.id) {
    priorityById.set(mp.bronze1.id, { prio: 1, maxWinRound: R - 3 });
  }
  if (mp?.bronze2?.id) {
    priorityById.set(mp.bronze2.id, { prio: 1, maxWinRound: R - 3 });
  }
  if (mp?.second?.id) {
    priorityById.set(mp.second.id, { prio: 2, maxWinRound: R - 2 });
  }
  if (mp?.first?.id) {
    priorityById.set(mp.first.id, { prio: 3, maxWinRound: R - 1 });
  }

  if (priorityById.size === 0) {
    assignActiveMatchNumbers(rounds);
    return rounds;
  }

  const slots = [];
  for (let i = 0; i < (rounds[0] || []).length; i++) {
    slots.push(rounds[0][i]?.p1 || null);
    slots.push(rounds[0][i]?.p2 || null);
  }
  const subtreeHasPlayer = (roundIdx, matchIdx) => {
    if (roundIdx < 0) return false;
    const rangeSize = Math.pow(2, roundIdx + 1);
    const startIdx = matchIdx * rangeSize;
    for (let i = startIdx; i < startIdx + rangeSize; i++) {
      if (slots[i]) return true;
    }
    return false;
  };

  for (let r = 0; r < R; r++) {
    const isFinalRound = r === R - 1;
    for (let mIdx = 0; mIdx < rounds[r].length; mIdx++) {
      const m = rounds[r][mIdx];
      if (!m || m.status === 'walkover') continue;
      if (m.status === 'completed' && !m.isPodiumPlaced) continue;

      const info1 = m.p1?.id ? priorityById.get(m.p1.id) : null;
      const info2 = m.p2?.id ? priorityById.get(m.p2.id) : null;

      const p1Eligible = Boolean(info1 && info1.maxWinRound >= r);
      const p2Eligible = Boolean(info2 && info2.maxWinRound >= r);

      let chosenWinner = null;
      if (p1Eligible && (!p2Eligible || info1.prio > info2.prio)) {
        // In Final, complete once opponent is present (or opposite branch is empty)
        const oppReady = Boolean(m.p2) || !isFinalRound || !subtreeHasPlayer(r - 1, mIdx * 2 + 1);
        if (oppReady) chosenWinner = m.p1;
      } else if (p2Eligible && (!p1Eligible || info2.prio > info1.prio)) {
        const oppReady = Boolean(m.p1) || !isFinalRound || !subtreeHasPlayer(r - 1, mIdx * 2);
        if (oppReady) chosenWinner = m.p2;
      }

      if (chosenWinner) {
        m.winnerId = chosenWinner.id;
        m.winType = 'WIN';
        m.status = 'completed';
        m.isPodiumPlaced = true;
        m.updatedAt = Date.now();
      }
    }
    rebuildBracketState(rounds);
  }

  assignActiveMatchNumbers(rounds);
  return rounds;
}

/**
 * Sets or clears a manual podium slot (`first` | `second` | `bronze1` | `bronze2` | `'ALL'`)
 * on `rounds[0][0].manualPodium` and updates bracket matches to match.
 */
export function setManualPodiumSlot(
  rounds,
  slotKey,
  competitorOrNull = null,
  sourcePodiumSlot = null,
  targetCurrentComp = null
) {
  if (!Array.isArray(rounds) || !rounds[0]?.[0]) return rounds;
  const validSlots = ['first', 'second', 'bronze1', 'bronze2'];
  if (slotKey !== 'ALL' && !validSlots.includes(slotKey)) return rounds;

  const cloned = JSON.parse(JSON.stringify(rounds));
  const now = Date.now();
  const prevMp = cloned[0][0].manualPodium || {};
  const prevCleared = prevMp.clearedSlots || {};
  const nextMp = {
    first: prevMp.first ?? null,
    second: prevMp.second ?? null,
    bronze1: prevMp.bronze1 ?? null,
    bronze2: prevMp.bronze2 ?? null,
    clearedSlots: {
      first: Boolean(prevCleared.first),
      second: Boolean(prevCleared.second),
      bronze1: Boolean(prevCleared.bronze1),
      bronze2: Boolean(prevCleared.bronze2)
    },
    updatedAt: now
  };

  if (slotKey === 'ALL') {
    cloned[0][0].manualPodium = {
      first: null,
      second: null,
      bronze1: null,
      bronze2: null,
      clearedSlots: {},
      updatedAt: now
    };
    return applyManualPodiumPropagation(cloned);
  }

  if (sourcePodiumSlot && validSlots.includes(sourcePodiumSlot) && sourcePodiumSlot !== slotKey) {
    const incomingComp = compactPodiumCompetitor(competitorOrNull);
    const outgoingComp = compactPodiumCompetitor(targetCurrentComp);
    nextMp[slotKey] = incomingComp;
    nextMp[sourcePodiumSlot] = outgoingComp;
    nextMp.clearedSlots[slotKey] = !incomingComp;
    nextMp.clearedSlots[sourcePodiumSlot] = !outgoingComp;
    cloned[0][0].manualPodium = nextMp;
    return applyManualPodiumPropagation(cloned);
  }

  const packed = compactPodiumCompetitor(competitorOrNull);
  if (packed?.id) {
    for (const k of validSlots) {
      if (k !== slotKey && nextMp[k]?.id === packed.id) {
        nextMp[k] = null;
      }
    }
    nextMp[slotKey] = packed;
    nextMp.clearedSlots[slotKey] = false;
  } else {
    nextMp[slotKey] = null;
    nextMp.clearedSlots[slotKey] = true;
  }

  cloned[0][0].manualPodium = nextMp;
  return applyManualPodiumPropagation(cloned);
}

/**
 * Swaps two athletes residing in different group/division brackets directly in place.
 */
export function swapCompetitorsAcrossBrackets(roundsA, roundsB, sourceCompId, targetCompId) {
  if (!Array.isArray(roundsA?.[0]) || !Array.isArray(roundsB?.[0])) {
    return { ok: false, error: 'Both group brackets must be generated to swap players.' };
  }
  if (hasRealCompletedMatches(roundsA) || hasRealCompletedMatches(roundsB)) {
    return { ok: false, error: 'Cannot drag players across groups after matches have already been scored.' };
  }

  const clonedA = JSON.parse(JSON.stringify(roundsA));
  const clonedB = JSON.parse(JSON.stringify(roundsB));

  const findInRound0 = (round0, compId) => {
    for (const m of round0) {
      if (m.p1?.id === compId) return { match: m, key: 'p1' };
      if (m.p2?.id === compId) return { match: m, key: 'p2' };
    }
    return null;
  };

  const slotA = findInRound0(clonedA[0], sourceCompId);
  const slotB = findInRound0(clonedB[0], targetCompId);
  if (!slotA || !slotB) {
    return { ok: false, error: 'Could not locate both competitors in Round 1 slots.' };
  }

  const compA = slotA.match[slotA.key];
  const compB = slotB.match[slotB.key];
  slotA.match[slotA.key] = compB;
  slotB.match[slotB.key] = compA;

  const stampId = () => `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  rebuildBracketState(clonedA);
  assignActiveMatchNumbers(clonedA);
  if (clonedA[0]?.[0]) clonedA[0][0].drawId = stampId();

  rebuildBracketState(clonedB);
  assignActiveMatchNumbers(clonedB);
  if (clonedB[0]?.[0]) clonedB[0][0].drawId = stampId();

  return { ok: true, roundsA: clonedA, roundsB: clonedB, compA, compB };
}

/**
 * Replaces a single competitor inside an already-generated bracket without scrambling other slots.
 */
export function replaceCompetitorInBracket(existingRounds, oldCompId, newComp) {
  if (!Array.isArray(existingRounds) || existingRounds.length === 0 || !oldCompId || !newComp) {
    return existingRounds;
  }
  if (hasRealCompletedMatches(existingRounds)) {
    return existingRounds;
  }
  const cloned = JSON.parse(JSON.stringify(existingRounds));
  const round0 = cloned[0] || [];
  let replaced = false;
  for (const m of round0) {
    if (m.p1?.id === oldCompId) {
      m.p1 = newComp;
      replaced = true;
    }
    if (m.p2?.id === oldCompId) {
      m.p2 = newComp;
      replaced = true;
    }
  }
  if (!replaced) return existingRounds;
  rebuildBracketState(cloned);
  assignActiveMatchNumbers(cloned);
  if (cloned[0]?.[0]) {
    cloned[0][0].drawId = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }
  return cloned;
}

/**
 * Reconciles an already-generated division bracket against the authoritative `divCompetitors`
 * list so deleted/moved competitors never stay behind as ghosts and missing competitors appear
 * cleanly without disturbing valid existing pairings or completed matches unnecessarily.
 */
export function reconcileDivisionBracket(existingRounds, divCompetitors) {
  if (!Array.isArray(existingRounds) || existingRounds.length === 0) {
    return { changed: false, rounds: existingRounds };
  }

  const divComps = Array.isArray(divCompetitors) ? divCompetitors : [];
  if (divComps.length === 0) {
    return { changed: true, rounds: [] };
  }

  const compById = new Map();
  divComps.forEach(c => {
    if (c && c.id) compById.set(c.id, c);
  });

  const round0Original = existingRounds[0] || [];
  const seenBracketIds = new Set();
  let hasExtraOrDup = false;
  let hasMetaDiff = false;

  for (const m of round0Original) {
    for (const key of ['p1', 'p2']) {
      const p = m?.[key];
      if (!p) continue;
      const canonical = p.id ? compById.get(p.id) : null;
      if (!canonical || seenBracketIds.has(p.id)) {
        hasExtraOrDup = true;
      } else {
        seenBracketIds.add(p.id);
        if (
          (canonical.name || '') !== (p.name || '') ||
          (canonical.club || '') !== (p.club || '') ||
          (canonical.country || '') !== (p.country || '')
        ) {
          hasMetaDiff = true;
        }
      }
    }
  }

  // Also ensure Round 1+ doesn't carry orphan deleted athletes
  if (!hasExtraOrDup) {
    for (let r = 1; r < existingRounds.length; r++) {
      for (const m of existingRounds[r] || []) {
        for (const p of [m?.p1, m?.p2]) {
          if (p && (!p.id || !compById.has(p.id))) {
            hasExtraOrDup = true;
            break;
          }
        }
        if (m?.winnerId && !compById.has(m.winnerId)) {
          hasExtraOrDup = true;
          break;
        }
      }
      if (hasExtraOrDup) break;
    }
  }

  const missingComps = divComps.filter(c => c?.id && !seenBracketIds.has(c.id));
  const mpOrig = existingRounds[0]?.[0]?.manualPodium;
  const mpHasMedalist = Boolean(
    mpOrig && ['first', 'second', 'bronze1', 'bronze2'].some(k => mpOrig[k]?.id)
  );
  const mpHasStale = Boolean(
    mpOrig &&
    ['first', 'second', 'bronze1', 'bronze2'].some(k => mpOrig[k]?.id && !compById.has(mpOrig[k].id))
  );

  if (!hasExtraOrDup && !hasMetaDiff && missingComps.length === 0 && !mpHasStale) {
    return { changed: false, rounds: existingRounds };
  }

  const targetSize = 1 << Math.ceil(Math.log2(Math.max(1, divComps.length)));
  const currentSlots = round0Original.length * 2;
  const hasRealScores = hasRealCompletedMatches(existingRounds);
  const hasAnyProgress = hasRealScores || mpHasMedalist;

  if (divComps.length === 1 && !hasAnyProgress) {
    return { changed: true, rounds: generateBracket(divComps) };
  }

  if (!hasAnyProgress && (currentSlots !== targetSize || currentSlots < divComps.length)) {
    const fresh = generateBracket(divComps);
    if (mpOrig && fresh[0]?.[0]) {
      const cleanedMp = {
        first: mpOrig.first?.id && compById.has(mpOrig.first.id) ? compactPodiumCompetitor(compById.get(mpOrig.first.id)) : null,
        second: mpOrig.second?.id && compById.has(mpOrig.second.id) ? compactPodiumCompetitor(compById.get(mpOrig.second.id)) : null,
        bronze1: mpOrig.bronze1?.id && compById.has(mpOrig.bronze1.id) ? compactPodiumCompetitor(compById.get(mpOrig.bronze1.id)) : null,
        bronze2: mpOrig.bronze2?.id && compById.has(mpOrig.bronze2.id) ? compactPodiumCompetitor(compById.get(mpOrig.bronze2.id)) : null,
        clearedSlots: mpOrig.clearedSlots ? { ...mpOrig.clearedSlots } : {},
        updatedAt: Date.now()
      };
      if (cleanedMp.first || cleanedMp.second || cleanedMp.bronze1 || cleanedMp.bronze2) {
        fresh[0][0].manualPodium = cleanedMp;
        applyManualPodiumPropagation(fresh);
      }
    }
    return { changed: true, rounds: fresh };
  }

  // If bracket already has real progress or podium placements, check if only missing additions exceed slots
  const cloned = JSON.parse(JSON.stringify(existingRounds));
  const round0 = cloned[0] || [];
  const keptIds = new Set();

  for (let mIdx = 0; mIdx < round0.length; mIdx++) {
    const match = round0[mIdx];
    let removedFromThisMatch = false;
    for (const key of ['p1', 'p2']) {
      const p = match[key];
      if (!p) continue;
      const canonical = p.id ? compById.get(p.id) : null;
      if (canonical && !keptIds.has(canonical.id)) {
        keptIds.add(canonical.id);
        match[key] = { ...canonical };
      } else {
        match[key] = null;
        removedFromThisMatch = true;
      }
    }
    if (removedFromThisMatch && isRealScoredMatch(match)) {
      match.winnerId = null;
      match.score1 = null;
      match.score2 = null;
      match.winType = null;
      match.roundScores = null;
      match.status = 'pending';
      match.updatedAt = Date.now();
    }
  }

  // Clear any higher-round scored match whose winner was deleted
  for (let r = 1; r < cloned.length; r++) {
    for (const m of cloned[r] || []) {
      if (m && m.winnerId && !compById.has(m.winnerId)) {
        m.winnerId = null;
        m.score1 = null;
        m.score2 = null;
        m.winType = null;
        m.roundScores = null;
        m.status = 'pending';
        m.updatedAt = Date.now();
        delete m.isPodiumPlaced;
      }
    }
  }

  // Insert missing athletes cleanly into available open slots in Round 0
  const stillMissing = divComps.filter(c => c?.id && !keptIds.has(c.id));
  let insertedCount = 0;
  if (stillMissing.length > 0) {
    const round1 = cloned[1] || [];
    const openSlots = [];
    for (let mIdx = 0; mIdx < round0.length; mIdx++) {
      const m = round0[mIdx];
      const nextM = round1[Math.floor(mIdx / 2)];
      if (isRealScoredMatch(m) || isRealScoredMatch(nextM)) continue;
      if (!m.p1) openSlots.push({ mIdx, key: 'p1' });
      if (!m.p2) openSlots.push({ mIdx, key: 'p2' });
    }
    if (openSlots.length < stillMissing.length && !hasAnyProgress) {
      return { changed: true, rounds: generateBracket(divComps) };
    }
    const maxToInsert = Math.min(openSlots.length, stillMissing.length);
    for (let idx = 0; idx < maxToInsert; idx++) {
      const missingComp = stillMissing[idx];
      const clubLow = (missingComp.club || 'Independent').trim().toLowerCase();
      let pickIdx = openSlots.findIndex(slot => {
        const otherKey = slot.key === 'p1' ? 'p2' : 'p1';
        const partner = round0[slot.mIdx]?.[otherKey];
        if (!partner) return true;
        const otherClub = (partner.club || 'Independent').trim().toLowerCase();
        return clubLow === 'independent' || otherClub === 'independent' || clubLow !== otherClub;
      });
      if (pickIdx === -1) pickIdx = 0;
      const picked = openSlots.splice(pickIdx, 1)[0];
      round0[picked.mIdx][picked.key] = { ...missingComp };
      keptIds.add(missingComp.id);
      insertedCount++;
    }
  }

  if (!hasExtraOrDup && !hasMetaDiff && !mpHasStale && insertedCount === 0) {
    return { changed: false, rounds: existingRounds };
  }

  if (cloned[0]?.[0]?.manualPodium) {
    const mp = { ...cloned[0][0].manualPodium };
    let mpChanged = false;
    for (const k of ['first', 'second', 'bronze1', 'bronze2']) {
      const curComp = mp[k];
      if (!curComp) continue;
      const canonical = curComp.id ? compById.get(curComp.id) : null;
      if (!canonical) {
        mp[k] = null;
        mpChanged = true;
      } else if (
        (canonical.name || '') !== (curComp.name || '') ||
        (canonical.club || '') !== (curComp.club || '')
      ) {
        mp[k] = compactPodiumCompetitor(canonical);
        mpChanged = true;
      }
    }
    if (mpChanged) {
      mp.updatedAt = Date.now();
      cloned[0][0].manualPodium = mp;
    }
  }

  rebuildBracketState(cloned);
  assignActiveMatchNumbers(cloned);
  if (cloned[0]?.[0]?.manualPodium) {
    applyManualPodiumPropagation(cloned);
  }
  if (cloned[0]?.[0]) {
    cloned[0][0].drawId = `draw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return { changed: true, rounds: cloned };
}

/**
 * Returns true when a division bracket has at least one completed match or podium medalist assigned.
 */
export function hasBracketResult(rounds) {
  if (!Array.isArray(rounds) || rounds.length === 0) return false;
  const mp = rounds[0]?.[0]?.manualPodium;
  if (mp && (mp.first || mp.second || mp.bronze1 || mp.bronze2)) return true;
  return rounds.some(round =>
    Array.isArray(round) && round.some(m => m && m.status === 'completed')
  );
}

function hasStaleOrDeletedAthleteInBracket(rounds, divCompetitors) {
  if (!Array.isArray(rounds) || rounds.length === 0) return false;
  const divComps = Array.isArray(divCompetitors) ? divCompetitors : [];
  const compById = new Map();
  divComps.forEach(c => {
    if (c && c.id) compById.set(c.id, c);
  });

  const seenIds = new Set();
  for (const m of rounds[0] || []) {
    for (const key of ['p1', 'p2']) {
      const p = m?.[key];
      if (!p) continue;
      const canonical = p.id ? compById.get(p.id) : null;
      if (!canonical || seenIds.has(p.id)) return true;
      seenIds.add(p.id);
      if (
        (canonical.name || '') !== (p.name || '') ||
        (canonical.club || '') !== (p.club || '') ||
        (canonical.country || '') !== (p.country || '')
      ) {
        return true;
      }
    }
  }
  for (let r = 1; r < rounds.length; r++) {
    for (const m of rounds[r] || []) {
      for (const p of [m?.p1, m?.p2]) {
        if (p && (!p.id || !compById.has(p.id))) return true;
      }
      if (m?.winnerId && !compById.has(m.winnerId)) return true;
    }
  }
  const mp = rounds[0]?.[0]?.manualPodium;
  if (mp && ['first', 'second', 'bronze1', 'bronze2'].some(k => mp[k]?.id && !compById.has(mp[k].id))) {
    return true;
  }
  return false;
}

/**
 * Mode-isolated bracket reconciliation:
 * - Never migrates, truncates, or deletes Official brackets when in Group-4 mode, nor Group-4 brackets when in Official mode.
 * - Only prunes orphaned divisions when explicitly requested after competitor deletion (`pruneOrphans: true`).
 * - Never regenerates or discards existing match results or manual podiums across mode switches.
 */
export function reconcileBracketsWithDivisions(
  baseDivs,
  divisionsMap,
  bracketsMap,
  bracketUpdatedAtMap,
  mode,
  now,
  options = {}
) {
  const { pruneOrphans = false } = options || {};
  if (!baseDivs || Object.keys(baseDivs).length === 0) {
    return {
      changed: false,
      brackets: bracketsMap || {},
      bracketUpdatedAt: bracketUpdatedAtMap || {}
    };
  }

  const nextBrackets = { ...(bracketsMap || {}) };
  const nextUpdatedAt = { ...(bracketUpdatedAtMap || {}) };
  let changed = false;

  const groupKeysByRoot = new Set();
  for (const bId of Object.keys(nextBrackets)) {
    if (bId.endsWith('_repechage')) continue;
    const gm = bId.match(/^(.*)_g\d+$/);
    if (gm) groupKeysByRoot.add(gm[1]);
  }

  if (pruneOrphans) {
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

      if (!baseDivs[rootId]) {
        delete nextBrackets[bId];
        nextUpdatedAt[bId] = now;
        changed = true;
      } else if (mode === 'group4' && grpMatch && !hasBracketResult(nextBrackets[bId])) {
        delete nextBrackets[bId];
        nextUpdatedAt[bId] = now;
        changed = true;
      }
    }
  }

  for (const divId of Object.keys(divisionsMap || {})) {
    const div = divisionsMap[divId];
    const existing = nextBrackets[divId];
    if (!Array.isArray(existing) || existing.length === 0) continue;

    if ((div.count || 0) === 0) {
      if (pruneOrphans && !hasBracketResult(existing)) {
        delete nextBrackets[divId];
        delete nextBrackets[divId + '_repechage'];
        nextUpdatedAt[divId] = now;
        changed = true;
      }
      continue;
    }

    const rootId = div.baseDivId || divId.replace(/_g\d+$/, '');
    const sameCategoryComps = baseDivs[rootId]?.competitors || div.competitors || [];
    const hasProgress = hasBracketResult(existing);

    // Protect ANY scored bracket (Group-4 or Official): if all athletes in the bracket still exist
    // in the category (no deletion or category change), NEVER wipe/strip scores or re-pool it!
    if (hasProgress) {
      if (!hasStaleOrDeletedAthleteInBracket(existing, sameCategoryComps)) {
        continue;
      }
      // An athlete inside this scored bracket was actually deleted or moved out of the category:
      // preserve every surviving athlete already placed in this bracket rather than stripping poolmates.
      const existingValidComps = [];
      const sameCatMap = new Map();
      sameCategoryComps.forEach(c => {
        if (c?.id) sameCatMap.set(c.id, c);
      });
      const seenInBrk = new Set();
      for (const m of existing[0] || []) {
        for (const p of [m?.p1, m?.p2]) {
          if (p?.id && sameCatMap.has(p.id) && !seenInBrk.has(p.id)) {
            seenInBrk.add(p.id);
            existingValidComps.push(sameCatMap.get(p.id));
          }
        }
      }
      const mpExisting = existing[0]?.[0]?.manualPodium;
      if (mpExisting) {
        for (const k of ['first', 'second', 'bronze1', 'bronze2']) {
          const p = mpExisting[k];
          if (p?.id && sameCatMap.has(p.id) && !seenInBrk.has(p.id)) {
            seenInBrk.add(p.id);
            existingValidComps.push(sameCatMap.get(p.id));
          }
        }
      }
      const recScored = reconcileDivisionBracket(existing, existingValidComps);
      if (recScored.changed) {
        changed = true;
        nextUpdatedAt[divId] = now;
        if (Array.isArray(recScored.rounds) && recScored.rounds.length > 0) {
          nextBrackets[divId] = recScored.rounds;
        } else {
          delete nextBrackets[divId];
        }
      }
      continue;
    }

    // In Official mode, avoid background churn on empty base shells when Group-4 pools already exist
    // unless the base shell actually contains deleted/stale athletes.
    if (
      !pruneOrphans &&
      mode !== 'group4' &&
      groupKeysByRoot.has(divId) &&
      !hasStaleOrDeletedAthleteInBracket(existing, div.competitors)
    ) {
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

function extractCanonicalBracketRoster(rounds, compById) {
  const map = new Map();
  if (!Array.isArray(rounds)) return [];
  for (const r of rounds) {
    if (!Array.isArray(r)) continue;
    for (const m of r) {
      for (const p of [m?.p1, m?.p2]) {
        if (p?.id && !map.has(p.id)) {
          map.set(p.id, compById.get(p.id) || p);
        }
      }
    }
  }
  const mp = rounds[0]?.[0]?.manualPodium;
  if (mp) {
    for (const k of ['first', 'second', 'bronze1', 'bronze2']) {
      const p = mp[k];
      if (p?.id && !map.has(p.id)) {
        map.set(p.id, compById.get(p.id) || p);
      }
    }
  }
  return Array.from(map.values());
}

function resolveDivMetaFromBracketOrId(rootId, baseDivs, roster) {
  if (baseDivs && baseDivs[rootId]) {
    return baseDivs[rootId];
  }
  const sample = (roster || []).find(Boolean);
  const categoryType = sample?.categoryType || (rootId.includes('Freshers') ? 'Freshers' : 'Regular');
  let event = sample?.event || 'Kyorugi';
  if (!sample?.event) {
    if (rootId.startsWith('Virtual_Taekwondo')) event = 'Virtual Taekwondo';
    else if (rootId.startsWith('Speed_Kicking')) event = 'Speed Kicking';
    else if (rootId.startsWith('Breaking')) event = 'Breaking';
    else if (rootId.startsWith('Poomsae')) event = 'Poomsae';
    else if (rootId.startsWith('Para')) event = 'Para K41/K44';
    else if (rootId.startsWith('Dasara')) event = 'Dasara';
  }
  let gender = sample?.gender || 'Male';
  if (!sample?.gender) {
    if (rootId.includes('Mix_Pair')) gender = 'Mix Pair';
    else if (rootId.includes('Male_Team')) gender = 'Male Team';
    else if (rootId.includes('Female_Team')) gender = 'Female Team';
    else if (rootId.includes('Senior_Boys')) gender = 'Senior Boys';
    else if (rootId.includes('Senior_Girls')) gender = 'Senior Girls';
    else if (rootId.includes('Mix_Gender')) gender = 'Mix Gender';
    else if (rootId.includes('_Female_') || rootId.includes('Female')) gender = 'Female';
  }
  return {
    id: rootId,
    baseDivId: rootId,
    name: rootId.replace(/_/g, ' '),
    event,
    categoryType,
    gender,
    ageCategory: sample?.ageCategory || 'Senior',
    subCategory: sample?.subCategory || 'Individual',
    weightClass: sample?.weightClass || ''
  };
}

/**
 * Builds the division map for ResultsView so completed/in-progress results from BOTH
 * Official and Group-4 modes remain visible regardless of which tournamentMode is active.
 */
export function buildResultsDivisionsMap(baseDivs, divisionsMap, bracketsMap, competitorsList, mode) {
  const out = { ...(divisionsMap || {}) };
  const brks = bracketsMap && typeof bracketsMap === 'object' ? bracketsMap : {};
  const compById = new Map();
  (competitorsList || []).forEach(c => {
    if (c && c.id) compById.set(c.id, c);
  });

  const groupKeysByRoot = new Map();
  const rootsWithGroupResults = new Set();

  for (const bId of Object.keys(brks)) {
    if (bId.endsWith('_repechage')) continue;
    const rounds = brks[bId];
    if (!Array.isArray(rounds) || rounds.length === 0) continue;
    const gm = bId.match(/^(.*)_g(\d+)$/);
    if (gm) {
      const rootId = gm[1];
      if (!groupKeysByRoot.has(rootId)) groupKeysByRoot.set(rootId, []);
      groupKeysByRoot.get(rootId).push(bId);
      if (hasBracketResult(rounds)) {
        rootsWithGroupResults.add(rootId);
      }
    }
  }

  if (mode !== 'group4') {
    for (const rootId of rootsWithGroupResults) {
      const gKeys = groupKeysByRoot.get(rootId) || [];
      const baseHasResults = Boolean(out[rootId] && hasBracketResult(brks[rootId]));
      // If user re-created/scored Official base bracket and only a single legacy _g1 orphan exists, keep Official cleanly
      if (baseHasResults && gKeys.length === 1) {
        continue;
      }
      if (out[rootId] && !baseHasResults) {
        delete out[rootId];
      }
      gKeys.forEach(gId => {
        const rounds = brks[gId];
        if (!Array.isArray(rounds) || rounds.length === 0) return;
        const roster = extractCanonicalBracketRoster(rounds, compById);
        const meta = resolveDivMetaFromBracketOrId(rootId, baseDivs, roster);
        const gm = gId.match(/_g(\d+)$/);
        const gNum = gm ? Number(gm[1]) : 1;
        out[gId] = {
          ...meta,
          id: gId,
          baseDivId: rootId,
          groupIndex: gNum,
          totalGroups: gKeys.length,
          name: `${meta.name} (Group ${gNum})`,
          count: roster.length,
          competitors: roster
        };
      });
    }
  } else {
    for (const bId of Object.keys(brks)) {
      if (bId.endsWith('_repechage') || out[bId]) continue;
      const rounds = brks[bId];
      if (!Array.isArray(rounds) || rounds.length === 0 || !hasBracketResult(rounds)) continue;
      const roster = extractCanonicalBracketRoster(rounds, compById);
      const gm = bId.match(/^(.*)_g(\d+)$/);
      if (gm) {
        const rootId = gm[1];
        const gNum = Number(gm[2]) || 1;
        const meta = resolveDivMetaFromBracketOrId(rootId, baseDivs, roster);
        out[bId] = {
          ...meta,
          id: bId,
          baseDivId: rootId,
          groupIndex: gNum,
          name: `${meta.name} (Group ${gNum})`,
          count: roster.length,
          competitors: roster
        };
      } else {
        const meta = resolveDivMetaFromBracketOrId(bId, baseDivs, roster);
        out[bId] = {
          ...meta,
          id: bId,
          baseDivId: bId,
          name: `${meta.name} (Combined Bracket)`,
          count: roster.length,
          competitors: roster
        };
      }
    }
  }

  return out;
}




