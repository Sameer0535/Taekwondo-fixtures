import { assignActiveMatchNumbers, applyManualPodiumPropagation } from './bracketBuilder.js';

// Interactive & vector layout constants
export const CARD_H = 100;
export const GAP = 14;
export const SLOT = CARD_H + GAP;
export const HEADER = 50;
export const COL_W = 260;
export const COL_GAP = 64;
export const COL_STEP = COL_W + COL_GAP;
export const MARGIN = 48;

export const INFO_BAR_H = 24;
export const ROW_H = 38;
export const CARD_MID = CARD_H / 2;
export const BLUE_SLOT_MID = INFO_BAR_H + ROW_H / 2;
export const RED_SLOT_MID = INFO_BAR_H + ROW_H + ROW_H / 2;

// Large bracket (>16 players) 3-page print/PDF layout constants
export const P_CARD_H = 74;
export const P_GAP = 8;
export const P_SLOT = P_CARD_H + P_GAP;
export const P_COL_W = 240;
export const P_COL_GAP = 40;
export const P_COL_STEP = P_COL_W + P_COL_GAP;
export const P_MARGIN = 24;
export const P_HEADER = 36;
export const P_CARD_MID = P_CARD_H / 2;
export const P_INFO_BAR_H = 18;
export const P_ROW_H = 28;
export const P_BLUE_MID = P_INFO_BAR_H + P_ROW_H / 2;
export const P_RED_MID = P_INFO_BAR_H + P_ROW_H + P_ROW_H / 2;

export function getStepPath(x1, y1, x2, y2) {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  if (dy < 2) {
    return `M ${x1} ${y1} H ${x2}`;
  }

  const xmid = (x1 + x2) / 2;
  const r = Math.min(8, dy / 2, dx / 2);
  const vertDir = y2 > y1 ? 1 : -1;

  const y1Corner = y1 + r * vertDir;
  const y2Corner = y2 - r * vertDir;

  return `M ${x1} ${y1} H ${xmid - r} Q ${xmid} ${y1}, ${xmid} ${y1Corner} V ${y2Corner} Q ${xmid} ${y2}, ${xmid + r} ${y2} H ${x2}`;
}

export function getRoundHeader(rIndex, totalRounds) {
  const remaining = totalRounds - 1 - rIndex;
  if (remaining === 0) return 'Final';
  if (remaining === 1) return 'Semifinal';
  if (remaining === 2) return 'Quarterfinal';
  return `Round of ${Math.pow(2, remaining + 1)}`;
}

export function getBracketPodium(rounds) {
  if (!Array.isArray(rounds) || rounds.length === 0) return null;
  const finalRound = rounds[rounds.length - 1];
  const finalMatch = finalRound?.[0];
  if (!finalMatch) return null;

  const autoFirst = (finalMatch.status === 'completed' && finalMatch.winnerId)
    ? (finalMatch.winnerId === finalMatch.p1?.id ? finalMatch.p1 : finalMatch.p2)
    : null;
  const autoSecond = (finalMatch.status === 'completed' && finalMatch.winnerId)
    ? (finalMatch.winnerId === finalMatch.p1?.id ? finalMatch.p2 : finalMatch.p1)
    : null;

  let autoBronze1 = null;
  let autoBronze2 = null;
  const semiRound = rounds[rounds.length - 2];
  if (semiRound) {
    const m1 = semiRound[0];
    const m2 = semiRound[1];
    if (m1 && m1.winnerId) {
      const loser = m1.winnerId === m1.p1?.id ? m1.p2 : m1.p1;
      if (loser && loser.name) autoBronze1 = loser;
    }
    if (m2 && m2.winnerId) {
      const loser = m2.winnerId === m2.p1?.id ? m2.p2 : m2.p1;
      if (loser && loser.name) autoBronze2 = loser;
    }
  }

  const mp = rounds[0]?.[0]?.manualPodium || null;
  const cleared = mp?.clearedSlots || {};

  // Track explicitly placed athlete IDs so auto-fallback never duplicates a manually placed medalist
  const usedIds = new Set();
  if (mp?.first?.id) usedIds.add(mp.first.id);
  if (mp?.second?.id) usedIds.add(mp.second.id);
  if (mp?.bronze1?.id) usedIds.add(mp.bronze1.id);
  if (mp?.bronze2?.id) usedIds.add(mp.bronze2.id);

  let first = null;
  if (mp?.first) {
    first = mp.first;
  } else if (!cleared.first && autoFirst && !usedIds.has(autoFirst.id)) {
    first = autoFirst;
    usedIds.add(autoFirst.id);
  }

  let second = null;
  if (mp?.second) {
    second = mp.second;
  } else if (!cleared.second && autoSecond && !usedIds.has(autoSecond.id)) {
    second = autoSecond;
    usedIds.add(autoSecond.id);
  }

  const unusedAutoBronzes = [autoBronze1, autoBronze2].filter(
    (c, idx, arr) => c && c.id && !usedIds.has(c.id) && arr.findIndex(x => x?.id === c.id) === idx
  );

  let bronze1 = null;
  if (mp?.bronze1) {
    bronze1 = mp.bronze1;
  } else if (!cleared.bronze1 && unusedAutoBronzes.length > 0) {
    bronze1 = unusedAutoBronzes.shift();
    usedIds.add(bronze1.id);
  }

  let bronze2 = null;
  if (mp?.bronze2) {
    bronze2 = mp.bronze2;
  } else if (!cleared.bronze2 && unusedAutoBronzes.length > 0) {
    bronze2 = unusedAutoBronzes.shift();
    usedIds.add(bronze2.id);
  }

  const hasClearedAny = Boolean(cleared.first || cleared.second || cleared.bronze1 || cleared.bronze2);
  const hasManualPodium = Boolean(mp && (mp.first || mp.second || mp.bronze1 || mp.bronze2 || hasClearedAny));

  return {
    first,
    second,
    bronze1,
    bronze2,
    manual: mp,
    hasManualPodium
  };
}

