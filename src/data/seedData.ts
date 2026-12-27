import type {
  Announcement,
  AppSettings,
  ClassRoom,
  Competition,
  FutsalPlayer,
  FutsalTeam,
  Judge,
  JudgingCriteria,
  MatchScheduleItem,
  NotificationItem,
  Participant,
  WinnerRecord,
} from '../types';

export const DEFAULT_SETTINGS: Omit<AppSettings, 'updatedAt'> = {
  id: 'main',
  schoolName: 'SMA Negeri 1 Tejakula',
  eventTitle: 'HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027',
  theme: 'Meneguhkan Jati Diri, Meraih Prestasi, Membangun Kebersamaan Menuju Generasi Emas 2027',
  tagline: 'Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.',
  eventDate: '16 – 21 Agustus 2027',
  venue: 'Kompleks Kampus SMA Negeri 1 Tejakula, Buleleng, Bali',
  chairmanName: 'I Ketut Darma Putra, S.Pd., M.Pd.',
  chairmanNip: 'NIP. 19840512 200902 1 004',
  principalName: 'Drs. Nyoman Sudiarta, M.Pd.',
  activeFutsalMatchId: 'M01',
  pointsJuara1: 5,
  pointsJuara2: 3,
  pointsJuara3: 1,
  futsalBracketLocked: false,
  publishAllScores: false,
  seeded: true,
};

export const SEED_COMPETITIONS: Array<Omit<Competition, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'senam',
    name: 'Senam Irama Sat Nangun Kerti Loka Bali',
    shortName: 'Senam Irama',
    type: 'rubric',
    status: 'selesai',
    venue: 'Lapangan Upacara Utama',
    scheduleDate: '2027-08-16',
    scheduleTime: '08.00 – 12.00 WITA',
    description:
      'Lomba senam irama kreasi daerah Bali yang menilai ketepatan irama, kekompakan, kreativitas, teknik, dan ekspresi regu kelas.',
    isLocked: false,
    publishScores: true,
    hasPenalty: false,
    order: 1,
  },
  {
    id: 'lbb',
    name: 'Lomba Baris Berbaris (LBB)',
    shortName: 'LBB',
    type: 'rubric',
    status: 'berlangsung',
    venue: 'Lapangan Basket Timur',
    scheduleDate: '2027-08-17',
    scheduleTime: '07.30 – 13.00 WITA',
    description:
      'Kompetisi kedisiplinan, ketepatan aba-aba, kekompakan barisan, formasi, serta pengurangan nilai atas pelanggaran teknis.',
    isLocked: false,
    hasPenalty: true,
    order: 2,
  },
  {
    id: 'paduan-suara',
    name: 'Paduan Suara',
    shortName: 'Paduan Suara',
    type: 'rubric',
    status: 'belum_dimulai',
    venue: 'Aula Saraswati SMAN 1 Tejakula',
    scheduleDate: '2027-08-18',
    scheduleTime: '08.30 – 14.00 WITA',
    description:
      'Penampilan vokal grup antar kelas membawakan lagu wajib nasional dan lagu pilihan daerah Bali secara harmonis.',
    isLocked: false,
    hasPenalty: false,
    order: 3,
  },
  {
    id: 'cerdas-cermat',
    name: 'Cerdas Cermat',
    shortName: 'Cerdas Cermat',
    type: 'quiz',
    status: 'berlangsung',
    venue: 'Aula Saraswati SMAN 1 Tejakula',
    scheduleDate: '2027-08-19',
    scheduleTime: '08.00 – 15.00 WITA',
    description:
      'Kompetisi akademik langsung babak penyisihan, semifinal, dan final dengan soal wajib, lemparan, serta rebutan.',
    isLocked: false,
    hasPenalty: false,
    cerdasCorrectWajib: 100,
    cerdasWrongWajib: 0,
    cerdasCorrectLemparan: 100,
    cerdasWrongLemparan: 0,
    cerdasCorrectRebutan: 100,
    cerdasWrongRebutan: -50,
    cerdasNoAnswer: 0,
    cerdasTimerSeconds: 60,
    order: 4,
  },
  {
    id: 'futsal-putri',
    name: 'Futsal Putri',
    shortName: 'Futsal Putri',
    type: 'futsal',
    status: 'berlangsung',
    venue: 'Lapangan Utama SMAN 1 Tejakula',
    scheduleDate: '2027-08-18',
    scheduleTime: '08.00 – 17.00 WITA',
    description:
      'Turnamen sistem gugur Futsal Putri antar kelas diikuti 23 tim: 7 laga babak pendahuluan, 9 tim BYE langsung ke 16 besar.',
    isLocked: false,
    hasPenalty: false,
    futsalHalfMinutes: 15,
    futsalBreakMinutes: 5,
    futsalExtraMinutes: 5,
    order: 5,
  },
];

