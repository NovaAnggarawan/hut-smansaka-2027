import type { JudgingCriteria, Participant, ScoreRecord } from '../types';

export interface ParticipantRecapRow {
  participant: Participant;
  judgeTotals: Record<string, number>;
  judgeCount: number;
  averageScore: number;
  penaltyPoints: number;
  finalScore: number;
  rank: number;
  isTie: boolean;
  awardLabel: string;
}

export interface WeightValidationResult {
  valid: boolean;
  totalWeight: number;
  message: string;
}

export function validateCriteriaWeights(criteria: JudgingCriteria[]): WeightValidationResult {
  if (criteria.length === 0) {
    return { valid: false, totalWeight: 0, message: 'Belum ada kriteria penilaian yang terdaftar.' };
  }
  const hasNegative = criteria.some((c) => !Number.isFinite(c.weight) || c.weight < 0);
  if (hasNegative) {
    return { valid: false, totalWeight: 0, message: 'Terdapat bobot kriteria bernilai negatif atau tidak valid.' };
  }
  const totalWeight = round2(criteria.reduce((sum, c) => sum + Number(c.weight || 0), 0));
  if (Math.abs(totalWeight - 100) > 0.01) {
    return {
      valid: false,
      totalWeight,
      message: `Total bobot kriteria saat ini ${totalWeight}% (wajib tepat 100%).`,
    };
  }
  return { valid: true, totalWeight, message: 'Total bobot tepat 100%.' };
}

export interface ScoreValidationResult {
  valid: boolean;
  value?: number;
  error?: string;
}

export function validateScoreValue(raw: string | number | undefined | null): ScoreValidationResult {
  if (raw === undefined || raw === null) {
    return { valid: false, error: 'Nilai belum diisi.' };
  }
  const str = String(raw).trim();
  if (str === '') {
    return { valid: false, error: 'Nilai tidak boleh kosong.' };
  }
  const num = Number(str.replace(',', '.'));
  if (!Number.isFinite(num)) {
    return { valid: false, error: 'Nilai harus berupa angka yang valid.' };
  }
  if (num < 0 || num > 100) {
    return { valid: false, error: 'Nilai harus berada pada rentang 0 sampai 100.' };
  }
  return { valid: true, value: round2(num) };
}

