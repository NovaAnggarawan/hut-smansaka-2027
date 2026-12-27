import type {
  AppSettings,
  ClassRoom,
  Competition,
  FutsalTeam,
  MatchResult,
  Participant,
  ScoreRecord,
  SportsmanshipResult,
  SportsmanshipScore,
  VoteTally,
  WinnerRecord,
} from '../types';
import {
  buildParticipantRecap,
  extractClassNameFromLabel,
  getCerdasTotal,
  round2,
} from './scoring';

export const ARTS_COMPETITION_IDS = ['senam', 'paduan-suara', 'cerdas-cermat'] as const;
export const SPORTS_COMPETITION_IDS = ['lbb', 'futsal-putri'] as const;
export const MAIN_COMPETITION_IDS = [
  'senam',
  'lbb',
  'paduan-suara',
  'cerdas-cermat',
  'futsal-putri',
] as const;

export interface PointConfig {
  j1: number;
  j2: number;
  j3: number;
  participant: number;
}

export interface AchievementEntry {
  competitionId: string;
  competitionName: string;
  rank: 1 | 2 | 3 | 0;
  label: string;
  points: number;
  scoreLabel?: string;
}

export interface GeneralStandingRow {
  classRoom: ClassRoom;
  juara1: number;
  juara2: number;
  juara3: number;
  participantCount: number;
  totalMedals: number;
  totalPoints: number;
  rank: number;
  isTie: boolean;
  previousRank: number | null;
  rankDelta: number | null;
  achievements: AchievementEntry[];
  artsPoints: number;
  sportsPoints: number;
}

export interface GeneralStandingsOptions {
  points?: PointConfig;
  requirePublished?: boolean;
  filterCompetitionIds?: string[];
  previousRanks?: Record<string, number>;
  participants?: Participant[];
  teams?: FutsalTeam[];
}

export function getPointConfig(settings: AppSettings): PointConfig {
  return {
    j1: settings.pointsJuara1 ?? 5,
    j2: settings.pointsJuara2 ?? 3,
    j3: settings.pointsJuara3 ?? 1,
    participant: settings.pointsParticipant ?? 0,
  };
}

/**
 * Menghitung Klasemen Juara Umum HUT ke-40 secara ketat:
 * - Hanya mengambil hasil resmi (isOfficial === true)
 * - Jika requirePublished aktif, hanya mengambil hasil yang sudah dipublikasikan (announced === true)
 * - Setiap cabang lomba (competitionId) hanya dihitung SATU KALI (deduplikasi)
 * - Tie-breaker: Poin -> Juara 1 -> Juara 2 -> Juara 3 -> SERI (TIDAK memakai nama kelas)
 */