export const SEED_CRITERIA: Array<Omit<JudgingCriteria, 'updatedAt'>> = [
  // Senam Irama Sat Nangun Kerti Loka Bali
  { id: 'senam-c1', competitionId: 'senam', name: 'Ketepatan gerakan dengan irama musik', weight: 25, order: 1 },
  { id: 'senam-c2', competitionId: 'senam', name: 'Kekompakan dan keseragaman gerakan', weight: 25, order: 2 },
  { id: 'senam-c3', competitionId: 'senam', name: 'Kreativitas dan variasi gerakan', weight: 20, order: 3 },
  { id: 'senam-c4', competitionId: 'senam', name: 'Teknik dan keluwesan gerakan', weight: 15, order: 4 },
  { id: 'senam-c5', competitionId: 'senam', name: 'Ekspresi, semangat, dan penampilan', weight: 15, order: 5 },

  // LBB
  { id: 'lbb-c1', competitionId: 'lbb', name: 'Ketepatan gerakan dasar dan aba-aba', weight: 25, order: 1 },
  { id: 'lbb-c2', competitionId: 'lbb', name: 'Kekompakan dan keseragaman barisan', weight: 25, order: 2 },
  { id: 'lbb-c3', competitionId: 'lbb', name: 'Ketegasan dan ketepatan langkah', weight: 20, order: 3 },
  { id: 'lbb-c4', competitionId: 'lbb', name: 'Kerapian dan formasi barisan', weight: 15, order: 4 },
  { id: 'lbb-c5', competitionId: 'lbb', name: 'Disiplin, sikap, dan penampilan', weight: 15, order: 5 },

  // Paduan Suara
  { id: 'ps-c1', competitionId: 'paduan-suara', name: 'Ketepatan nada dan intonasi', weight: 25, order: 1 },
  { id: 'ps-c2', competitionId: 'paduan-suara', name: 'Harmonisasi dan perpaduan suara', weight: 25, order: 2 },
  { id: 'ps-c3', competitionId: 'paduan-suara', name: 'Teknik vokal dan artikulasi', weight: 20, order: 3 },
  { id: 'ps-c4', competitionId: 'paduan-suara', name: 'Kekompakan dan interpretasi lagu', weight: 15, order: 4 },
  { id: 'ps-c5', competitionId: 'paduan-suara', name: 'Ekspresi dan penampilan panggung', weight: 15, order: 5 },
];

export const SEED_JUDGES: Array<Omit<Judge, 'createdAt' | 'updatedAt'>> = [
  { id: 'j-senam-1', code: 'JS-01', name: 'Ni Luh Putu Ayu Lestari, S.Pd.', competitionId: 'senam', institution: 'Guru PJOK SMAN 1 Tejakula', assignedEmail: 'juri.senam1@smantek.sch.id', username: 'juri_senam1', isActive: true },
  { id: 'j-senam-2', code: 'JS-02', name: 'Made Ratna Dewi, S.Sn.', competitionId: 'senam', institution: 'Sanggar Seni Tejakula', assignedEmail: 'juri.senam2@smantek.sch.id', username: 'juri_senam2', isActive: true },
  { id: 'j-lbb-1', code: 'JL-01', name: 'Serka I Wayan Suartana', competitionId: 'lbb', institution: 'Koramil 1609-04 Tejakula', assignedEmail: 'juri.lbb1@smantek.sch.id', username: 'juri_lbb1', isActive: true },
  { id: 'j-lbb-2', code: 'JL-02', name: 'I Gede Artha Wijaya, S.Pd.', competitionId: 'lbb', institution: 'Pembina Paskibra Buleleng', assignedEmail: 'juri.lbb2@smantek.sch.id', username: 'juri_lbb2', isActive: true },
  { id: 'j-ps-1', code: 'JP-01', name: 'Dra. Luh Komang Trisna', competitionId: 'paduan-suara', institution: 'Guru Seni Budaya', assignedEmail: 'juri.ps1@smantek.sch.id', username: 'juri_ps1', isActive: true },
  { id: 'j-ps-2', code: 'JP-02', name: 'I Nyoman Aditya Pratama, S.Sn.', competitionId: 'paduan-suara', institution: 'Praktisi Vokal Singaraja', assignedEmail: 'juri.ps2@smantek.sch.id', username: 'juri_ps2', isActive: true },
];

