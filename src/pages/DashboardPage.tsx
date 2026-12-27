import {
  ArrowRight,
  Calendar,
  Database,
  MapPin,
  Radio,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { ActivePage } from '../types';
import { formatIndonesianDate, getCompStatusLabel } from '../utils/scoring';
import { getMatchStatusLabel } from '../utils/bracketGenerator';
import ClassStandingsPage from './ClassStandingsPage';

interface DashboardPageProps {
  onNavigate: (page: ActivePage) => void;
}

const PIE_COLORS: Record<string, string> = {
  selesai: '#15803D',
  berlangsung: '#7B1124',
  belum_dimulai: '#94A3B8',
};

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const {
    settings,
    competitions,
    participants,
    teams,
    classes,
    judgePublicProfiles,
    matches,
    winners,
    announcements,
    schedules,
    schoolLogoSrc,
    hutLogoSrc,
    loading,
    isAdmin,
    seeding,
    seedInitialData,
    loginWithGoogle,
    user,
  } = useApp();

  const totalParticipants = participants.length + teams.length;
  const selesaiCount = competitions.filter((c) => c.status === 'selesai').length;
  const berlangsungCount = competitions.filter((c) => c.status === 'berlangsung').length;
  const belumCount = competitions.filter((c) => c.status === 'belum_dimulai').length;
  const officialCount = winners.filter((w) => w.isOfficial).length;

  const branchChartData = competitions.map((c) => ({
    name: c.shortName,
    peserta:
      c.type === 'futsal'
        ? teams.length
        : participants.filter((p) => p.competitionId === c.id).length,
  }));

  const statusChartData = [
    { key: 'selesai', name: 'Selesai', value: selesaiCount },
    { key: 'berlangsung', name: 'Berlangsung', value: berlangsungCount },
    { key: 'belum_dimulai', name: 'Belum Dimulai', value: belumCount },
  ].filter((d) => d.value > 0);

  const compNameMap = Object.fromEntries(competitions.map((c) => [c.id, c.shortName]));

  const activeLiveMatch =
    matches.find((m) => m.id === settings.activeFutsalMatchId) ||
    matches.find((m) => m.status === 'berlangsung') ||
    matches[0];

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-52 rounded-xl bg-[#E4E0D9]/60" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-[#E4E0D9]/60" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-[#E4E0D9]/60" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Empty Database Callout */}
      {competitions.length === 0 && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#FBF4DE] text-[#8A6508] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0F2142]">
                Database Lomba Belum Diisi
              </h2>
              <p className="text-sm text-[#4B5563] mt-0.5">
                {isAdmin
                  ? 'Muat 5 cabang lomba, kriteria penilaian, peserta, dewan juri, jadwal, dan 23 tim Futsal Putri beserta bagan gugur otomatis.'
                  : 'Silakan masuk sebagai Super Admin Panitia untuk menginisialisasi data perlombaan HUT ke-40 Tahun 2027.'}
              </p>
            </div>
          </div>
          {isAdmin ? (
            <button
              onClick={seedInitialData}
              disabled={seeding}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {seeding ? 'Memuat Data...' : 'Muat Data Awal HUT ke-40'}
            </button>
          ) : !user ? (
            <button
              onClick={loginWithGoogle}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2142] hover:bg-[#162E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk Super Admin
            </button>
          ) : null}
        </div>
      )}

      {/* Hero Institutional Banner */}
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#0F2142] via-[#162E59] to-[#4A0814] text-white p-6 sm:p-8 lg:p-10">
        {/* Subtle decorative Balinese gold geometry */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 w-80 h-80 opacity-10"
          viewBox="0 0 200 200"
          fill="none"
        >
          <circle cx="100" cy="100" r="90" stroke="#DEB342" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="65" stroke="#DEB342" strokeWidth="1" />
          <polygon points="100,15 185,100 100,185 15,100" stroke="#DEB342" strokeWidth="1" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white p-1.5 shrink-0 shadow-sm">
              <img
                src={schoolLogoSrc}
                alt="Logo SMA Negeri 1 Tejakula"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white p-1.5 shrink-0 shadow-sm">
              <img
                src={hutLogoSrc}
                alt="Logo HUT ke-40 SMAN 1 Tejakula"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <p className="text-xs font-medium text-[#DEB342] tracking-wide">
              {settings.schoolName || 'SMA Negeri 1 Tejakula'} · Edisi ke-40 Tahun 2027
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance">
              {settings.eventTitle || 'HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027'}
            </h2>
            <p className="text-sm text-white/85 max-w-2xl leading-relaxed">
              Tema: &ldquo;{settings.theme || 'Meneguhkan Jati Diri, Meraih Prestasi, Membangun Kebersamaan Menuju Generasi Emas 2027'}&rdquo;
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/75 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#DEB342]" />
                {settings.eventDate || '16 – 21 Agustus 2027'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#DEB342]" />
                {settings.venue || 'Kompleks Kampus SMA Negeri 1 Tejakula, Buleleng, Bali'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap lg:flex-col gap-2.5 shrink-0">
            <button
              onClick={() => onNavigate('live-score')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#DEB342] hover:bg-[#C8961E] text-[#0F2142] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              Live Score Futsal
            </button>
            <button
              onClick={() => onNavigate('rekapitulasi')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium border border-white/20 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              Rekap Juara
            </button>
          </div>
        </div>
      </section>

      {/* 6-Column Core Statistics Row */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <StatCard label="Total Kelas" value={classes.length} sub="Target 23 kelas" tone="navy" />
        <StatCard label="Total Peserta & Tim" value={totalParticipants} sub={`${teams.length} tim futsal`} tone="maroon" />
        <StatCard label="Dewan Juri" value={judgePublicProfiles.length} sub="Profil aktif" tone="gold" />
        <StatCard label="Lomba Berlangsung" value={berlangsungCount} sub="Pantau langsung" tone="maroon" />
        <StatCard label="Lomba Selesai" value={selesaiCount} sub={`${belumCount} belum dimulai`} tone="green" />
        <StatCard label="Hasil Disahkan" value={officialCount} sub={`dari ${winners.length || 5} cabang`} tone="green" />
      </section>

      {/* Active Futsal Match Spotlight */}
      {activeLiveMatch && (
        <section className="bg-white border border-[#E4E0D9] rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7B1124]">
              Futsal Putri · Pertandingan #{activeLiveMatch.matchNumber} · {activeLiveMatch.roundLabel} · {getMatchStatusLabel(activeLiveMatch.status)}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
              <span className="font-display text-lg font-bold text-[#0F2142]">
                {activeLiveMatch.teamAName || 'TBD'}
              </span>
              <span className="font-mono text-2xl font-bold text-[#7B1124] tabular-nums px-3 py-0.5 rounded-md bg-[#F6F5F2] border border-[#E4E0D9]">
                {activeLiveMatch.scoreA} – {activeLiveMatch.scoreB}
              </span>
              <span className="font-display text-lg font-bold text-[#0F2142]">
                {activeLiveMatch.teamBName || 'TBD'}
              </span>
            </div>
            <p className="text-xs text-[#6B7280]">
              {activeLiveMatch.scheduledDate} · {activeLiveMatch.scheduledTime} · {activeLiveMatch.court}
            </p>
          </div>
          <button
            onClick={() => onNavigate('live-score')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2142] hover:bg-[#162E59] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buka Papan Skor
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Charts Section */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E4E0D9] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2142]">
                Distribusi Peserta per Cabang Lomba
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Jumlah regu/tim terdaftar pada masing-masing perlombaan
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchChartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4B5563' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4B5563' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #E4E0D9', fontSize: 12 }}
                  formatter={(val) => [`${val} peserta/tim`, 'Jumlah']}
                />
                <Bar dataKey="peserta" radius={[6, 6, 0, 0]} maxBarSize={52}>
                  {branchChartData.map((_, index) => (
                    <Cell key={index} fill={index % 2 === 0 ? '#7B1124' : '#0F2142'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 flex flex-col">
          <h3 className="font-display text-base font-bold text-[#0F2142]">
            Status Pelaksanaan Lomba
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5 mb-3">
            Proporsi 5 cabang perlombaan utama
          </p>
          <div className="h-52 w-full flex-1">
            {statusChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={2}
                  >
                    {statusChartData.map((entry) => (
                      <Cell key={entry.key} fill={PIE_COLORS[entry.key] || '#94A3B8'} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`${val} cabang`, 'Total']} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
                Belum ada data lomba
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#ECE9E2] text-xs">
            <div>
              <span className="text-[#15803D] font-semibold tabular-nums block text-sm">{selesaiCount}</span>
              <span className="text-[#6B7280]">Selesai</span>
            </div>
            <div>
              <span className="text-[#7B1124] font-semibold tabular-nums block text-sm">{berlangsungCount}</span>
              <span className="text-[#6B7280]">Berjalan</span>
            </div>
            <div>
              <span className="text-[#475569] font-semibold tabular-nums block text-sm">{belumCount}</span>
              <span className="text-[#6B7280]">Terjadwal</span>
            </div>
          </div>
        </div>
      </section>

      {/* Rekapitulasi Perolehan Juara */}
      <section className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E0D9] flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Rekapitulasi Perolehan Juara
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Ringkasan hasil sementara dan resmi seluruh cabang perlombaan
            </p>
          </div>
          <button
            onClick={() => onNavigate('rekapitulasi')}
            className="text-xs font-semibold text-[#7B1124] hover:underline whitespace-nowrap cursor-pointer"
          >
            Lihat Detail
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-left text-xs font-semibold text-[#4B5563]">
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4">Cabang Lomba</th>
                <th className="py-3 px-4">Juara 1</th>
                <th className="py-3 px-4">Juara 2</th>
                <th className="py-3 px-4">Juara 3</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E2]">
              {winners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#6B7280]">
                    Belum ada rekapitulasi juara yang tercatat.
                  </td>
                </tr>
              ) : (
                winners.map((w, idx) => (
                  <tr key={w.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 text-center font-mono text-xs text-[#6B7280] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#0F2142]">{w.competitionName}</td>
                    <td className="py-3 px-4 font-semibold text-[#8A6508]">{w.juara1 || '-'}</td>
                    <td className="py-3 px-4 text-[#334155]">{w.juara2 || '-'}</td>
                    <td className="py-3 px-4 text-[#334155]">{w.juara3 || '-'}</td>
                    <td className="py-3 px-4 text-right text-xs font-medium text-[#4B5563]">
                      {w.isOfficial ? (
                        <span className="text-[#15803D]">Disahkan</span>
                      ) : (
                        <span className="text-[#6B7280]">Proses</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Compact Class Standings Preview */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-[#0F2142]">
            Klasemen Prestasi Antarkelas (5 Besar)
          </h3>
          <button
            onClick={() => onNavigate('rekap-juara')}
            className="text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
          >
            Lihat Klasemen Lengkap
          </button>
        </div>
        <ClassStandingsPage compact hideCertificates />
      </section>

      {/* Announcements & Schedule Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E0D9] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Pengumuman Kegiatan
            </h3>
            <button
              onClick={() => onNavigate('jadwal')}
              className="text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
            >
              Kelola
            </button>
          </div>
          <div className="divide-y divide-[#ECE9E2]">
            {announcements.length === 0 ? (
              <p className="py-6 text-sm text-[#6B7280]">Belum ada pengumuman terbaru.</p>
            ) : (
              announcements.slice(0, 4).map((a) => (
                <article key={a.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2 text-xs text-[#6B7280] mb-1">
                    <span className={a.priority === 'penting' ? 'text-[#7B1124] font-semibold' : ''}>
                      {a.priority === 'penting' ? 'Penting' : 'Informasi'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatIndonesianDate(a.date)}</span>
                  </div>
                  <h4 className="font-display text-sm font-bold text-[#0F2142]">{a.title}</h4>
                  <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">{a.body}</p>
                </article>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E4E0D9] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Jadwal Perlombaan
            </h3>
            <button
              onClick={() => onNavigate('jadwal')}
              className="text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
            >
              Lihat Semua
            </button>
          </div>
          <div className="divide-y divide-[#ECE9E2]">
            {schedules.length === 0 ? (
              <p className="py-6 text-sm text-[#6B7280]">Belum ada jadwal tersimpan.</p>
            ) : (
              schedules.slice(0, 5).map((s) => (
                <div key={s.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-[#6B7280]">
                      {s.date} · {s.time} · {compNameMap[s.competitionId] || s.competitionId}
                    </p>
                    <p className="text-sm font-semibold text-[#0F2142] mt-0.5 truncate">{s.title}</p>
                    <p className="text-xs text-[#4B5563]">{s.venue}</p>
                  </div>
                  <span className={`text-xs font-medium shrink-0 ${
                    s.status === 'selesai'
                      ? 'text-[#15803D]'
                      : s.status === 'berlangsung'
                      ? 'text-[#7B1124]'
                      : 'text-[#6B7280]'
                  }`}>
                    {getCompStatusLabel(s.status)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: number;
  sub: string;
  tone: 'navy' | 'maroon' | 'green' | 'gold' | 'neutral';
}) {
  const numColor =
    tone === 'maroon'
      ? 'text-[#7B1124]'
      : tone === 'green'
      ? 'text-[#15803D]'
      : tone === 'gold'
      ? 'text-[#8A6508]'
      : tone === 'neutral'
      ? 'text-[#475569]'
      : 'text-[#0F2142]';

  return (
    <div className="bg-white border border-[#E4E0D9] rounded-xl p-4 sm:p-5">
      <p className="text-xs font-medium text-[#6B7280]">{label}</p>
      <p className={`font-mono text-2xl sm:text-3xl font-bold mt-1.5 tabular-nums ${numColor}`}>
        {value}
      </p>
      <p className="text-[11px] text-[#6B7280] mt-1">{sub}</p>
    </div>
  );
}
