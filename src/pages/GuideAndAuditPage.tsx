import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Play,
  Rocket,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import type { FutsalTeam, JudgingCriteria, MatchResult, Participant, ScoreRecord } from '../types';
import {
  buildParticipantRecap,
  calculateWeightedTotal,
  validateCriteriaWeights,
  validateScoreValue,
} from '../utils/scoring';
import {
  generateKnockoutBracket,
  getElapsedMatchMinute,
  validateBracketIntegrity,
} from '../utils/bracketGenerator';
import { SEED_FUTSAL_TEAMS } from '../data/seedData';
import { useApp } from '../context/AppContext';
import { runV5SimulationSuite, type SimulationCheck } from '../utils/championship';

type GuideTab = 'admin' | 'juri' | 'operator' | 'publik' | 'deployment' | 'uji';

interface SelfTestResult {
  name: string;
  category: string;
  passed: boolean;
  detail: string;
}

interface GuideAndAuditPageProps {
  publicOnly?: boolean;
}

function runAutomatedSelfTests(): SelfTestResult[] {
  const results: SelfTestResult[] = [];

  // 1. Valid weight sum = 100%
  const goodCriteria: JudgingCriteria[] = [
    { id: 'c1', competitionId: 'senam', name: 'Kekompakan', weight: 40, order: 1 },
    { id: 'c2', competitionId: 'senam', name: 'Teknik', weight: 35, order: 2 },
    { id: 'c3', competitionId: 'senam', name: 'Ekspresi', weight: 25, order: 3 },
  ];
  const wGood = validateCriteriaWeights(goodCriteria);
  results.push({
    name: 'Validasi total bobot tepat 100%',
    category: 'Penilaian',
    passed: wGood.valid && wGood.totalWeight === 100,
    detail: wGood.message,
  });

  // 2. Reject invalid weight sum != 100%
  const badCriteria: JudgingCriteria[] = [
    { id: 'c1', competitionId: 'senam', name: 'Kekompakan', weight: 50, order: 1 },
    { id: 'c2', competitionId: 'senam', name: 'Teknik', weight: 30, order: 2 },
  ];
  const wBad = validateCriteriaWeights(badCriteria);
  results.push({
    name: 'Tolak bobot kriteria ≠ 100%',
    category: 'Penilaian',
    passed: !wBad.valid,
    detail: wBad.message,
  });

  // 3. Weighted calculation precision
  const total = calculateWeightedTotal(goodCriteria, { c1: 90, c2: 80, c3: 88 });
  const expected = 90 * 0.4 + 80 * 0.35 + 88 * 0.25; // 36 + 28 + 22 = 86
  results.push({
    name: 'Akurasi rumus nilai berbobot',
    category: 'Penilaian',
    passed: Math.abs(total - expected) < 0.01,
    detail: `Hasil: ${total}, seharusnya: ${expected}`,
  });

  // 4. Reject blank/out-of-range score
  const vBlank = validateScoreValue('');
  const vNeg = validateScoreValue('-5');
  const vOver = validateScoreValue('105');
  const vOk = validateScoreValue('87.5');
  results.push({
    name: 'Blokir nilai kosong, negatif, dan >100',
    category: 'Validasi',
    passed: !vBlank.valid && !vNeg.valid && !vOver.valid && vOk.valid && vOk.value === 87.5,
    detail: 'Kosong/negatif/>100 ditolak; 87.5 diterima.',
  });

  // 5. Multi-judge average & penalty deduction & tie detection
  const mockParticipants: Participant[] = [
    { id: 'p1', competitionId: 'lbb', name: 'Regu A', className: 'XII-1', drawNumber: 1, penaltyPoints: 2, isLocked: false },
    { id: 'p2', competitionId: 'lbb', name: 'Regu B', className: 'XI-1', drawNumber: 2, penaltyPoints: 0, isLocked: false },
  ];
  const mockScores: ScoreRecord[] = [
    { id: 's1', competitionId: 'lbb', participantId: 'p1', judgeId: 'j1', judgeName: 'J1', criteriaScores: {}, weightedTotal: 90, isLocked: false, updatedByUid: 'u1' },
    { id: 's2', competitionId: 'lbb', participantId: 'p1', judgeId: 'j2', judgeName: 'J2', criteriaScores: {}, weightedTotal: 80, isLocked: false, updatedByUid: 'u1' },
    { id: 's3', competitionId: 'lbb', participantId: 'p2', judgeId: 'j1', judgeName: 'J1', criteriaScores: {}, weightedTotal: 83, isLocked: false, updatedByUid: 'u1' },
  ];
  const recap = buildParticipantRecap(mockParticipants, mockScores, 'lbb', true);
  // p1 avg = 85, penalty = 2 => final = 83; p2 avg = 83 => tie!
  const tieOk =
    recap.length === 2 &&
    recap[0].finalScore === 83 &&
    recap[1].finalScore === 83 &&
    recap[0].isTie &&
    recap[1].isTie;
  results.push({
    name: 'Rata-rata multi-juri, penalti LBB & deteksi seri',
    category: 'Penilaian',
    passed: tieOk,
    detail: `Regu A akhir ${recap[0]?.finalScore}, Regu B akhir ${recap[1]?.finalScore} (seri terdeteksi: ${tieOk ? 'Ya' : 'Tidak'}).`,
  });

  // 6. 23-team Futsal knockout bracket structure (7 prelim + 9 BYE = 23 matches)
  const rawBracket = generateKnockoutBracket(SEED_FUTSAL_TEAMS as FutsalTeam[], { halfMinutes: 15, extraMinutes: 5 });
  const prelim = rawBracket.filter((m) => m.round === 'pendahuluan').length;
  const r16 = rawBracket.filter((m) => m.round === '16_besar').length;
  const qf = rawBracket.filter((m) => m.round === 'perempat_final').length;
  const sf = rawBracket.filter((m) => m.round === 'semifinal').length;
  const third = rawBracket.filter((m) => m.round === 'juara_3').length;
  const fin = rawBracket.filter((m) => m.round === 'final').length;
  const bracketOk = prelim === 7 && r16 === 8 && qf === 4 && sf === 2 && third === 1 && fin === 1 && rawBracket.length === 23;
  results.push({
    name: 'Struktur bagan Futsal Putri 23 tim',
    category: 'Futsal',
    passed: bracketOk,
    detail: `Pendahuluan ${prelim}, 16B ${r16}, QF ${qf}, SF ${sf}, J3 ${third}, Final ${fin} (Total ${rawBracket.length} laga).`,
  });

  // 7. Integrity validator catches duplicate classes
  const integrity = validateBracketIntegrity(
    SEED_FUTSAL_TEAMS as FutsalTeam[],
    rawBracket.map((m) => ({ ...m, updatedAt: '' })) as MatchResult[]
  );
  const dupTeams = [...(SEED_FUTSAL_TEAMS as FutsalTeam[]), { ...(SEED_FUTSAL_TEAMS[0] as FutsalTeam), id: 'dup-team' }];
  const dupIntegrity = validateBracketIntegrity(
    dupTeams,
    rawBracket.map((m) => ({ ...m, updatedAt: '' })) as MatchResult[]
  );
  results.push({
    name: 'Deteksi tim duplikat per kelas & slot ganda',
    category: 'Futsal',
    passed: integrity.valid && !dupIntegrity.valid && dupIntegrity.duplicateClasses.length > 0,
    detail: integrity.valid
      ? `Data 23 tim valid; uji duplikasi berhasil menangkap kelas ganda (${dupIntegrity.duplicateClasses.join(', ')}).`
      : integrity.issues.join(' '),
  });

  // 8. ET1 / ET2 elapsed minute calculation
  const etMatch = { halfDurationMinutes: 15, extraTimeMinutes: 5, period: 'ET2' } as MatchResult;
  const minute = getElapsedMatchMinute(etMatch, 2 * 60); // 3 min elapsed in ET2 => 30 + 5 + 3 = 38'
  results.push({
    name: 'Perhitungan menit perpanjangan waktu (ET1/ET2)',
    category: 'Live Score',
    passed: minute === 38,
    detail: `Hasil menit ET2: ${minute}' (seharusnya 38').`,
  });

  return results;
}