export const SEED_PARTICIPANTS: Array<Omit<Participant, 'createdAt' | 'updatedAt'>> = [
  // Senam
  { id: 'p-senam-1', competitionId: 'senam', name: 'Regu Senam X-1', className: 'X-1', drawNumber: 1, members: 'Putu Sari, Kadek Intan, Komang Ayu, Luh Dina, Ketut Rini', coachName: 'Ni Made Wati, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-senam-2', competitionId: 'senam', name: 'Regu Senam X-2', className: 'X-2', drawNumber: 2, members: 'Ni Wayan Melati, Desak Putu, Kadek Lia, Komang Nita', coachName: 'I Gede Yoga, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-senam-3', competitionId: 'senam', name: 'Regu Senam XI-1', className: 'XI-1', drawNumber: 3, members: 'Putu Amanda, Luh Sinta, Kadek Citra, Made Tari, Komang Nia', coachName: 'Ni Luh Raka, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-senam-4', competitionId: 'senam', name: 'Regu Senam XI-3', className: 'XI-3', drawNumber: 4, members: 'Gek Ayu, Luh Pratiwi, Ketut Nadi, Made Shinta', coachName: 'I Putu Agus, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-senam-5', competitionId: 'senam', name: 'Regu Senam XII-1', className: 'XII-1', drawNumber: 5, members: 'Ni Luh Devina, Kadek Savitri, Putu Eka, Komang Riska', coachName: 'Dra. Wayan Ari', penaltyPoints: 0, isLocked: false },
  { id: 'p-senam-6', competitionId: 'senam', name: 'Regu Senam XII-2', className: 'XII-2', drawNumber: 6, members: 'Made Karina, Luh Budi, Putu Nadia, Ketut Laksmi', coachName: 'I Ketut Suta, S.Pd.', penaltyPoints: 0, isLocked: false },

  // LBB
  { id: 'p-lbb-1', competitionId: 'lbb', name: 'Peleton X-1', className: 'X-1', drawNumber: 1, members: '16 Anggota (Danton: Gede Pranata)', coachName: 'I Made Surya, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-lbb-2', competitionId: 'lbb', name: 'Peleton X-3', className: 'X-3', drawNumber: 2, members: '16 Anggota (Danton: Komang Yudha)', coachName: 'I Ketut Adi, S.Pd.', penaltyPoints: 2, penaltyNote: 'Melewati batas garis lapangan (2 poin)', isLocked: false },
  { id: 'p-lbb-3', competitionId: 'lbb', name: 'Peleton XI-2', className: 'XI-2', drawNumber: 3, members: '16 Anggota (Danton: Putu Bayu)', coachName: 'I Wayan Dana, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-lbb-4', competitionId: 'lbb', name: 'Peleton XII-1', className: 'XII-1', drawNumber: 4, members: '16 Anggota (Danton: Kadek Rama)', coachName: 'I Nyoman Artana, S.Pd.', penaltyPoints: 1, penaltyNote: 'Waktu penampilan lebih 12 detik', isLocked: false },

  // Paduan Suara
  { id: 'p-ps-1', competitionId: 'paduan-suara', name: 'Padus Harmoni X-2', className: 'X-2', drawNumber: 1, members: '20 Anggota (Dirigen: Luh Candra)', coachName: 'Ni Made Ratih, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-ps-2', competitionId: 'paduan-suara', name: 'Padus Gita XI-1', className: 'XI-1', drawNumber: 2, members: '20 Anggota (Dirigen: Kadek Widya)', coachName: 'Dra. Luh Komang', penaltyPoints: 0, isLocked: false },
  { id: 'p-ps-3', competitionId: 'paduan-suara', name: 'Padus Swara XI-4', className: 'XI-4', drawNumber: 3, members: '20 Anggota (Dirigen: Putu Angel)', coachName: 'I Wayan Rina, S.Pd.', penaltyPoints: 0, isLocked: false },
  { id: 'p-ps-4', competitionId: 'paduan-suara', name: 'Padus Emas XII-1', className: 'XII-1', drawNumber: 4, members: '20 Anggota (Dirigen: Made Diah)', coachName: 'Ni Ketut Sri, S.Pd.', penaltyPoints: 0, isLocked: false },

  // Cerdas Cermat
  { id: 'p-cc-1', competitionId: 'cerdas-cermat', name: 'Regu A — X-1', className: 'X-1', drawNumber: 1, members: 'Gede Arya, Luh Putu Santi, Komang Krisna', coachName: 'I Putu Hendra, S.Pd.', penaltyPoints: 0, cerdasRound: 'final', scorePenyisihan: 600, scoreSemifinal: 750, scoreFinal: 400, isLocked: false },
  { id: 'p-cc-2', competitionId: 'cerdas-cermat', name: 'Regu B — XI-1', className: 'XI-1', drawNumber: 2, members: 'Kadek Dinda, Made Bagus, Ketut Novita', coachName: 'Ni Luh Suryani, S.Pd.', penaltyPoints: 0, cerdasRound: 'final', scorePenyisihan: 700, scoreSemifinal: 800, scoreFinal: 550, isLocked: false },
  { id: 'p-cc-3', competitionId: 'cerdas-cermat', name: 'Regu C — XII-1', className: 'XII-1', drawNumber: 3, members: 'Putu Mahendra, Ni Wayan Gita, Gede Satya', coachName: 'Drs. Ketut Wira', penaltyPoints: 0, cerdasRound: 'final', scorePenyisihan: 650, scoreSemifinal: 700, scoreFinal: 450, isLocked: false },
];