export function getFeedingPlaceholderText(isP1, match, processedRounds, page = null) {
  if (page?.isFinals) {
    const totalRounds = processedRounds.length;
    if (match.roundIndex === totalRounds - 2) {
      return match.localMatchIndex === 0
        ? (isP1 ? 'Pool A QF 1 Winner' : 'Pool A QF 2 Winner')
        : (isP1 ? 'Pool B QF 3 Winner' : 'Pool B QF 4 Winner');
    }
    if (match.roundIndex === totalRounds - 1) {
      return isP1 ? 'Semifinal 1 Winner' : 'Semifinal 2 Winner';
    }
  }
  if (match.roundIndex === 0) {
    return match.isSingleCompetitor ? 'BYE (Single Entry)' : 'TBD';
  }
  const mIdx = match.originalMatchIndex !== undefined ? match.originalMatchIndex : match.matchIndex;
  const feedingMatchIndex = mIdx * 2 + (isP1 ? 0 : 1);
  const feedingMatch = processedRounds[match.roundIndex - 1]?.[feedingMatchIndex];
  return feedingMatch && feedingMatch.matchNo != null ? `W${feedingMatch.matchNo}` : 'TBD';
}

export function computeBracketLayout(rounds) {
  if (!rounds || rounds.length === 0) {
    return { processedRounds: [], columnHeight: 400, containerWidth: 400, lines: [], segments: [] };
  }

  const cloned = JSON.parse(JSON.stringify(rounds));
  if (cloned[0]?.[0]?.manualPodium) {
    applyManualPodiumPropagation(cloned);
  } else {
    assignActiveMatchNumbers(cloned);
  }
  const totalRounds = cloned.length;

  for (let m = 0; m < cloned[0].length; m++) {
    cloned[0][m].y = MARGIN + HEADER + m * SLOT;
  }

  for (let r = 1; r < totalRounds; r++) {
    for (let m = 0; m < cloned[r].length; m++) {
      const topChild = cloned[r - 1][m * 2];
      const botChild = cloned[r - 1][m * 2 + 1];

      if (!topChild || !botChild) {
        cloned[r][m].y = MARGIN + HEADER;
        continue;
      }

      const topActive = topChild.status !== 'walkover';
      const botActive = botChild.status !== 'walkover';

      if (topActive && botActive) {
        cloned[r][m].y = (topChild.y + botChild.y) / 2;
      } else if (topActive) {
        cloned[r][m].y = topChild.y;
      } else if (botActive) {
        cloned[r][m].y = botChild.y;
      } else {
        cloned[r][m].y = (topChild.y + botChild.y) / 2;
      }
    }
  }

  const columnHeight = Math.max(480, MARGIN + HEADER + (cloned[0].length - 1) * SLOT + CARD_H + MARGIN);
  const containerWidth = MARGIN + totalRounds * COL_W + (totalRounds - 1) * COL_GAP + MARGIN;

  const lines = [];
  const segments = [];
  for (let r = 0; r < totalRounds - 1; r++) {
    const round = cloned[r];
    const nextRound = cloned[r + 1];

    for (const match of round) {
      if (match.status === 'walkover') continue;

      const nextMatchIdx = Math.floor(match.matchIndex / 2);
      const nextMatch = nextRound[nextMatchIdx];
      if (!nextMatch || nextMatch.status === 'walkover') continue;

      const isTopBranch = match.matchIndex % 2 === 0;
      const x1 = MARGIN + r * COL_STEP + COL_W;
      const x2 = MARGIN + (r + 1) * COL_STEP;
      const y1 = match.y + CARD_MID;
      const y2 = nextMatch.y + (isTopBranch ? BLUE_SLOT_MID : RED_SLOT_MID);

      lines.push({
        d: getStepPath(x1, y1, x2, y2),
        x1,
        y1,
        x2,
        y2,
        roundIndex: r,
        match
      });
      segments.push({ x1, y1, x2, y2 });
    }
  }

  return { processedRounds: cloned, columnHeight, containerWidth, lines, segments };
}

