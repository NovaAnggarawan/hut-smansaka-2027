export type UserRole = 'super_admin' | 'juri' | 'operator' | 'publik';
export type AppMode = 'publik' | 'panitia' | 'tv';

export type CompetitionType = 'rubric' | 'quiz' | 'futsal';
export type CompetitionStatus = 'belum_dimulai' | 'berlangsung' | 'selesai';
export type FutsalRound = 'pendahuluan' | '16_besar' | 'perempat_final' | 'semifinal' | 'juara_3' | 'final';
export type MatchStatus = 'terjadwal' | 'berlangsung' | 'istirahat' | 'perpanjangan' | 'penalti' | 'selesai';
export type MatchPeriod = '1' | '2' | 'ET1' | 'ET2' | 'PEN';
export type CerdasRound = 'penyisihan' | 'semifinal' | 'final';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedCompetitionId?: string;
  judgeCode?: string;
  institution?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassRoom {
  id: string;
  name: string;
  grade: 'X' | 'XI' | 'XII';
  homeroomTeacher: string;
  classLeader: string;
  companionName?: string;
  participationStatus: 'aktif' | 'tidak_aktif';
  competitionIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  category: 'jadwal' | 'mulai' | 'selesai' | 'pengesahan' | 'juara' | 'pengumuman';
  title: string;
  message: string;
  createdByUid: string;
  createdAt?: unknown;
}

export type GalleryCategory =
  | 'pembukaan'
  | 'senam'
  | 'lbb'
  | 'paduan-suara'
  | 'cerdas-cermat'
  | 'futsal-putri'
  | 'penyerahan-hadiah'
  | 'penutupan';