export const SEED_SCORES = [
  // Senam scores (2 judges each)
  { id: 'senam_p-senam-1_j-senam-1', competitionId: 'senam', participantId: 'p-senam-1', judgeId: 'j-senam-1', judgeName: 'Ni Luh Putu Ayu Lestari, S.Pd.', criteriaScores: { 'senam-c1': 84, 'senam-c2': 82, 'senam-c3': 80, 'senam-c4': 81, 'senam-c5': 85 }, weightedTotal: 82.4, notes: 'Kompak dan ritmis.', isLocked: true },
  { id: 'senam_p-senam-1_j-senam-2', competitionId: 'senam', participantId: 'p-senam-1', judgeId: 'j-senam-2', judgeName: 'Made Ratna Dewi, S.Sn.', criteriaScores: { 'senam-c1': 86, 'senam-c2': 84, 'senam-c3': 82, 'senam-c4': 82, 'senam-c5': 84 }, weightedTotal: 83.8, notes: 'Transisi irama rapi.', isLocked: true },
  { id: 'senam_p-senam-3_j-senam-1', competitionId: 'senam', participantId: 'p-senam-3', judgeId: 'j-senam-1', judgeName: 'Ni Luh Putu Ayu Lestari, S.Pd.', criteriaScores: { 'senam-c1': 90, 'senam-c2': 92, 'senam-c3': 88, 'senam-c4': 87, 'senam-c5': 91 }, weightedTotal: 89.8, notes: 'Energi sangat prima.', isLocked: true },
  { id: 'senam_p-senam-3_j-senam-2', competitionId: 'senam', participantId: 'p-senam-3', judgeId: 'j-senam-2', judgeName: 'Made Ratna Dewi, S.Sn.', criteriaScores: { 'senam-c1': 91, 'senam-c2': 90, 'senam-c3': 89, 'senam-c4': 88, 'senam-c5': 92 }, weightedTotal: 90.05, notes: 'Kreasi gerakan khas Bali sangat kuat.', isLocked: true },
  { id: 'senam_p-senam-5_j-senam-1', competitionId: 'senam', participantId: 'p-senam-5', judgeId: 'j-senam-1', judgeName: 'Ni Luh Putu Ayu Lestari, S.Pd.', criteriaScores: { 'senam-c1': 88, 'senam-c2': 86, 'senam-c3': 85, 'senam-c4': 86, 'senam-c5': 87 }, weightedTotal: 86.45, notes: 'Penampilan percaya diri.', isLocked: true },
  { id: 'senam_p-senam-5_j-senam-2', competitionId: 'senam', participantId: 'p-senam-5', judgeId: 'j-senam-2', judgeName: 'Made Ratna Dewi, S.Sn.', criteriaScores: { 'senam-c1': 87, 'senam-c2': 88, 'senam-c3': 84, 'senam-c4': 85, 'senam-c5': 88 }, weightedTotal: 86.5, notes: 'Ekspresi baik.', isLocked: true },
  { id: 'senam_p-senam-6_j-senam-1', competitionId: 'senam', participantId: 'p-senam-6', judgeId: 'j-senam-1', judgeName: 'Ni Luh Putu Ayu Lestari, S.Pd.', criteriaScores: { 'senam-c1': 89, 'senam-c2': 87, 'senam-c3': 86, 'senam-c4': 86, 'senam-c5': 89 }, weightedTotal: 87.45, notes: 'Gerakan luwes dan tegas.', isLocked: true },
  { id: 'senam_p-senam-6_j-senam-2', competitionId: 'senam', participantId: 'p-senam-6', judgeId: 'j-senam-2', judgeName: 'Made Ratna Dewi, S.Sn.', criteriaScores: { 'senam-c1': 88, 'senam-c2': 89, 'senam-c3': 87, 'senam-c4': 87, 'senam-c5': 88 }, weightedTotal: 87.9, notes: 'Sangat seragam.', isLocked: true },

  // LBB scores
  { id: 'lbb_p-lbb-1_j-lbb-1', competitionId: 'lbb', participantId: 'p-lbb-1', judgeId: 'j-lbb-1', judgeName: 'Serka I Wayan Suartana', criteriaScores: { 'lbb-c1': 86, 'lbb-c2': 85, 'lbb-c3': 84, 'lbb-c4': 83, 'lbb-c5': 87 }, weightedTotal: 85.05, notes: 'Langkah tegap baik.', isLocked: false },
  { id: 'lbb_p-lbb-3_j-lbb-1', competitionId: 'lbb', participantId: 'p-lbb-3', judgeId: 'j-lbb-1', judgeName: 'Serka I Wayan Suartana', criteriaScores: { 'lbb-c1': 90, 'lbb-c2': 91, 'lbb-c3': 89, 'lbb-c4': 88, 'lbb-c5': 90 }, weightedTotal: 89.75, notes: 'Disiplin dan formasi tajam.', isLocked: false },
  { id: 'lbb_p-lbb-4_j-lbb-1', competitionId: 'lbb', participantId: 'p-lbb-4', judgeId: 'j-lbb-1', judgeName: 'Serka I Wayan Suartana', criteriaScores: { 'lbb-c1': 88, 'lbb-c2': 87, 'lbb-c3': 86, 'lbb-c4': 85, 'lbb-c5': 89 }, weightedTotal: 87.05, notes: 'Kena pengurangan waktu 1 poin.', isLocked: false },
];