export function calculateWeightedTotal(
  criteria: JudgingCriteria[],
  values: Record<string, number>
): number {
  if (criteria.length === 0) return 0;
  let totalWeight = 0;
  let sum = 0;
  for (const c of criteria) {
    const raw = Number(values[c.id] ?? 0);
    const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
    sum += (clamped * c.weight) / 100;
    totalWeight += c.weight;
  }
  if (totalWeight > 0 && Math.abs(totalWeight - 100) > 0.01) {
    return round2((sum / totalWeight) * 100);
  }
  return round2(sum);
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function buildParticipantRecap(
  participants: Participant[],
  scores: ScoreRecord[],
  compId: string,
  hasPenalty: boolean
): ParticipantRecapRow[] {
  const compScores = scores.filter((s) => s.competitionId === compId);

  const rows: ParticipantRecapRow[] = participants
    .filter((p) => p.competitionId === compId)
    .map((p) => {
      const pScores = compScores.filter((s) => s.participantId === p.id);
      const judgeTotals: Record<string, number> = {};
      let totalSum = 0;
      for (const s of pScores) {
        judgeTotals[s.judgeId] = round2(s.weightedTotal);
        totalSum += s.weightedTotal;
      }
      const judgeCount = pScores.length;
      const averageScore = judgeCount > 0 ? round2(totalSum / judgeCount) : 0;
      const penaltyPoints = hasPenalty ? round2(p.penaltyPoints || 0) : 0;
      const finalScore = judgeCount > 0 ? round2(Math.max(0, averageScore - penaltyPoints)) : 0;
      return {
        participant: p,
        judgeTotals,
        judgeCount,
        averageScore,
        penaltyPoints,
        finalScore,
        rank: 0,
        isTie: false,
        awardLabel: '',
      };
    });

  // Sort scored participants descending by finalScore, then drawNumber ascending
  rows.sort((a, b) => {
    if (a.judgeCount === 0 && b.judgeCount > 0) return 1;
    if (a.judgeCount > 0 && b.judgeCount === 0) return -1;
    if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore;
    return (a.participant.drawNumber || 999) - (b.participant.drawNumber || 999);
  });

  // Detect ties & compute competition ranking
  const scoreFreq: Record<string, number> = {};
  for (const r of rows) {
    if (r.judgeCount > 0) {
      const key = r.finalScore.toFixed(2);
      scoreFreq[key] = (scoreFreq[key] || 0) + 1;
    }
  }

  let currentRank = 0;
  let lastScore: number | null = null;
  rows.forEach((r, idx) => {
    if (r.judgeCount === 0) {
      r.rank = 0;
      r.isTie = false;
      r.awardLabel = 'Belum Dinilai';
      return;
    }
    const key = r.finalScore.toFixed(2);
    r.isTie = scoreFreq[key] > 1;
    if (lastScore === null || r.finalScore !== lastScore) {
      currentRank = idx + 1;
      lastScore = r.finalScore;
    }
    r.rank = currentRank;
    if (r.participant.award) {
      r.awardLabel = r.participant.award;
    } else if (r.rank === 1) {
      r.awardLabel = r.isTie ? 'Seri (Tinjau Juri)' : 'Juara 1';
    } else if (r.rank === 2) {
      r.awardLabel = r.isTie ? 'Seri (Tinjau Juri)' : 'Juara 2';
    } else if (r.rank === 3) {
      r.awardLabel = r.isTie ? 'Seri (Tinjau Juri)' : 'Juara 3';
    } else if (r.rank === 4) {
      r.awardLabel = 'Harapan 1';
    } else {
      r.awardLabel = `Peringkat ${r.rank}`;
    }
  });

  return rows;
}

export function getCompStatusLabel(status: string): string {
  switch (status) {
    case 'belum_dimulai':
      return 'Belum Dimulai';
    case 'berlangsung':
      return 'Sedang Berlangsung';
    case 'selesai':
      return 'Selesai';
    case 'terjadwal':
      return 'Terjadwal';
    default:
      return status;
  }
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getCerdasTotal(p: Participant): number {
  return (p.scorePenyisihan || 0) + (p.scoreSemifinal || 0) + (p.scoreFinal || 0);
}

export interface ClassStandingRow {
  classRoom: { id: string; name: string; grade: string };
  juara1: number;
  juara2: number;
  juara3: number;
  totalMedals: number;
  totalPoints: number;
  rank: number;
  isTie: boolean;
  awardsDetail: string[];
}

export function extractClassNameFromLabel(label: string, classes: Array<{ id: string; name: string }>): string | null {
  if (!label) return null;
  const upper = label.toUpperCase();
  // Match longer names first (e.g. XII-1 before XI-1 and X-1)
  const sorted = [...classes].sort((a, b) => b.name.length - a.name.length);
  for (const c of sorted) {
    const regex = new RegExp(`(^|[^A-Z0-9])${c.name.toUpperCase().replace('-', '[-\\s]?')}($|[^A-Z0-9])`);
    if (regex.test(upper)) return c.id;
  }
  return null;
}

export function buildClassStandings(
  classes: Array<{ id: string; name: string; grade: string }>,
  winners: Array<{
    competitionName: string;
    juara1: string;
    juara2: string;
    juara3: string;
    juara1ClassId?: string;
    juara2ClassId?: string;
    juara3ClassId?: string;
    isOfficial: boolean;
  }>,
  points: { j1: number; j2: number; j3: number } = { j1: 5, j2: 3, j3: 1 }
): ClassStandingRow[] {
  const map = new Map<string, ClassStandingRow>();
  for (const c of classes) {
    map.set(c.id, {
      classRoom: c,
      juara1: 0,
      juara2: 0,
      juara3: 0,
      totalMedals: 0,
      totalPoints: 0,
      rank: 0,
      isTie: false,
      awardsDetail: [],
    });
  }

  for (const w of winners) {
    if (!w.isOfficial) continue;
    const j1Id = w.juara1ClassId && map.has(w.juara1ClassId)
      ? w.juara1ClassId
      : extractClassNameFromLabel(w.juara1, classes);
    const j2Id = w.juara2ClassId && map.has(w.juara2ClassId)
      ? w.juara2ClassId
      : extractClassNameFromLabel(w.juara2, classes);
    const j3Id = w.juara3ClassId && map.has(w.juara3ClassId)
      ? w.juara3ClassId
      : extractClassNameFromLabel(w.juara3, classes);

    if (j1Id && map.has(j1Id)) {
      const row = map.get(j1Id)!;
      row.juara1 += 1;
      row.totalMedals += 1;
      row.totalPoints += points.j1;
      row.awardsDetail.push(`Juara 1 ${w.competitionName}`);
    }
    if (j2Id && map.has(j2Id)) {
      const row = map.get(j2Id)!;
      row.juara2 += 1;
      row.totalMedals += 1;
      row.totalPoints += points.j2;
      row.awardsDetail.push(`Juara 2 ${w.competitionName}`);
    }
    if (j3Id && map.has(j3Id)) {
      const row = map.get(j3Id)!;
      row.juara3 += 1;
      row.totalMedals += 1;
      row.totalPoints += points.j3;
      row.awardsDetail.push(`Juara 3 ${w.competitionName}`);
    }
  }

  const rows = Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.juara1 !== a.juara1) return b.juara1 - a.juara1;
    if (b.juara2 !== a.juara2) return b.juara2 - a.juara2;
    if (b.juara3 !== a.juara3) return b.juara3 - a.juara3;
    return a.classRoom.name.localeCompare(b.classRoom.name);
  });

  const keyOf = (r: ClassStandingRow) => `${r.totalPoints}-${r.juara1}-${r.juara2}-${r.juara3}`;
  const freq: Record<string, number> = {};
  for (const r of rows) {
    const k = keyOf(r);
    freq[k] = (freq[k] || 0) + 1;
  }

  let currentRank = 0;
  let lastKey = '';
  rows.forEach((r, idx) => {
    const k = keyOf(r);
    if (r.totalPoints === 0 && r.totalMedals === 0) {
      r.rank = idx + 1;
      r.isTie = false;
      return;
    }
    r.isTie = freq[k] > 1;
    if (k !== lastKey) {
      currentRank = idx + 1;
      lastKey = k;
    }
    r.rank = currentRank;
  });

  return rows;
}