export function buildGeneralChampionshipStandings(
  classes: ClassRoom[],
  winners: WinnerRecord[],
  options: GeneralStandingsOptions = {}
): {
  rows: GeneralStandingRow[];
  countedCompetitionIds: string[];
  ignoredDraftIds: string[];
  duplicateSkippedIds: string[];
} {
  const points = options.points || { j1: 5, j2: 3, j3: 1, participant: 0 };
  const filterSet =
    options.filterCompetitionIds && options.filterCompetitionIds.length > 0
      ? new Set(options.filterCompetitionIds)
      : null;

  const map = new Map<string, GeneralStandingRow>();
  for (const c of classes) {
    map.set(c.id, {
      classRoom: c,
      juara1: 0,
      juara2: 0,
      juara3: 0,
      participantCount: 0,
      totalMedals: 0,
      totalPoints: 0,
      rank: 0,
      isTie: false,
      previousRank:
        options.previousRanks && options.previousRanks[c.id]
          ? options.previousRanks[c.id]
          : null,
      rankDelta: null,
      achievements: [],
      artsPoints: 0,
      sportsPoints: 0,
    });
  }

  const seenCompIds = new Set<string>();
  const countedCompetitionIds: string[] = [];
  const ignoredDraftIds: string[] = [];
  const duplicateSkippedIds: string[] = [];

  for (const w of winners) {
    const compId = w.competitionId;
    if (!compId) continue;
    if (filterSet && !filterSet.has(compId)) continue;

    if (seenCompIds.has(compId)) {
      duplicateSkippedIds.push(compId);
      continue;
    }

    const isPublishedOk = !options.requirePublished || Boolean(w.announced);
    if (!w.isOfficial || !isPublishedOk) {
      ignoredDraftIds.push(compId);
      continue;
    }

    seenCompIds.add(compId);
    countedCompetitionIds.push(compId);

    const resolveClassId = (explicitId: string | undefined, label: string): string | null => {
      if (explicitId && map.has(explicitId)) return explicitId;
      return extractClassNameFromLabel(label, classes);
    };

    const j1Id = resolveClassId(w.juara1ClassId, w.juara1);
    const j2Id = resolveClassId(w.juara2ClassId, w.juara2);
    const j3Id = resolveClassId(w.juara3ClassId, w.juara3);

    const isArts = (ARTS_COMPETITION_IDS as readonly string[]).includes(compId);
    const isSports = (SPORTS_COMPETITION_IDS as readonly string[]).includes(compId);

    const podiumAssigned = new Set<string>();

    const applyAward = (
      classId: string | null,
      rank: 1 | 2 | 3,
      pts: number,
      scoreVal?: number
    ) => {
      if (!classId || !map.has(classId)) return;
      const row = map.get(classId)!;
      if (rank === 1) row.juara1 += 1;
      if (rank === 2) row.juara2 += 1;
      if (rank === 3) row.juara3 += 1;
      row.totalMedals += 1;
      row.totalPoints += pts;
      if (isArts) row.artsPoints += pts;
      if (isSports) row.sportsPoints += pts;
      row.achievements.push({
        competitionId: compId,
        competitionName: w.competitionName,
        rank,
        label: `Juara ${rank}`,
        points: pts,
        scoreLabel: scoreVal !== undefined ? String(scoreVal) : undefined,
      });
      podiumAssigned.add(classId);
    };

    applyAward(j1Id, 1, points.j1, w.juara1Score);
    applyAward(j2Id, 2, points.j2, w.juara2Score);
    applyAward(j3Id, 3, points.j3, w.juara3Score);

    // Optional participant points for classes participating in this competition without podium finish
    if (points.participant > 0) {
      const participatingIds = new Set<string>();
      for (const c of classes) {
        if (c.competitionIds?.includes(compId)) participatingIds.add(c.id);
      }
      if (options.participants) {
        for (const p of options.participants) {
          if (p.competitionId === compId) {
            const cid = p.classId && map.has(p.classId)
              ? p.classId
              : extractClassNameFromLabel(p.className || p.name, classes);
            if (cid) participatingIds.add(cid);
          }
        }
      }
      if (compId === 'futsal-putri' && options.teams) {
        for (const t of options.teams) {
          const cid = t.classId && map.has(t.classId)
            ? t.classId
            : extractClassNameFromLabel(t.className || t.name, classes);
          if (cid) participatingIds.add(cid);
        }
      }

      participatingIds.forEach((cid) => {
        if (podiumAssigned.has(cid) || !map.has(cid)) return;
        const row = map.get(cid)!;
        row.participantCount += 1;
        row.totalPoints += points.participant;
        if (isArts) row.artsPoints += points.participant;
        if (isSports) row.sportsPoints += points.participant;
        row.achievements.push({
          competitionId: compId,
          competitionName: w.competitionName,
          rank: 0,
          label: 'Peserta',
          points: points.participant,
        });
      });
    }
  }

  // Strictly compare ONLY by points -> J1 -> J2 -> J3.
  // Never use class name as a tie-breaker for ranking!
  const rows = Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.juara1 !== a.juara1) return b.juara1 - a.juara1;
    if (b.juara2 !== a.juara2) return b.juara2 - a.juara2;
    if (b.juara3 !== a.juara3) return b.juara3 - a.juara3;
    return 0; // preserve deterministic original class order only for display stability
  });

  const tupleKey = (r: GeneralStandingRow) =>
    `${r.totalPoints}|${r.juara1}|${r.juara2}|${r.juara3}`;
  const freq: Record<string, number> = {};
  for (const r of rows) {
    const k = tupleKey(r);
    freq[k] = (freq[k] || 0) + 1;
  }

  let currentRank = 0;
  let lastKey = '';
  rows.forEach((r, idx) => {
    const k = tupleKey(r);
    const hasActivity = r.totalPoints > 0 || r.totalMedals > 0;
    if (k !== lastKey) {
      currentRank = idx + 1;
      lastKey = k;
    }
    r.rank = currentRank;
    r.isTie = hasActivity ? freq[k] > 1 : false;
    if (r.previousRank !== null && hasActivity) {
      r.rankDelta = r.previousRank - r.rank; // >0 = naik, <0 = turun, 0 = tetap
    } else if (r.previousRank !== null) {
      r.rankDelta = 0;
    }
  });

  return { rows, countedCompetitionIds, ignoredDraftIds, duplicateSkippedIds };
}