const TEAM_CLASSES = [
  'X-1', 'X-2', 'X-3', 'X-4', 'X-5', 'X-6', 'X-7', 'X-8',
  'XI-1', 'XI-2', 'XI-3', 'XI-4', 'XI-5', 'XI-6', 'XI-7', 'XI-8',
  'XII-1', 'XII-2', 'XII-3', 'XII-4', 'XII-5', 'XII-6', 'XII-7',
];

const TEAM_NICKNAMES = [
  'Srikandi', 'Garuda Putri', 'Kartini', 'Dewata FC', 'Bintang Utara', 'Tejakula United',
  'Saraswati', 'Lestari', 'Pradipa', 'Cahaya Muda', 'Nusantara', 'Mutiara Bali',
  'Pantai Utara', 'Cempaka', 'Melati', 'Teratai', 'Kencana', 'Surya Putri',
  'Karya Bakti', 'Jaya Sakti', 'Satria Putri', 'Wira Utama', 'Emas 40',
];

const TEAM_COLORS = [
  '#7B1124', '#0F2142', '#991B30', '#1E3E75', '#8A6508', '#4A0814',
  '#162E59', '#A87B0A', '#630C1C', '#243B6B', '#7C2D12', '#1F2937',
];

const CAPTAINS = [
  'Ni Putu Ayu Wulan', 'Kadek Dewi Kartika', 'Komang Sri Rahayu', 'Luh Made Indri',
  'Ketut Novia Sari', 'Ni Wayan Citra', 'Desak Putu Ratna', 'Kadek Laksmi Dewi',
  'Putu Eka Pratiwi', 'Made Intan Cahya', 'Luh Komang Tia', 'Ni Luh Dinda',
  'Komang Gita Putri', 'Putu Nadia Utami', 'Kadek Rista Yanti', 'Ni Made Tara',
  'Luh Sari Maharani', 'Ketut Yuni Astuti', 'Putu Amanda Sari', 'Made Karina Dewi',
  'Komang Febrianti', 'Ni Wayan Sinta', 'Luh Putu Kirana',
];

