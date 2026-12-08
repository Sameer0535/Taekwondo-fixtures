// Reliable Cross-Browser & Mobile Download Utilities (Blob-based, zero data-URL size limits)

export function sanitizeFilename(name, fallback = 'export') {
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function downloadBlob(content, filename, mimeType = 'application/octet-stream') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvContent(headers, rows) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  // UTF-8 BOM so Microsoft Excel preserves international names cleanly
  return '\uFEFF' + lines.join('\r\n');
}

export function exportTournamentJson({
  competitors,
  brackets,
  divisionCourts,
  totalCourts,
  tournamentMode,
  roomId
}) {
  const payload = {
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    roomId: roomId || 'default',
    tournamentMode: tournamentMode || 'official',
    totalCourts: Number(totalCourts) || 4,
    divisionCourts: divisionCourts || {},
    competitors: Array.isArray(competitors) ? competitors : [],
    brackets: brackets && typeof brackets === 'object' ? brackets : {}
  };
  const dateTag = new Date().toISOString().slice(0, 10);
  const roomTag = roomId && roomId !== 'default' ? `_${sanitizeFilename(roomId)}` : '';
  const filename = `taekwondo_tournament${roomTag}_${dateTag}.json`;
  downloadBlob(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8');
}

export function exportCompetitorsCsv(competitors, label = 'competitors') {
  const headers = [
    'Name',
    'Club / Academy',
    'Country',
    'Event',
    'Tier',
    'Category / Format',
    'Gender',
    'Division',
    'Weight / Class',
    'Rank',
    'Seed'
  ];

  const rows = (competitors || []).map(c => [
    c.name || '',
    c.club || 'Independent',
    c.country && c.country !== 'none' ? c.country : '',
    c.event || 'Kyorugi',
    c.categoryType || 'Regular',
    c.subCategory || 'Individual',
    c.gender || '',
    c.ageCategory || '',
    c.weightClass || '',
    c.rank || '',
    c.seed ?? ''
  ]);

  const csv = buildCsvContent(headers, rows);
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadBlob(csv, `${sanitizeFilename(label, 'competitors')}_${dateTag}.csv`, 'text/csv;charset=utf-8');
}

export function exportResultsCsv(divisionStatsList, label = 'tournament_results') {
  const headers = [
    'Division',
    'Event',
    'Tier',
    'Court',
    'Status',
    'Competitors',
    'Matches Completed',
    'Total Matches',
    '1st Place (Gold)',
    'Gold Club',
    '2nd Place (Silver)',
    'Silver Club',
    '3rd Place A (Bronze)',
    'Bronze A Club',
    '3rd Place B (Bronze)',
    'Bronze B Club'
  ];

  const rows = (divisionStatsList || []).map(d => [
    d.name || '',
    d.event || 'Kyorugi',
    d.categoryType || 'Regular',
    d.courtNo && d.courtNo !== 'Unassigned' ? `Court ${d.courtNo}` : 'Unassigned',
    d.status || 'Not Started',
    d.competitorsCount ?? 0,
    d.completedMatches ?? 0,
    d.totalMatches ?? 0,
    d.podium?.first?.name || '',
    d.podium?.first?.club || '',
    d.podium?.second?.name || '',
    d.podium?.second?.club || '',
    d.podium?.bronze1?.name || '',
    d.podium?.bronze1?.club || '',
    d.podium?.bronze2?.name || '',
    d.podium?.bronze2?.club || ''
  ]);

  const csv = buildCsvContent(headers, rows);
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadBlob(csv, `${sanitizeFilename(label, 'tournament_results')}_${dateTag}.csv`, 'text/csv;charset=utf-8');
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(str, maxChars = 24) {
  const s = String(str ?? '');
  return s.length > maxChars ? `${s.slice(0, maxChars - 1)}…` : s;
}

/**
 * Generates a crisp standalone vector SVG tie-sheet file for direct download
 * (works on desktop & mobile browsers with zero external CORS failures).
 */
export function exportBracketSvg({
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
}) {
  if (!processedRounds || processedRounds.length === 0) return;

  const MARGIN = 48;
  const COL_W = 260;
  const COL_GAP = 64;
  const COL_STEP = COL_W + COL_GAP;
  const CARD_H = 100;
  const INFO_BAR_H = 24;
  const ROW_H = 38;
  const HEADER_BANNER_H = 68;

  const svgWidth = Math.max(containerWidth, 900);
  const podiumHeight = podium ? 140 : 0;
  const svgHeight = HEADER_BANNER_H + columnHeight + Math.max(24, podiumHeight > 0 ? 40 : 0);

  const parts = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">`);
  parts.push(`<defs><style>
    .font { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }
    .title { font-size: 20px; font-weight: 700; fill: #1d4ed8; }
    .subtitle { font-size: 12px; font-weight: 600; fill: #64748b; }
    .round-hdr { font-size: 12px; font-weight: 700; fill: #64748b; text-transform: uppercase; letter-spacing: 0.6px; }
    .info-txt { font-size: 10px; font-weight: 700; fill: #475569; }
    .comp-name { font-size: 12.5px; font-weight: 600; fill: #0f172a; }
    .comp-winner { font-size: 12.5px; font-weight: 700; fill: #0f172a; }
    .comp-loser { font-size: 12.5px; font-weight: 500; fill: #94a3b8; text-decoration: line-through; }
    .comp-club { font-size: 10px; fill: #64748b; }
    .score-blue { font-size: 13px; font-weight: 800; fill: #2563eb; font-family: monospace; }
    .score-red { font-size: 13px; font-weight: 800; fill: #dc2626; font-family: monospace; }
  </style></defs>`);

  // Clean white background
  parts.push(`<rect x="0" y="0" width="${svgWidth}" height="${svgHeight}" fill="#ffffff" />`);

  // Header Banner
  const titleText = `${divisionName || 'Tournament Bracket'}${courtNo ? ` - Court ${courtNo}` : ''}`;
  const dateText = `Generated ${new Date().toLocaleDateString()} • Kyorix Tournament Manager`;
  parts.push(`<text x="${MARGIN}" y="34" class="font title">${escapeXml(titleText)}</text>`);
  parts.push(`<text x="${MARGIN}" y="53" class="font subtitle">${escapeXml(dateText)}</text>`);
  parts.push(`<line x1="${MARGIN}" y1="${HEADER_BANNER_H}" x2="${svgWidth - MARGIN}" y2="${HEADER_BANNER_H}" stroke="#2563eb" stroke-width="2" />`);

  // Bracket Group shifted below banner
  parts.push(`<g transform="translate(0, ${HEADER_BANNER_H})">`);

  // Connection lines
  for (const line of (lines || [])) {
    parts.push(`<path d="${escapeXml(line.d)}" stroke="#94a3b8" stroke-width="2" fill="none" />`);
  }

  // Rounds & match cards
  const totalRounds = processedRounds.length;
  processedRounds.forEach((round, rIndex) => {
    const colX = MARGIN + rIndex * COL_STEP;
    const roundTitle = getRoundHeader(rIndex, totalRounds);
    parts.push(`<text x="${colX + COL_W / 2}" y="${MARGIN + 16}" text-anchor="middle" class="font round-hdr">${escapeXml(roundTitle)}</text>`);
    parts.push(`<line x1="${colX}" y1="${MARGIN + 24}" x2="${colX + COL_W}" y2="${MARGIN + 24}" stroke="#e2e8f0" stroke-width="1.5" />`);

    round.forEach((match) => {
      if (match.status === 'walkover') return;
      const x = colX;
      const y = match.y;

      // Outer Card
      parts.push(`<rect x="${x}" y="${y}" width="${COL_W}" height="${CARD_H}" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" />`);
      // Info Bar
      parts.push(`<rect x="${x + 0.6}" y="${y + 0.6}" width="${COL_W - 1.2}" height="${INFO_BAR_H}" rx="5" fill="#f8fafc" />`);
      parts.push(`<line x1="${x}" y1="${y + INFO_BAR_H}" x2="${x + COL_W}" y2="${y + INFO_BAR_H}" stroke="#e2e8f0" stroke-width="1" />`);
      parts.push(`<text x="${x + 8}" y="${y + 16}" class="font info-txt">${escapeXml(`Match ${match.matchNo || '-'} • ${roundTitle}`)}</text>`);
      if (match.status === 'completed' && match.winType) {
        parts.push(`<text x="${x + COL_W - 8}" y="${y + 16}" text-anchor="end" class="font info-txt" fill="#1d4ed8">${escapeXml(match.winType)}</text>`);
      }

      // Blue Row
      const blueY = y + INFO_BAR_H;
      const p1Won = match.status === 'completed' && match.winnerId && match.p1?.id === match.winnerId;
      const p1Lost = match.status === 'completed' && match.winnerId && match.p1?.id !== match.winnerId;
      if (p1Won) {
        parts.push(`<rect x="${x + 4}" y="${blueY + 0.5}" width="${COL_W - 5}" height="${ROW_H - 1}" fill="#eff6ff" />`);
      }
      parts.push(`<rect x="${x}" y="${blueY}" width="4" height="${ROW_H}" fill="#2563eb" />`);
      parts.push(`<line x1="${x}" y1="${blueY + ROW_H}" x2="${x + COL_W}" y2="${blueY + ROW_H}" stroke="#e2e8f0" stroke-width="1" />`);

      const p1Label = match.p1 ? truncateText(match.p1.name, 25) : getFeedingPlaceholder(true, match);
      const p1Cls = p1Won ? 'comp-winner' : (p1Lost ? 'comp-loser' : 'comp-name');
      parts.push(`<text x="${x + 12}" y="${blueY + 17}" class="font ${p1Cls}">${escapeXml(p1Label)}</text>`);
      if (match.p1?.club) {
        parts.push(`<text x="${x + 12}" y="${blueY + 31}" class="font comp-club">${escapeXml(truncateText(match.p1.club, 30))}</text>`);
      }
      if (match.status === 'completed' && match.score1 !== null && match.score1 !== undefined) {
        parts.push(`<text x="${x + COL_W - 10}" y="${blueY + 23}" text-anchor="end" class="score-blue">${escapeXml(match.score1)}</text>`);
      }

      // Red Row
      const redY = blueY + ROW_H;
      const p2Won = match.status === 'completed' && match.winnerId && match.p2?.id === match.winnerId;
      const p2Lost = match.status === 'completed' && match.winnerId && match.p2?.id !== match.winnerId;
      if (p2Won) {
        parts.push(`<rect x="${x + 4}" y="${redY + 0.5}" width="${COL_W - 5}" height="${ROW_H - 1.5}" fill="#fef2f2" />`);
      }
      parts.push(`<rect x="${x}" y="${redY}" width="4" height="${ROW_H}" fill="#dc2626" />`);

      const p2Label = match.p2 ? truncateText(match.p2.name, 25) : getFeedingPlaceholder(false, match);
      const p2Cls = p2Won ? 'comp-winner' : (p2Lost ? 'comp-loser' : 'comp-name');
      parts.push(`<text x="${x + 12}" y="${redY + 17}" class="font ${p2Cls}">${escapeXml(p2Label)}</text>`);
      if (match.p2?.club) {
        parts.push(`<text x="${x + 12}" y="${redY + 31}" class="font comp-club">${escapeXml(truncateText(match.p2.club, 30))}</text>`);
      }
      if (match.status === 'completed' && match.score2 !== null && match.score2 !== undefined) {
        parts.push(`<text x="${x + COL_W - 10}" y="${redY + 23}" text-anchor="end" class="score-red">${escapeXml(match.score2)}</text>`);
      }
    });
  });

  // Podium Box at bottom-right
  if (podium) {
    const podiumRows = [
      { rank: '1st', name: podium.first?.name || '' },
      { rank: '2nd', name: podium.second?.name || '' }
    ];
    if (numSemiMatches >= 1) podiumRows.push({ rank: '3rd', name: podium.bronze1?.name || '' });
    if (numSemiMatches >= 2) podiumRows.push({ rank: '3rd', name: podium.bronze2?.name || '' });

    const boxW = 260;
    const rowH = 26;
    const boxH = podiumRows.length * rowH;
    const boxX = svgWidth - MARGIN - boxW;
    const boxY = Math.max(MARGIN + 36, columnHeight - boxH - 12);

    parts.push(`<rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" />`);
    podiumRows.forEach((row, idx) => {
      const ry = boxY + idx * rowH;
      if (idx > 0) {
        parts.push(`<line x1="${boxX}" y1="${ry}" x2="${boxX + boxW}" y2="${ry}" stroke="#e2e8f0" stroke-width="1" />`);
      }
      parts.push(`<rect x="${boxX + 0.6}" y="${ry + 0.6}" width="44" height="${rowH - 1.2}" fill="#f8fafc" />`);
      parts.push(`<line x1="${boxX + 45}" y1="${ry}" x2="${boxX + 45}" y2="${ry + rowH}" stroke="#cbd5e1" stroke-width="1" />`);
      parts.push(`<text x="${boxX + 22.5}" y="${ry + 17}" text-anchor="middle" class="font info-txt">${row.rank}</text>`);
      parts.push(`<text x="${boxX + 54}" y="${ry + 17}" class="font ${idx === 0 ? 'comp-winner' : 'comp-name'}">${escapeXml(truncateText(row.name, 26))}</text>`);
    });
  }

  parts.push(`</g>`);
  parts.push(`</svg>`);

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(divisionName, 'bracket')}_bracket_${dateTag}.svg`;
  downloadBlob(parts.join('\n'), filename, 'image/svg+xml;charset=utf-8');
}
