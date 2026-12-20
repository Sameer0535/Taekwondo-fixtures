// Reliable Cross-Browser & Mobile Download Utilities (Blob-based, zero data-URL size limits)
import { generateBracket } from './bracketBuilder.js';
import {
  CARD_H,
  COL_STEP,
  COL_W,
  INFO_BAR_H,
  MARGIN,
  P_CARD_H,
  P_COL_STEP,
  P_COL_W,
  P_INFO_BAR_H,
  P_MARGIN,
  P_ROW_H,
  ROW_H,
  computeBracketLayout,
  computeLargeBracketPages,
  getBracketPodium,
  getFeedingPlaceholderText,
  getRoundHeader
} from './bracketLayout.js';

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
  }, 5000);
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

export function formatRegisteredWeightCategory(c) {
  if (!c) return '';
  const event = String(c.event || 'Kyorugi').trim();
  const tier = String(c.categoryType || 'Regular').trim();
  const gender = String(c.gender || '').trim();
  const division = String(c.ageCategory || '').trim();
  const sub = String(c.subCategory || '').trim();
  const weight = String(c.weightClass || '').trim();

  const detailParts = [gender, division].filter(Boolean);
  if (
    sub &&
    sub.toLowerCase() !== 'individual' &&
    (!weight || !weight.toLowerCase().includes(sub.toLowerCase())) &&
    (!division || !division.toLowerCase().includes(sub.toLowerCase()))
  ) {
    detailParts.push(sub);
  }
  if (weight && (!division || weight.toLowerCase() !== division.toLowerCase())) {
    detailParts.push(weight);
  }

  const head = `${event} (${tier})`;
  return detailParts.length > 0 ? `${head} - ${detailParts.join(' - ')}` : head;
}