export const SEED_FUTSAL_TEAMS: Array<Omit<FutsalTeam, 'createdAt' | 'updatedAt'>> = TEAM_CLASSES.map(
  (cls, idx) => ({
    id: `team-${String(idx + 1).padStart(2, '0')}`,
    name: `${TEAM_NICKNAMES[idx]} (${cls})`,
    className: cls,
    captainName: CAPTAINS[idx],
    coachName: `Wali Kelas ${cls}`,
    drawNumber: idx + 1,
    isBye: idx < 9, // Exactly 9 teams get BYE, 14 teams play in 7 prelim matches!
    logoColor: TEAM_COLORS[idx % TEAM_COLORS.length],
    logoCode: cls.replace('-', ''),
  })
);

export const SEED_FUTSAL_PLAYERS: Array<Omit<FutsalPlayer, 'createdAt' | 'updatedAt'>> =
  SEED_FUTSAL_TEAMS.slice(0, 23).flatMap((team, idx) => [
    {
      id: `pl-${team.id}-1`,
      teamId: team.id,
      teamName: team.name,
      name: team.captainName,
      jerseyNumber: 10,
      position: 'Pivot' as const,
      goals: idx < 4 ? (idx === 0 ? 3 : idx === 1 ? 2 : 1) : 0,
      yellowCards: idx === 2 ? 1 : 0,
      redCards: 0,
    },
    {
      id: `pl-${team.id}-2`,
      teamId: team.id,
      teamName: team.name,
      name: `Ni Luh ${['Sinta', 'Devi', 'Rini', 'Wulan', 'Mega', 'Ayu'][idx % 6]} (${team.className})`,
      jerseyNumber: 7,
      position: 'Flank' as const,
      goals: idx === 0 ? 1 : 0,
      yellowCards: idx === 9 ? 1 : 0,
      redCards: 0,
    },
    {
      id: `pl-${team.id}-3`,
      teamId: team.id,
      teamName: team.name,
      name: `Kadek ${['Tia', 'Nia', 'Lia', 'Eka', 'Yanti', 'Dina'][idx % 6]} (${team.className})`,
      jerseyNumber: 1,
      position: 'Kiper' as const,
      goals: 0,
      yellowCards: 0,
      redCards: 0,
    },
  ]);

