import { useMemo, useState } from 'react';
import {
  Award,
  Camera,
  FileDown,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldCheck,
  Trophy,
  Vote,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildGeneralChampionshipStandings,
  getPointConfig,
  resolveSpecialAwards,
} from '../utils/championship';
import {
  exportFinalReportExcel,
  exportFinalReportPDF,
} from '../utils/exportUtils';

export default function FinalReportPage() {
  const {
    settings,
    competitions,
    classes,
    participants,
    teams,
    players,
    scores,
    matches,
    winners,
    sportsmanshipResults,
    voteTallies,
    votingConfig,
    gallery,
    schoolLogoSrc,
    hutLogoSrc,
    showToast,
  } = useApp();

  const [exporting, setExporting] = useState(false);

  const standings = useMemo(
    () =>
      buildGeneralChampionshipStandings(classes, winners, {
        points: getPointConfig(settings),
        requirePublished: Boolean(settings.requirePublishedForStandings),
        previousRanks: settings.previousStandingsRanks,
        participants,
        teams,
      }).rows,
    [classes, winners, settings, participants, teams]
  );

  const awards = useMemo(
    () =>
      resolveSpecialAwards({
        settings,
        classes,
        winners,
        sportsmanshipResults,
        voteTallies,
        votingLocked: Boolean(votingConfig.isLocked),
      }),
    [settings, classes, winners, sportsmanshipResults, voteTallies, votingConfig.isLocked]
  );

  const finishedMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === 'selesai')
        .sort((a, b) => a.matchNumber - b.matchNumber),
    [matches]
  );

  const sortedVotes = useMemo(
    () => [...voteTallies].sort((a, b) => b.count - a.count),
    [voteTallies]
  );

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportFinalReportPDF({
        settings,
        competitions,
        classes,
        participants,
        teams,
        players,
        scores,
        matches,
        winners,
        standings,
        awards,
        sportsmanshipResults,
        voteTallies,
        gallery,
      });
      showToast('Laporan Akhir PDF HUT ke-40 berhasil diunduh.');
    } catch (err) {
      console.error(err);
      showToast('Gagal membuat PDF Laporan Akhir.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcel = () => {
    try {
      exportFinalReportExcel({
        settings,
        competitions,
        classes,
        participants,
        teams,
        players,
        scores,
        matches,
        winners,
        standings,
        awards,
        sportsmanshipResults,
        voteTallies,
        gallery,
      });
      showToast('Laporan Akhir Excel (10 Sheet) berhasil diunduh.');
    } catch (err) {
      console.error(err);
      showToast('Gagal mengekspor Excel Laporan Akhir.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E4E0D9] bg-white p-5 sm:flex-row sm:items-center sm:justify-between no-print">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            <FileText className="h-4 w-4 text-[#C8961E]" />
            Arsip & Pertanggungjawaban Resmi
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-[#0F2142]">
            Laporan Akhir HUT ke-40 Tahun {settings.eventYear || '2027'}
          </h2>
          <p className="text-xs text-slate-600">
            Mencakup 10 bagian terstruktur siap cetak dalam format PDF maupun workbook Excel 10 lembar kerja.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Halaman
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Ekspor Excel (10 Sheet)
          </button>
          <button
            onClick={handleExportPdf}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-semibold text-white hover:bg-[#620D1D] cursor-pointer disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            {exporting ? 'Menyiapkan PDF...' : 'Unduh Laporan PDF'}
          </button>
        </div>
      </div>

      {/* Section 1: Identitas */}
      <section className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <img src={schoolLogoSrc} alt="Logo Sekolah" className="h-14 w-14 rounded-xl border border-slate-200 p-1 object-contain" />
            <img src={hutLogoSrc} alt="Logo HUT ke-40" className="h-14 w-14 rounded-xl border border-slate-200 p-1 object-contain" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
                1. Identitas Kegiatan
              </p>
              <h3 className="font-display text-lg font-bold text-[#0F2142]">
                {settings.eventTitle || 'HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027'}
              </h3>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-[#F6F5F2] p-3">
            <p className="text-slate-500">Sekolah</p>
            <p className="mt-0.5 font-bold text-[#0F2142]">{settings.schoolName || 'SMA Negeri 1 Tejakula'}</p>
          </div>
          <div className="rounded-xl bg-[#F6F5F2] p-3">
            <p className="text-slate-500">Tanggal & Tempat</p>
            <p className="mt-0.5 font-bold text-[#0F2142]">{settings.eventDate || '-'} · {settings.venue || '-'}</p>
          </div>
          <div className="rounded-xl bg-[#F6F5F2] p-3">
            <p className="text-slate-500">Kepala Sekolah</p>
            <p className="mt-0.5 font-bold text-[#0F2142]">{settings.principalName || '-'}</p>
          </div>
          <div className="rounded-xl bg-[#F6F5F2] p-3">
            <p className="text-slate-500">Ketua Panitia</p>
            <p className="mt-0.5 font-bold text-[#0F2142]">{settings.chairmanName || '-'}</p>
          </div>
        </div>
      </section>

      {/* Section 2, 3, 4: Summary Numbers + Branches */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <p className="text-xs text-slate-500">2. Cabang Lomba</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">{competitions.length}</p>
        </div>
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <p className="text-xs text-slate-500">3. Kelas Peserta</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#7B1124]">{classes.length}</p>
        </div>
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <p className="text-xs text-slate-500">4. Total Peserta / Regu / Tim</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">{participants.length + teams.length}</p>
        </div>
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <p className="text-xs text-slate-500">5. Entri Nilai Juri</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-700">{scores.length}</p>
        </div>
      </div>

      {/* Section 2 Table: 5 Cabang Lomba */}
      <section className="rounded-2xl border border-[#E4E0D9] bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-[#0F2142]">
            2. Ringkasan 5 Cabang Lomba & 7. Rekap Juara Tiap Cabang
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Cabang</th>
                <th className="px-4 py-2.5">Juara 1</th>
                <th className="px-4 py-2.5">Juara 2</th>
                <th className="px-4 py-2.5">Juara 3</th>
                <th className="px-4 py-2.5 text-center">Status Pengesahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {competitions.map((c) => {
                const w = winners.find((x) => x.competitionId === c.id);
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-bold text-[#0F2142]">{c.name}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#8A640E]">{w?.juara1 || '-'}</td>
                    <td className="px-4 py-2.5">{w?.juara2 || '-'}</td>
                    <td className="px-4 py-2.5">{w?.juara3 || '-'}</td>
                    <td className="px-4 py-2.5 text-center font-semibold">
                      <span className={w?.isOfficial ? 'text-emerald-700' : 'text-slate-400'}>
                        {w?.isOfficial ? 'Disahkan' : 'Draft / Belum'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 6: Futsal Putri Results */}
      <section className="rounded-2xl border border-[#E4E0D9] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-[#0F2142]">
            6. Hasil Pertandingan Futsal Putri (Laga Selesai)
          </h3>
          <span className="font-mono text-xs text-slate-500">
            {finishedMatches.length} / {matches.length} selesai
          </span>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2 text-center">No</th>
                <th className="px-4 py-2">Babak</th>
                <th className="px-4 py-2 text-right">Tim A</th>
                <th className="px-4 py-2 text-center">Skor</th>
                <th className="px-4 py-2">Tim B</th>
                <th className="px-4 py-2">Pemenang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {finishedMatches.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2 text-center font-mono text-slate-500">#{m.matchNumber}</td>
                  <td className="px-4 py-2">{m.roundLabel}</td>
                  <td className="px-4 py-2 text-right font-semibold">{m.teamAName || 'TBD'}</td>
                  <td className="px-4 py-2 text-center font-mono font-bold text-[#7B1124]">
                    {m.scoreA} – {m.scoreB}
                  </td>
                  <td className="px-4 py-2 font-semibold">{m.teamBName || 'TBD'}</td>
                  <td className="px-4 py-2 font-bold text-emerald-700">{m.winnerName || '-'}</td>
                </tr>
              ))}
              {finishedMatches.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    Belum ada pertandingan futsal yang berstatus selesai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 8: Klasemen Juara Umum 23 Kelas */}
      <section className="rounded-2xl border border-[#E4E0D9] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#C8961E]" />
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              8. Klasemen Juara Umum Antarkelas (23 Kelas)
            </h3>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {settings.standingsLocked ? 'Terkunci Final' : 'Sementara / Berjalan'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-center">Peringkat</th>
                <th className="px-4 py-2.5">Kelas</th>
                <th className="px-3 py-2.5 text-center">Juara 1</th>
                <th className="px-3 py-2.5 text-center">Juara 2</th>
                <th className="px-3 py-2.5 text-center">Juara 3</th>
                <th className="px-3 py-2.5 text-center">Seni</th>
                <th className="px-3 py-2.5 text-center">Olahraga</th>
                <th className="px-4 py-2.5 text-right">Total Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {standings.map((r) => (
                <tr key={r.classRoom.id} className={r.rank <= 3 && r.totalPoints > 0 ? 'bg-amber-50/40' : ''}>
                  <td className="px-4 py-2.5 text-center font-mono font-bold text-[#0F2142]">
                    {r.isTie ? `${r.rank} (Seri)` : r.rank}
                  </td>
                  <td className="px-4 py-2.5 font-bold text-[#0F2142]">Kelas {r.classRoom.name}</td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums">{r.juara1}</td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums">{r.juara2}</td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums">{r.juara3}</td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums">{r.artsPoints}</td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums">{r.sportsPoints}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                    {r.totalPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 9 & 10: Documentation + 7 Awards + Sportivitas + Voting */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#C8961E]" />
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              10. Penerima Penghargaan Khusus (7 Kategori)
            </h3>
          </div>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {awards.map((a) => (
              <div key={a.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-bold text-[#0F2142]">{a.title}</p>
                  <p className="text-[11px] text-slate-500">{a.metricLabel}</p>
                </div>
                <span className="font-display font-bold text-[#7B1124] shrink-0">
                  {a.enabled ? (a.winnerName !== '-' ? `Kelas ${a.winnerName}` : '-') : 'Nonaktif'}
                </span>
              </div>
            ))}
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2142]">
              <Camera className="h-4 w-4 text-[#C8961E]" />
              9. Dokumentasi Kegiatan (Galeri)
            </div>
            <p className="text-xs text-slate-600">
              Total tersimpan: <strong className="font-mono text-[#0F2142]">{gallery.length}</strong> dokumentasi ({gallery.filter((g) => g.mediaType === 'foto').length} foto, {gallery.filter((g) => g.mediaType === 'video').length} video).
            </p>
          </section>

          <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2142]">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              Ringkasan Sportivitas Resmi (5 Besar)
            </div>
            {sportsmanshipResults.slice(0, 5).map((s, i) => (
              <div key={s.classId} className="flex items-center justify-between text-xs">
                <span>{i + 1}. Kelas {s.className}</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">{s.finalScore.toFixed(2)}</span>
              </div>
            ))}
            {sportsmanshipResults.length === 0 && (
              <p className="text-xs text-slate-500">Belum ada hasil sportivitas disahkan.</p>
            )}
          </section>

          <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2142]">
              <Vote className="h-4 w-4 text-[#7B1124]" />
              Ringkasan Voting Kelas Terfavorit (Terpisah)
            </div>
            {sortedVotes.slice(0, 5).map((v, i) => (
              <div key={v.classId} className="flex items-center justify-between text-xs">
                <span>{i + 1}. Kelas {v.className}</span>
                <span className="font-mono font-bold text-[#7B1124] tabular-nums">{v.count} suara</span>
              </div>
            ))}
            {sortedVotes.length === 0 && (
              <p className="text-xs text-slate-500">Belum ada suara tercatat.</p>
            )}
          </section>
        </div>
      </div>

      {/* Section 3: Daftar 23 Kelas */}
      <section className="rounded-2xl border border-[#E4E0D9] bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="font-display text-sm font-bold text-[#0F2142]">
            3. Daftar 23 Kelas Peserta HUT ke-40
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">No</th>
                <th className="px-4 py-2">Kelas</th>
                <th className="px-4 py-2">Tingkat</th>
                <th className="px-4 py-2">Wali Kelas</th>
                <th className="px-4 py-2">Ketua Kelas</th>
                <th className="px-4 py-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.map((c, idx) => (
                <tr key={c.id}>
                  <td className="px-4 py-2 font-mono text-slate-500">{idx + 1}</td>
                  <td className="px-4 py-2 font-bold text-[#0F2142]">{c.name}</td>
                  <td className="px-4 py-2">Kelas {c.grade}</td>
                  <td className="px-4 py-2">{c.homeroomTeacher}</td>
                  <td className="px-4 py-2">{c.classLeader}</td>
                  <td className="px-4 py-2 text-center font-semibold text-emerald-700">
                    {c.participationStatus === 'aktif' ? 'Aktif' : 'Non-aktif'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
