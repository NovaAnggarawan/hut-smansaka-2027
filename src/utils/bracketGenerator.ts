import type { FutsalTeam, MatchResult } from '../types';

/**
 * Generates a dynamic knockout bracket for any number of teams (default 23 teams).
 * For 23 teams:
 * - Babak Pendahuluan: 14 teams play in 7 matches (M01-M07); 9 teams get BYE to 16 Besar
 * - Babak 16 Besar: 8 matches (M08-M15) -> 9 BYE teams + 7 winners
 * - Perempat Final: 4 matches (M16-M19)
 * - Semifinal: 2 matches (M20-M21)
 * - Perebutan Juara 3: 1 match (M22)
 * - Final: 1 match (M23)
 */
export function generateKnockoutBracket(
  teams: FutsalTeam[],
  options: {
    halfMinutes?: number;
    breakMinutes?: number;
    extraMinutes?: number;
    startDate?: string;
    court?: string;
  } = {}
): Omit<MatchResult, 'updatedAt'>[] {
  const halfMinutes = options.halfMinutes ?? 15;
  const breakMinutes = options.breakMinutes ?? 5;
  const extraMinutes = options.extraMinutes ?? 5;
  const court = options.court ?? 'Lapangan Utama SMAN 1 Tejakula';
  const startDate = options.startDate ?? '2027-08-18';

  const sorted = [...teams].sort((a, b) => (a.drawNumber || 999) - (b.drawNumber || 999));
  const totalTeams = sorted.length;
  if (totalTeams < 2) return [];

  // Target main draw power of 2 (for 23 teams => 16; for 12 teams => 8; for 30 teams => 16)
  let mainSize = 2;
  while (mainSize * 2 <= totalTeams) {
    mainSize *= 2;
  }
  if (mainSize === totalTeams && totalTeams >= 2) {
    // Perfect power of 2, no preliminary round
  }

  const prelimMatchesCount = totalTeams - mainSize; // 23 - 16 = 7
  const prelimTeamCount = prelimMatchesCount * 2; // 14
  const byeCount = mainSize - prelimMatchesCount; // 16 - 7 = 9

  // Separate explicit BYEs first up to byeCount, fill remaining by drawNumber
  const explicitByes = sorted.filter((t) => t.isBye).slice(0, byeCount);
  const byeIds = new Set(explicitByes.map((t) => t.id));
  const nonByes = sorted.filter((t) => !byeIds.has(t.id));

  while (explicitByes.length < byeCount && nonByes.length > 0) {
    const picked = nonByes.shift()!;
    explicitByes.push(picked);
    byeIds.add(picked.id);
  }

  const prelimTeams = sorted.filter((t) => !byeIds.has(t.id)).slice(0, prelimTeamCount);
  const byeTeams = explicitByes;

  const matches: Omit<MatchResult, 'updatedAt'>[] = [];
  let matchNo = 1;
  const fmtId = (n: number) => `M${String(n).padStart(2, '0')}`;

  // Helper to advance schedule slot cleanly
  const scheduleFor = (idx: number) => {
    const dayOffset = Math.floor(idx / 6);
    const d = new Date(`${startDate}T00:00:00`);
    d.setDate(d.getDate() + dayOffset);
    const dateStr = d.toISOString().slice(0, 10);
    const slotInDay = idx % 6;
    const hour = 8 + slotInDay;
    const min = slotInDay % 2 === 0 ? '00' : '30';
    return {
      scheduledDate: dateStr,
      scheduledTime: `${String(hour).padStart(2, '0')}:${min} WITA`,
    };
  };

  // Pre-allocate IDs for each round so nextMatchId links cleanly
  const roundIds: {
    prelim: string[];
    r16: string[];
    qf: string[];
    sf: string[];
    third: string;
    final: string;
  } = {
    prelim: [],
    r16: [],
    qf: [],
    sf: [],
    third: '',
    final: '',
  };

  let cursor = 1;
  for (let i = 0; i < prelimMatchesCount; i++) roundIds.prelim.push(fmtId(cursor++));
  const r16Count = mainSize >= 16 ? 8 : 0;
  const qfCount = mainSize >= 8 ? 4 : 0;
  const sfCount = mainSize >= 4 ? 2 : 0;

  // Build generic main rounds array
  const mainRoundCount: Array<{ key: MatchResult['round']; label: string; count: number; order: number }> = [];
  if (mainSize === 16) {
    mainRoundCount.push({ key: '16_besar', label: '16 Besar', count: 8, order: 2 });
    mainRoundCount.push({ key: 'perempat_final', label: 'Perempat Final', count: 4, order: 3 });
    mainRoundCount.push({ key: 'semifinal', label: 'Semifinal', count: 2, order: 4 });
  } else if (mainSize === 8) {
    mainRoundCount.push({ key: 'perempat_final', label: 'Perempat Final', count: 4, order: 2 });
    mainRoundCount.push({ key: 'semifinal', label: 'Semifinal', count: 2, order: 3 });
  } else if (mainSize === 4) {
    mainRoundCount.push({ key: 'semifinal', label: 'Semifinal', count: 2, order: 2 });
  } else if (mainSize === 32) {
    mainRoundCount.push({ key: '16_besar', label: '32 Besar', count: 16, order: 2 });
    mainRoundCount.push({ key: '16_besar', label: '16 Besar', count: 8, order: 3 });
    mainRoundCount.push({ key: 'perempat_final', label: 'Perempat Final', count: 4, order: 4 });
    mainRoundCount.push({ key: 'semifinal', label: 'Semifinal', count: 2, order: 5 });
  }

  const mainRoundIds: string[][] = mainRoundCount.map((r) => {
    const ids: string[] = [];
    for (let i = 0; i < r.count; i++) ids.push(fmtId(cursor++));
    return ids;
  });

  if (mainSize >= 4) {
    roundIds.third = fmtId(cursor++);
  }
  roundIds.final = fmtId(cursor++);

  // Suppress unused lint warnings
  void r16Count;
  void qfCount;
  void sfCount;

  // Build slot mapping for first main round (e.g., 16 slots = 8 matches * 2)
  const firstMainSlots: Array<{ team?: FutsalTeam; fromPrelimIdx?: number }> = [];
  let byeCursor = 0;
  let prelimCursor = 0;

  // Distribute BYEs nicely across matches first, pairing prelim winners cleanly
  // For 23 teams: 9 BYEs + 7 prelim winners => 16 slots in 8 R16 matches
  // Match 1: BYE vs BYE, Matches 2-8: BYE vs Winner M01..M07
  const totalSlots = mainSize;
  const slotsA: Array<{ team?: FutsalTeam; fromPrelimIdx?: number }> = [];
  const slotsB: Array<{ team?: FutsalTeam; fromPrelimIdx?: number }> = [];
  const firstMainMatches = totalSlots / 2;

  for (let m = 0; m < firstMainMatches; m++) {
    if (byeCursor < byeTeams.length) {
      slotsA.push({ team: byeTeams[byeCursor++] });
    } else if (prelimCursor < prelimMatchesCount) {
      slotsA.push({ fromPrelimIdx: prelimCursor++ });
    } else {
      slotsA.push({});
    }
  }
  for (let m = 0; m < firstMainMatches; m++) {
    if (byeCursor < byeTeams.length) {
      slotsB.push({ team: byeTeams[byeCursor++] });
    } else if (prelimCursor < prelimMatchesCount) {
      slotsB.push({ fromPrelimIdx: prelimCursor++ });
    } else {
      slotsB.push({});
    }
  }
  for (let m = 0; m < firstMainMatches; m++) {
    firstMainSlots.push(slotsA[m], slotsB[m]);
  }

  // Track where each prelim match feeds into
  const prelimTarget: Record<number, { nextMatchId: string; nextSlot: 'teamA' | 'teamB' }> = {};
  if (mainRoundIds.length > 0) {
    for (let m = 0; m < firstMainMatches; m++) {
      const sA = slotsA[m];
      const sB = slotsB[m];
      if (sA.fromPrelimIdx !== undefined) {
        prelimTarget[sA.fromPrelimIdx] = { nextMatchId: mainRoundIds[0][m], nextSlot: 'teamA' };
      }
      if (sB.fromPrelimIdx !== undefined) {
        prelimTarget[sB.fromPrelimIdx] = { nextMatchId: mainRoundIds[0][m], nextSlot: 'teamB' };
      }
    }
  } else {
    // 3 teams edge case: 1 prelim match feeds directly into final teamB
    if (prelimMatchesCount === 1) {
      prelimTarget[0] = { nextMatchId: roundIds.final, nextSlot: 'teamB' };
    }
  }

  // Create Preliminary matches
  for (let i = 0; i < prelimMatchesCount; i++) {
    const tA = prelimTeams[i * 2];
    const tB = prelimTeams[i * 2 + 1];
    const sched = scheduleFor(matchNo - 1);
    const target = prelimTarget[i];
    matches.push({
      id: roundIds.prelim[i],
      matchNumber: matchNo++,
      round: 'pendahuluan',
      roundLabel: 'Babak Pendahuluan',
      roundOrder: 1,
      slotInRound: i,
      teamAId: tA?.id ?? '',
      teamAName: tA?.name ?? 'TBD',
      teamAColor: tA?.logoColor ?? '#7B1124',
      teamACode: tA?.logoCode ?? 'TA',
      teamBId: tB?.id ?? '',
      teamBName: tB?.name ?? 'TBD',
      teamBColor: tB?.logoColor ?? '#0F2142',
      teamBCode: tB?.logoCode ?? 'TB',
      scoreA: 0,
      scoreB: 0,
      penaltyA: 0,
      penaltyB: 0,
      winnerId: '',
      winnerName: '',
      status: 'terjadwal',
      period: '1',
      timerSeconds: halfMinutes * 60,
      timerRunning: false,
      timerStartedAtMs: 0,
      halfDurationMinutes: halfMinutes,
      breakDurationMinutes: breakMinutes,
      extraTimeMinutes: extraMinutes,
      scheduledDate: sched.scheduledDate,
      scheduledTime: sched.scheduledTime,
      court,
      nextMatchId: target?.nextMatchId ?? roundIds.final,
      nextSlot: target?.nextSlot ?? 'teamA',
      loserNextMatchId: '',
      loserNextSlot: '',
    });
  }

  // Create Main rounds
  mainRoundCount.forEach((r, rIdx) => {
    const ids = mainRoundIds[rIdx];
    const isLastBeforeFinal = rIdx === mainRoundCount.length - 1;
    const nextIds = isLastBeforeFinal ? [roundIds.final] : mainRoundIds[rIdx + 1];

    ids.forEach((id, slotIdx) => {
      const sched = scheduleFor(matchNo - 1);
      const isFirstMain = rIdx === 0;
      const tA = isFirstMain ? slotsA[slotIdx]?.team : undefined;
      const tB = isFirstMain ? slotsB[slotIdx]?.team : undefined;
      const pA = isFirstMain ? slotsA[slotIdx]?.fromPrelimIdx : undefined;
      const pB = isFirstMain ? slotsB[slotIdx]?.fromPrelimIdx : undefined;

      const nextMatchId = isLastBeforeFinal
        ? roundIds.final
        : nextIds[Math.floor(slotIdx / 2)];
      const nextSlot: 'teamA' | 'teamB' = slotIdx % 2 === 0 ? 'teamA' : 'teamB';

      const loserNextMatchId = r.key === 'semifinal' ? roundIds.third : '';
      const loserNextSlot: 'teamA' | 'teamB' | '' =
        r.key === 'semifinal' ? (slotIdx === 0 ? 'teamA' : 'teamB') : '';

      matches.push({
        id,
        matchNumber: matchNo++,
        round: r.key,
        roundLabel: r.label,
        roundOrder: r.order,
        slotInRound: slotIdx,
        teamAId: tA?.id ?? '',
        teamAName: tA?.name ?? (pA !== undefined ? `Pemenang ${roundIds.prelim[pA]}` : 'TBD'),
        teamAColor: tA?.logoColor ?? '#64748B',
        teamACode: tA?.logoCode ?? (pA !== undefined ? roundIds.prelim[pA] : '??'),
        teamBId: tB?.id ?? '',
        teamBName: tB?.name ?? (pB !== undefined ? `Pemenang ${roundIds.prelim[pB]}` : 'TBD'),
        teamBColor: tB?.logoColor ?? '#64748B',
        teamBCode: tB?.logoCode ?? (pB !== undefined ? roundIds.prelim[pB] : '??'),
        scoreA: 0,
        scoreB: 0,
        penaltyA: 0,
        penaltyB: 0,
        winnerId: '',
        winnerName: '',
        status: 'terjadwal',
        period: '1',
        timerSeconds: halfMinutes * 60,
        timerRunning: false,
        timerStartedAtMs: 0,
        halfDurationMinutes: halfMinutes,
        breakDurationMinutes: breakMinutes,
        extraTimeMinutes: extraMinutes,
        scheduledDate: sched.scheduledDate,
        scheduledTime: sched.scheduledTime,
        court,
        nextMatchId,
        nextSlot,
        loserNextMatchId,
        loserNextSlot,
      });
    });
  });

  // Third place match
  if (mainSize >= 4) {
    const sched = scheduleFor(matchNo - 1);
    matches.push({
      id: roundIds.third,
      matchNumber: matchNo++,
      round: 'juara_3',
      roundLabel: 'Perebutan Juara 3',
      roundOrder: mainRoundCount.length + 2,
      slotInRound: 0,
      teamAId: '',
      teamAName: 'Kalah SF 1',
      teamAColor: '#64748B',
      teamACode: 'SF1',
      teamBId: '',
      teamBName: 'Kalah SF 2',
      teamBColor: '#64748B',
      teamBCode: 'SF2',
      scoreA: 0,
      scoreB: 0,
      penaltyA: 0,
      penaltyB: 0,
      winnerId: '',
      winnerName: '',
      status: 'terjadwal',
      period: '1',
      timerSeconds: halfMinutes * 60,
      timerRunning: false,
      timerStartedAtMs: 0,
      halfDurationMinutes: halfMinutes,
      breakDurationMinutes: breakMinutes,
      extraTimeMinutes: extraMinutes,
      scheduledDate: sched.scheduledDate,
      scheduledTime: sched.scheduledTime,
      court,
      nextMatchId: '',
      nextSlot: '',
      loserNextMatchId: '',
      loserNextSlot: '',
    });
  }

  // Final match
  const finalSched = scheduleFor(matchNo - 1);
  const finalTeamA = mainSize === 2 && byeTeams[0] ? byeTeams[0] : undefined;
  const finalTeamB = mainSize === 2 && byeTeams[1] ? byeTeams[1] : undefined;
  matches.push({
    id: roundIds.final,
    matchNumber: matchNo++,
    round: 'final',
    roundLabel: 'Final',
    roundOrder: mainRoundCount.length + 3,
    slotInRound: 0,
    teamAId: finalTeamA?.id ?? '',
    teamAName: finalTeamA?.name ?? (mainSize >= 4 ? 'Menang SF 1' : 'TBD'),
    teamAColor: finalTeamA?.logoColor ?? '#B8860B',
    teamACode: finalTeamA?.logoCode ?? 'SF1',
    teamBId: finalTeamB?.id ?? '',
    teamBName: finalTeamB?.name ?? (mainSize >= 4 ? 'Menang SF 2' : 'TBD'),
    teamBColor: finalTeamB?.logoColor ?? '#B8860B',
    teamBCode: finalTeamB?.logoCode ?? 'SF2',
    scoreA: 0,
    scoreB: 0,
    penaltyA: 0,
    penaltyB: 0,
    winnerId: '',
    winnerName: '',
    status: 'terjadwal',
    period: '1',
    timerSeconds: halfMinutes * 60,
    timerRunning: false,
    timerStartedAtMs: 0,
    halfDurationMinutes: halfMinutes,
    breakDurationMinutes: breakMinutes,
    extraTimeMinutes: extraMinutes,
    scheduledDate: finalSched.scheduledDate,
    scheduledTime: finalSched.scheduledTime,
    court,
    nextMatchId: '',
    nextSlot: '',
    loserNextMatchId: '',
    loserNextSlot: '',
  });

  return matches;
}