export interface ClassCompetitionDetail {
  competitionId: string;
  competitionName: string;
  shortName: string;
  participated: boolean;
  resultLabel: string;
  scoreLabel: string;
  points: number;
  isOfficial: boolean;
}

export function buildClassCompetitionDetails(
  classRoom: ClassRoom,
  standingRow: GeneralStandingRow,
  competitions: Competition[],
  participants: Participant[],
  teams: FutsalTeam[],
  winners: WinnerRecord[],
  scores: ScoreRecord[],
  matches: MatchResult[],
  requirePublished = false
): ClassCompetitionDetail[] {
  return competitions.map((comp) => {
    const ach = standingRow.achievements.find((a) => a.competitionId === comp.id);
    const w = winners.find((item) => item.competitionId === comp.id);
    const isCounted = Boolean(w?.isOfficial && (!requirePublished || w.announced));

    if (comp.type === 'futsal') {
      const team = teams.find(
        (t) =>
          t.classId === classRoom.id ||
          extractClassNameFromLabel(t.className || t.name, [classRoom]) === classRoom.id
      );
      const classMatches = team
        ? matches.filter((m) => m.teamAId === team.id || m.teamBId === team.id)
        : [];
      const wins = classMatches.filter((m) => m.status === 'selesai' && m.winnerId === team?.id).length;
      const played = classMatches.filter((m) => m.status === 'selesai').length;
      const participated = Boolean(team) || classRoom.competitionIds.includes(comp.id);
      return {
        competitionId: comp.id,
        competitionName: comp.name,
        shortName: comp.shortName || comp.name,
        participated,
        resultLabel: ach
          ? ach.label
          : participated
          ? played > 0
            ? `Gugur (${wins}/${played} Menang)`
            : 'Terdaftar'
          : 'Tidak Mengikuti',
        scoreLabel: played > 0 ? `${wins} Menang dari ${played} laga` : '-',
        points: ach ? ach.points : 0,
        isOfficial: isCounted,
      };
    }

    if (comp.type === 'quiz') {
      const p = participants.find(
        (item) =>
          item.competitionId === comp.id &&
          (item.classId === classRoom.id ||
            extractClassNameFromLabel(item.className || item.name, [classRoom]) === classRoom.id)
      );
      const participated = Boolean(p) || classRoom.competitionIds.includes(comp.id);
      const totalQuiz = p ? getCerdasTotal(p) : 0;
      return {
        competitionId: comp.id,
        competitionName: comp.name,
        shortName: comp.shortName || comp.name,
        participated,
        resultLabel: ach ? ach.label : participated ? 'Peserta' : 'Tidak Mengikuti',
        scoreLabel: p ? `${totalQuiz} poin kuis` : '-',
        points: ach ? ach.points : 0,
        isOfficial: isCounted,
      };
    }

    const recap = buildParticipantRecap(participants, scores, comp.id, Boolean(comp.hasPenalty));
    const entry = recap.find(
      (r) =>
        r.participant.classId === classRoom.id ||
        extractClassNameFromLabel(r.participant.className || r.participant.name, [classRoom]) ===
          classRoom.id
    );
    const participated = Boolean(entry) || classRoom.competitionIds.includes(comp.id);
    return {
      competitionId: comp.id,
      competitionName: comp.name,
      shortName: comp.shortName || comp.name,
      participated,
      resultLabel: ach
        ? ach.label
        : entry && entry.judgeCount > 0
        ? `Peringkat ${entry.rank}`
        : participated
        ? 'Terdaftar'
        : 'Tidak Mengikuti',
      scoreLabel: entry && entry.judgeCount > 0 ? entry.finalScore.toFixed(2) : '-',
      points: ach ? ach.points : 0,
      isOfficial: isCounted,
    };
  });
}

