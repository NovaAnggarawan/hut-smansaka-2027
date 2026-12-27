import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BookmarkCheck,
  Download,
  FileSpreadsheet,
  Globe,
  Lock,
  Minus,
  Settings2,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import {
  ARTS_COMPETITION_IDS,
  buildClassCompetitionDetails,
  buildGeneralChampionshipStandings,
  getPointConfig,
  SPORTS_COMPETITION_IDS,
  type GeneralStandingRow,
} from '../utils/championship';
import {
  exportGeneralStandingsExcel,
  exportGeneralStandingsPDF,
} from '../utils/exportUtils';

interface GeneralChampionshipPageProps {
  publicMode?: boolean;
}

export default function GeneralChampionshipPage({
  publicMode = false,
}: GeneralChampionshipPageProps) {
  const {
    isAdmin,
    user,
    profile,
    settings,
    classes,
    competitions,
    participants,
    teams,
    scores,
    matches,
    winners,
    logActivity,
    pushNotification,
    showToast,
  } = useApp();

  const [filterMode, setFilterMode] = useState<string>('ALL');
  const [selectedRow, setSelectedRow] = useState<GeneralStandingRow | null>(null);
  const [pointConfigOpen, setPointConfigOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const pts = getPointConfig(settings);
  const [pointForm, setPointForm] = useState({
    j1: pts.j1,
    j2: pts.j2,
    j3: pts.j3,
    participant: pts.participant,
    requirePublished: Boolean(settings.requirePublishedForStandings),
  });

  const filterCompetitionIds = useMemo(() => {
    if (filterMode === 'ALL') return undefined;
    if (filterMode === 'SENI') return [...ARTS_COMPETITION_IDS];
    if (filterMode === 'OLAHRAGA') return [...SPORTS_COMPETITION_IDS];
    return [filterMode];
  }, [filterMode]);

  const filterLabel = useMemo(() => {
    if (filterMode === 'ALL') return 'Semua Cabang Lomba (Resmi)';
    if (filterMode === 'SENI') return 'Bidang Seni (Senam Irama, Paduan Suara, Cerdas Cermat)';
    if (filterMode === 'OLAHRAGA') return 'Bidang Olahraga (LBB & Futsal Putri)';
    const c = competitions.find((item) => item.id === filterMode);
    return c ? c.name : filterMode;
  }, [filterMode, competitions]);

  const standingsData = useMemo(
    () =>
      buildGeneralChampionshipStandings(classes, winners, {
        points: pts,
        requirePublished: Boolean(settings.requirePublishedForStandings),
        filterCompetitionIds,
        previousRanks: settings.previousStandingsRanks,
        participants,
        teams,
      }),
    [
      classes,
      winners,
      pts.j1,
      pts.j2,
      pts.j3,
      pts.participant,
      settings.requirePublishedForStandings,
      settings.previousStandingsRanks,
      filterCompetitionIds,
      participants,
      teams,
    ]
  );

  const rows = standingsData.rows;
  const chartData = useMemo(
    () =>
      rows
        .filter((r) => r.totalPoints > 0)
        .slice(0, 12)
        .map((r) => ({
          name: r.classRoom.name,
          poin: r.totalPoints,
          j1: r.juara1,
          j2: r.juara2,
          j3: r.juara3,
        })),
    [rows]
  );

  const historyItems = useMemo(() => {
    const items: Array<{
      className: string;
      competitionName: string;
      label: string;
      points: number;
      rank: number;
    }> = [];
    for (const r of rows) {
      for (const a of r.achievements) {
        if (a.rank > 0) {
          items.push({
            className: r.classRoom.name,
            competitionName: a.competitionName,
            label: a.label,
            points: a.points,
            rank: a.rank,
          });
        }
      }
    }
    return items.sort((a, b) => a.rank - b.rank || a.competitionName.localeCompare(b.competitionName));
  }, [rows]);

  const selectedProfileDetails = useMemo(() => {
    if (!selectedRow) return [];
    return buildClassCompetitionDetails(
      selectedRow.classRoom,
      selectedRow,
      competitions,
      participants,
      teams,
      winners,
      scores,
      matches,
      Boolean(settings.requirePublishedForStandings)
    );
  }, [selectedRow, competitions, participants, teams, winners, scores, matches, settings.requirePublishedForStandings]);

  const selectedProfileChart = useMemo(
    () =>
      selectedProfileDetails.map((d) => ({
        name: d.shortName,
        poin: d.points,
      })),
    [selectedProfileDetails]
  );

  const isPublishedToPublic = settings.standingsPublished !== false;

  const handleSavePoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || settings.standingsLocked) return;
    setSaving(true);
    try {
      const next = {
        pointsJuara1: Math.max(0, Math.min(100, Number(pointForm.j1) || 0)),
        pointsJuara2: Math.max(0, Math.min(100, Number(pointForm.j2) || 0)),
        pointsJuara3: Math.max(0, Math.min(100, Number(pointForm.j3) || 0)),
        pointsParticipant: Math.max(0, Math.min(100, Number(pointForm.participant) || 0)),
        requirePublishedForStandings: pointForm.requirePublished,
      };
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', ...next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity(
        'UPDATE_CHAMPIONSHIP_POINTS',
        'settings',
        'main',
        `Mengubah bobot poin Juara Umum: J1=${next.pointsJuara1}, J2=${next.pointsJuara2}, J3=${next.pointsJuara3}, Peserta=${next.pointsParticipant}.`
      );
      setPointConfigOpen(false);
      showToast('Pengaturan bobot poin Juara Umum berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      const rankMap: Record<string, number> = {};
      for (const r of rows) {
        rankMap[r.classRoom.id] = r.rank;
      }
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', previousStandingsRanks: rankMap, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity(
        'SNAPSHOT_STANDINGS',
        'settings',
        'main',
        'Menyimpan acuan posisi klasemen untuk pelacakan perubahan peringkat.'
      );
      showToast('Snapshot posisi klasemen disimpan sebagai acuan naik/turun.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLock = async () => {
    if (!isAdmin) return;
    const nextLocked = !settings.standingsLocked;
    setSaving(true);
    try {
      const actor = profile?.displayName || user?.email || 'Super Admin';
      await setDoc(
        doc(db, 'settings', 'main'),
        {
          id: 'main',
          standingsLocked: nextLocked,
          standingsLockedAt: nextLocked ? new Date().toISOString() : '',
          standingsLockedBy: nextLocked ? actor.slice(0, 120) : '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logActivity(
        nextLocked ? 'LOCK_STANDINGS' : 'UNLOCK_STANDINGS',
        'settings',
        'main',
        nextLocked
          ? `Mengunci Klasemen Juara Umum Final oleh ${actor}.`
          : `Membuka kunci Klasemen Juara Umum oleh ${actor}.`
      );
      if (nextLocked) {
        await pushNotification(
          'pengesahan',
          'Klasemen Juara Umum Final Dikunci',
          'Panitia telah mengunci klasemen akhir Juara Umum HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027.'
        );
      }
      showToast(nextLocked ? 'Klasemen final berhasil dikunci.' : 'Kunci klasemen dibuka.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!isAdmin) return;
    const nextPub = !isPublishedToPublic;
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', standingsPublished: nextPub, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity(
        'TOGGLE_STANDINGS_PUBLISH',
        'settings',
        'main',
        nextPub ? 'Memublikasikan klasemen ke Portal Publik.' : 'Menyembunyikan klasemen dari Portal Publik.'
      );
      showToast(
        nextPub ? 'Klasemen ditampilkan di Portal Publik.' : 'Klasemen disembunyikan dari Portal Publik.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setSaving(false);
    }
  };

  if (publicMode && !isPublishedToPublic) {
    return (
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-12 text-center space-y-3">
        <Lock className="mx-auto h-10 w-10 text-[#7B1124]" />
        <h2 className="font-display text-xl font-bold text-[#0F2142]">
          Klasemen Juara Umum Belum Dipublikasikan
        </h2>
        <p className="mx-auto max-w-md text-sm text-slate-600">
          Panitia sedang memverifikasi dan mengesahkan hasil perlombaan. Klasemen resmi akan tampil otomatis setelah dipublikasikan.
        </p>
      </div>
    );
  }

  const leader = rows.find((r) => r.totalPoints > 0 && r.rank === 1) || null;
  const officialCount = standingsData.countedCompetitionIds.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E4E0D9] bg-white p-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-[#8A6508]">
            Sistem Kejuaraan Umum Antarkelas · {settings.standingsLocked ? 'Terkunci Final' : 'Pembaruan Otomatis'}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0F2142]">
            Klasemen Juara Umum HUT ke-40
          </h1>
          <p className="text-sm text-slate-600">
            Juara 1 = {pts.j1} poin · Juara 2 = {pts.j2} poin · Juara 3 = {pts.j3} poin · Peserta = {pts.participant} poin · Hanya menghitung hasil lomba disahkan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportGeneralStandingsPDF(settings, rows, filterLabel)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Cetak PDF
          </button>
          <button
            onClick={() => exportGeneralStandingsExcel(settings, rows)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Ekspor Excel
          </button>
          {!publicMode && isAdmin && (
            <>
              <button
                onClick={() => {
                  setPointForm({
                    j1: pts.j1,
                    j2: pts.j2,
                    j3: pts.j3,
                    participant: pts.participant,
                    requirePublished: Boolean(settings.requirePublishedForStandings),
                  });
                  setPointConfigOpen(true);
                }}
                disabled={Boolean(settings.standingsLocked)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Atur Poin
              </button>
              <button
                onClick={handleSaveSnapshot}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                title="Simpan peringkat saat ini sebagai patokan perubahan posisi naik/turun"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Simpan Posisi
              </button>
              <button
                onClick={handleTogglePublish}
                disabled={saving}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  isPublishedToPublic
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                {isPublishedToPublic ? 'Publik: Aktif' : 'Publik: Tersembunyi'}
              </button>
              <button
                onClick={handleToggleLock}
                disabled={saving}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap ${
                  settings.standingsLocked
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-[#7B1124] hover:bg-[#620D1D]'
                }`}
              >
                {settings.standingsLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {settings.standingsLocked ? 'Buka Kunci' : 'Kunci Final'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#C8961E]/40 bg-[#FFFDF6] p-5">
          <p className="text-xs font-medium text-[#8A6508]">Peringkat 1 Klasemen</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#0F2142]">
            {leader ? leader.classRoom.name : 'Menunggu Hasil'}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {leader
              ? `${leader.totalPoints} poin · ${leader.juara1} J1 · ${leader.juara2} J2 · ${leader.juara3} J3`
              : 'Belum ada hasil resmi dihitung'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E0D9] bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Kelas Peserta</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {classes.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">Seluruh kelas dalam satu tabel</p>
        </div>

        <div className="rounded-xl border border-[#E4E0D9] bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Cabang Lomba Terhitung</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {officialCount}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              / {filterCompetitionIds ? filterCompetitionIds.length : competitions.length || 5}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {standingsData.ignoredDraftIds.length > 0
              ? `${standingsData.ignoredDraftIds.length} cabang masih draft / belum disahkan`
              : 'Seluruh cabang terhitung sah'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E0D9] bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Status Klasemen</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#0F2142]">
            {settings.standingsLocked ? 'Final Terkunci' : 'Berjalan'}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {standingsData.duplicateSkippedIds.length > 0
              ? `${standingsData.duplicateSkippedIds.length} duplikat dicegah`
              : 'Voting terpisah dari poin umum'}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E4E0D9] bg-white p-2">
        {[
          { id: 'ALL', label: 'Semua Cabang' },
          { id: 'SENI', label: 'Bidang Seni' },
          { id: 'OLAHRAGA', label: 'Bidang Olahraga' },
          ...competitions.map((c) => ({ id: c.id, label: c.shortName || c.name })),
        ].map((tab) => {
          const active = filterMode === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#7B1124] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F2142]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main 23-Class Standings Table */}
      <div className="overflow-hidden rounded-xl border border-[#E4E0D9] bg-white">
        <div className="flex flex-col gap-1 border-b border-[#ECE9E2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F2142]">
              Tabel Klasemen Lengkap ({rows.length} Kelas)
            </h2>
            <p className="text-xs text-slate-500">
              Klik nama kelas untuk melihat Profil Prestasi Kelas. Urutan seri: Poin → Juara 1 → Juara 2 → Juara 3 → Seri.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">{filterLabel}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E4E0D9] bg-[#F6F5F2] text-xs font-semibold text-slate-600">
                <th className="px-4 py-3 text-center w-24">Peringkat</th>
                <th className="px-4 py-3 text-center w-20">Posisi</th>
                <th className="px-4 py-3 text-left">Kelas</th>
                <th className="px-4 py-3 text-right w-24">Juara 1</th>
                <th className="px-4 py-3 text-right w-24">Juara 2</th>
                <th className="px-4 py-3 text-right w-24">Juara 3</th>
                <th className="px-4 py-3 text-right w-28">Total Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E2]">
              {rows.map((r) => {
                const isTop3 = r.totalPoints > 0 && r.rank <= 3;
                return (
                  <tr
                    key={r.classRoom.id}
                    onClick={() => setSelectedRow(r)}
                    className={`cursor-pointer transition-colors hover:bg-[#FBF4DE]/50 ${
                      isTop3 ? 'bg-[#FFFDF7]' : ''
                    }`}
                  >
                    <td className="px-4 py-3 text-center font-mono font-bold tabular-nums text-[#0F2142]">
                      {r.totalPoints > 0 || r.totalMedals > 0 ? (
                        <span>
                          {r.rank}
                          {r.isTie && (
                            <span className="ml-1 font-sans text-[11px] font-semibold text-amber-700">
                              Seri
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs tabular-nums">
                      {r.rankDelta === null ? (
                        <span className="text-slate-300">—</span>
                      ) : r.rankDelta > 0 ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                          <ArrowUpRight className="h-3.5 w-3.5" />+{r.rankDelta}
                        </span>
                      ) : r.rankDelta < 0 ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#7B1124]">
                          <ArrowDownRight className="h-3.5 w-3.5" />
                          {r.rankDelta}
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-slate-400">
                          <Minus className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F2142] underline-offset-2 hover:underline">
                        {r.classRoom.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Tingkat {r.classRoom.grade} · Wali: {r.classRoom.homeroomTeacher || '-'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#8A6508]">
                      {r.juara1}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {r.juara2}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-800">
                      {r.juara3}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-base font-bold tabular-nums text-[#7B1124]">
                      {r.totalPoints}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Belum ada data kelas terdaftar. Tambahkan 23 kelas melalui menu Data Kelas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts & Achievement History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              Grafik Perolehan Poin Antarkelas
            </h3>
            <span className="text-xs text-slate-500">Maksimal 12 kelas teratas</span>
          </div>
          {chartData.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D9" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #E4E0D9',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="poin" name="Total Poin" radius={[6, 6, 0, 0]}>
                    {chartData.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={idx === 0 ? '#C8961E' : idx < 3 ? '#7B1124' : '#0F2142'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-[#E4E0D9] text-center text-xs text-slate-500">
              Grafik akan tampil otomatis setelah minimal satu cabang lomba disahkan resmi.
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E4E0D9] bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              Riwayat Perolehan Prestasi Resmi
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {historyItems.length} entri
            </span>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto scroll-clean">
            {historyItems.map((h, i) => (
              <div
                key={`${h.className}-${h.competitionName}-${i}`}
                className="flex items-center justify-between border-b border-[#ECE9E2] pb-2 text-xs last:border-b-0"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate font-bold text-[#0F2142]">
                    {h.className} · {h.label}
                  </p>
                  <p className="truncate text-slate-500">{h.competitionName}</p>
                </div>
                <span className="font-mono font-bold tabular-nums text-[#7B1124] shrink-0">
                  +{h.points} pt
                </span>
              </div>
            ))}
            {historyItems.length === 0 && (
              <p className="py-12 text-center text-xs text-slate-500">
                Belum ada riwayat prestasi yang disahkan.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Point Config Modal */}
      {pointConfigOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form
            onSubmit={handleSavePoints}
            className="w-full max-w-md space-y-4 rounded-xl border border-[#E4E0D9] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#0F2142]">
                Pengaturan Bobot Poin Juara Umum
              </h3>
              <button
                type="button"
                onClick={() => setPointConfigOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { key: 'j1' as const, label: 'Juara 1' },
                { key: 'j2' as const, label: 'Juara 2' },
                { key: 'j3' as const, label: 'Juara 3' },
                { key: 'participant' as const, label: 'Peserta' },
              ].map((item) => (
                <label key={item.key} className="space-y-1 text-xs">
                  <span className="font-semibold text-slate-700">Poin {item.label}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={pointForm[item.key]}
                    onChange={(e) =>
                      setPointForm((prev) => ({
                        ...prev,
                        [item.key]: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </label>
              ))}
            </div>
            <label className="flex items-start gap-2.5 rounded-lg border border-[#E4E0D9] bg-[#F6F5F2] p-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pointForm.requirePublished}
                onChange={(e) =>
                  setPointForm((prev) => ({ ...prev, requirePublished: e.target.checked }))
                }
                className="mt-0.5"
              />
              <span>
                Hanya hitung cabang lomba yang sudah <strong>Disahkan sekaligus Dipublikasikan</strong> (announced = true).
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPointConfigOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-semibold text-white hover:bg-[#620D1D] cursor-pointer disabled:opacity-50"
              >
                Simpan Bobot Poin
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Class Achievement Profile Drawer/Modal */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/65 p-4"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E4E0D9] bg-white shadow-2xl scroll-clean"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#ECE9E2] bg-[#0F2142] p-6 text-white">
              <div>
                <p className="text-xs font-semibold text-[#DEB342]">
                  Profil Prestasi Kelas · Peringkat {selectedRow.rank}
                  {selectedRow.isTie ? ' (Seri)' : ''}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold">
                  Kelas {selectedRow.classRoom.name}
                </h2>
                <p className="mt-1 text-xs text-white/80">
                  Wali Kelas: {selectedRow.classRoom.homeroomTeacher || '-'} · Ketua Kelas: {selectedRow.classRoom.classLeader || '-'}
                </p>
              </div>
              <button
                onClick={() => setSelectedRow(null)}
                className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Tutup profil kelas"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-lg border border-[#E4E0D9] bg-[#F6F5F2] p-3 text-center">
                  <p className="text-[11px] text-slate-500">Cabang Diikuti</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#0F2142]">
                    {selectedProfileDetails.filter((d) => d.participated).length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E0D9] bg-[#FEFBF2] p-3 text-center">
                  <p className="text-[11px] text-[#8A6508]">Juara 1</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#8A6508]">
                    {selectedRow.juara1}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E0D9] bg-slate-50 p-3 text-center">
                  <p className="text-[11px] text-slate-600">Juara 2</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-700">
                    {selectedRow.juara2}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E0D9] bg-amber-50/50 p-3 text-center">
                  <p className="text-[11px] text-amber-800">Juara 3</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-800">
                    {selectedRow.juara3}
                  </p>
                </div>
                <div className="rounded-lg border border-[#7B1124]/30 bg-[#FDF6F7] p-3 text-center col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-[#7B1124]">Total Poin</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#7B1124]">
                    {selectedRow.totalPoints}
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E4E0D9]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E0D9] bg-[#F6F5F2] text-xs font-semibold text-slate-600">
                      <th className="px-4 py-2.5 text-left">Cabang Lomba</th>
                      <th className="px-4 py-2.5 text-left">Hasil</th>
                      <th className="px-4 py-2.5 text-right">Nilai / Skor</th>
                      <th className="px-4 py-2.5 text-right">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E2]">
                    {selectedProfileDetails.map((d) => (
                      <tr key={d.competitionId}>
                        <td className="px-4 py-2.5 font-semibold text-[#0F2142]">
                          {d.competitionName}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-700">
                          {d.resultLabel}
                          {!d.isOfficial && d.participated && (
                            <span className="ml-1.5 text-slate-400">(Belum disahkan)</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600">
                          {d.scoreLabel}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#7B1124]">
                          {d.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[#0F2142]">
                  <Award className="h-4 w-4 text-[#C8961E]" />
                  Grafik Perolehan Poin per Cabang Lomba
                </div>
                <div className="h-48 w-full rounded-xl border border-[#E4E0D9] p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={selectedProfileChart} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E0D9" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Bar dataKey="poin" name="Poin Resmi" fill="#7B1124" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 border-t border-[#ECE9E2] pt-3">
                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-[#C8961E]" />
                  Poin Seni: <strong className="font-mono text-[#0F2142]">{selectedRow.artsPoints}</strong> · Poin Olahraga: <strong className="font-mono text-[#0F2142]">{selectedRow.sportsPoints}</strong>
                </span>
                <button
                  onClick={() => setSelectedRow(null)}
                  className="rounded-lg bg-[#0F2142] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