export function formatTimerMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeLiveRemainingSeconds(match: MatchResult, nowMs: number = Date.now()): number {
  if (!match.timerRunning || !match.timerStartedAtMs) {
    return Math.max(0, Math.floor(match.timerSeconds || 0));
  }
  const elapsed = Math.floor((nowMs - match.timerStartedAtMs) / 1000);
  return Math.max(0, Math.floor(match.timerSeconds - elapsed));
}

export function getMatchStatusLabel(status: MatchResult['status']): string {
  switch (status) {
    case 'terjadwal':
      return 'Terjadwal';
    case 'berlangsung':
      return 'Berlangsung';
    case 'istirahat':
      return 'Istirahat';
    case 'perpanjangan':
      return 'Perpanjangan Waktu';
    case 'penalti':
      return 'Adu Penalti';
    case 'selesai':
      return 'Selesai';
    default:
      return status;
  }
}

export function getPeriodLabel(period: MatchResult['period']): string {
  switch (period) {
    case '1':
      return 'Babak 1';
    case '2':
      return 'Babak 2';
    case 'ET1':
      return 'Perpanjangan 1';
    case 'ET2':
      return 'Perpanjangan 2';
    case 'PEN':
      return 'Adu Penalti';
    default:
      return period;
  }
}

export function getElapsedMatchMinute(match: MatchResult, remainingSeconds: number): number {
  const half = Math.max(1, match.halfDurationMinutes || 15);
  const extra = Math.max(1, match.extraTimeMinutes || 5);
  let periodDurationSec = half * 60;
  let baseSec = 0;

  if (match.period === '2') {
    baseSec = half * 60;
  } else if (match.period === 'ET1') {
    periodDurationSec = extra * 60;
    baseSec = half * 2 * 60;
  } else if (match.period === 'ET2') {
    periodDurationSec = extra * 60;
    baseSec = (half * 2 + extra) * 60;
  } else if (match.period === 'PEN') {
    return half * 2 + extra * 2;
  }

  const elapsedInPeriod = Math.max(0, periodDurationSec - remainingSeconds);
  return Math.max(1, Math.ceil((baseSec + elapsedInPeriod) / 60));
}