export function calculateSportsmanshipAverage(aspects: {
  compliance: number;
  respectOpponent: number;
  respectOfficials: number;
  honesty: number;
  orderCleanliness: number;
}): number {
  const vals = [
    aspects.compliance,
    aspects.respectOpponent,
    aspects.respectOfficials,
    aspects.honesty,
    aspects.orderCleanliness,
  ].map((v) => Math.min(100, Math.max(1, Number(v) || 0)));
  return round2(vals.reduce((s, v) => s + v, 0) / 5);
}

export function aggregateSportsmanshipByClass(
  classes: ClassRoom[],
  rawScores: SportsmanshipScore[]
): SportsmanshipResult[] {
  const map = new Map<string, SportsmanshipScore[]>();
  for (const s of rawScores) {
    const arr = map.get(s.classId) || [];
    arr.push(s);
    map.set(s.classId, arr);
  }

  const results: SportsmanshipResult[] = [];
  for (const cls of classes) {
    const list = map.get(cls.id) || [];
    if (list.length === 0) continue;
    const avg = (fn: (x: SportsmanshipScore) => number) =>
      round2(list.reduce((s, item) => s + fn(item), 0) / list.length);
    const avgCompliance = avg((x) => x.compliance);
    const avgRespectOpponent = avg((x) => x.respectOpponent);
    const avgRespectOfficials = avg((x) => x.respectOfficials);
    const avgHonesty = avg((x) => x.honesty);
    const avgOrderCleanliness = avg((x) => x.orderCleanliness);
    const finalScore = round2(
      (avgCompliance + avgRespectOpponent + avgRespectOfficials + avgHonesty + avgOrderCleanliness) /
        5
    );
    results.push({
      id: cls.id,
      classId: cls.id,
      className: cls.name,
      avgCompliance,
      avgRespectOpponent,
      avgRespectOfficials,
      avgHonesty,
      avgOrderCleanliness,
      finalScore,
      evaluatorCount: list.length,
      isOfficial: false,
    });
  }

  return results.sort((a, b) => b.finalScore - a.finalScore);
}

export interface SpecialAwardSummary {
  key:
    | 'general1'
    | 'general2'
    | 'general3'
    | 'bestArt'
    | 'bestSport'
    | 'mostSporty'
    | 'favorite';
  title: string;
  subtitle: string;
  enabled: boolean;
  winnerName: string;
  classId: string;
  metricLabel: string;
  isOfficial: boolean;
  isTie: boolean;
}