export function exportCompetitorsCsv(competitors, label = 'competitors') {
  const list = Array.isArray(competitors) ? competitors : [];
  const headers = [
    '#',
    'Name',
    'Academy Name',
    'Registered Weight Category',
    'Weight / Class',
    'Event',
    'Tier',
    'Category / Format',
    'Gender',
    'Division',
    'Country',
    'Rank',
    'Seed'
  ];

  const rows = list.map((c, idx) => [
    idx + 1,
    c.name || '',
    c.club || 'Independent',
    formatRegisteredWeightCategory(c),
    c.weightClass || '',
    c.event || 'Kyorugi',
    c.categoryType || 'Regular',
    c.subCategory || 'Individual',
    c.gender || '',
    c.ageCategory || '',
    c.country && c.country !== 'none' ? c.country : '',
    c.rank || '',
    c.seed ?? ''
  ]);

  const csv = buildCsvContent(headers, rows);
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(label, 'competitors')}_${dateTag}.csv`;
  downloadBlob(csv, filename, 'text/csv;charset=utf-8');
  return { count: list.length, filename };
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
  getRoundHeader: customRoundHeader,
  getFeedingPlaceholder
}) {
  if (!processedRounds || processedRounds.length === 0) return;

  const roundHdrFn = customRoundHeader || getRoundHeader;
  const placeholderFn = getFeedingPlaceholder || ((isP1, match) => getFeedingPlaceholderText(isP1, match, processedRounds));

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

  parts.push(`<rect x="0" y="0" width="${svgWidth}" height="${svgHeight}" fill="#ffffff" />`);

  const titleText = `${divisionName || 'Tournament Bracket'}${courtNo ? ` - Court ${courtNo}` : ''}`;
  const dateText = `Generated ${new Date().toLocaleDateString()} • Kyorix Tournament Manager`;
  parts.push(`<text x="${MARGIN}" y="34" class="font title">${escapeXml(titleText)}</text>`);
  parts.push(`<text x="${MARGIN}" y="53" class="font subtitle">${escapeXml(dateText)}</text>`);
  parts.push(`<line x1="${MARGIN}" y1="${HEADER_BANNER_H}" x2="${svgWidth - MARGIN}" y2="${HEADER_BANNER_H}" stroke="#2563eb" stroke-width="2" />`);

  parts.push(`<g transform="translate(0, ${HEADER_BANNER_H})">`);

  for (const line of (lines || [])) {
    parts.push(`<path d="${escapeXml(line.d)}" stroke="#94a3b8" stroke-width="2" fill="none" />`);
  }

  const totalRounds = processedRounds.length;
  processedRounds.forEach((round, rIndex) => {
    const colX = MARGIN + rIndex * COL_STEP;
    const roundTitle = roundHdrFn(rIndex, totalRounds);
    parts.push(`<text x="${colX + COL_W / 2}" y="${MARGIN + 16}" text-anchor="middle" class="font round-hdr">${escapeXml(roundTitle)}</text>`);
    parts.push(`<line x1="${colX}" y1="${MARGIN + 24}" x2="${colX + COL_W}" y2="${MARGIN + 24}" stroke="#e2e8f0" stroke-width="1.5" />`);

    round.forEach((match) => {
      if (match.status === 'walkover') return;
      const x = colX;
      const y = match.y;

      parts.push(`<rect x="${x}" y="${y}" width="${COL_W}" height="${CARD_H}" rx="6" ry="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" />`);
      parts.push(`<rect x="${x + 0.6}" y="${y + 0.6}" width="${COL_W - 1.2}" height="${INFO_BAR_H}" rx="5" fill="#f8fafc" />`);
      parts.push(`<line x1="${x}" y1="${y + INFO_BAR_H}" x2="${x + COL_W}" y2="${y + INFO_BAR_H}" stroke="#e2e8f0" stroke-width="1" />`);
      parts.push(`<text x="${x + 8}" y="${y + 16}" class="font info-txt">${escapeXml(`Match ${match.matchNo || '-'} • ${roundTitle}`)}</text>`);
      if (match.status === 'completed' && match.winType) {
        parts.push(`<text x="${x + COL_W - 8}" y="${y + 16}" text-anchor="end" class="font info-txt" fill="#1d4ed8">${escapeXml(match.winType)}</text>`);
      }

      const blueY = y + INFO_BAR_H;
      const p1Won = match.status === 'completed' && match.winnerId && match.p1?.id === match.winnerId;
      const p1Lost = match.status === 'completed' && match.winnerId && match.p1?.id !== match.winnerId;
      if (p1Won) {
        parts.push(`<rect x="${x + 4}" y="${blueY + 0.5}" width="${COL_W - 5}" height="${ROW_H - 1}" fill="#eff6ff" />`);
      }
      parts.push(`<rect x="${x}" y="${blueY}" width="4" height="${ROW_H}" fill="#2563eb" />`);
      parts.push(`<line x1="${x}" y1="${blueY + ROW_H}" x2="${x + COL_W}" y2="${blueY + ROW_H}" stroke="#e2e8f0" stroke-width="1" />`);

      const p1Label = match.p1 ? truncateText(match.p1.name, 25) : placeholderFn(true, match);
      const p1Cls = p1Won ? 'comp-winner' : (p1Lost ? 'comp-loser' : 'comp-name');
      parts.push(`<text x="${x + 12}" y="${blueY + 17}" class="font ${p1Cls}">${escapeXml(p1Label)}</text>`);
      if (match.p1?.club) {
        parts.push(`<text x="${x + 12}" y="${blueY + 31}" class="font comp-club">${escapeXml(truncateText(match.p1.club, 30))}</text>`);
      }
      if (match.status === 'completed' && match.score1 !== null && match.score1 !== undefined) {
        parts.push(`<text x="${x + COL_W - 10}" y="${blueY + 23}" text-anchor="end" class="score-blue">${escapeXml(match.score1)}</text>`);
      }

      const redY = blueY + ROW_H;
      const p2Won = match.status === 'completed' && match.winnerId && match.p2?.id === match.winnerId;
      const p2Lost = match.status === 'completed' && match.winnerId && match.p2?.id !== match.winnerId;
      if (p2Won) {
        parts.push(`<rect x="${x + 4}" y="${redY + 0.5}" width="${COL_W - 5}" height="${ROW_H - 1.5}" fill="#fef2f2" />`);
      }
      parts.push(`<rect x="${x}" y="${redY}" width="4" height="${ROW_H}" fill="#dc2626" />`);

      const p2Label = match.p2 ? truncateText(match.p2.name, 25) : placeholderFn(false, match);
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

  if (podium) {
    const podiumRows = [
      { rank: '1st', name: podium.first?.name || '' },
      { rank: '2nd', name: podium.second?.name || '' }
    ];
    if (numSemiMatches >= 1 || podium.bronze1) podiumRows.push({ rank: '3rd', name: podium.bronze1?.name || '' });
    if (numSemiMatches >= 2 || podium.bronze2) podiumRows.push({ rank: '3rd', name: podium.bronze2?.name || '' });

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

// ---------- Vector PDF Export (Single & All-Brackets Multi-Page PDF) ----------

const PT_PER_MM = 2.8346;

function fitPdfText(doc, text, maxWidthMm) {
  const raw = String(text ?? '');
  if (!raw || maxWidthMm <= 2) return '';
  if (doc.getTextWidth(raw) <= maxWidthMm) return raw;
  let clipped = raw;
  while (clipped.length > 1 && doc.getTextWidth(`${clipped}…`) > maxWidthMm) {
    clipped = clipped.slice(0, -1);
  }
  return clipped.length > 0 ? `${clipped}…` : '';
}

function drawPdfStepLine(doc, x1, y1, x2, y2) {
  if (Math.abs(y2 - y1) < 0.15) {
    doc.line(x1, y1, x2, y2);
    return;
  }
  const xm = (x1 + x2) / 2;
  doc.line(x1, y1, xm, y1);
  doc.line(xm, y1, xm, y2);
  doc.line(xm, y2, x2, y2);
}

function drawPdfMatchCard(doc, {
  match,
  x,
  y,
  w,
  h,
  infoH,
  rowH,
  scale,
  roundTitle,
  placeholderP1,
  placeholderP2,
  exitBadge
}) {
  const rPt = Math.max(0.5, 5 * scale);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(Math.max(0.18, 0.9 * scale));
  doc.roundedRect(x, y, w, h, rPt, rPt, 'FD');

  // Info bar background
  doc.setFillColor(248, 250, 252);
  doc.rect(x + 0.12, y + 0.12, w - 0.24, infoH - 0.12, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(x, y + infoH, x + w, y + infoH);

  const infoFontPt = Math.max(5.0, Math.min(8.5, infoH * PT_PER_MM * 0.52));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(infoFontPt);
  doc.setTextColor(71, 85, 105);
  const infoText = `Match ${match.matchNo || '-'} • ${roundTitle}`;
  doc.text(fitPdfText(doc, infoText, w - 12 * scale), x + 6 * scale, y + infoH * 0.68);

  if (match.status === 'completed' && match.winType) {
    doc.setTextColor(29, 78, 216);
    doc.text(String(match.winType), x + w - 5 * scale, y + infoH * 0.68, { align: 'right' });
  }

  const nameFontPt = Math.max(5.4, Math.min(9.5, rowH * PT_PER_MM * 0.42));
  const clubFontPt = Math.max(4.5, Math.min(7.5, rowH * PT_PER_MM * 0.30));
  const scoreFontPt = Math.max(5.8, Math.min(10, rowH * PT_PER_MM * 0.45));

  const renderCornerRow = (rowY, comp, isBlue, placeholderText, hasBottomBorder) => {
    const isWon = match.status === 'completed' && match.winnerId && comp?.id === match.winnerId;
    const isLost = match.status === 'completed' && match.winnerId && comp?.id !== match.winnerId;
    const score = isBlue ? match.score1 : match.score2;
    const showScore = match.status === 'completed' && score !== null && score !== undefined;

    if (isWon) {
      if (isBlue) doc.setFillColor(239, 246, 255);
      else doc.setFillColor(254, 242, 242);
      doc.rect(x + 3.5 * scale, rowY + 0.1, w - 3.6 * scale, rowH - 0.2, 'F');
    }

    if (isBlue) doc.setFillColor(37, 99, 235);
    else doc.setFillColor(220, 38, 38);
    doc.rect(x, rowY, Math.max(0.7, 4 * scale), rowH, 'F');

    if (hasBottomBorder) {
      doc.setDrawColor(226, 232, 240);
      doc.line(x, rowY + rowH, x + w, rowY + rowH);
    }

    const textMaxW = w - (showScore ? 26 : 14) * scale;
    const textX = x + 9 * scale;
    const label = comp?.name || placeholderText;
    doc.setFont('helvetica', isWon ? 'bold' : 'normal');
    doc.setFontSize(nameFontPt);
    if (isLost) doc.setTextColor(148, 163, 184);
    else if (comp?.name) doc.setTextColor(15, 23, 42);
    else doc.setTextColor(100, 116, 139);

    const fittedName = fitPdfText(doc, label, textMaxW);
    const nameBaselineY = comp?.club ? rowY + rowH * 0.47 : rowY + rowH * 0.62;
    doc.text(fittedName, textX, nameBaselineY);

    if (isLost && fittedName) {
      const lw = doc.getTextWidth(fittedName);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(Math.max(0.14, 0.45 * scale));
      doc.line(textX, nameBaselineY - 0.7, textX + lw, nameBaselineY - 0.7);
    }

    if (comp?.club) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(clubFontPt);
      doc.setTextColor(100, 116, 139);
      doc.text(fitPdfText(doc, comp.club, textMaxW), textX, rowY + rowH * 0.82);
    }

    if (showScore) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(scoreFontPt);
      if (isBlue) doc.setTextColor(37, 99, 235);
      else doc.setTextColor(220, 38, 38);
      doc.text(String(score), x + w - 5 * scale, rowY + rowH * 0.62, { align: 'right' });
    }
  };

  renderCornerRow(y + infoH, match.p1, true, placeholderP1, true);
  renderCornerRow(y + infoH + rowH, match.p2, false, placeholderP2, false);

  if (exitBadge) {
    const badgeW = 92 * scale;
    const badgeH = 18 * scale;
    const bx = x + w + 6 * scale;
    const by = y + (h - badgeH) / 2;
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(bx, by, badgeW, badgeH, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(4.6, Math.min(7.5, badgeH * PT_PER_MM * 0.52)));
    doc.setTextColor(255, 255, 255);
    doc.text(`-> ${exitBadge}`, bx + 4 * scale, by + badgeH * 0.68);
  }
}

function drawPdfPodiumBox(doc, { podium, numSemiMatches, boxX, boxY, scale }) {
  if (!podium) return;
  const rows = [
    { rank: '1st', name: podium.first?.name || '', bold: Boolean(podium.first) },
    { rank: '2nd', name: podium.second?.name || '', bold: false }
  ];
  if (numSemiMatches >= 1 || podium.bronze1) rows.push({ rank: '3rd', name: podium.bronze1?.name || '', bold: false });
  if (numSemiMatches >= 2 || podium.bronze2) rows.push({ rank: '3rd', name: podium.bronze2?.name || '', bold: false });

  const boxW = 260 * scale;
  const rowH = 26 * scale;
  const boxH = rows.length * rowH;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(Math.max(0.2, 1.0 * scale));
  doc.roundedRect(boxX, boxY, boxW, boxH, Math.max(0.5, 5 * scale), Math.max(0.5, 5 * scale), 'FD');

  const labelW = 44 * scale;
  const fontPt = Math.max(5.5, Math.min(9.2, rowH * PT_PER_MM * 0.48));

  rows.forEach((r, idx) => {
    const ry = boxY + idx * rowH;
    doc.setFillColor(248, 250, 252);
    doc.rect(boxX + 0.15, ry + 0.15, labelW - 0.15, rowH - 0.3, 'F');
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(boxX, ry, boxX + boxW, ry);
    }
    doc.setDrawColor(203, 213, 225);
    doc.line(boxX + labelW, ry, boxX + labelW, ry + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fontPt);
    doc.setTextColor(51, 65, 85);
    doc.text(r.rank, boxX + labelW / 2, ry + rowH * 0.65, { align: 'center' });

    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(fitPdfText(doc, r.name, boxW - labelW - 10 * scale), boxX + labelW + 6 * scale, ry + rowH * 0.65);
  });
}

function buildPdfPagesForDivision(div, rawRounds, courtNo) {
  const { processedRounds, columnHeight, containerWidth, lines } = computeBracketLayout(rawRounds);
  if (!processedRounds || processedRounds.length === 0) return [];

  const podium = getBracketPodium(processedRounds);
  const semiRound = processedRounds[processedRounds.length - 2];
  const numSemiMatches = semiRound ? semiRound.filter(m => m.status !== 'walkover').length : 0;
  const isLarge = processedRounds[0].length > 8;

  if (isLarge) {
    const subPages = computeLargeBracketPages(processedRounds);
    return subPages.map((page) => ({
      kind: 'large',
      divisionId: div.id,
      divisionName: div.name,
      event: div.event || 'Kyorugi',
      categoryType: div.categoryType || 'Regular',
      competitorsCount: div.count ?? div.competitors?.length ?? 0,
      courtNo: courtNo || '',
      subTitle: page.name,
      processedRounds,
      page,
      podium: page.isFinals ? podium : null,
      numSemiMatches
    }));
  }

  return [{
    kind: 'standard',
    divisionId: div.id,
    divisionName: div.name,
    event: div.event || 'Kyorugi',
    categoryType: div.categoryType || 'Regular',
    competitorsCount: div.count ?? div.competitors?.length ?? 0,
    courtNo: courtNo || '',
    subTitle: '',
    processedRounds,
    columnHeight,
    containerWidth,
    lines,
    podium,
    numSemiMatches
  }];
}

function drawPdfPageContent(doc, spec, pageNum, totalPages, logoInfo) {
  const PAGE_W = 297;
  const PAGE_H = 210;
  const MARGIN_X = 10;

  // Header
  const titleText = `${spec.divisionName || 'Division Bracket'}${spec.courtNo ? ` - Court ${spec.courtNo}` : ''}${spec.subTitle ? ` — ${spec.subTitle}` : ''}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(29, 78, 216);
  const maxTitleW = logoInfo ? PAGE_W - MARGIN_X * 2 - 42 : PAGE_W - MARGIN_X * 2 - 36;
  doc.text(fitPdfText(doc, titleText, maxTitleW), MARGIN_X, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  const compLabel = spec.competitorsCount === 1 ? '1 Competitor (Single Entry)' : `${spec.competitorsCount} Competitors`;
  const subText = `${spec.event} • ${spec.categoryType} • ${compLabel}`;
  doc.text(fitPdfText(doc, subText, maxTitleW), MARGIN_X, 18.2);

  if (logoInfo?.dataUrl) {
    try {
      const targetH = 10;
      const targetW = Math.min(36, targetH * (logoInfo.ratio || 2.5));
      doc.addImage(logoInfo.dataUrl, 'PNG', PAGE_W - MARGIN_X - targetW, 9, targetW, targetH);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text('KYORIX', PAGE_W - MARGIN_X, 15, { align: 'right' });
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('KYORIX', PAGE_W - MARGIN_X, 15, { align: 'right' });
  }

  doc.setDrawColor(37, 99, 235);
  doc.setLineWidth(0.5);
  doc.line(MARGIN_X, 21.5, PAGE_W - MARGIN_X, 21.5);

  // Canvas area
  const availW = PAGE_W - MARGIN_X * 2;
  const availY = 24;
  const availH = PAGE_H - availY - 12;

  if (spec.kind === 'large') {
    const page = spec.page;
    const scale = Math.min(availW / page.width, availH / page.height);
    const offsetX = MARGIN_X + (availW - page.width * scale) / 2;
    const offsetY = availY + Math.max(0, (availH - page.height * scale) / 2);

    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(Math.max(0.22, 1.4 * scale));
    (page.lines || []).forEach(ln => {
      drawPdfStepLine(
        doc,
        offsetX + ln.x1 * scale,
        offsetY + ln.y1 * scale,
        offsetX + ln.x2 * scale,
        offsetY + ln.y2 * scale
      );
    });

    page.rounds.forEach((round, rIndex) => {
      const isPoolFinalRound = !page.isFinals && rIndex === page.rounds.length - 1;
      const colPxX = page.isFinals ? (rIndex === 0 ? 40 : 360) : (P_MARGIN + rIndex * P_COL_STEP);
      const colX = offsetX + colPxX * scale;
      const hdrY = offsetY + (page.isFinals ? 40 : P_MARGIN) * scale;
      const colW = P_COL_W * scale;

      const rHeader = page.isFinals
        ? (rIndex === 0 ? 'Semifinals' : 'Championship Final')
        : getRoundHeader(round[0].roundIndex, page.totalRoundsCount);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(5.5, Math.min(9.5, 11 * scale * PT_PER_MM * 0.85)));
      doc.setTextColor(51, 65, 85);
      doc.text(rHeader.toUpperCase(), colX, hdrY + 2.5);

      round.forEach((match) => {
        if (!page.isFinals && match.status === 'walkover') return;
        const exitBadge = isPoolFinalRound
          ? (page.isPoolA
            ? (match.localMatchIndex === 0 ? 'To SF 1 (Blue)' : 'To SF 1 (Red)')
            : (match.localMatchIndex === 0 ? 'To SF 2 (Blue)' : 'To SF 2 (Red)'))
          : '';
        drawPdfMatchCard(doc, {
          match,
          x: colX,
          y: offsetY + match.py * scale,
          w: colW,
          h: P_CARD_H * scale,
          infoH: P_INFO_BAR_H * scale,
          rowH: P_ROW_H * scale,
          scale,
          roundTitle: page.isFinals ? (rIndex === 0 ? 'Semifinal' : 'Final') : getRoundHeader(match.roundIndex, page.totalRoundsCount),
          placeholderP1: getFeedingPlaceholderText(true, match, spec.processedRounds, page),
          placeholderP2: getFeedingPlaceholderText(false, match, spec.processedRounds, page),
          exitBadge
        });
      });
    });

    if (page.isFinals && spec.podium) {
      drawPdfPodiumBox(doc, {
        podium: spec.podium,
        numSemiMatches: spec.numSemiMatches,
        boxX: offsetX + 680 * scale,
        boxY: offsetY + 60 * scale,
        scale
      });
    }
  } else {
    const podiumRowsCount = 2 + ((spec.numSemiMatches >= 1 || spec.podium?.bronze1) ? 1 : 0) + ((spec.numSemiMatches >= 2 || spec.podium?.bronze2) ? 1 : 0);
    const podiumH = spec.podium ? podiumRowsCount * 26 + 24 : 0;
    const logicalW = Math.max(spec.containerWidth, 900);
    const logicalH = Math.max(spec.columnHeight, podiumH + 120);
    const scale = Math.min(availW / logicalW, availH / logicalH);
    const offsetX = MARGIN_X + (availW - logicalW * scale) / 2;
    const offsetY = availY + Math.max(0, (availH - logicalH * scale) / 2);

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(Math.max(0.22, 1.4 * scale));
    (spec.lines || []).forEach(ln => {
      drawPdfStepLine(
        doc,
        offsetX + ln.x1 * scale,
        offsetY + ln.y1 * scale,
        offsetX + ln.x2 * scale,
        offsetY + ln.y2 * scale
      );
    });

    const totalRounds = spec.processedRounds.length;
    spec.processedRounds.forEach((round, rIndex) => {
      const colX = offsetX + (MARGIN + rIndex * COL_STEP) * scale;
      const colW = COL_W * scale;
      const roundTitle = getRoundHeader(rIndex, totalRounds);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(5.5, Math.min(9.5, 11 * scale * PT_PER_MM * 0.85)));
      doc.setTextColor(100, 116, 139);
      doc.text(roundTitle.toUpperCase(), colX + colW / 2, offsetY + (MARGIN + 12) * scale, { align: 'center' });
      doc.setDrawColor(226, 232, 240);
      doc.line(colX, offsetY + (MARGIN + 22) * scale, colX + colW, offsetY + (MARGIN + 22) * scale);

      round.forEach((match) => {
        if (match.status === 'walkover') return;
        drawPdfMatchCard(doc, {
          match,
          x: colX,
          y: offsetY + match.y * scale,
          w: colW,
          h: CARD_H * scale,
          infoH: INFO_BAR_H * scale,
          rowH: ROW_H * scale,
          scale,
          roundTitle,
          placeholderP1: getFeedingPlaceholderText(true, match, spec.processedRounds),
          placeholderP2: getFeedingPlaceholderText(false, match, spec.processedRounds),
          exitBadge: ''
        });
      });
    });

    if (spec.podium) {
      const boxW = 260 * scale;
      const boxH = podiumRowsCount * 26 * scale;
      const boxX = offsetX + (logicalW - MARGIN) * scale - boxW;
      const boxY = offsetY + Math.max((MARGIN + 36) * scale, logicalH * scale - boxH - 12 * scale);
      drawPdfPodiumBox(doc, {
        podium: spec.podium,
        numSemiMatches: spec.numSemiMatches,
        boxX,
        boxY,
        scale
      });
    }
  }

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X, PAGE_H - 9.5, PAGE_W - MARGIN_X, PAGE_H - 9.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated ${new Date().toLocaleDateString()} • Kyorix Tournament Manager`, MARGIN_X, PAGE_H - 5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text(`Page ${pageNum} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 5, { align: 'right' });
}