export const SEED_SCHEDULES: Array<Omit<MatchScheduleItem, 'createdAt' | 'updatedAt'>> = [
  { id: 'sch-1', competitionId: 'senam', title: 'Technical Meeting & Undian Nomor Tampil Senam', date: '2027-08-15', time: '09.00 WITA', venue: 'Aula Saraswati', status: 'selesai', notes: 'Seluruh perwakilan kelas wajib hadir.' },
  { id: 'sch-2', competitionId: 'senam', title: 'Pelaksanaan Senam Irama Sat Nangun Kerti Loka Bali', date: '2027-08-16', time: '08.00 WITA', venue: 'Lapangan Upacara Utama', status: 'selesai', notes: 'Pakaian olahraga rapi dengan atribut khas Bali.' },
  { id: 'sch-3', competitionId: 'lbb', title: 'Lomba Baris Berbaris (LBB) Sesi 1 & 2', date: '2027-08-17', time: '07.30 WITA', venue: 'Lapangan Basket Timur', status: 'berlangsung', notes: 'Durasi tampil maksimal 10 menit per peleton.' },
  { id: 'sch-4', competitionId: 'paduan-suara', title: 'Lomba Paduan Suara Antar Kelas', date: '2027-08-18', time: '08.30 WITA', venue: 'Aula Saraswati', status: 'terjadwal', notes: 'Lagu wajib: Mars SMAN 1 Tejakula.' },
  { id: 'sch-5', competitionId: 'futsal-putri', title: 'Babak Pendahuluan Futsal Putri (M01–M07)', date: '2027-08-18', time: '08.00 WITA', venue: 'Lapangan Utama SMAN 1 Tejakula', status: 'berlangsung', notes: '14 tim bertanding, 9 tim BYE ke 16 Besar.' },
  { id: 'sch-6', competitionId: 'cerdas-cermat', title: 'Penyisihan, Semifinal & Final Cerdas Cermat', date: '2027-08-19', time: '08.00 WITA', venue: 'Aula Saraswati', status: 'berlangsung', notes: 'Soal Wajib, Lemparan, dan Rebutan.' },
  { id: 'sch-7', competitionId: 'futsal-putri', title: 'Semifinal, Perebutan Juara 3 & Final Futsal Putri', date: '2027-08-21', time: '09.00 WITA', venue: 'Lapangan Utama SMAN 1 Tejakula', status: 'terjadwal', notes: 'Dilanjutkan penyerahan piala puncak HUT ke-40.' },
];

export const SEED_ANNOUNCEMENTS: Array<Omit<Announcement, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'ann-1',
    title: 'Pembukaan Resmi HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027',
    body: 'Seluruh siswa, guru, staf, dan undangan diharapkan hadir di Lapangan Upacara Utama pukul 07.00 WITA mengenakan pakaian adat madya atau seragam sesuai jadwal panitia.',
    date: '2027-08-16',
    priority: 'penting',
  },
  {
    id: 'ann-2',
    title: 'Pembaruan Bagan Futsal Putri (23 Tim Sistem Gugur)',
    body: 'Hasil undian resmi telah menetapkan 9 tim memperoleh BYE ke Babak 16 Besar dan 14 tim memulai dari Babak Pendahuluan. Pantau skor langsung melalui menu Live Score.',
    date: '2027-08-17',
    priority: 'info',
  },
  {
    id: 'ann-3',
    title: 'Verifikasi Nilai Dewan Juri & Pengesahan Berita Acara',
    body: 'Hasil lomba yang telah dikunci oleh Dewan Juri hanya dapat diubah oleh Super Admin dengan persetujuan Ketua Panitia dan tercatat pada log aktivitas sistem.',
    date: '2027-08-17',
    priority: 'info',
  },
];

export const SEED_WINNERS: Array<Omit<WinnerRecord, 'updatedAt'>> = [
  { id: 'senam', competitionId: 'senam', competitionName: 'Senam Irama Sat Nangun Kerti Loka Bali', juara1: 'Regu Senam XI-1', juara2: 'Regu Senam XII-2', juara3: 'Regu Senam XII-1', juara1ClassId: 'kelas-xi-1', juara2ClassId: 'kelas-xii-2', juara3ClassId: 'kelas-xii-1', harapan1: 'Regu Senam X-1', isOfficial: true },
  { id: 'lbb', competitionId: 'lbb', competitionName: 'Lomba Baris Berbaris (LBB)', juara1: 'Menunggu Pengesahan', juara2: 'Menunggu Pengesahan', juara3: 'Menunggu Pengesahan', isOfficial: false },
  { id: 'paduan-suara', competitionId: 'paduan-suara', competitionName: 'Paduan Suara', juara1: 'Belum Ditetapkan', juara2: 'Belum Ditetapkan', juara3: 'Belum Ditetapkan', isOfficial: false },
  { id: 'cerdas-cermat', competitionId: 'cerdas-cermat', competitionName: 'Cerdas Cermat', juara1: 'Menunggu Final', juara2: 'Menunggu Final', juara3: 'Menunggu Final', isOfficial: false },
  { id: 'futsal-putri', competitionId: 'futsal-putri', competitionName: 'Futsal Putri', juara1: 'Menunggu Final', juara2: 'Menunggu Final', juara3: 'Menunggu Perebutan Juara 3', isOfficial: false },
];