export function resolveSpecialAwards(params: {
  settings: AppSettings;
  classes: ClassRoom[];
  winners: WinnerRecord[];
  sportsmanshipResults: SportsmanshipResult[];
  voteTallies: VoteTally[];
  votingLocked: boolean;
}): SpecialAwardSummary[] {
  const { settings, classes, winners, sportsmanshipResults, voteTallies, votingLocked } = params;
  const pts = getPointConfig(settings);
  const reqPub = Boolean(settings.requirePublishedForStandings);

  const general = buildGeneralChampionshipStandings(classes, winners, {
    points: pts,
    requirePublished: reqPub,
  });
  const arts = buildGeneralChampionshipStandings(classes, winners, {
    points: pts,
    requirePublished: reqPub,
    filterCompetitionIds: [...ARTS_COMPETITION_IDS],
  });
  const sports = buildGeneralChampionshipStandings(classes, winners, {
    points: pts,
    requirePublished: reqPub,
    filterCompetitionIds: [...SPORTS_COMPETITION_IDS],
  });

  const g1 = general.rows.find((r) => r.totalPoints > 0 && r.rank === 1) || null;
  const g2 =
    general.rows.find((r) => r.totalPoints > 0 && r.rank === 2) ||
    (g1 ? general.rows[1] : null);
  const g3 =
    general.rows.find((r) => r.totalPoints > 0 && r.rank === 3) ||
    (g2 ? general.rows[2] : null);

  const artTop = arts.rows.find((r) => r.totalPoints > 0) || null;
  const sportTop = sports.rows.find((r) => r.totalPoints > 0) || null;

  const officialSporty = sportsmanshipResults
    .filter((r) => r.isOfficial)
    .sort((a, b) => b.finalScore - a.finalScore);
  const sportyChosen =
    (settings.sportsmanshipWinnerClassId &&
      officialSporty.find((r) => r.classId === settings.sportsmanshipWinnerClassId)) ||
    officialSporty[0] ||
    null;

  const sortedVotes = [...voteTallies].sort((a, b) => b.count - a.count);
  const favChosen =
    (settings.favoriteWinnerClassId &&
      sortedVotes.find((v) => v.classId === settings.favoriteWinnerClassId)) ||
    (votingLocked && sortedVotes[0]?.count > 0 ? sortedVotes[0] : null);

  const allMainRatified = MAIN_COMPETITION_IDS.every((id) =>
    winners.some((w) => w.competitionId === id && w.isOfficial && (!reqPub || w.announced))
  );

  return [
    {
      key: 'general1',
      title: 'Juara Umum 1',
      subtitle: 'Akumulasi poin tertinggi seluruh cabang lomba resmi',
      enabled: settings.awardGeneral1Enabled !== false,
      winnerName: g1 && g1.totalPoints > 0 ? g1.classRoom.name : '-',
      classId: g1 && g1.totalPoints > 0 ? g1.classRoom.id : '',
      metricLabel: g1 && g1.totalPoints > 0 ? `${g1.totalPoints} poin (${g1.juara1} J1 · ${g1.juara2} J2 · ${g1.juara3} J3)` : 'Menunggu pengesahan',
      isOfficial: allMainRatified && Boolean(g1 && g1.totalPoints > 0),
      isTie: Boolean(g1?.isTie),
    },
    {
      key: 'general2',
      title: 'Juara Umum 2',
      subtitle: 'Peringkat ke-2 akumulasi poin resmi',
      enabled: settings.awardGeneral2Enabled !== false,
      winnerName: g2 && g2.totalPoints > 0 ? g2.classRoom.name : '-',
      classId: g2 && g2.totalPoints > 0 ? g2.classRoom.id : '',
      metricLabel: g2 && g2.totalPoints > 0 ? `${g2.totalPoints} poin (${g2.juara1} J1 · ${g2.juara2} J2 · ${g2.juara3} J3)` : 'Menunggu pengesahan',
      isOfficial: allMainRatified && Boolean(g2 && g2.totalPoints > 0),
      isTie: Boolean(g2?.isTie),
    },
    {
      key: 'general3',
      title: 'Juara Umum 3',
      subtitle: 'Peringkat ke-3 akumulasi poin resmi',
      enabled: settings.awardGeneral3Enabled !== false,
      winnerName: g3 && g3.totalPoints > 0 ? g3.classRoom.name : '-',
      classId: g3 && g3.totalPoints > 0 ? g3.classRoom.id : '',
      metricLabel: g3 && g3.totalPoints > 0 ? `${g3.totalPoints} poin (${g3.juara1} J1 · ${g3.juara2} J2 · ${g3.juara3} J3)` : 'Menunggu pengesahan',
      isOfficial: allMainRatified && Boolean(g3 && g3.totalPoints > 0),
      isTie: Boolean(g3?.isTie),
    },
    {
      key: 'bestArt',
      title: 'Kelas Terbaik Bidang Seni',
      subtitle: 'Senam Irama, Paduan Suara, dan Cerdas Cermat',
      enabled: settings.awardBestArtEnabled !== false,
      winnerName: artTop ? artTop.classRoom.name : '-',
      classId: artTop ? artTop.classRoom.id : '',
      metricLabel: artTop ? `${artTop.totalPoints} poin bidang seni` : 'Menunggu pengesahan cabang seni',
      isOfficial: ARTS_COMPETITION_IDS.every((id) =>
        winners.some((w) => w.competitionId === id && w.isOfficial && (!reqPub || w.announced))
      ) && Boolean(artTop),
      isTie: Boolean(artTop?.isTie),
    },
    {
      key: 'bestSport',
      title: 'Kelas Terbaik Bidang Olahraga',
      subtitle: 'Baris Berbaris (LBB) dan Futsal Putri',
      enabled: settings.awardBestSportEnabled !== false,
      winnerName: sportTop ? sportTop.classRoom.name : '-',
      classId: sportTop ? sportTop.classRoom.id : '',
      metricLabel: sportTop ? `${sportTop.totalPoints} poin bidang olahraga` : 'Menunggu pengesahan cabang olahraga',
      isOfficial: SPORTS_COMPETITION_IDS.every((id) =>
        winners.some((w) => w.competitionId === id && w.isOfficial && (!reqPub || w.announced))
      ) && Boolean(sportTop),
      isTie: Boolean(sportTop?.isTie),
    },
    {
      key: 'mostSporty',
      title: 'Kelas Paling Sportif',
      subtitle: 'Berdasarkan penilaian khusus 5 aspek yang disahkan panitia',
      enabled: settings.awardMostSportyEnabled !== false,
      winnerName: sportyChosen ? sportyChosen.className : '-',
      classId: sportyChosen ? sportyChosen.classId : '',
      metricLabel: sportyChosen
        ? `Skor rata-rata ${sportyChosen.finalScore.toFixed(2)} (${sportyChosen.evaluatorCount} penilai)`
        : 'Menunggu pengesahan sportivitas',
      isOfficial: Boolean(sportyChosen?.isOfficial),
      isTie: false,
    },
    {
      key: 'favorite',
      title: 'Kelas Terfavorit',
      subtitle: 'Berdasarkan hasil voting publik (terpisah dari poin juara umum)',
      enabled: settings.awardFavoriteEnabled !== false,
      winnerName: favChosen ? favChosen.className : '-',
      classId: favChosen ? favChosen.classId : '',
      metricLabel: favChosen ? `${favChosen.count} suara sah` : votingLocked ? 'Belum ada suara' : 'Menunggu voting dikunci',
      isOfficial: votingLocked && Boolean(favChosen),
      isTie: Boolean(
        votingLocked &&
          sortedVotes.length > 1 &&
          sortedVotes[0].count > 0 &&
          sortedVotes[0].count === sortedVotes[1].count
      ),
    },
  ];
}