async function loadImageAsDataUrl(src) {
  if (typeof window === 'undefined' || !src) return null;
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 200;
          canvas.height = img.naturalHeight || 80;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            ratio: canvas.width / Math.max(1, canvas.height)
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  } catch {
    return null;
  }
}

/**
 * Builds a jsPDF instance containing every bracket page for the given division specs.
 * Exported directly so automated tests can verify exact page count and non-empty PDF output.
 */
export async function buildBracketsPdfDoc(entries, { logoSrc = null } = {}) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });

  const allPageSpecs = [];
  for (const entry of entries) {
    const pages = buildPdfPagesForDivision(entry.division, entry.rounds, entry.courtNo);
    allPageSpecs.push(...pages);
  }

  if (allPageSpecs.length === 0) {
    return { doc, pageCount: 0 };
  }

  const logoInfo = logoSrc ? await loadImageAsDataUrl(logoSrc) : null;
  const totalPages = allPageSpecs.length;

  allPageSpecs.forEach((spec, idx) => {
    if (idx > 0) doc.addPage('a4', 'landscape');
    drawPdfPageContent(doc, spec, idx + 1, totalPages, logoInfo);
  });

  return { doc, pageCount: doc.getNumberOfPages() };
}

/**
 * Downloads a crisp single-division PDF (handles 1-athlete, <=16, and >16 multi-page brackets).
 */
