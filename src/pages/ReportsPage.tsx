import { useState } from 'react';
import { Award, Building2, Database, Download, FileSpreadsheet, FileText, Printer, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildClassStandings, buildParticipantRecap } from '../utils/scoring';
import {
  downloadJsonBackup,
  exportBracketPDF,
  exportCertificatePDF,
  exportClassesPDF,
  exportClassStandingsPDF,
  exportFullExcelWorkbook,
  exportFutsalResultsPDF,
  exportJudgeFormPDF,
  exportParticipantsPDF,
  exportRecapPDF,
  exportSchedulePDF,
  exportWinnersPDF,
} from '../utils/exportUtils';

export function ReportsPage() {
  const {
    settings,
    competitions,
    participants,
    classes,
    teams,
    players,
    criteria,
    scores,
    judgePublicProfiles,
    schedules,
    matches,
    winners,
    announcements,
    showToast,
  } = useApp();

  const [selectedCompId, setSelectedCompId] = useState('senam');
  const [certCompId, setCertCompId] = useState('senam');
  const [certRank, setCertRank] = useState<'1' | '2' | '3'>('1');

  const selectedComp = competitions.find((c) => c.id === selectedCompId) || competitions[0];
  const compMap = Object.fromEntries(competitions.map((c) => [c.id, c.shortName || c.name]));

  const certWinner = winners.find((w) => w.competitionId === certCompId) || winners[0];
  const certRecipient =
    certRank === '1'
      ? certWinner?.juara1
      : certRank === '2'
      ? certWinner?.juara2
      : certWinner?.juara3;

  const standings = buildClassStandings(classes, winners, {
    j1: settings.pointsJuara1 ?? 5,
    j2: settings.pointsJuara2 ?? 3,
    j3: settings.pointsJuara3 ?? 1,
  });

  const runAction = async (fn: () => void | Promise<void>, label: string) => {
    try {
      await fn();
      showToast(`${label} berhasil diunduh.`);
    } catch (err) {
      console.error(err);
      showToast(`Gagal mengekspor ${label}.`, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F2142]">
            Pusat Cetak & Publikasi Laporan Resmi
          </h2>
          <p className="text-sm text-[#4B5563] mt-0.5">
            Semua laporan PDF dilengkapi logo SMA Negeri 1 Tejakula, logo HUT ke-40, dan kolom tanda tangan resmi.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <label className="text-xs font-semibold text-[#4B5563]">Cabang:</label>
          <select
            value={selectedCompId}
            onChange={(e) => setSelectedCompId(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white"
          >
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>{c.shortName || c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Special Certificate / Piagam Generator */}
      <div className="rounded-xl border border-[#C8961E]/35 bg-[#FFFDF7] p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#8A640E]">
            <Award className="h-5 w-5" />
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Cetak Piagam / Sertifikat Pemenang (PDF)
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Pilih cabang lomba dan peringkat juara untuk mengunduh piagam penghargaan landscape siap cetak.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={certCompId}
            onChange={(e) => setCertCompId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
          >
            {winners.map((w) => (
              <option key={w.id} value={w.competitionId}>{w.competitionName}</option>
            ))}
          </select>
          <select
            value={certRank}
            onChange={(e) => setCertRank(e.target.value as '1' | '2' | '3')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="1">Juara 1</option>
            <option value="2">Juara 2</option>
            <option value="3">Juara 3</option>
          </select>
          <button
            onClick={() => {
              if (!certWinner || !certRecipient || certRecipient === '-') {
                showToast('Pemenang belum diisi untuk cabang dan peringkat ini.', 'error');
                return;
              }
              runAction(
                () =>
                  exportCertificatePDF(settings, {
                    winnerName: certRecipient,
                    awardLabel: `Juara ${certRank}`,
                    competitionName: certWinner.competitionName,
                  }),
                'Piagam Penghargaan PDF'
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8961E] px-4 py-2 text-xs font-bold text-[#0F2142] hover:bg-[#B08316] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Piagam PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <ReportCard
          title="1. Daftar 23 Kelas Peserta"
          desc="Daftar lengkap 23 kelas beserta wali kelas, ketua kelas, cabang yang diikuti, dan status aktif."
          actionLabel="Unduh PDF"
          icon={Building2}
          accent="navy"
          onClick={() =>
            runAction(() => exportClassesPDF(settings, classes, compMap), 'Daftar 23 Kelas')
          }
        />

        <ReportCard
          title="2. Daftar Peserta Lomba"
          desc={`Daftar nomor undian, kelas, anggota, dan pendamping (${selectedComp?.shortName || '-'}).`}
          actionLabel="Unduh PDF"
          icon={Printer}
          onClick={() =>
            selectedComp &&
            runAction(
              () =>
                exportParticipantsPDF(
                  settings,
                  selectedComp.name,
                  selectedComp.type === 'futsal'
                    ? teams.map((t) => ({
                        drawNumber: t.drawNumber,
                        name: t.name,
                        className: t.className,
                        detail: `Kapten: ${t.captainName}`,
                        coach: t.coachName || '-',
                      }))
                    : participants
                        .filter((p) => p.competitionId === selectedComp.id)
                        .map((p) => ({
                          drawNumber: p.drawNumber,
                          name: p.name,
                          className: p.className,
                          detail: p.members || '-',
                          coach: p.coachName || '-',
                        }))
                ),
              'Daftar Peserta'
            )
          }
        />

        <ReportCard
          title="3. Jadwal Perlombaan"
          desc="Agenda lengkap seluruh cabang lomba HUT ke-40 Tahun 2027."
          actionLabel="Unduh PDF"
          icon={Printer}
          onClick={() =>
            runAction(() => exportSchedulePDF(settings, schedules, compMap), 'Jadwal Perlombaan')
          }
        />

        <ReportCard
          title="4. Formulir Penilaian Juri"
          desc={`Lembar penilaian kosong siap cetak untuk dewan juri (${selectedComp?.shortName || '-'}).`}
          actionLabel="Unduh PDF"
          icon={FileText}
          onClick={() =>
            selectedComp &&
            runAction(
              () =>
                exportJudgeFormPDF(
                  settings,
                  selectedComp,
                  criteria.filter((c) => c.competitionId === selectedComp.id),
                  participants.filter((p) => p.competitionId === selectedComp.id)
                ),
              'Formulir Penilaian Juri'
            )
          }
        />

        <ReportCard
          title="5. Rekapitulasi Nilai & Berita Acara"
          desc={`Tabel nilai tiap juri, rata-rata, pengurangan, dan Berita Acara (${selectedComp?.shortName || '-'}).`}
          actionLabel="Unduh PDF"
          icon={FileText}
          onClick={() =>
            selectedComp &&
            runAction(
              () =>
                exportRecapPDF(
                  settings,
                  selectedComp,
                  judgePublicProfiles,
                  buildParticipantRecap(participants, scores, selectedComp.id, Boolean(selectedComp.hasPenalty)),
                  true
                ),
              'Berita Acara & Rekap Nilai'
            )
          }
        />

        <ReportCard
          title="6. Bagan Futsal Putri (23 Tim)"
          desc="Format landscape lengkap alur pertandingan sistem gugur 7 laga pendahuluan hingga Final."
          actionLabel="Unduh PDF"
          icon={Trophy}
          accent="navy"
          onClick={() =>
            runAction(() => exportBracketPDF(settings, matches), 'Bagan Futsal Putri')
          }
        />

        <ReportCard
          title="7. Hasil Pertandingan Futsal Putri"
          desc="Riwayat skor, penalti, pencetak gol terbanyak, dan kartu kuning/merah."
          actionLabel="Unduh PDF"
          icon={Printer}
          onClick={() =>
            runAction(() => exportFutsalResultsPDF(settings, matches, players), 'Hasil Futsal Putri')
          }
        />

        <ReportCard
          title="8. Rekapitulasi Daftar Pemenang"
          desc="Juara 1, 2, dan 3 seluruh 5 cabang perlombaan beserta status pengesahan."
          actionLabel="Unduh PDF"
          icon={Award}
          onClick={() => runAction(() => exportWinnersPDF(settings, winners), 'Daftar Pemenang')}
        />

        <ReportCard
          title="9. Klasemen Prestasi Antarkelas"
          desc="Perolehan poin dan medali tiap kelas dengan aturan tie-breaker otomatis."
          actionLabel="Unduh PDF"
          icon={Trophy}
          accent="gold"
          onClick={() =>
            runAction(() => exportClassStandingsPDF(settings, standings), 'Klasemen Antarkelas')
          }
        />

        <ReportCard
          title="10. Ekspor Lengkap Excel (.xlsx)"
          desc="Workbook Excel berisi seluruh sheet juara, peserta, nilai juri, futsal, dan jadwal."
          actionLabel="Unduh Excel"
          icon={FileSpreadsheet}
          accent="navy"
          onClick={() =>
            runAction(
              () =>
                exportFullExcelWorkbook({
                  competitions,
                  participants,
                  teams,
                  players,
                  scores,
                  matches,
                  schedules,
                  winners,
                }),
              'Laporan Excel'
            )
          }
        />

        <ReportCard
          title="Cadangkan Database (JSON)"
          desc="Unduh seluruh salinan data perlombaan sebagai arsip cadangan offline."
          actionLabel="Unduh Backup"
          icon={Database}
          accent="gold"
          onClick={() =>
            runAction(
              () =>
                downloadJsonBackup({
                  exportedAt: new Date().toISOString(),
                  settings,
                  classes,
                  competitions,
                  participants,
                  teams,
                  players,
                  judgePublicProfiles,
                  criteria,
                  scores,
                  schedules,
                  matches,
                  winners,
                  announcements,
                }),
              'Backup Database JSON'
            )
          }
        />
      </div>
    </div>
  );
}

function ReportCard({
  title,
  desc,
  actionLabel,
  icon: Icon,
  accent = 'maroon',
  onClick,
}: {
  title: string;
  desc: string;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'maroon' | 'navy' | 'gold';
  onClick: () => void;
}) {
  const btnCls =
    accent === 'navy'
      ? 'bg-[#0F2142] hover:bg-[#162E59] text-white'
      : accent === 'gold'
      ? 'bg-[#C8961E] hover:bg-[#A87B0A] text-[#0F2142]'
      : 'bg-[#7B1124] hover:bg-[#630C1C] text-white';

  return (
    <div className="bg-white border border-[#E4E0D9] rounded-xl p-5 flex flex-col justify-between gap-4">
      <div className="space-y-2">
        <div className="w-9 h-9 rounded-lg bg-[#F6F5F2] border border-[#E4E0D9] flex items-center justify-center text-[#0F2142]">
          <Icon className="w-4 h-4" />
        </div>
        <h3 className="font-display text-sm font-bold text-[#0F2142]">{title}</h3>
        <p className="text-xs text-[#4B5563] leading-relaxed">{desc}</p>
      </div>
      <button
        onClick={onClick}
        className={`w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${btnCls}`}
      >
        <Download className="w-3.5 h-3.5" />
        {actionLabel}
      </button>
    </div>
  );
}