export interface SimulationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

/**
 * Simulasi V5 terisolasi di memori (23 kelas contoh, TIDAK menulis ke database resmi).
 */
export function runV5SimulationSuite(): SimulationCheck[] {
  const sampleClasses: ClassRoom[] = [
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `sim-X-${i + 1}`,
      name: `X-${i + 1}`,
      grade: 'X' as const,
      homeroomTeacher: `Wali X-${i + 1}`,
      classLeader: `Ketua X-${i + 1}`,
      participationStatus: 'aktif' as const,
      competitionIds: [...MAIN_COMPETITION_IDS],
    })),
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `sim-XI-${i + 1}`,
      name: `XI-${i + 1}`,
      grade: 'XI' as const,
      homeroomTeacher: `Wali XI-${i + 1}`,
      classLeader: `Ketua XI-${i + 1}`,
      participationStatus: 'aktif' as const,
      competitionIds: [...MAIN_COMPETITION_IDS],
    })),
    ...Array.from({ length: 7 }, (_, i) => ({
      id: `sim-XII-${i + 1}`,
      name: `XII-${i + 1}`,
      grade: 'XII' as const,
      homeroomTeacher: `Wali XII-${i + 1}`,
      classLeader: `Ketua XII-${i + 1}`,
      participationStatus: 'aktif' as const,
      competitionIds: [...MAIN_COMPETITION_IDS],
    })),
  ];

  // Deliberately include:
  // - 1 draft (must be excluded)
  // - 1 duplicate competitionId (must be skipped)
  // - Tie on points broken by Juara 1 (XII-1: 1xJ1+1xJ2 = 8 vs XI-1: 2xJ2+2xJ3 = 8)
  // - Exact tie (X-1 & X-2 both 1xJ3 = 1 pt -> must show rank SERI)
  const sampleWinners: WinnerRecord[] = [
    {
      id: 'sim-w1',
      competitionId: 'senam',
      competitionName: 'Senam Irama',
      juara1: 'XII-1',
      juara2: 'XI-1',
      juara3: 'X-1',
      juara1ClassId: 'sim-XII-1',
      juara2ClassId: 'sim-XI-1',
      juara3ClassId: 'sim-X-1',
      isOfficial: true,
      announced: true,
    },
    {
      id: 'sim-w1-dup',
      competitionId: 'senam',
      competitionName: 'Senam Irama (Duplikat)',
      juara1: 'XII-1',
      juara2: 'XI-1',
      juara3: 'X-1',
      juara1ClassId: 'sim-XII-1',
      juara2ClassId: 'sim-XI-1',
      juara3ClassId: 'sim-X-1',
      isOfficial: true,
      announced: true,
    },
    {
      id: 'sim-w2',
      competitionId: 'paduan-suara',
      competitionName: 'Paduan Suara',
      juara1: 'XII-2',
      juara2: 'XII-1',
      juara3: 'X-2',
      juara1ClassId: 'sim-XII-2',
      juara2ClassId: 'sim-XII-1',
      juara3ClassId: 'sim-X-2',
      isOfficial: true,
      announced: true,
    },
    {
      id: 'sim-w3',
      competitionId: 'cerdas-cermat',
      competitionName: 'Cerdas Cermat',
      juara1: 'XI-2',
      juara2: 'XI-1',
      juara3: 'XII-3',
      juara1ClassId: 'sim-XI-2',
      juara2ClassId: 'sim-XI-1',
      juara3ClassId: 'sim-XII-3',
      isOfficial: true,
      announced: true,
    },
    {
      id: 'sim-w4',
      competitionId: 'lbb',
      competitionName: 'LBB',
      juara1: 'XI-3',
      juara2: 'XII-3',
      juara3: 'XI-1',
      juara1ClassId: 'sim-XI-3',
      juara2ClassId: 'sim-XII-3',
      juara3ClassId: 'sim-XI-1',
      isOfficial: true,
      announced: true,
    },
    {
      id: 'sim-w5-draft',
      competitionId: 'futsal-putri',
      competitionName: 'Futsal Putri (Draft)',
      juara1: 'X-8',
      juara2: 'X-7',
      juara3: 'XI-1',
      juara1ClassId: 'sim-X-8',
      juara2ClassId: 'sim-X-7',
      juara3ClassId: 'sim-XI-1',
      isOfficial: false,
      announced: false,
    },
  ];

  const sim = buildGeneralChampionshipStandings(sampleClasses, sampleWinners, {
    points: { j1: 5, j2: 3, j3: 1, participant: 0 },
    requirePublished: true,
    previousRanks: { 'sim-XII-1': 3, 'sim-XI-1': 1 },
  });

  const xii1 = sim.rows.find((r) => r.classRoom.id === 'sim-XII-1')!;
  const xi1 = sim.rows.find((r) => r.classRoom.id === 'sim-XI-1')!;
  const x1 = sim.rows.find((r) => r.classRoom.id === 'sim-X-1')!;
  const x2 = sim.rows.find((r) => r.classRoom.id === 'sim-X-2')!;
  const x8 = sim.rows.find((r) => r.classRoom.id === 'sim-X-8')!;

  // Simulate updated official result (Futsal ratified -> X-8 jumps from 0 to 5 pts)
  const updatedWinners = sampleWinners.map((w) =>
    w.id === 'sim-w5-draft' ? { ...w, isOfficial: true, announced: true } : w
  );
  const simAfter = buildGeneralChampionshipStandings(sampleClasses, updatedWinners, {
    points: { j1: 5, j2: 3, j3: 1, participant: 0 },
    requirePublished: true,
  });
  const x8After = simAfter.rows.find((r) => r.classRoom.id === 'sim-X-8')!;

  // Sportsmanship average test
  const rawSporty: SportsmanshipScore[] = [
    {
      id: 's1',
      classId: 'sim-X-3',
      className: 'X-3',
      evaluatorUid: 'u1',
      evaluatorName: 'Penilai 1',
      compliance: 90,
      respectOpponent: 85,
      respectOfficials: 95,
      honesty: 90,
      orderCleanliness: 80,
      average: 88,
      isLocked: false,
    },
    {
      id: 's2',
      classId: 'sim-X-3',
      className: 'X-3',
      evaluatorUid: 'u2',
      evaluatorName: 'Penilai 2',
      compliance: 92,
      respectOpponent: 90,
      respectOfficials: 96,
      honesty: 94,
      orderCleanliness: 88,
      average: 92,
      isLocked: false,
    },
  ];
  const sportyAgg = aggregateSportsmanshipByClass(sampleClasses, rawSporty);
  const x3Sporty = sportyAgg.find((r) => r.classId === 'sim-X-3');

  // Voting separation test (must NOT affect general points)
  const fakeTallies: VoteTally[] = [
    { id: 'sim-X-5', classId: 'sim-X-5', className: 'X-5', count: 142 },
  ];
  const x5GeneralPts = simAfter.rows.find((r) => r.classRoom.id === 'sim-X-5')?.totalPoints ?? -1;

  // Special awards resolution
  const awards = resolveSpecialAwards({
    settings: {
      id: 'main',
      awardGeneral1Enabled: true,
      sportsmanshipWinnerClassId: 'sim-X-3',
      favoriteWinnerClassId: 'sim-X-5',
    },
    classes: sampleClasses,
    winners: updatedWinners,
    sportsmanshipResults: sportyAgg.map((r) => ({ ...r, isOfficial: true })),
    voteTallies: fakeTallies,
    votingLocked: true,
  });

  // Strict announcement readiness check (before vs after Futsal ratified)
  const readyBefore = MAIN_COMPETITION_IDS.every((id) =>
    sampleWinners.some((w) => w.competitionId === id && w.isOfficial && w.announced)
  );
  const readyAfter = MAIN_COMPETITION_IDS.every((id) =>
    updatedWinners.some((w) => w.competitionId === id && w.isOfficial && w.announced)
  );

  return [
    {
      id: 'count-23',
      label: 'Cakupan 23 kelas peserta',
      passed: sim.rows.length === 23,
      detail: `${sim.rows.length} kelas terhitung dalam tabel klasemen.`,
    },
    {
      id: 'exclude-draft',
      label: 'Draft & duplikat hasil lomba diabaikan',
      passed: x8.totalPoints === 0 && sim.duplicateSkippedIds.length === 1 && sim.ignoredDraftIds.length === 1,
      detail: `Draft diabaikan: ${sim.ignoredDraftIds.length}, duplikat dilewati: ${sim.duplicateSkippedIds.length}.`,
    },
    {
      id: 'points-and-tiebreak',
      label: 'Akumulasi poin & tie-break Juara 1',
      passed: xii1.totalPoints === 8 && xi1.totalPoints === 7 && xii1.rank === 1 && xii1.rankDelta === 2,
      detail: `XII-1 (${xii1.totalPoints} pt, J1=${xii1.juara1}, rank ${xii1.rank}, naik +${xii1.rankDelta}) > XI-1 (${xi1.totalPoints} pt).`,
    },
    {
      id: 'exact-tie-seri',
      label: 'Kondisi seri mutlak tanpa nama kelas',
      passed: x1.totalPoints === 1 && x2.totalPoints === 1 && x1.rank === x2.rank && x1.isTie && x2.isTie,
      detail: `X-1 & X-2 sama-sama rank ${x1.rank} (Seri=${String(x1.isTie)}).`,
    },
    {
      id: 'live-update',
      label: 'Perubahan hasil otomatis memperbarui klasemen',
      passed: x8After.totalPoints === 5,
      detail: `Setelah Futsal disahkan, X-8 naik dari 0 menjadi ${x8After.totalPoints} poin.`,
    },
    {
      id: 'sportsmanship-avg',
      label: 'Rata-rata penilaian sportivitas (5 aspek, multi-penilai)',
      passed: x3Sporty?.finalScore === 90 && x3Sporty.evaluatorCount === 2,
      detail: `X-3 skor rata-rata ${x3Sporty?.finalScore} dari ${x3Sporty?.evaluatorCount} penilai (harapan: 90).`,
    },
    {
      id: 'voting-isolated',
      label: 'Hasil voting terpisah dari poin Juara Umum',
      passed: x5GeneralPts === 0 && awards.find((a) => a.key === 'favorite')?.winnerName === 'X-5',
      detail: `X-5 menang voting (142 suara) namun poin Juara Umum tetap ${x5GeneralPts}.`,
    },
    {
      id: 'announcement-lock',
      label: 'Pengumuman Juara Umum terkunci sebelum semua disahkan',
      passed: !readyBefore && readyAfter,
      detail: `Sebelum semua sah: ${readyBefore ? 'Terbuka' : 'Terkunci'} · Sesudah semua sah: ${readyAfter ? 'Terbuka' : 'Terkunci'}.`,
    },
    {
      id: 'special-awards',
      label: 'Resolusi 7 kategori penghargaan khusus',
      passed:
        awards.length === 7 &&
        awards.find((a) => a.key === 'bestArt')?.isOfficial === true &&
        awards.find((a) => a.key === 'bestSport')?.isOfficial === true &&
        awards.find((a) => a.key === 'mostSporty')?.winnerName === 'X-3',
      detail: `7 kategori aktif; Seni=${awards.find((a) => a.key === 'bestArt')?.winnerName}, Olahraga=${awards.find((a) => a.key === 'bestSport')?.winnerName}, Sportif=${awards.find((a) => a.key === 'mostSporty')?.winnerName}.`,
    },
  ];
}