export async function exportBracketPdf({ divisionId, divisionName, courtNo, rounds, event, categoryType, competitorsCount, logoSrc }) {
  if (!rounds || rounds.length === 0) return { pageCount: 0 };
  const entry = {
    division: {
      id: divisionId || 'division',
      name: divisionName || 'Tournament Bracket',
      event: event || 'Kyorugi',
      categoryType: categoryType || 'Regular',
      count: competitorsCount ?? 0
    },
    rounds,
    courtNo
  };
  const { doc, pageCount } = await buildBracketsPdfDoc([entry], { logoSrc });
  if (pageCount === 0) return { pageCount: 0 };
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(divisionName, 'bracket')}_bracket_${dateTag}.pdf`;
  downloadBlob(doc.output('blob'), filename, 'application/pdf');
  return { pageCount, filename };
}

/**
 * Downloads ALL divisions/weight categories (including 1-athlete categories & 3-page large brackets)
 * at once into a single multi-page PDF with zero missing pages.
 */
export async function exportAllBracketsPdf({
  divisionsList,
  brackets = {},
  divisionCourts = {},
  filenameLabel = 'all_tournament_brackets',
  logoSrc = null
}) {
  const divs = Array.isArray(divisionsList) ? divisionsList : [];
  if (divs.length === 0) return { pageCount: 0, divisionCount: 0 };

  const entries = [];
  for (const div of divs) {
    const existingRounds = brackets[div.id];
    const rounds = Array.isArray(existingRounds) && existingRounds.length > 0
      ? existingRounds
      : generateBracket(div.competitors || []);
    if (rounds.length > 0) {
      entries.push({
        division: div,
        rounds,
        courtNo: divisionCourts[div.id] || ''
      });
    }
  }

  const { doc, pageCount } = await buildBracketsPdfDoc(entries, { logoSrc });
  if (pageCount === 0) return { pageCount: 0, divisionCount: 0 };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(filenameLabel, 'all_tournament_brackets')}_${dateTag}.pdf`;
  downloadBlob(doc.output('blob'), filename, 'application/pdf');
  return { pageCount, divisionCount: entries.length, filename };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildMedalRowsForDivision(divStat) {
  const podium = divStat?.podium || {};
  return [
    {
      place: '1st Place',
      shortRank: '1ST',
      medal: 'GOLD',
      accentHex: '#92400e',
      badgeBg: '#fef3c7',
      badgeBorder: '#d97706',
      fillRgb: [254, 243, 199],
      borderRgb: [217, 119, 6],
      textRgb: [146, 64, 14],
      athlete: podium.first?.name || 'Pending',
      club: podium.first?.club || '—',
      country: podium.first?.country && podium.first.country !== 'none' ? podium.first.country : '—',
      isAssigned: Boolean(podium.first?.name)
    },
    {
      place: '2nd Place',
      shortRank: '2ND',
      medal: 'SILVER',
      accentHex: '#334155',
      badgeBg: '#f1f5f9',
      badgeBorder: '#64748b',
      fillRgb: [241, 245, 249],
      borderRgb: [100, 116, 139],
      textRgb: [51, 65, 85],
      athlete: podium.second?.name || 'Pending',
      club: podium.second?.club || '—',
      country: podium.second?.country && podium.second.country !== 'none' ? podium.second.country : '—',
      isAssigned: Boolean(podium.second?.name)
    },
    {
      place: '3rd Place',
      shortRank: '3RD',
      medal: 'BRONZE',
      accentHex: '#9a3412',
      badgeBg: '#ffedd5',
      badgeBorder: '#c2410c',
      fillRgb: [255, 237, 213],
      borderRgb: [194, 65, 12],
      textRgb: [154, 52, 18],
      athlete: podium.bronze1?.name || '—',
      club: podium.bronze1?.club || '—',
      country: podium.bronze1?.country && podium.bronze1.country !== 'none' ? podium.bronze1.country : '—',
      isAssigned: Boolean(podium.bronze1?.name)
    },
    {
      place: '3rd Place',
      shortRank: '3RD',
      medal: 'BRONZE',
      accentHex: '#9a3412',
      badgeBg: '#ffedd5',
      badgeBorder: '#c2410c',
      fillRgb: [255, 237, 213],
      borderRgb: [194, 65, 12],
      textRgb: [154, 52, 18],
      athlete: podium.bronze2?.name || '—',
      club: podium.bronze2?.club || '—',
      country: podium.bronze2?.country && podium.bronze2.country !== 'none' ? podium.bronze2.country : '—',
      isAssigned: Boolean(podium.bronze2?.name)
    }
  ];
}