export interface GalleryItem {
  id: string;
  title: string;
  description?: string;
  mediaType: 'foto' | 'video';
  mediaUrl?: string;
  mediaDataUrl?: string;
  category: GalleryCategory;
  className?: string;
  teamName?: string;
  eventDate: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Competition {
  id: string;
  name: string;
  shortName: string;
  type: CompetitionType;
  status: CompetitionStatus;
  venue?: string;
  scheduleDate?: string;
  scheduleTime?: string;
  description?: string;
  isLocked: boolean;
  publishScores?: boolean;
  bracketLocked?: boolean;
  hasPenalty?: boolean;
  cerdasCorrectWajib?: number;
  cerdasWrongWajib?: number;
  cerdasCorrectLemparan?: number;
  cerdasWrongLemparan?: number;
  cerdasCorrectRebutan?: number;
  cerdasWrongRebutan?: number;
  cerdasNoAnswer?: number;
  cerdasTimerSeconds?: number;
  futsalHalfMinutes?: number;
  futsalBreakMinutes?: number;
  futsalExtraMinutes?: number;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Participant {
  id: string;
  competitionId: string;
  classId?: string;
  name: string;
  className: string;
  drawNumber: number;
  members?: string;
  coachName?: string;
  penaltyPoints: number;
  penaltyNote?: string;
  cerdasRound?: CerdasRound;
  scorePenyisihan?: number;
  scoreSemifinal?: number;
  scoreFinal?: number;
  manualRank?: number;
  award?: string;
  isLocked: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FutsalTeam {
  id: string;
  classId?: string;
  name: string;
  className: string;
  captainName: string;
  coachName?: string;
  drawNumber: number;
  isBye: boolean;
  logoColor?: string;
  logoCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FutsalPlayer {
  id: string;
  teamId: string;
  teamName: string;
  name: string;
  jerseyNumber: number;
  position?: 'Kiper' | 'Anchor' | 'Flank' | 'Pivot';
  goals: number;
  yellowCards: number;
  redCards: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Judge {
  id: string;
  code: string;
  name: string;
  competitionId: string;
  institution: string;
  assignedEmail?: string;
  username?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JudgePublicProfile {
  id: string;
  code: string;
  name: string;
  competitionId: string;
  institution: string;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface JudgingCriteria {
  id: string;
  competitionId: string;
  name: string;
  weight: number;
  order: number;
  updatedAt?: unknown;
}

export interface ScoreRecord {
  id: string;
  competitionId: string;
  participantId: string;
  judgeId: string;
  judgeName: string;
  criteriaScores: Record<string, number>;
  weightedTotal: number;
  notes?: string;
  isLocked: boolean;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchScheduleItem {
  id: string;
  competitionId: string;
  title: string;
  date: string;
  time: string;
  endTime?: string;
  venue: string;
  picName?: string;
  status: 'terjadwal' | 'berlangsung' | 'selesai';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchResult {
  id: string;
  matchNumber: number;
  round: FutsalRound;
  roundLabel: string;
  roundOrder: number;
  slotInRound: number;
  teamAId?: string;
  teamAName?: string;
  teamAColor?: string;
  teamACode?: string;
  teamBId?: string;
  teamBName?: string;
  teamBColor?: string;
  teamBCode?: string;
  scoreA: number;
  scoreB: number;
  penaltyA?: number;
  penaltyB?: number;
  winnerId?: string;
  winnerName?: string;
  status: MatchStatus;
  period: MatchPeriod;
  timerSeconds: number;
  timerRunning: boolean;
  timerStartedAtMs?: number;
  halfDurationMinutes: number;
  breakDurationMinutes?: number;
  extraTimeMinutes?: number;
  scheduledDate?: string;
  scheduledTime?: string;
  court?: string;
  nextMatchId?: string;
  nextSlot?: 'teamA' | 'teamB' | '';
  loserNextMatchId?: string;
  loserNextSlot?: 'teamA' | 'teamB' | '';
  updatedAt?: unknown;
}

export interface LiveScoreEvent {
  id: string;
  scope: 'futsal' | 'cerdas_cermat';
  matchId: string;
  type:
    | 'gol'
    | 'kurang_gol'
    | 'kartu_kuning'
    | 'kartu_merah'
    | 'mulai'
    | 'istirahat'
    | 'perpanjangan'
    | 'penalti'
    | 'selesai'
    | 'cerdas_benar'
    | 'cerdas_salah'
    | 'cerdas_lewat'
    | 'cerdas_adjust';
  teamSide?: string;
  teamId?: string;
  teamName: string;
  playerId?: string;
  playerName?: string;
  jerseyNumber?: number;
  minute?: number;
  period?: string;
  delta?: number;
  note?: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface WinnerRecord {
  id: string;
  competitionId: string;
  competitionName: string;
  juara1: string;
  juara2: string;
  juara3: string;
  juara1ClassId?: string;
  juara2ClassId?: string;
  juara3ClassId?: string;
  juara1Score?: number;
  juara2Score?: number;
  juara3Score?: number;
  harapan1?: string;
  isOfficial: boolean;
  announced?: boolean;
  announcedAt?: string;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
  createdAt?: unknown;
}

export interface AppSettings {
  id: string;
  schoolName?: string;
  eventTitle?: string;
  eventYear?: string;
  theme?: string;
  tagline?: string;
  eventDate?: string;
  venue?: string;
  chairmanName?: string;
  chairmanNip?: string;
  secretaryName?: string;
  principalName?: string;
  activeFutsalMatchId?: string;
  schoolLogoDataUrl?: string;
  hutLogoDataUrl?: string;
  principalSignatureDataUrl?: string;
  chairmanSignatureDataUrl?: string;
  schoolStampDataUrl?: string;
  lastBackupAt?: string;
  lastBackupBy?: string;
  lastBackupStatus?: string;
  lastRestoreAt?: string;
  pointsJuara1?: number;
  pointsJuara2?: number;
  pointsJuara3?: number;
  pointsParticipant?: number;
  futsalBracketLocked?: boolean;
  publishAllScores?: boolean;
  standingsLocked?: boolean;
  standingsLockedAt?: string;
  standingsLockedBy?: string;
  standingsPublished?: boolean;
  requirePublishedForStandings?: boolean;
  previousStandingsRanks?: Record<string, number>;
  ceremonyMusicUrl?: string;
  ceremonyMusicEnabled?: boolean;
  awardGeneral1Enabled?: boolean;
  awardGeneral2Enabled?: boolean;
  awardGeneral3Enabled?: boolean;
  awardBestArtEnabled?: boolean;
  awardBestSportEnabled?: boolean;
  awardMostSportyEnabled?: boolean;
  awardFavoriteEnabled?: boolean;
  sportsmanshipLocked?: boolean;
  sportsmanshipPublished?: boolean;
  sportsmanshipWinnerClassId?: string;
  favoriteWinnerClassId?: string;
  seeded?: boolean;
  updatedAt?: unknown;
}

export interface SportsmanshipEvaluator {
  id: string; // user UID
  name: string;
  roleLabel: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SportsmanshipScore {
  id: string; // `${classId}__${evaluatorUid}`
  classId: string;
  className: string;
  evaluatorUid: string;
  evaluatorName: string;
  compliance: number;
  respectOpponent: number;
  respectOfficials: number;
  honesty: number;
  orderCleanliness: number;
  average: number;
  notes?: string;
  isLocked: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SportsmanshipResult {
  id: string; // classId
  classId: string;
  className: string;
  avgCompliance: number;
  avgRespectOpponent: number;
  avgRespectOfficials: number;
  avgHonesty: number;
  avgOrderCleanliness: number;
  finalScore: number;
  evaluatorCount: number;
  isOfficial: boolean;
  updatedAt?: unknown;
}

export type VotingAuthMode = 'login' | 'code' | 'both';

export interface VotingConfig {
  id: string; // 'main'
  title: string;
  description?: string;
  startAt?: string;
  endAt?: string;
  isOpen: boolean;
  isLocked: boolean;
  authMode: VotingAuthMode;
  showLiveResults: boolean;
  updatedAt?: unknown;
}

export interface VoteAccessCode {
  id: string; // normalized uppercase code
  label?: string;
  isUsed: boolean;
  usedByKey?: string;
  usedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteVote {
  id: string; // uid or `code_${code}`
  classId: string;
  className: string;
  authMethod: 'login' | 'code';
  accessCode?: string;
  voterUid?: string;
  createdAt?: unknown;
}

export interface VoteTally {
  id: string; // classId
  classId: string;
  className: string;
  count: number;
  lastVoteKey?: string;
  updatedAt?: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  date: string;
  priority: 'info' | 'penting';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Committee/Admin Menu Pages (V1 + V2 + V3)
export type AdminPage =
  | 'dashboard'
  | 'data-kelas'
  | 'data-peserta'
  | 'data-juri'
  | 'manajemen-lomba'
  | 'jadwal'
  | 'penilaian'
  | 'senam'
  | 'lbb'
  | 'paduan-suara'
  | 'cerdas-cermat'
  | 'rekap-nilai'
  | 'hasil-pertandingan'
  | 'live-score'
  | 'bagan-pertandingan'
  | 'rekap-juara'
  | 'pengumuman-juara'
  | 'sertifikat'
  | 'galeri'
  | 'qr-code'
  | 'tv-mode'
  | 'statistik'
  | 'pencarian'
  | 'backup'
  | 'pengumuman'
  | 'cetak-laporan'
  | 'manajemen-pengguna'
  | 'pengaturan'
  | 'log-aktivitas'
  | 'demo'
  | 'panduan'
  | 'klasemen-umum'
  | 'penghargaan-khusus'
  | 'pengumuman-umum'
  | 'laporan-akhir';

// Public Portal Menu Pages (V2 + V3 + V4 + V5)
export type PublicPage =
  | 'beranda'
  | 'profil'
  | 'daftar-lomba'
  | 'daftar-peserta'
  | 'jadwal-publik'
  | 'live-score-publik'
  | 'bagan-publik'
  | 'hasil-pertandingan-publik'
  | 'hasil-penilaian-publik'
  | 'peringkat-publik'
  | 'rekap-juara-publik'
  | 'klasemen-umum-publik'
  | 'voting-publik'
  | 'galeri-publik'
  | 'qr-publik'
  | 'pencarian-publik'
  | 'pengumuman-publik'
  | 'panduan-publik';

// Backward-compatible alias used in older modules
export type ActivePage = AdminPage | 'futsal-putri' | 'juri' | 'rekapitulasi' | 'laporan';

export const SCHOOL_LOGO_URL = '/src/assets/images/logo_sman1_tejakula_1798326986187.jpg';
export const HUT40_LOGO_URL = '/src/assets/images/logo_hut40_smantek_1798367118573.jpg';
export const FUTSAL_ARENA_URL = '/src/assets/images/futsal_arena_bg_1798326987801.jpg';
export const BOOTSTRAP_ADMIN_EMAIL = 'novaanggarawan78@gmail.com';