export function computeLargeBracketPages(processedRounds) {
  if (!processedRounds || processedRounds.length < 3 || processedRounds[0].length <= 8) {
    return [];
  }
  const totalRounds = processedRounds.length;

  const layoutSubTree = (roundsSubset, isPoolA) => {
    const laid = roundsSubset.map(round => round.map(m => ({ ...m })));
    const numLeaves = laid[0].length;

    for (let m = 0; m < numLeaves; m++) {
      laid[0][m].py = P_MARGIN + P_HEADER + m * P_SLOT;
      laid[0][m].px = P_MARGIN;
    }

    for (let r = 1; r < laid.length; r++) {
      for (let m = 0; m < laid[r].length; m++) {
        laid[r][m].px = P_MARGIN + r * P_COL_STEP;
        const topChild = laid[r - 1][m * 2];
        const botChild = laid[r - 1][m * 2 + 1];

        if (topChild && botChild) {
          const topActive = topChild.status !== 'walkover';
          const botActive = botChild.status !== 'walkover';
          if (topActive && botActive) {
            laid[r][m].py = (topChild.py + botChild.py) / 2;
          } else if (topActive) {
            laid[r][m].py = topChild.py;
          } else if (botActive) {
            laid[r][m].py = botChild.py;
          } else {
            laid[r][m].py = (topChild.py + botChild.py) / 2;
          }
        }
      }
    }

    const lines = [];
    for (let r = 0; r < laid.length - 1; r++) {
      const round = laid[r];
      const nextRound = laid[r + 1];

      for (let mIdx = 0; mIdx < round.length; mIdx++) {
        const match = round[mIdx];
        if (match.status === 'walkover') continue;

        const nextMIdx = Math.floor(mIdx / 2);
        const nextMatch = nextRound[nextMIdx];
        if (!nextMatch || nextMatch.status === 'walkover') continue;

        const isTopBranch = mIdx % 2 === 0;
        const x1 = match.px + P_COL_W;
        const x2 = nextMatch.px;
        const y1 = match.py + P_CARD_MID;
        const y2 = nextMatch.py + (isTopBranch ? P_BLUE_MID : P_RED_MID);

        lines.push({ d: getStepPath(x1, y1, x2, y2), x1, y1, x2, y2 });
      }
    }

    const height = P_MARGIN + P_HEADER + numLeaves * P_SLOT + P_MARGIN;
    const width = P_MARGIN + laid.length * P_COL_W + (laid.length - 1) * P_COL_GAP + P_MARGIN + 120;

    return { rounds: laid, lines, height, width, isPoolA };
  };

  const poolARounds = [];
  const poolBRounds = [];
  for (let r = 0; r < totalRounds - 2; r++) {
    const rnd = processedRounds[r];
    const half = rnd.length / 2;
    poolARounds.push(rnd.slice(0, half).map((m, i) => ({ ...m, originalMatchIndex: m.matchIndex, localMatchIndex: i })));
    poolBRounds.push(rnd.slice(half).map((m, i) => ({ ...m, originalMatchIndex: m.matchIndex, localMatchIndex: i })));
  }

  const poolA = layoutSubTree(poolARounds, true);
  const poolB = layoutSubTree(poolBRounds, false);

  const semiRound = processedRounds[totalRounds - 2];
  const finalMatchObj = processedRounds[totalRounds - 1][0];

  const finalsRound0 = [
    { ...semiRound[0], px: 40, py: 110, originalMatchIndex: semiRound[0].matchIndex, localMatchIndex: 0 },
    { ...semiRound[1], px: 40, py: 320, originalMatchIndex: semiRound[1].matchIndex, localMatchIndex: 1 }
  ];
  const finalsRound1 = [
    { ...finalMatchObj, px: 360, py: 215, originalMatchIndex: finalMatchObj.matchIndex, localMatchIndex: 0 }
  ];

  const finalsLines = [
    {
      d: getStepPath(40 + P_COL_W, 110 + P_CARD_MID, 360, 215 + P_BLUE_MID),
      x1: 40 + P_COL_W,
      y1: 110 + P_CARD_MID,
      x2: 360,
      y2: 215 + P_BLUE_MID
    },
    {
      d: getStepPath(40 + P_COL_W, 320 + P_CARD_MID, 360, 215 + P_RED_MID),
      x1: 40 + P_COL_W,
      y1: 320 + P_CARD_MID,
      x2: 360,
      y2: 215 + P_RED_MID
    }
  ];

  const finals = {
    isFinals: true,
    rounds: [finalsRound0, finalsRound1],
    lines: finalsLines,
    width: 1040,
    height: 520
  };

  return [
    { name: 'Pool A (Top Half)', ...poolA, totalRoundsCount: totalRounds },
    { name: 'Pool B (Bottom Half)', ...poolB, totalRoundsCount: totalRounds },
    { name: 'Finals & Semifinals', ...finals, totalRoundsCount: totalRounds }
  ];
}