/**
 * Builds a clean white-background A4 Portrait formal Podium Standings PDF
 * grouped category-wise (always including 1st Gold, 2nd Silver, 3rd Bronze A & B).
 */
export async function buildResultsPdfDoc({
  divisionStatsList = [],
  tournamentTitle = 'Official Tournament Medal Standings',
  filterSummary = 'All Divisions',
  logoSrc = null
}) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });

  const list = Array.isArray(divisionStatsList) ? divisionStatsList : [];
  if (list.length === 0) {
    return { doc, pageCount: 0, divisionCount: 0 };
  }

  const logoInfo = await loadImageAsDataUrl(logoSrc);
  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN_X = 14;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // 182 mm
  const FOOTER_Y = PAGE_H - 12;
  const dateText = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  const drawPageHeader = (isFirstPage) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    let y = 14;
    if (logoInfo) {
      const logoH = isFirstPage ? 12 : 9;
      const logoW = Math.min(42, logoH * logoInfo.ratio);
      doc.addImage(logoInfo.dataUrl, 'PNG', PAGE_W - MARGIN_X - logoW, 10, logoW, logoH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isFirstPage ? 15 : 11);
    doc.setTextColor(15, 23, 42);
    const titleMaxW = logoInfo ? CONTENT_W - 46 : CONTENT_W;
    doc.text(fitPdfText(doc, tournamentTitle || 'Official Tournament Medal Standings', titleMaxW), MARGIN_X, y);
    y += isFirstPage ? 5.5 : 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const subLine = isFirstPage
      ? `Podium Results Report • ${filterSummary} • ${list.length} ${list.length === 1 ? 'Category' : 'Categories'} • ${dateText}`
      : `Podium Results Report (Continued) • ${filterSummary}`;
    doc.text(fitPdfText(doc, subLine, titleMaxW), MARGIN_X, y);
    y += 4;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.45);
    doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
    return y + 6;
  };

  let curY = drawPageHeader(true);

  list.forEach((divStat) => {
    const medalRows = buildMedalRowsForDivision(divStat);
    const catTitle = String(divStat.name || 'Category');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const titleLines = doc.splitTextToSize(catTitle, CONTENT_W - 58);
    const hdrH = Math.max(8.5, titleLines.length * 4.4 + 4);
    const rowHeaderH = 6.2;
    const rowH = 7.4;
    const blockH = hdrH + rowHeaderH + medalRows.length * rowH + 6;

    if (curY + blockH > FOOTER_Y - 3) {
      doc.addPage();
      curY = drawPageHeader(false);
    }

    // Category Card Header (Light Slate)
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(MARGIN_X, curY, CONTENT_W, hdrH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    titleLines.forEach((line, li) => {
      doc.text(line, MARGIN_X + 3, curY + 5.2 + li * 4.3);
    });

    const metaParts = [
      divStat.categoryType || 'Regular',
      divStat.courtNo && divStat.courtNo !== 'Unassigned' ? `Court ${divStat.courtNo}` : null,
      divStat.status || 'Pending'
    ].filter(Boolean);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(metaParts.join(' • '), PAGE_W - MARGIN_X - 3, curY + 5.2, { align: 'right' });

    curY += hdrH;

    // Column Headers
    const col1W = 36; // Standing / Medal Pill
    const col2W = 62; // Athlete
    const col3W = 68; // Club / Academy
    const col4W = CONTENT_W - col1W - col2W - col3W; // Country (16 mm)

    doc.setFillColor(248, 250, 252);
    doc.rect(MARGIN_X, curY, CONTENT_W, rowHeaderH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text('STANDING', MARGIN_X + 3, curY + 4.3);
    doc.text('ATHLETE', MARGIN_X + col1W + 2, curY + 4.3);
    doc.text('ACADEMY / TEAM', MARGIN_X + col1W + col2W + 2, curY + 4.3);
    doc.text('NOC', MARGIN_X + col1W + col2W + col3W + col4W / 2, curY + 4.3, { align: 'center' });
    curY += rowHeaderH;

    // 4 Medal Rows (1st Gold, 2nd Silver, 3rd Bronze A, 3rd Bronze B) with bordered rank pills (no plain dots)
    medalRows.forEach((row) => {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.rect(MARGIN_X, curY, CONTENT_W, rowH, 'FD');

      // Vertical dividers
      doc.line(MARGIN_X + col1W, curY, MARGIN_X + col1W, curY + rowH);
      doc.line(MARGIN_X + col1W + col2W, curY, MARGIN_X + col1W + col2W, curY + rowH);
      doc.line(MARGIN_X + col1W + col2W + col3W, curY, MARGIN_X + col1W + col2W + col3W, curY + rowH);

      // Crisp bordered rectangular medal pill badge (zero circles/dots)
      const [fr, fg, fb] = row.fillRgb;
      const [br, bg, bb] = row.borderRgb;
      const [tr, tg, tb] = row.textRgb;
      doc.setFillColor(fr, fg, fb);
      doc.setDrawColor(br, bg, bb);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN_X + 2.4, curY + 1.3, col1W - 4.8, rowH - 2.6, 1.1, 1.1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(tr, tg, tb);
      doc.text(`${row.shortRank} • ${row.medal}`, MARGIN_X + col1W / 2, curY + rowH * 0.62, { align: 'center' });

      // Athlete Name
      doc.setFont('helvetica', row.isAssigned ? 'bold' : 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(row.isAssigned ? 15 : 148, row.isAssigned ? 23 : 163, row.isAssigned ? 42 : 184);
      doc.text(fitPdfText(doc, row.athlete, col2W - 4), MARGIN_X + col1W + 2, curY + rowH * 0.63);

      // Club / Academy
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(71, 85, 105);
      doc.text(fitPdfText(doc, row.club, col3W - 4), MARGIN_X + col1W + col2W + 2, curY + rowH * 0.63);

      // Country / NOC
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(fitPdfText(doc, row.country, col4W - 3), MARGIN_X + col1W + col2W + col3W + col4W / 2, curY + rowH * 0.63, { align: 'center' });

      curY += rowH;
    });

    curY += 5.5;
  });

  // Add page numbers & clean footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 11, PAGE_W - MARGIN_X, PAGE_H - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Kyorix Tournament Manager • Official Championship Standings', MARGIN_X, PAGE_H - 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 6.5, { align: 'right' });
  }

  return { doc, pageCount: totalPages, divisionCount: list.length };
}

/**
 * Downloads clean category-wise Podium Standings as a PDF file.
 */
export async function exportResultsPdf({
  divisionStatsList = [],
  tournamentTitle = 'Official Tournament Medal Standings',
  filterSummary = 'All Divisions',
  filenameLabel = 'podium_results',
  logoSrc = null
}) {
  const { doc, pageCount, divisionCount } = await buildResultsPdfDoc({
    divisionStatsList,
    tournamentTitle,
    filterSummary,
    logoSrc
  });
  if (pageCount === 0) return { pageCount: 0, divisionCount: 0 };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(filenameLabel, 'podium_results')}_${dateTag}.pdf`;
  downloadBlob(doc.output('blob'), filename, 'application/pdf');
  return { pageCount, divisionCount, filename };
}

/**
 * Builds clean Microsoft Word (.doc) compatible HTML with crisp white paper styling
 * and category-wise medal tables (1st Gold, 2nd Silver, 3rd Bronze A & B).
 */
export function buildResultsWordHtml({
  divisionStatsList = [],
  tournamentTitle = 'Official Tournament Medal Standings',
  filterSummary = 'All Divisions',
  logoDataUrl = null
}) {
  const list = Array.isArray(divisionStatsList) ? divisionStatsList : [];
  const dateText = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  const categoryBlocks = list.map((divStat, idx) => {
    const medalRows = buildMedalRowsForDivision(divStat);
    const metaParts = [
      divStat.categoryType || 'Regular',
      divStat.event || 'Kyorugi',
      divStat.courtNo && divStat.courtNo !== 'Unassigned' ? `Court ${divStat.courtNo}` : null,
      `${divStat.competitorsCount || 0} Athletes`,
      divStat.status || 'Pending'
    ].filter(Boolean);

    const rowsHtml = medalRows.map(row => `
      <tr>
        <td style="width:24%;padding:7px 10px;border:1px solid #cbd5e1;background:#ffffff;font-weight:bold;color:${row.accentHex};">
          <span style="display:inline-block;padding:2px 7px;border-radius:4px;border:1px solid ${row.badgeBorder};background:${row.badgeBg};font-size:8.5pt;">${escapeHtml(row.shortRank)} • ${escapeHtml(row.medal)}</span>
        </td>
        <td style="width:36%;padding:7px 10px;border:1px solid #cbd5e1;background:#ffffff;font-weight:${row.isAssigned ? 'bold' : 'normal'};color:${row.isAssigned ? '#0f172a' : '#94a3b8'};">
          ${escapeHtml(row.athlete)}
        </td>
        <td style="width:28%;padding:7px 10px;border:1px solid #cbd5e1;background:#ffffff;color:#475569;">
          ${escapeHtml(row.club)}
        </td>
        <td style="width:12%;padding:7px 10px;border:1px solid #cbd5e1;background:#ffffff;text-align:center;font-weight:bold;color:#334155;">
          ${escapeHtml(row.country)}
        </td>
      </tr>
    `).join('');

    return `
      <div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:16pt;border:1px solid #cbd5e1;background:#ffffff;">
        <table style="width:100%;border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:10pt;">
          <thead>
            <tr>
              <th colspan="4" style="text-align:left;padding:8px 10px;background:#f1f5f9;border-bottom:1.5px solid #94a3b8;color:#0f172a;">
                <div style="font-size:11pt;font-weight:bold;color:#0f172a;">${idx + 1}. ${escapeHtml(divStat.name || 'Category')}</div>
                <div style="font-size:8.5pt;font-weight:normal;color:#475569;margin-top:2px;">${escapeHtml(metaParts.join(' • '))}</div>
              </th>
            </tr>
            <tr style="background:#f8fafc;color:#475569;font-size:8.5pt;text-transform:uppercase;">
              <th style="text-align:left;padding:5px 10px;border:1px solid #cbd5e1;">Standing</th>
              <th style="text-align:left;padding:5px 10px;border:1px solid #cbd5e1;">Athlete</th>
              <th style="text-align:left;padding:5px 10px;border:1px solid #cbd5e1;">Academy / Team</th>
              <th style="text-align:center;padding:5px 10px;border:1px solid #cbd5e1;">NOC</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }).join('\n');

  const logoBlock = logoDataUrl
    ? `<img src="${logoDataUrl}" alt="Kyorix" style="height:44px;width:auto;" />`
    : `<div style="font-weight:bold;font-size:11pt;color:#1d4ed8;letter-spacing:1px;">KYORIX SPORT TECHNOLOGY</div>`;

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(tournamentTitle)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page { size: A4 portrait; margin: 14mm 14mm 14mm 14mm; }
  body { font-family: Calibri, Arial, sans-serif; color: #0f172a; background: #ffffff; margin: 0; padding: 0; }
</style>
</head>
<body>
  <table style="width:100%;border-collapse:collapse;border-bottom:2px solid #0f172a;margin-bottom:14pt;">
    <tr>
      <td style="padding:0 0 8pt 0;vertical-align:bottom;">
        <div style="font-size:16pt;font-weight:bold;color:#0f172a;">${escapeHtml(tournamentTitle)}</div>
        <div style="font-size:9.5pt;color:#475569;margin-top:3pt;">
          Official Category-Wise Podium Standings • ${escapeHtml(filterSummary)} • ${list.length} ${list.length === 1 ? 'Category' : 'Categories'} • ${escapeHtml(dateText)}
        </div>
      </td>
      <td style="text-align:right;padding:0 0 8pt 0;vertical-align:middle;">
        ${logoBlock}
      </td>
    </tr>
  </table>
  ${categoryBlocks || '<p style="color:#64748b;">No categories match the selected filters.</p>'}
  <div style="margin-top:12pt;border-top:1px solid #cbd5e1;padding-top:6pt;font-size:8.5pt;color:#64748b;text-align:center;">
    Kyorix Tournament Manager • Official Championship Results
  </div>
</body>
</html>`;
}

/**
 * Downloads clean category-wise Podium Standings as a Word (.doc) document.
 */
export async function exportResultsWord({
  divisionStatsList = [],
  tournamentTitle = 'Official Tournament Medal Standings',
  filterSummary = 'All Divisions',
  filenameLabel = 'podium_results',
  logoSrc = null
}) {
  const list = Array.isArray(divisionStatsList) ? divisionStatsList : [];
  if (list.length === 0) return { divisionCount: 0 };

  const logoInfo = await loadImageAsDataUrl(logoSrc);
  const html = buildResultsWordHtml({
    divisionStatsList: list,
    tournamentTitle,
    filterSummary,
    logoDataUrl: logoInfo?.dataUrl || null
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(filenameLabel, 'podium_results')}_${dateTag}.doc`;
  downloadBlob(`\uFEFF${html}`, filename, 'application/msword;charset=utf-8');
  return { divisionCount: list.length, filename };
}

