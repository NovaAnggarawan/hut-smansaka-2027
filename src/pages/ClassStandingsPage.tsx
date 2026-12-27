import React, { useMemo } from 'react';
import { Award, Download, Medal, Trophy } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { buildClassStandings } from '../utils/scoring';
import { exportCertificatePDF, exportClassStandingsPDF } from '../utils/exportUtils';

interface ClassStandingsPageProps {
  compact?: boolean;
  hideCertificates?: boolean;
}

export default function ClassStandingsPage({
  compact = false,
  hideCertificates = false,
}: ClassStandingsPageProps) {
  const { classes, winners, settings, showToast } = useApp();

  const j1Pts = settings.pointsJuara1 ?? 5;
  const j2Pts = settings.pointsJuara2 ?? 3;
  const j3Pts = settings.pointsJuara3 ?? 1;

  const standings = useMemo(
    () => buildClassStandings(classes, winners, { j1: j1Pts, j2: j2Pts, j3: j3Pts }),
    [classes, winners, j1Pts, j2Pts, j3Pts]
  );

  const officialWinners = useMemo(() => winners.filter((w) => w.isOfficial), [winners]);
  const topClass = standings.find((r) => r.totalPoints > 0) || null;
  const totalMedals = standings.reduce((acc, r) => acc + r.totalMedals, 0);

  const chartData = useMemo(
    () =>
      standings
        .filter((r) => r.totalPoints > 0)
        .slice(0, 10)
        .map((r) => ({
          name: r.classRoom.name,
          poin: r.totalPoints,
          j1: r.juara1,
          j2: r.juara2,
          j3: r.juara3,
        })),
    [standings]
  );

  const handleCert = async (winnerName: string, awardLabel: string, competitionName: string) => {
    if (!winnerName || winnerName === '-') {
      showToast('Nama pemenang belum diisi.', 'error');
      return;
    }
    await exportCertificatePDF(settings, { winnerName, awardLabel, competitionName });
    showToast(`Piagam ${awardLabel} untuk ${winnerName} diunduh.`, 'success');
  };

  return (
    <div className="space-y-6">
      {!compact && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C8961E]">
              Klasemen Prestasi Resmi
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
              Klasemen Prestasi Antarkelas
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Dihitung otomatis hanya dari hasil lomba yang sudah disahkan · Juara 1 = {j1Pts} poin · Juara 2 = {j2Pts} poin · Juara 3 = {j3Pts} poin
            </p>
          </div>
          <button
            onClick={() => exportClassStandingsPDF(settings, standings)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Cetak Klasemen PDF
          </button>
        </div>
      )}

      {/* Highlights */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#C8961E]/30 bg-gradient-to-br from-[#FFFDF7] to-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#8A640E]">
            <Trophy className="h-4 w-4" />
            Peringkat 1 Sementara / Umum
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#0F2142]">
            {topClass ? topClass.classRoom.name : 'Menunggu Pengesahan'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {topClass
              ? `${topClass.totalPoints} poin · ${topClass.juara1} J1 · ${topClass.juara2} J2 · ${topClass.juara3} J3`
              : 'Belum ada cabang lomba disahkan resmi'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Award className="h-4 w-4 text-[#7B1124]" />
            Cabang Lomba Disahkan
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {officialWinners.length}
            <span className="ml-1.5 text-xs font-medium text-slate-400">dari {winners.length || 5} cabang</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Medal className="h-4 w-4 text-[#C8961E]" />
            Total Penghargaan Tercatat
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {totalMedals}
          </p>
        </div>
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              Grafik Perolehan Poin Antarkelas (10 Besar)
            </h3>
            <span className="text-xs text-slate-500">Sumber: Hasil resmi disahkan</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="poin" name="Total Poin" fill="#7B1124" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Full Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="font-display text-sm font-bold text-[#0F2142]">
            Tabel Klasemen Lengkap {compact ? '(5 Besar)' : `(${standings.length} Kelas)`}
          </h3>
          <span className="text-xs text-slate-500">Tie-break: Poin → J1 → J2 → J3</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-center">Rank</th>
                <th className="px-4 py-3 font-semibold">Kelas</th>
                <th className="px-4 py-3 font-semibold text-center">Tingkat</th>
                <th className="px-4 py-3 font-semibold text-center">Juara 1</th>
                <th className="px-4 py-3 font-semibold text-center">Juara 2</th>
                <th className="px-4 py-3 font-semibold text-center">Juara 3</th>
                <th className="px-4 py-3 font-semibold text-center">Total Poin</th>
                {!compact && <th className="px-4 py-3 font-semibold">Rincian Prestasi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(compact ? standings.slice(0, 5) : standings).map((row) => (
                <tr key={row.classRoom.id} className={row.rank <= 3 && row.totalPoints > 0 ? 'bg-[#FFFDF7]/60' : 'hover:bg-slate-50/70'}>
                  <td className="px-4 py-3 text-center tabular-nums font-bold text-[#0F2142]">
                    {row.totalPoints > 0 ? row.rank : '-'}
                    {row.isTie && <span className="ml-1 text-[11px] font-semibold text-amber-700">(Seri)</span>}
                  </td>
                  <td className="px-4 py-3 font-bold text-[#0F2142]">{row.classRoom.name}</td>
                  <td className="px-4 py-3 text-center text-xs text-slate-600">{row.classRoom.grade}</td>
                  <td className="px-4 py-3 text-center tabular-nums font-semibold text-[#8A640E]">{row.juara1}</td>
                  <td className="px-4 py-3 text-center tabular-nums text-slate-700">{row.juara2}</td>
                  <td className="px-4 py-3 text-center tabular-nums text-amber-800">{row.juara3}</td>
                  <td className="px-4 py-3 text-center tabular-nums font-bold text-[#7B1124]">
                    {row.totalPoints}
                  </td>
                  {!compact && (
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {row.awardsDetail.length > 0 ? row.awardsDetail.join(' · ') : '-'}
                    </td>
                  )}
                </tr>
              ))}
              {standings.length === 0 && (
                <tr>
                  <td colSpan={compact ? 7 : 8} className="px-4 py-10 text-center text-sm text-slate-500">
                    Data kelas belum tersedia. Tambahkan 23 kelas di panel panitia untuk menampilkan klasemen.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Certificates for official winners */}
      {!compact && !hideCertificates && officialWinners.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#0F2142]">
            Unduh Piagam / Sertifikat Pemenang Resmi (PDF)
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Tersedia untuk seluruh pemenang dari cabang lomba yang telah disahkan panitia.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {officialWinners.map((w) => (
              <div key={w.id} className="rounded-lg border border-slate-200 p-3.5">
                <p className="text-sm font-bold text-[#0F2142]">{w.competitionName}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[
                    { label: 'Juara 1', name: w.juara1 },
                    { label: 'Juara 2', name: w.juara2 },
                    { label: 'Juara 3', name: w.juara3 },
                  ]
                    .filter((item) => item.name && item.name !== '-')
                    .map((item) => (
                      <button
                        key={item.label}
                        onClick={() => handleCert(item.name, item.label, w.competitionName)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[#0F2142] hover:bg-slate-100"
                      >
                        <Download className="h-3.5 w-3.5 text-[#7B1124]" />
                        {item.label}: {item.name}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