export interface BracketIntegrityReport {
  valid: boolean;
  teamCount: number;
  matchCount: number;
  expectedMatchCount: number;
  duplicateClasses: string[];
  duplicateTeamSlots: string[];
  issues: string[];
}

export function validateBracketIntegrity(
  teams: FutsalTeam[],
  matches: MatchResult[]
): BracketIntegrityReport {
  const issues: string[] = [];
  const classCount: Record<string, number> = {};
  for (const t of teams) {
    const key = (t.className || '').trim().toUpperCase();
    if (!key) continue;
    classCount[key] = (classCount[key] || 0) + 1;
  }
  const duplicateClasses = Object.entries(classCount)
    .filter(([, count]) => count > 1)
    .map(([cls]) => cls);
  if (duplicateClasses.length > 0) {
    issues.push(`Kelas memiliki lebih dari 1 tim futsal: ${duplicateClasses.join(', ')}.`);
  }

  const duplicateTeamSlots: string[] = [];
  const seenInMatchRound: Record<string, Set<string>> = {};
  for (const m of matches) {
    if (m.teamAId && m.teamBId && m.teamAId === m.teamBId) {
      const label = `Laga #${m.matchNumber} (${m.id}): ${m.teamAName || m.teamAId} melawan diri sendiri`;
      duplicateTeamSlots.push(label);
      issues.push(label);
    }
    if (!seenInMatchRound[m.round]) seenInMatchRound[m.round] = new Set();
    if (m.teamAId) {
      if (seenInMatchRound[m.round].has(m.teamAId)) {
        const label = `Tim ganda di babak ${m.roundLabel}: ${m.teamAName || m.teamAId}`;
        duplicateTeamSlots.push(label);
        issues.push(label);
      } else {
        seenInMatchRound[m.round].add(m.teamAId);
      }
    }
    if (m.teamBId) {
      if (seenInMatchRound[m.round].has(m.teamBId)) {
        const label = `Tim ganda di babak ${m.roundLabel}: ${m.teamBName || m.teamBId}`;
        duplicateTeamSlots.push(label);
        issues.push(label);
      } else {
        seenInMatchRound[m.round].add(m.teamBId);
      }
    }
  }

  // Single-elimination with 3rd place match for N>=4 always has exactly N matches (N-1 + 1).
  const expectedMatchCount = teams.length < 2 ? 0 : teams.length >= 4 ? teams.length : teams.length - 1;
  if (matches.length !== expectedMatchCount) {
    issues.push(`Jumlah laga (${matches.length}) tidak sesuai dengan ${teams.length} tim (seharusnya ${expectedMatchCount} laga).`);
  }

  return {
    valid: issues.length === 0,
    teamCount: teams.length,
    matchCount: matches.length,
    expectedMatchCount,
    duplicateClasses,
    duplicateTeamSlots,
    issues,
  };
}

