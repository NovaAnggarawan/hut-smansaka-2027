import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, Camera, CheckCircle2, Trophy, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildClassStandings } from '../utils/scoring';

const GALLERY_LABELS: Record<string, string> = {
  pembukaan: 'Pembukaan',
  senam: 'Senam',
  lbb: 'LBB',
  'paduan-suara': 'Paduan Suara',
  'cerdas-cermat': 'Cerdas Cermat',
  'futsal-putri': 'Futsal Putri',
  'penyerahan-hadiah': 'Hadiah',
  penutupan: 'Penutupan',
};

const STATUS_COLORS: Record<string, string> = {
  Selesai: '#15803D',
  Berlangsung: '#7B1124',
  Terjadwal: '#0F2142',
};

export default function AnalyticsPage() {
  const {
    settings,
    classes,
    competitions,
    participants,
    teams,
    players,
    matches,
    winners,
    gallery,
  } = useApp();

  const activeClasses = classes.filter((c) => c.participationStatus === 'aktif').length;
  const completedComps = competitions.filter((c) => c.status === 'selesai').length;
  const completionPct =
    competitions.length > 0 ? Math.round((completedComps / competitions.length) * 100) : 0;
  const officialWinnersCount = winners.filter((w) => w.isOfficial).length;

  const standings = useMemo(
    () =>
      buildClassStandings(classes, winners, {
        j1: settings.pointsJuara1 ?? 5,
        j2: settings.pointsJuara2 ?? 3,
        j3: settings.pointsJuara3 ?? 1,
      }),
    [classes, winners, settings.pointsJuara1, settings.pointsJuara2, settings.pointsJuara3]
  );

  // Chart 1: Peserta / Tim per Cabang Lomba
  const branchChartData = useMemo(
    () =>
      competitions.map((c) => ({
        name: c.shortName || c.name,
        jumlah:
          c.type === 'futsal'
            ? teams.length
            : participants.filter((p) => p.competitionId === c.id).length,
      })),
    [competitions, teams, participants]
  );

  // Chart 2: Top 10 Klasemen Poin Antarkelas
  const topStandingsData = useMemo(
    () =>
      standings.slice(0, 10).map((s) => ({
        kelas: s.classRoom.name,
        poin: s.totalPoints,
        j1: s.juara1,
        j2: s.juara2,
        j3: s.juara3,
      })),
    [standings]
  );

  // Chart 3: Status Pertandingan Futsal Putri
  const futsalStats = useMemo(() => {
    const selesai = matches.filter((m) => m.status === 'selesai').length;
    const berlangsung = matches.filter((m) =>
      ['berlangsung', 'istirahat', 'perpanjangan', 'penalti'].includes(m.status)
    ).length;
    const terjadwal = Math.max(0, matches.length - selesai - berlangsung);
    return [
      { name: 'Selesai', value: selesai },
      { name: 'Berlangsung', value: berlangsung },
      { name: 'Terjadwal', value: terjadwal },
    ].filter((x) => x.value > 0);
  }, [matches]);

  // Gol & Kartu Futsal
  const totalGoals = players.reduce((sum, p) => sum + (p.goals || 0), 0);
  const totalYellow = players.reduce((sum, p) => sum + (p.yellowCards || 0), 0);
  const totalRed = players.reduce((sum, p) => sum + (p.redCards || 0), 0);
  const topScorers = [...players]
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 6);

  // Chart 4: Dokumentasi Galeri per Kategori
  const galleryChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    gallery.forEach((g) => {
      counts[g.category] = (counts[g.category] || 0) + 1;
    });
    return Object.entries(GALLERY_LABELS).map(([key, label]) => ({
      kategori: label,
      jumlah: counts[key] || 0,
    }));
  }, [gallery]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
          <BarChart3 className="h-4 w-4 text-[#C8961E]" />
          Statistik & Analisis Realtime
        </div>
        <h2 className="mt-1 font-display text-xl font-bold text-[#0F2142]">
          Analitik Perlombaan HUT ke-40 Tahun {settings.eventYear || '2027'}
        </h2>
        <p className="text-xs text-slate-600">
          Seluruh grafik dihitung langsung dari data Firebase aktif: partisipasi kelas, progres lomba, perolehan medali, statistik Futsal Putri, dan dokumentasi galeri.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kelas Aktif</span>
            <Users className="h-4 w-4 text-[#0F2142]" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {activeClasses} / {classes.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Progres Selesai</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-700">
            {completionPct}%
          </p>
          <p className="text-[11px] text-slate-500">
            {completedComps} dari {competitions.length} cabang
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Hasil Disahkan</span>
            <Award className="h-4 w-4 text-[#C8961E]" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#8A640E]">
            {officialWinnersCount}
          </p>
          <p className="text-[11px] text-slate-500">Dari {winners.length} cabang</p>
        </div>
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Gol Futsal</span>
            <Trophy className="h-4 w-4 text-[#7B1124]" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#7B1124]">
            {totalGoals}
          </p>
          <p className="text-[11px] text-slate-500">
            Kuning: {totalYellow} · Merah: {totalRed}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#E4E0D9] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Dokumentasi</span>
            <Camera className="h-4 w-4 text-[#0F2142]" />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {gallery.length}
          </p>
          <p className="text-[11px] text-slate-500">Foto & video galeri</p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Participants per Branch */}
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#0F2142] mb-4">
            Jumlah Peserta & Tim per Cabang Lomba
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchChartData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4B5563' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4B5563' }} />
                <Tooltip />
                <Bar dataKey="jumlah" name="Peserta/Tim" fill="#0F2142" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Futsal Match Breakdown */}
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#0F2142] mb-4">
            Status Pertandingan Futsal Putri ({matches.length} Laga)
          </h3>
          <div className="h-64 w-full flex items-center justify-center">
            {futsalStats.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={futsalStats}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={82}
                    innerRadius={44}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {futsalStats.map((entry) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500">Belum ada data pertandingan Futsal Putri.</p>
            )}
          </div>
        </div>
      </div>

      {/* Standings Chart + Top Scorers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#0F2142] mb-4">
            10 Besar Klasemen Poin Prestasi Antarkelas
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topStandingsData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D9" />
                <XAxis dataKey="kelas" tick={{ fontSize: 11, fill: '#4B5563' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4B5563' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="poin" name="Total Poin" fill="#7B1124" radius={[5, 5, 0, 0]} />
                <Bar dataKey="j1" name="Juara 1" fill="#C8961E" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#0F2142] mb-3">
            Top Scorer Futsal Putri
          </h3>
          <div className="divide-y divide-slate-100">
            {topScorers.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                <div className="min-w-0">
                  <span className="mr-2 font-mono text-slate-400">#{idx + 1}</span>
                  <span className="font-bold text-[#0F2142]">{p.name}</span>
                  <span className="block ml-6 text-[11px] text-slate-500 truncate">
                    {p.teamName} · #{p.jerseyNumber}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-sm font-bold text-[#7B1124] tabular-nums">
                  {p.goals} gol
                </span>
              </div>
            ))}
            {topScorers.length === 0 && (
              <p className="py-10 text-center text-xs text-slate-500">
                Belum ada gol tercatat di Live Score Futsal.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Gallery Distribution */}
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
        <h3 className="font-display text-sm font-bold text-[#0F2142] mb-4">
          Distribusi Dokumentasi Galeri per Kategori
        </h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={galleryChartData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D9" />
              <XAxis dataKey="kategori" tick={{ fontSize: 11, fill: '#4B5563' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4B5563' }} />
              <Tooltip />
              <Bar dataKey="jumlah" name="Jumlah Item" fill="#C8961E" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