const HOMEROOM_TEACHERS = [
  'Ni Made Wati, S.Pd.', 'I Gede Yoga, S.Pd.', 'I Ketut Adi, S.Pd.', 'Ni Luh Sari, S.Pd.',
  'I Putu Agus, S.Pd.', 'Ni Wayan Dewi, S.Pd.', 'I Komang Sujana, S.Pd.', 'Dra. Ni Ketut Rai',
  'Ni Luh Raka, S.Pd.', 'I Wayan Dana, S.Pd.', 'I Putu Agus, S.Pd.', 'I Made Surya, S.Pd.',
  'Ni Kadek Yanti, S.Pd.', 'I Nyoman Jaya, S.Pd.', 'Ni Putu Rina, S.Pd.', 'I Gede Budi, S.Pd.',
  'Dra. Wayan Ari', 'I Ketut Suta, S.Pd.', 'I Nyoman Artana, S.Pd.', 'Ni Luh Pratiwi, S.Pd.',
  'I Made Putra, S.Pd.', 'Ni Made Ratih, S.Pd.', 'I Putu Hendra, S.Pd.',
];

export const SEED_CLASSES: Array<Omit<ClassRoom, 'createdAt' | 'updatedAt'>> = TEAM_CLASSES.map(
  (cls, idx) => {
    const grade = cls.startsWith('XII') ? 'XII' : cls.startsWith('XI') ? 'XI' : 'X';
    const classId = `kelas-${cls.toLowerCase()}`;
    const compIds = ['futsal-putri'];
    if (['X-1', 'X-2', 'XI-1', 'XI-3', 'XII-1', 'XII-2'].includes(cls)) compIds.push('senam');
    if (['X-1', 'X-3', 'XI-2', 'XII-1'].includes(cls)) compIds.push('lbb');
    if (['X-2', 'XI-1', 'XI-4', 'XII-1'].includes(cls)) compIds.push('paduan-suara');
    if (['X-1', 'XI-1', 'XII-1'].includes(cls)) compIds.push('cerdas-cermat');
    return {
      id: classId,
      name: cls,
      grade,
      homeroomTeacher: HOMEROOM_TEACHERS[idx] || `Wali Kelas ${cls}`,
      classLeader: CAPTAINS[idx] || `Ketua Kelas ${cls}`,
      companionName: HOMEROOM_TEACHERS[idx] || `Pendamping ${cls}`,
      participationStatus: 'aktif' as const,
      competitionIds: compIds,
    };
  }
);

export const SEED_NOTIFICATIONS: Array<Omit<NotificationItem, 'createdAt' | 'createdByUid'>> = [
  {
    id: 'notif-1',
    category: 'juara',
    title: 'Hasil Resmi Senam Irama Diumumkan',
    message: 'Juara 1 diraih Kelas XI-1, Juara 2 Kelas XII-2, dan Juara 3 Kelas XII-1. Poin klasemen telah diperbarui.',
  },
  {
    id: 'notif-2',
    category: 'pengesahan',
    title: 'Penilaian Senam Irama Dipublikasikan',
    message: 'Detail nilai aspek dan rata-rata dewan juri Senam Irama kini dapat diakses publik secara transparan.',
  },
  {
    id: 'notif-3',
    category: 'mulai',
    title: 'Futsal Putri 23 Kelas Siap Dimulai',
    message: '9 kelas mendapat BYE ke 16 Besar dan 14 kelas bertanding di Babak Pendahuluan. Pantau langsung di Live Score.',
  },
];