function sortCompetitorsForRoster(competitors) {
  return [...(Array.isArray(competitors) ? competitors : [])].sort((a, b) => {
    const catA = formatRegisteredWeightCategory(a);
    const catB = formatRegisteredWeightCategory(b);
    const cmpCat = catA.localeCompare(catB, undefined, { numeric: true, sensitivity: 'base' });
    if (cmpCat !== 0) return cmpCat;
    return String(a?.name || '').localeCompare(String(b?.name || ''), undefined, { sensitivity: 'base' });
  });
}

/**
 * Builds a crisp white-paper A4 Portrait PDF listing all registered competitors
 * with Name, Academy Name, and Registered Weight Category.
 */
export async function buildCompetitorsPdfDoc({
  competitors = [],
  tournamentTitle = 'Official Registered Competitors Roster',
  filterSummary = 'All Registered Athletes',
  logoSrc = null
}) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });

  const sorted = sortCompetitorsForRoster(competitors);
  if (sorted.length === 0) {
    return { doc, pageCount: 0, count: 0 };
  }

  const logoInfo = await loadImageAsDataUrl(logoSrc);
  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN_X = 14;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // 182 mm
  const FOOTER_Y = PAGE_H - 13;
  const dateText = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  const col1W = 11;  // #
  const col2W = 50;  // Name
  const col3W = 47;  // Academy Name
  const col4W = CONTENT_W - col1W - col2W - col3W; // 74 mm Registered Weight Category

  const drawHeaderAndTableHead = (isFirstPage) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    let y = 14;
    if (logoInfo) {
      const logoH = isFirstPage ? 12 : 9;
      const logoW = Math.min(42, logoH * logoInfo.ratio);
      doc.addImage(logoInfo.dataUrl, 'PNG', PAGE_W - MARGIN_X - logoW, 10, logoW, logoH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isFirstPage ? 15 : 11);
    doc.setTextColor(15, 23, 42);
    const titleMaxW = logoInfo ? CONTENT_W - 46 : CONTENT_W;
    doc.text(fitPdfText(doc, tournamentTitle, titleMaxW), MARGIN_X, y);
    y += isFirstPage ? 5.5 : 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const subLine = isFirstPage
      ? `Competitors Roster • ${filterSummary} • ${sorted.length} ${sorted.length === 1 ? 'Athlete' : 'Athletes'} • ${dateText}`
      : `Competitors Roster (Continued) • ${filterSummary}`;
    doc.text(fitPdfText(doc, subLine, titleMaxW), MARGIN_X, y);
    y += 4;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.45);
    doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
    y += 4.5;

    // Table column header
    const thH = 7;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(MARGIN_X, y, CONTENT_W, thH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text('#', MARGIN_X + col1W / 2, y + 4.7, { align: 'center' });
    doc.text('ATHLETE NAME', MARGIN_X + col1W + 2.5, y + 4.7);
    doc.text('ACADEMY NAME', MARGIN_X + col1W + col2W + 2.5, y + 4.7);
    doc.text('REGISTERED WEIGHT CATEGORY', MARGIN_X + col1W + col2W + col3W + 2.5, y + 4.7);

    return y + thH;
  };

  let curY = drawHeaderAndTableHead(true);

  sorted.forEach((comp, idx) => {
    const nameStr = String(comp.name || 'Unnamed');
    const clubStr = String(comp.club || 'Independent');
    const catStr = formatRegisteredWeightCategory(comp);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    const nameLines = doc.splitTextToSize(nameStr, col2W - 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const clubLines = doc.splitTextToSize(clubStr, col3W - 5);
    const catLines = doc.splitTextToSize(catStr, col4W - 5);

    const maxLines = Math.max(1, nameLines.length, clubLines.length, catLines.length);
    const rowH = Math.max(7.2, maxLines * 3.8 + 3.2);

    if (curY + rowH > FOOTER_Y) {
      doc.addPage();
      curY = drawHeaderAndTableHead(false);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, curY, CONTENT_W, rowH, 'FD');

    doc.line(MARGIN_X + col1W, curY, MARGIN_X + col1W, curY + rowH);
    doc.line(MARGIN_X + col1W + col2W, curY, MARGIN_X + col1W + col2W, curY + rowH);
    doc.line(MARGIN_X + col1W + col2W + col3W, curY, MARGIN_X + col1W + col2W + col3W, curY + rowH);

    // #
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(String(idx + 1), MARGIN_X + col1W / 2, curY + 4.7, { align: 'center' });

    // Athlete Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(15, 23, 42);
    nameLines.forEach((line, li) => {
      doc.text(line, MARGIN_X + col1W + 2.5, curY + 4.7 + li * 3.8);
    });

    // Academy Name
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    clubLines.forEach((line, li) => {
      doc.text(line, MARGIN_X + col1W + col2W + 2.5, curY + 4.7 + li * 3.8);
    });

    // Registered Weight Category
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(30, 41, 59);
    catLines.forEach((line, li) => {
      doc.text(line, MARGIN_X + col1W + col2W + col3W + 2.5, curY + 4.7 + li * 3.8);
    });

    curY += rowH;
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 11, PAGE_W - MARGIN_X, PAGE_H - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Kyorix Tournament Manager • Registered Competitors Roster', MARGIN_X, PAGE_H - 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 6.5, { align: 'right' });
  }

  return { doc, pageCount: totalPages, count: sorted.length };
}

export async function exportCompetitorsPdf({
  competitors = [],
  tournamentTitle = 'Official Registered Competitors Roster',
  filterSummary = 'All Registered Athletes',
  filenameLabel = 'competitors_roster',
  logoSrc = null
}) {
  const { doc, pageCount, count } = await buildCompetitorsPdfDoc({
    competitors,
    tournamentTitle,
    filterSummary,
    logoSrc
  });
  if (pageCount === 0) return { pageCount: 0, count: 0 };

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(filenameLabel, 'competitors_roster')}_${dateTag}.pdf`;
  downloadBlob(doc.output('blob'), filename, 'application/pdf');
  return { pageCount, count, filename };
}

/**
 * Builds Microsoft Word (.doc) compatible HTML listing competitors with Name, Academy Name,
 * and Registered Weight Category.
 */
export function buildCompetitorsWordHtml({
  competitors = [],
  tournamentTitle = 'Official Registered Competitors Roster',
  filterSummary = 'All Registered Athletes',
  logoDataUrl = null
}) {
  const sorted = sortCompetitorsForRoster(competitors);
  const dateText = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  const rowsHtml = sorted.map((comp, idx) => {
    const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
    return `
      <tr>
        <td style="width:6%;padding:6px 8px;border:1px solid #cbd5e1;background:${bg};text-align:center;color:#64748b;font-size:9pt;">${idx + 1}</td>
        <td style="width:27%;padding:6px 8px;border:1px solid #cbd5e1;background:${bg};font-weight:bold;color:#0f172a;font-size:9.5pt;">${escapeHtml(comp.name || 'Unnamed')}</td>
        <td style="width:26%;padding:6px 8px;border:1px solid #cbd5e1;background:${bg};color:#475569;font-size:9pt;">${escapeHtml(comp.club || 'Independent')}</td>
        <td style="width:41%;padding:6px 8px;border:1px solid #cbd5e1;background:${bg};color:#1e293b;font-size:9pt;">${escapeHtml(formatRegisteredWeightCategory(comp))}</td>
      </tr>
    `;
  }).join('');

  const logoBlock = logoDataUrl
    ? `<img src="${logoDataUrl}" alt="Kyorix" style="height:44px;width:auto;" />`
    : `<div style="font-weight:bold;font-size:11pt;color:#1d4ed8;letter-spacing:1px;">KYORIX SPORT TECHNOLOGY</div>`;

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(tournamentTitle)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page { size: A4 portrait; margin: 14mm 14mm 14mm 14mm; }
  body { font-family: Calibri, Arial, sans-serif; color: #0f172a; background: #ffffff; margin: 0; padding: 0; }
</style>
</head>
<body>
  <table style="width:100%;border-collapse:collapse;border-bottom:2px solid #0f172a;margin-bottom:12pt;">
    <tr>
      <td style="padding:0 0 8pt 0;vertical-align:bottom;">
        <div style="font-size:16pt;font-weight:bold;color:#0f172a;">${escapeHtml(tournamentTitle)}</div>
        <div style="font-size:9.5pt;color:#475569;margin-top:3pt;">
          Competitors Roster • ${escapeHtml(filterSummary)} • ${sorted.length} ${sorted.length === 1 ? 'Athlete' : 'Athletes'} • ${escapeHtml(dateText)}
        </div>
      </td>
      <td style="text-align:right;padding:0 0 8pt 0;vertical-align:middle;">
        ${logoBlock}
      </td>
    </tr>
  </table>
  ${sorted.length > 0 ? `
    <table style="width:100%;border-collapse:collapse;font-family:Calibri,Arial,sans-serif;">
      <thead>
        <tr style="background:#f1f5f9;color:#334155;font-size:8.5pt;text-transform:uppercase;">
          <th style="text-align:center;padding:6px 8px;border:1px solid #cbd5e1;">#</th>
          <th style="text-align:left;padding:6px 8px;border:1px solid #cbd5e1;">Name</th>
          <th style="text-align:left;padding:6px 8px;border:1px solid #cbd5e1;">Academy Name</th>
          <th style="text-align:left;padding:6px 8px;border:1px solid #cbd5e1;">Registered Weight Category</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  ` : '<p style="color:#64748b;">No competitors match the selected filters.</p>'}
  <div style="margin-top:12pt;border-top:1px solid #cbd5e1;padding-top:6pt;font-size:8.5pt;color:#64748b;text-align:center;">
    Kyorix Tournament Manager • Registered Competitors Roster
  </div>
</body>
</html>`;
}

export async function exportCompetitorsWord({
  competitors = [],
  tournamentTitle = 'Official Registered Competitors Roster',
  filterSummary = 'All Registered Athletes',
  filenameLabel = 'competitors_roster',
  logoSrc = null
}) {
  const list = Array.isArray(competitors) ? competitors : [];
  if (list.length === 0) return { count: 0 };

  const logoInfo = await loadImageAsDataUrl(logoSrc);
  const html = buildCompetitorsWordHtml({
    competitors: list,
    tournamentTitle,
    filterSummary,
    logoDataUrl: logoInfo?.dataUrl || null
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(filenameLabel, 'competitors_roster')}_${dateTag}.doc`;
  downloadBlob(`\uFEFF${html}`, filename, 'application/msword;charset=utf-8');
  return { count: list.length, filename };
}