export default function GuideAndAuditPage({ publicOnly = false }: GuideAndAuditPageProps) {
  const { dbOnline, classes, competitions, teams, matches } = useApp();
  const [tab, setTab] = useState<GuideTab>(publicOnly ? 'publik' : 'admin');
  const [testResults, setTestResults] = useState<SelfTestResult[] | null>(null);
  const [v5SimResults, setV5SimResults] = useState<SimulationCheck[] | null>(null);

  const visibleTabs: Array<{ id: GuideTab; label: string; icon: React.ComponentType<{ className?: string }> }> = publicOnly
    ? [{ id: 'publik', label: 'Panduan Pengunjung Publik', icon: Globe }]
    : [
        { id: 'admin', label: 'Admin', icon: Shield },
        { id: 'juri', label: 'Juri', icon: ClipboardCheck },
        { id: 'operator', label: 'Operator', icon: Users },
        { id: 'publik', label: 'Publik', icon: Globe },
        { id: 'deployment', label: 'Deployment', icon: Rocket },
        { id: 'uji', label: 'Uji Sistem V4', icon: Play },
      ];

  const passedCount = testResults ? testResults.filter((r) => r.passed).length : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
          <BookOpen className="h-4 w-4 text-[#C8961E]" />
          Dokumentasi Resmi V4
        </div>
        <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#0F2142]">
          {publicOnly
            ? 'Panduan Pengunjung Portal Publik HUT ke-40'
            : 'Panduan Penggunaan, Audit & Checklist Deployment'}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Panduan operasional langkah demi langkah bagi panitia, dewan juri, operator lapangan, dan pengunjung publik SMA Negeri 1 Tejakula Tahun 2027.
        </p>
      </div>

      {!publicOnly && (
        <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg overflow-x-auto w-fit max-w-full">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563] hover:text-[#0F2142]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {tab === 'admin' && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0F2142]">Panduan Super Admin / Panitia Inti</h3>
          <ol className="list-decimal pl-5 space-y-2.5 text-sm text-[#334155] leading-relaxed">
            <li><strong>Login Aman:</strong> Masuk menggunakan akun Google terdaftar melalui tombol <em>Masuk Panitia</em>. Tidak ada kata sandi yang disimpan di database.</li>
            <li><strong>Kelola 23 Kelas:</strong> Buka menu <em>Data Kelas (23)</em> untuk memperbarui nama wali kelas, ketua kelas, pendamping, dan keikutsertaan cabang.</li>
            <li><strong>Kelola Peserta & Juri:</strong> Daftarkan peserta per cabang di <em>Data Peserta</em>, dan atur peran pengguna (Juri/Operator/Admin) di <em>Data Juri → Akun & Peran</em>.</li>
            <li><strong>Susun Jadwal & Pengumuman:</strong> Gunakan <em>Jadwal Perlombaan</em> (terdeteksi otomatis bila ada bentrok waktu & lokasi).</li>
            <li><strong>Validasi & Kunci Nilai:</strong> Periksa rekap tiap cabang (bobot wajib tepat 100%). Setelah final, klik <em>Sahkan & Tetapkan Juara</em> dan kunci bagan Futsal Putri.</li>
            <li><strong>Koreksi / Pembatalan Laga Futsal:</strong> Buka <em>Live Score Futsal</em>, pilih laga, klik <em>Koreksi / Batalkan Laga</em>, dan isi alasan wajib (tercatat permanen di Log Aktivitas).</li>
            <li><strong>Cetak Laporan & Sertifikat:</strong> Unduh Berita Acara PDF, piagam digital, workbook Excel, atau poster QR Code.</li>
            <li><strong>Backup Rutin:</strong> Buka <em>Backup & Pemulihan</em> sebelum dan sesudah hari perlombaan untuk mengunduh JSON lengkap serta CSV per kategori.</li>
          </ol>
        </div>
      )}

      {tab === 'juri' && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0F2142]">Panduan Dewan Juri</h3>
          <ol className="list-decimal pl-5 space-y-2.5 text-sm text-[#334155] leading-relaxed">
            <li>Masuk menggunakan email Google yang telah diaktifkan sebagai <strong>Dewan Juri</strong> oleh Super Admin pada cabang tugas Anda.</li>
            <li>Buka menu <em>Penilaian Lomba</em> lalu pilih nama Anda dan peserta sesuai nomor undian tampil.</li>
            <li>Isi nilai setiap aspek dengan rentang <strong>0–100</strong>. Kolom kosong tidak akan dihitung sebagai angka 0 dan tombol simpan akan aktif setelah seluruh aspek terisi valid.</li>
            <li>Gunakan tombol <em>Simulasi Nilai</em> jika ingin mencoba perhitungan bobot tanpa menyimpan ke database.</li>
            <li>Klik <strong>Simpan Nilai</strong> untuk draf atau <strong>Simpan &amp; Kunci</strong> jika penilaian sudah final. Nilai yang sudah dikunci hanya dapat dibuka kembali oleh Super Admin.</li>
            <li>Untuk lomba Cerdas Cermat, koordinasikan pencatatan skor babak Penyisihan/Semifinal/Final bersama operator.</li>
          </ol>
        </div>
      )}

      {tab === 'operator' && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0F2142]">Panduan Operator Lapangan & Live Score</h3>
          <ol className="list-decimal pl-5 space-y-2.5 text-sm text-[#334155] leading-relaxed">
            <li>Pastikan indikator di kanan atas Live Score berwarna hijau (<strong>Terhubung Realtime</strong>). Jika muncul peringatan merah <em>Offline</em>, hentikan input sementara sampai koneksi pulih.</li>
            <li>Pilih nomor pertandingan yang sesuai. Pastikan kedua tim sudah terisi (bukan <em>TBD</em>) sebelum menekan <strong>START</strong>.</li>
            <li>Hindari dua operator mengubah laga yang sama secara bersamaan. Jika muncul peringatan pembaruan dari perangkat lain, koordinasikan dulu.</li>
            <li>Gunakan tombol <strong>+ GOL TIM A / B</strong> untuk mencatat gol (opsional pilih pencetak gol) serta tombol kartu kuning/merah untuk disiplin pemain.</li>
            <li>Tombol <strong>− Gol</strong> kini meminta konfirmasi terlebih dahulu agar tidak terjadi kesalahan pencet.</li>
            <li>Saat laga selesai, klik <strong>AKHIRI PERTANDINGAN</strong>. Jika seri, isi hasil adu penalti yang berbeda. Pemenang otomatis melaju ke babak berikutnya.</li>
            <li>Klik <strong>Jadikan Layar Utama Publik</strong> agar pertandingan aktif langsung muncul di Portal Publik dan TV Mode.</li>
          </ol>
        </div>
      )}

      {tab === 'publik' && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0F2142]">Panduan Pengunjung Publik (Tanpa Login)</h3>
          <ol className="list-decimal pl-5 space-y-2.5 text-sm text-[#334155] leading-relaxed">
            <li><strong>Beranda & Klasemen:</strong> Lihat ringkasan kegiatan, pengumuman terbaru, dan klasemen sementara 23 kelas.</li>
            <li><strong>Live Score Futsal:</strong> Pantau skor, babak, dan waktu pertandingan secara langsung dari ponsel atau layar proyektor.</li>
            <li><strong>Bagan & Hasil Pertandingan:</strong> Telusuri seluruh 23 pertandingan Futsal Putri dari babak pendahuluan hingga Final.</li>
            <li><strong>Hasil Penilaian & Peringkat:</strong> Nilai dewan juri tampil terbuka setelah dipublikasikan dan disahkan oleh panitia.</li>
            <li><strong>Pencarian & QR Code:</strong> Gunakan menu <em>Pencarian</em> untuk menemukan kelas/peserta dengan cepat, atau pindai QR Code poster untuk membuka cabang langsung.</li>
            <li><strong>Galeri & TV Mode:</strong> Nikmati dokumentasi foto/video HUT ke-40 atau tekan tombol <em>TV Mode</em> untuk tampilan layar penuh.</li>
          </ol>
        </div>
      )}

      {tab === 'deployment' && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0F2142]">Checklist Persiapan Deployment & Publikasi</h3>
          <div className="space-y-2.5 text-sm text-[#334155]">
            <div className="flex items-start gap-2.5 rounded-lg bg-[#F6F5F2] p-3">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span><strong>Database & Security Rules:</strong> Pastikan aturan keamanan Firestore terbaru telah terpasang dan tidak mengizinkan akses tulis publik tanpa autentikasi.</span>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg bg-[#F6F5F2] p-3">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span><strong>Authorized Domains (Firebase Console):</strong> Setelah mempublikasikan aplikasi, tambahkan domain produksi ke <em>Authentication → Settings → Authorized domains</em> agar Google Sign-In berjalan mulus.</span>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg bg-[#F6F5F2] p-3">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span><strong>Uji Mode Demo Dulu:</strong> Jalankan simulasi di menu <em>Mode Demo &amp; Simulasi</em> sebelum hari-H tanpa mengganggu data resmi.</span>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg bg-[#F6F5F2] p-3">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span><strong>Backup Pra-Acara:</strong> Unduh cadangan JSON lengkap dan Excel tepat sebelum acara pembukaan dimulai.</span>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg bg-[#F6F5F2] p-3">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span><strong>Publikasi Resmi:</strong> Gunakan tombol <strong>Publish</strong> di chat / AI Studio untuk memperbarui tautan publik aplikasi.</span>
            </div>
          </div>
        </div>
      )}

      {tab === 'uji' && !publicOnly && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2142]">
                Uji Otomatis Logika Sistem V4
              </h3>
              <p className="text-xs text-[#6B7280]">
                Menjalankan pemeriksaan langsung terhadap rumus bobot, validasi input kosong, deteksi seri, bagan 23 tim, deteksi duplikat, dan timer ET1/ET2.
              </p>
            </div>
            <button
              onClick={() => setTestResults(runAutomatedSelfTests())}
              className="inline-flex items-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#620D1D] cursor-pointer shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Jalankan Uji Sekarang
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-[#E4E0D9] bg-[#F6F5F2] p-3">
              <p className="text-[#6B7280]">Status Koneksi DB</p>
              <p className={`font-bold mt-0.5 ${dbOnline ? 'text-emerald-700' : 'text-red-700'}`}>
                {dbOnline ? 'Terhubung' : 'Terputus'}
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E0D9] bg-[#F6F5F2] p-3">
              <p className="text-[#6B7280]">Kelas / Cabang</p>
              <p className="font-mono font-bold text-[#0F2142] mt-0.5">{classes.length} / {competitions.length}</p>
            </div>
            <div className="rounded-lg border border-[#E4E0D9] bg-[#F6F5F2] p-3">
              <p className="text-[#6B7280]">Tim / Laga Futsal</p>
              <p className="font-mono font-bold text-[#0F2142] mt-0.5">{teams.length} / {matches.length}</p>
            </div>
            <div className="rounded-lg border border-[#E4E0D9] bg-[#F6F5F2] p-3">
              <p className="text-[#6B7280]">Hasil Uji Otomatis</p>
              <p className="font-mono font-bold text-[#0F2142] mt-0.5">
                {testResults ? `${passedCount} / ${testResults.length} Lulus` : 'Belum dijalankan'}
              </p>
            </div>
          </div>

          {testResults && (
            <div className="divide-y divide-[#ECE9E2] rounded-xl border border-[#E4E0D9] overflow-hidden">
              {testResults.map((r, i) => (
                <div key={i} className="flex items-start justify-between gap-4 px-4 py-3 text-xs bg-white">
                  <div className="flex items-start gap-2.5">
                    {r.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold text-[#0F2142]">{r.name}</p>
                      <p className="text-[#6B7280] mt-0.5">{r.detail}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-bold uppercase ${
                      r.passed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {r.passed ? 'LULUS' : 'GAGAL'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Simulasi Pengujian V5 (23 Kelas — Terisolasi di Memori) */}
          <div className="border-t border-[#E4E0D9] pt-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="font-display text-base font-bold text-[#0F2142]">
                  Simulasi Pengujian V5 (23 Kelas di Memori)
                </h4>
                <p className="text-xs text-[#6B7280]">
                  Menguji 9 skenario Kejuaraan Umum: akumulasi poin, draft/duplikat diabaikan, tie-break Juara 1, seri mutlak, pembaruan otomatis, rata-rata sportivitas, isolasi voting, kunci pengumuman, dan 7 penghargaan khusus. Tidak menulis ke database resmi.
                </p>
              </div>
              <button
                onClick={() => setV5SimResults(runV5SimulationSuite())}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2142] px-4 py-2 text-xs font-bold text-white hover:bg-[#193363] cursor-pointer shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                Jalankan Simulasi V5
              </button>
            </div>
            {v5SimResults && (
              <div className="divide-y divide-[#ECE9E2] rounded-xl border border-[#E4E0D9] overflow-hidden">
                {v5SimResults.map((r) => (
                  <div key={r.id} className="flex items-start justify-between gap-4 px-4 py-3 text-xs bg-white">
                    <div className="flex items-start gap-2.5">
                      {r.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-bold text-[#0F2142]">{r.label}</p>
                        <p className="text-[#6B7280] mt-0.5">{r.detail}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 font-bold uppercase ${r.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                      {r.passed ? 'LULUS' : 'GAGAL'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
