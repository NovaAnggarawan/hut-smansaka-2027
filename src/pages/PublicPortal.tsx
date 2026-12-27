import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Calendar,
  ChevronRight,
  Download,
  Lock,
  LogIn,
  MapPin,
  Menu,
  Radio,
  Search,
  Shield,
  Trophy,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PublicPage } from '../types';
import {
  buildParticipantRecap,
  formatIndonesianDate,
  getCerdasTotal,
  getCompStatusLabel,
} from '../utils/scoring';
import { exportBracketPDF, exportCertificatePDF, exportSchedulePDF } from '../utils/exportUtils';
import { LiveScorePage } from './LiveScorePage';
import ClassStandingsPage from './ClassStandingsPage';
import GalleryPage from './GalleryPage';
import QrCodePage from './QrCodePage';
import GlobalSearchPage from './GlobalSearchPage';
import GuideAndAuditPage from './GuideAndAuditPage';
import GeneralChampionshipPage from './GeneralChampionshipPage';
import SpecialAwardsPage from './SpecialAwardsPage';

interface PublicPortalProps {
  onOpenAdmin: () => void;
  onOpenTv?: () => void;
}

const PUBLIC_NAV: Array<{ id: PublicPage; label: string }> = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'profil', label: 'Profil Kegiatan' },
  { id: 'daftar-lomba', label: 'Daftar Perlombaan' },
  { id: 'daftar-peserta', label: 'Daftar Peserta' },
  { id: 'jadwal-publik', label: 'Jadwal' },
  { id: 'live-score-publik', label: 'Live Score Futsal' },
  { id: 'bagan-publik', label: 'Bagan Pertandingan' },
  { id: 'hasil-pertandingan-publik', label: 'Hasil Pertandingan' },
  { id: 'hasil-penilaian-publik', label: 'Hasil Penilaian' },
  { id: 'peringkat-publik', label: 'Peringkat Peserta' },
  { id: 'rekap-juara-publik', label: 'Rekap Juara & Klasemen' },
  { id: 'klasemen-umum-publik', label: 'Klasemen Juara Umum' },
  { id: 'voting-publik', label: 'Voting & Penghargaan' },
  { id: 'galeri-publik', label: 'Galeri' },
  { id: 'qr-publik', label: 'QR Code' },
  { id: 'pencarian-publik', label: 'Pencarian' },
  { id: 'pengumuman-publik', label: 'Pengumuman' },
  { id: 'panduan-publik', label: 'Panduan' },
];

const ROUND_ORDER = [
  { key: 'pendahuluan', label: 'Babak Pendahuluan' },
  { key: '16_besar', label: '16 Besar' },
  { key: 'perempat_final', label: 'Perempat Final' },
  { key: 'semifinal', label: 'Semifinal' },
  { key: 'final', label: 'Final' },
  { key: 'juara_3', label: 'Perebutan Juara 3' },
];

function getExplicitFutsalStatus(status: string): string {
  switch (status) {
    case 'berlangsung':
    case 'perpanjangan':
    case 'penalti':
      return 'SEDANG BERLANGSUNG';
    case 'istirahat':
      return 'ISTIRAHAT';
    case 'selesai':
      return 'SELESAI';
    default:
      return 'BELUM DIMULAI';
  }
}

export default function PublicPortal({ onOpenAdmin, onOpenTv }: PublicPortalProps) {
  const {
    user,
    settings,
    competitions,
    participants,
    teams,
    players,
    classes,
    scores,
    criteria,
    judgePublicProfiles,
    schedules,
    matches,
    winners,
    announcements,
    notifications,
    schoolLogoSrc,
    hutLogoSrc,
    showToast,
  } = useApp();

  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') return { page: 'beranda' as PublicPage, branch: '' };
    const sp = new URLSearchParams(window.location.search);
    const p = sp.get('page') as PublicPage | null;
    const valid = p && PUBLIC_NAV.some((n) => n.id === p) ? p : 'beranda';
    return { page: valid, branch: sp.get('branch') || '' };
  }, []);

  const [page, setPage] = useState<PublicPage>(initialParams.page);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Shared filters
  const [participantBranch, setParticipantBranch] = useState(initialParams.branch || 'ALL');
  const [participantClass, setParticipantClass] = useState('ALL');
  const [participantSearch, setParticipantSearch] = useState('');
  const [scheduleFilter, setScheduleFilter] = useState('ALL');
  const [scoreBranch, setScoreBranch] = useState(
    ['senam', 'lbb', 'paduan-suara'].includes(initialParams.branch) ? initialParams.branch : 'senam'
  );
  const [rankBranch, setRankBranch] = useState(initialParams.branch || 'senam');

  const compMap = useMemo(() => {
    const m: Record<string, string> = {};
    competitions.forEach((c) => {
      m[c.id] = c.shortName || c.name;
    });
    return m;
  }, [competitions]);

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => a.matchNumber - b.matchNumber),
    [matches]
  );

  const liveMatch = useMemo(
    () =>
      sortedMatches.find((m) => m.status === 'berlangsung' || m.status === 'perpanjangan' || m.status === 'penalti') ||
      sortedMatches.find((m) => m.id === settings.activeFutsalMatchId) ||
      sortedMatches[0] ||
      null,
    [sortedMatches, settings.activeFutsalMatchId]
  );

  const hasLiveMatchNow = matches.some(
    (m) => m.status === 'berlangsung' || m.status === 'perpanjangan' || m.status === 'penalti'
  );

  const go = (target: PublicPage) => {
    setPage(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const formatNotifTime = (ts: unknown) => {
    if (!ts) return '';
    try {
      const d =
        typeof (ts as { toDate?: () => Date }).toDate === 'function'
          ? (ts as { toDate: () => Date }).toDate()
          : new Date(ts as string | number);
      return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const renderContent = () => {
    switch (page) {
      case 'beranda':
        return (
          <div className="space-y-8">
            {/* Hero */}
            <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F2142] via-[#18315F] to-[#560B19] p-6 text-white sm:p-10">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full border border-[#DEB342]/15"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-28 right-12 h-72 w-72 rounded-full border border-[#DEB342]/10"
              />

              <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={schoolLogoSrc}
                      alt="Logo SMA Negeri 1 Tejakula"
                      className="h-14 w-14 rounded-xl bg-white p-1 object-contain shadow-sm sm:h-16 sm:w-16"
                    />
                    <img
                      src={hutLogoSrc}
                      alt="Logo HUT ke-40 SMAN 1 Tejakula"
                      className="h-14 w-14 rounded-xl bg-white p-1 object-contain shadow-sm sm:h-16 sm:w-16"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#DEB342]">
                      Portal Informasi Resmi · Tanpa Login
                    </p>
                    <h1 className="mt-1.5 font-display text-2xl font-bold leading-tight sm:text-4xl">
                      {settings.eventTitle || 'HUT SMA NEGERI 1 TEJAKULA KE-40 TAHUN 2027'}
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm text-white/85">
                      {settings.theme ||
                        'Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/75">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#DEB342]" />
                        {settings.eventDate || '16 – 21 Agustus 2027'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#DEB342]" />
                        {settings.venue || 'SMA Negeri 1 Tejakula, Buleleng, Bali'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      onClick={() => go('live-score-publik')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#DEB342] px-4 py-2.5 text-xs font-bold text-[#0F2142] transition hover:bg-[#C8961E] cursor-pointer"
                    >
                      <Radio className="h-4 w-4" />
                      Live Score Futsal Putri
                    </button>
                    <button
                      onClick={() => go('rekap-juara-publik')}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20 cursor-pointer"
                    >
                      <Trophy className="h-4 w-4" />
                      Klasemen & Juara
                    </button>
                  </div>
                </div>

                {/* Live Spotlight Card */}
                {liveMatch && (
                  <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#091326]/70 p-4 backdrop-blur-xs">
                    <div className="flex items-center justify-between text-[11px] text-[#DEB342]">
                      <span className="font-bold tracking-wider">
                        {getExplicitFutsalStatus(liveMatch.status)}
                      </span>
                      <span className="text-white/60">#{liveMatch.matchNumber} · {liveMatch.roundLabel}</span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 text-center">
                      <div className="flex-1 min-w-0">
                        <p className="truncate font-display text-sm font-bold text-white">
                          {liveMatch.teamAName || 'TBD'}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white/10 px-3 py-1.5 font-mono text-xl font-bold tabular-nums text-white">
                        {liveMatch.scoreA} – {liveMatch.scoreB}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate font-display text-sm font-bold text-white">
                          {liveMatch.teamBName || 'TBD'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => go('live-score-publik')}
                      className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 py-1.5 text-[11px] font-semibold text-white/90 hover:bg-white/15 cursor-pointer"
                    >
                      Buka Papan Skor Langsung
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Quick Metrics */}
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Kelas Berpartisipasi</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
                  {classes.length || 23}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Cabang Perlombaan</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#7B1124]">
                  {competitions.length || 5}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Total Peserta & Tim</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
                  {participants.length + teams.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Hasil Disahkan Resmi</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-700">
                  {winners.filter((w) => w.isOfficial).length}
                </p>
              </div>
            </section>

            {/* Compact Standings + Latest Announcements */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#0F2142]">
                    Klasemen Prestasi Antarkelas
                  </h2>
                  <button
                    onClick={() => go('rekap-juara-publik')}
                    className="text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
                  >
                    Lihat Lengkap →
                  </button>
                </div>
                <ClassStandingsPage compact hideCertificates />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#0F2142]">
                    Pengumuman Terbaru
                  </h2>
                  <button
                    onClick={() => go('pengumuman-publik')}
                    className="text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
                  >
                    Semua
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {announcements.slice(0, 4).map((a) => (
                    <article key={a.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-[11px] font-semibold text-slate-500">
                        <span className={a.priority === 'penting' ? 'text-[#7B1124]' : ''}>
                          {a.priority === 'penting' ? 'Penting' : 'Info'}
                        </span>{' '}
                        · {formatIndonesianDate(a.date)}
                      </p>
                      <h3 className="mt-0.5 text-sm font-bold text-[#0F2142]">{a.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                        {a.body}
                      </p>
                    </article>
                  ))}
                  {announcements.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Belum ada pengumuman dari panitia.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        );

      case 'profil':
        return (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-6">
                <img src={schoolLogoSrc} alt="Logo Sekolah" className="h-20 w-20 rounded-xl border border-slate-200 p-1 object-contain" />
                <img src={hutLogoSrc} alt="Logo HUT ke-40" className="h-20 w-20 rounded-xl border border-slate-200 p-1 object-contain" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
                    Profil Kegiatan
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
                    {settings.eventTitle || 'HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027'}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {settings.tagline || 'Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.'}
                  </p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                  <h2 className="font-display text-base font-bold text-[#0F2142]">Tema & Tujuan</h2>
                  <p>
                    <strong>Tema:</strong> {settings.theme || 'Meneguhkan Jati Diri, Meraih Prestasi, Membangun Kebersamaan Menuju Generasi Emas 2027.'}
                  </p>
                  <p>
                    Rangkaian perlombaan HUT SMA Negeri 1 Tejakula ke-40 diikuti oleh seluruh <strong>23 kelas</strong> (tingkat X, XI, dan XII) sebagai wujud penguatan sportivitas, kreativitas seni budaya Bali, kecerdasan akademik, dan kekompakan antarsiswa.
                  </p>
                </div>
                <div className="space-y-2 rounded-xl bg-slate-50 p-5 text-sm">
                  <h2 className="font-display text-base font-bold text-[#0F2142]">Informasi Pelaksanaan</h2>
                  <p><strong>Sekolah:</strong> {settings.schoolName || 'SMA Negeri 1 Tejakula'}</p>
                  <p><strong>Tanggal:</strong> {settings.eventDate || '16 – 21 Agustus 2027'}</p>
                  <p><strong>Lokasi:</strong> {settings.venue || 'Tejakula, Buleleng, Bali'}</p>
                  <p><strong>Kepala Sekolah:</strong> {settings.principalName || 'Drs. Nyoman Sudiarta, M.Pd.'}</p>
                  <p><strong>Ketua Panitia:</strong> {settings.chairmanName || 'I Ketut Darma Putra, S.Pd., M.Pd.'}</p>
                </div>
              </div>
            </div>
          </div>
        );

      case 'daftar-lomba':
        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0F2142]">Daftar Perlombaan</h1>
              <p className="mt-1 text-sm text-slate-600">
                5 cabang perlombaan utama HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {competitions.map((c) => {
                const count =
                  c.type === 'futsal'
                    ? teams.length
                    : participants.filter((p) => p.competitionId === c.id).length;
                return (
                  <div key={c.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                    <div>
                      <p className="text-xs font-semibold text-[#7B1124]">
                        {c.type === 'rubric' ? 'Penilaian Dewan Juri' : c.type === 'quiz' ? 'Kuis Langsung' : 'Sistem Gugur'} ·{' '}
                        <span className={c.status === 'berlangsung' ? 'text-emerald-700' : 'text-slate-500'}>
                          {getCompStatusLabel(c.status)}
                        </span>
                      </p>
                      <h2 className="mt-1.5 font-display text-lg font-bold text-[#0F2142]">{c.name}</h2>
                      <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                        {c.description || 'Perlombaan resmi antarkelas HUT ke-40 SMAN 1 Tejakula.'}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span className="tabular-nums font-semibold text-[#0F2142]">{count} peserta/tim</span>
                      <span>{c.venue || 'SMAN 1 Tejakula'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'daftar-peserta': {
        const rows = [
          ...participants.map((p) => ({
            id: p.id,
            competitionId: p.competitionId,
            compName: compMap[p.competitionId] || p.competitionId,
            drawNumber: p.drawNumber || 0,
            name: p.name,
            className: p.className,
            detail: p.members || '-',
          })),
          ...teams.map((t) => ({
            id: `ft-${t.id}`,
            competitionId: 'futsal-putri',
            compName: compMap['futsal-putri'] || 'Futsal Putri',
            drawNumber: t.drawNumber || 0,
            name: t.name,
            className: t.className,
            detail: `Kapten: ${t.captainName || '-'}${t.isBye ? ' (BYE 16 Besar)' : ''}`,
          })),
        ].filter((r) => {
          if (participantBranch !== 'ALL' && r.competitionId !== participantBranch) return false;
          if (participantClass !== 'ALL' && r.className.toUpperCase() !== participantClass.toUpperCase()) return false;
          const q = participantSearch.trim().toLowerCase();
          if (!q) return true;
          return (
            r.name.toLowerCase().includes(q) ||
            r.className.toLowerCase().includes(q) ||
            r.compName.toLowerCase().includes(q)
          );
        });

        return (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0F2142]">Daftar Peserta</h1>
              <p className="mt-1 text-sm text-slate-600">Seluruh peserta dan 23 tim Futsal Putri dari setiap kelas.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Cari nama peserta atau kelas..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0F2142] focus:bg-white"
                />
              </div>
              <select
                value={participantBranch}
                onChange={(e) => setParticipantBranch(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              >
                <option value="ALL">Semua Cabang Lomba</option>
                {competitions.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={participantClass}
                onChange={(e) => setParticipantClass(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              >
                <option value="ALL">Semua Kelas ({classes.length})</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>Kelas {c.name}</option>
                ))}
              </select>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-center">Undian</th>
                      <th className="px-4 py-3">Cabang</th>
                      <th className="px-4 py-3">Nama Peserta / Tim</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 text-center tabular-nums font-bold text-[#0F2142]">{r.drawNumber}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#7B1124]">{r.compName}</td>
                        <td className="px-4 py-3 font-semibold text-[#0F2142]">{r.name}</td>
                        <td className="px-4 py-3">{r.className}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{r.detail}</td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                          <Users className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                          Tidak ada peserta yang sesuai filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      }

      case 'jadwal-publik': {
        const filteredSched = schedules.filter((s) =>
          scheduleFilter === 'ALL' ? true : s.competitionId === scheduleFilter
        );
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2142]">Jadwal Perlombaan</h1>
                <p className="mt-1 text-sm text-slate-600">{settings.eventDate || '16 – 21 Agustus 2027'}</p>
              </div>
              <div className="flex gap-2">
                <select
                  value={scheduleFilter}
                  onChange={(e) => setScheduleFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="ALL">Semua Cabang</option>
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>{c.shortName || c.name}</option>
                  ))}
                </select>
                <button
                  onClick={() => exportSchedulePDF(settings, filteredSched, compMap)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh PDF
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Cabang</th>
                      <th className="px-4 py-3">Agenda</th>
                      <th className="px-4 py-3">Lokasi</th>
                      <th className="px-4 py-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSched.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">{formatIndonesianDate(s.date)}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">{s.time}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#7B1124]">{compMap[s.competitionId] || s.competitionId}</td>
                        <td className="px-4 py-3 font-semibold text-[#0F2142]">{s.title}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{s.venue}</td>
                        <td className="px-4 py-3 text-center text-xs font-semibold text-slate-600">
                          {getCompStatusLabel(s.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      }

      case 'live-score-publik':
        return <LiveScorePage publicMode />;

      case 'bagan-publik':
        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2142]">
                  Bagan Pertandingan Futsal Putri (23 Tim)
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Sistem gugur dengan 7 laga pendahuluan dan 9 tim BYE langsung ke babak 16 besar.
                </p>
              </div>
              <button
                onClick={() => exportBracketPDF(settings, matches)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Unduh Bagan PDF
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start gap-5 min-w-[1080px]">
                {ROUND_ORDER.filter((r) => matches.some((m) => m.round === r.key)).map((r) => {
                  const roundMatches = matches
                    .filter((m) => m.round === r.key)
                    .sort((a, b) => a.slotInRound - b.slotInRound);
                  return (
                    <div key={r.key} className="w-56 shrink-0 space-y-3">
                      <div className="border-b-2 border-[#0F2142] pb-2">
                        <h2 className="font-display text-xs font-bold text-[#0F2142] uppercase tracking-wider">
                          {r.label}
                        </h2>
                      </div>
                      {roundMatches.map((m) => (
                        <div key={m.id} className="rounded-lg border border-slate-200 bg-slate-50/40 overflow-hidden">
                          <div className="flex items-center justify-between bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                            <span>#{m.matchNumber}</span>
                            <span>{getExplicitFutsalStatus(m.status)}</span>
                          </div>
                          <div className="divide-y divide-slate-200 text-xs">
                            <div className={`flex items-center justify-between px-2.5 py-2 ${m.winnerId && m.winnerId === m.teamAId ? 'font-bold bg-amber-50/70' : ''}`}>
                              <span className="truncate">{m.teamAName || 'TBD'}</span>
                              <span className="font-mono tabular-nums">{m.scoreA}</span>
                            </div>
                            <div className={`flex items-center justify-between px-2.5 py-2 ${m.winnerId && m.winnerId === m.teamBId ? 'font-bold bg-amber-50/70' : ''}`}>
                              <span className="truncate">{m.teamBName || 'TBD'}</span>
                              <span className="font-mono tabular-nums">{m.scoreB}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case 'hasil-pertandingan-publik': {
        const topScorers = [...players].filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 10);
        return (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0F2142]">Hasil Pertandingan Futsal Putri</h1>
              <p className="mt-1 text-sm text-slate-600">Skor resmi, status laga, dan daftar pencetak gol terbanyak.</p>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-center">No</th>
                      <th className="px-4 py-3">Babak</th>
                      <th className="px-4 py-3 text-right">Tim A</th>
                      <th className="px-4 py-3 text-center">Skor</th>
                      <th className="px-4 py-3">Tim B</th>
                      <th className="px-4 py-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedMatches.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 text-center font-mono text-xs text-slate-500">#{m.matchNumber}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#0F2142]">{m.roundLabel}</td>
                        <td className="px-4 py-3 text-right font-semibold">{m.teamAName || 'TBD'}</td>
                        <td className="px-4 py-3 text-center font-mono font-bold tabular-nums text-[#7B1124]">
                          {m.scoreA} – {m.scoreB}
                          {Boolean(m.penaltyA || m.penaltyB) && (
                            <span className="block text-[10px] text-slate-500">Pen {m.penaltyA}-{m.penaltyB}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold">{m.teamBName || 'TBD'}</td>
                        <td className="px-4 py-3 text-center text-[11px] font-bold text-slate-600">
                          {getExplicitFutsalStatus(m.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {topScorers.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-[#0F2142] mb-3">Top Scorer Sementara</h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {topScorers.map((p, idx) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <span className="font-mono text-slate-400 mr-2">#{idx + 1}</span>
                        <span className="font-bold text-[#0F2142]">{p.name}</span>
                        <span className="block text-slate-500 ml-6">{p.teamName}</span>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#7B1124] tabular-nums">{p.goals} gol</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'hasil-penilaian-publik': {
        const scoreComps = competitions.filter((c) => c.type === 'rubric');
        const activeComp = scoreComps.find((c) => c.id === scoreBranch) || scoreComps[0];
        const canViewScores = Boolean(activeComp && (activeComp.publishScores || settings.publishAllScores));
        const compCriteria = activeComp
          ? criteria.filter((cr) => cr.competitionId === activeComp.id).sort((a, b) => a.order - b.order)
          : [];
        const compJudges = activeComp
          ? judgePublicProfiles.filter((j) => j.competitionId === activeComp.id)
          : [];
        const recap = activeComp
          ? buildParticipantRecap(participants, scores, activeComp.id, Boolean(activeComp.hasPenalty))
          : [];

        return (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0F2142]">
                Hasil Penilaian Transparan
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Rincian nilai dewan juri ditampilkan secara terbuka setelah dipublikasikan dan disahkan oleh panitia.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {scoreComps.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setScoreBranch(c.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    activeComp?.id === c.id
                      ? 'bg-[#7B1124] text-white'
                      : 'border border-slate-200 bg-white text-[#0F2142]'
                  }`}
                >
                  {c.shortName || c.name}
                </button>
              ))}
            </div>

            {!activeComp || !canViewScores ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <Lock className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                <h2 className="font-display text-base font-bold text-[#0F2142]">
                  Nilai Belum Dipublikasikan
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Nilai dewan juri untuk cabang {activeComp?.name || 'ini'} sedang menunggu verifikasi dan pengesahan resmi panitia.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
                  <strong>Aspek & Bobot Penilaian:</strong>{' '}
                  {compCriteria.map((cr) => `${cr.name} (${cr.weight}%)`).join(' · ')}
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3 text-center">Rank</th>
                          <th className="px-4 py-3">Peserta / Kelas</th>
                          {compJudges.map((j) => (
                            <th key={j.id} className="px-3 py-3 text-center">
                              {j.code}
                              <span className="block text-[10px] font-normal normal-case">{j.name}</span>
                            </th>
                          ))}
                          <th className="px-4 py-3 text-right">Rata-Rata</th>
                          {activeComp.hasPenalty && <th className="px-4 py-3 text-right">Pengurangan</th>}
                          <th className="px-4 py-3 text-right">Nilai Akhir</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recap.map((r) => (
                          <tr key={r.participant.id}>
                            <td className="px-4 py-3 text-center font-mono font-bold text-[#0F2142]">
                              {r.rank > 0 ? r.rank : '-'}
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#0F2142]">
                              {r.participant.name}
                              <span className="ml-1.5 text-xs font-normal text-slate-500">({r.participant.className})</span>
                            </td>
                            {compJudges.map((j) => (
                              <td key={j.id} className="px-3 py-3 text-center font-mono text-xs tabular-nums">
                                {r.judgeTotals[j.id] !== undefined ? r.judgeTotals[j.id].toFixed(2) : '-'}
                              </td>
                            ))}
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{r.averageScore.toFixed(2)}</td>
                            {activeComp.hasPenalty && (
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#7B1124]">
                                {r.penaltyPoints > 0 ? `-${r.penaltyPoints.toFixed(2)}` : '0'}
                              </td>
                            )}
                            <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#7B1124]">
                              {r.finalScore.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'peringkat-publik': {
        const nonFutsal = competitions.filter((c) => c.type !== 'futsal');
        const activeComp = nonFutsal.find((c) => c.id === rankBranch) || nonFutsal[0];
        const canView = Boolean(activeComp && (activeComp.publishScores || settings.publishAllScores || activeComp.status === 'selesai'));

        return (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0F2142]">Peringkat Peserta</h1>
              <p className="mt-1 text-sm text-slate-600">Urutan peringkat setiap cabang berdasarkan nilai tertinggi yang telah dipublikasikan.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {nonFutsal.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setRankBranch(c.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    activeComp?.id === c.id
                      ? 'bg-[#0F2142] text-white'
                      : 'border border-slate-200 bg-white text-[#0F2142]'
                  }`}
                >
                  {c.shortName || c.name}
                </button>
              ))}
            </div>

            {!activeComp || !canView ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Peringkat cabang ini akan tampil setelah nilai dipublikasikan panitia.
              </div>
            ) : activeComp.type === 'quiz' ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-center">Rank</th>
                      <th className="px-4 py-3">Regu / Kelas</th>
                      <th className="px-4 py-3 text-right">Penyisihan</th>
                      <th className="px-4 py-3 text-right">Semifinal</th>
                      <th className="px-4 py-3 text-right">Final</th>
                      <th className="px-4 py-3 text-right">Total Skor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...participants]
                      .filter((p) => p.competitionId === activeComp.id)
                      .sort((a, b) => getCerdasTotal(b) - getCerdasTotal(a))
                      .map((p, i) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 text-center font-mono font-bold text-[#0F2142]">{i + 1}</td>
                          <td className="px-4 py-3 font-semibold">{p.name} ({p.className})</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{p.scorePenyisihan || 0}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{p.scoreSemifinal || 0}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{p.scoreFinal || 0}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#7B1124] tabular-nums">{getCerdasTotal(p)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-center">Rank</th>
                      <th className="px-4 py-3">Peserta / Kelas</th>
                      <th className="px-4 py-3 text-right">Nilai Akhir</th>
                      <th className="px-4 py-3">Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {buildParticipantRecap(participants, scores, activeComp.id, Boolean(activeComp.hasPenalty)).map((r) => (
                      <tr key={r.participant.id}>
                        <td className="px-4 py-3 text-center font-mono font-bold text-[#0F2142]">{r.rank > 0 ? r.rank : '-'}</td>
                        <td className="px-4 py-3 font-semibold">{r.participant.name} ({r.participant.className})</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                          {r.judgeCount > 0 ? r.finalScore.toFixed(2) : '-'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{r.awardLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }

      case 'rekap-juara-publik':
        return (
          <div className="space-y-8">
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h1 className="font-display text-xl font-bold text-[#0F2142]">Rekapitulasi Juara Resmi</h1>
                <p className="text-xs text-slate-500">
                  Hanya pemenang dengan status Disahkan yang diperhitungkan dalam klasemen prestasi antarkelas.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Cabang Lomba</th>
                      <th className="px-4 py-3">Juara 1</th>
                      <th className="px-4 py-3">Juara 2</th>
                      <th className="px-4 py-3">Juara 3</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-right">Piagam</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {winners.map((w) => (
                      <tr key={w.id}>
                        <td className="px-4 py-3 font-bold text-[#0F2142]">{w.competitionName}</td>
                        <td className="px-4 py-3 font-semibold text-[#8A640E]">{w.juara1 || '-'}</td>
                        <td className="px-4 py-3">{w.juara2 || '-'}</td>
                        <td className="px-4 py-3">{w.juara3 || '-'}</td>
                        <td className="px-4 py-3 text-center text-xs font-semibold">
                          <span className={w.isOfficial ? 'text-emerald-700' : 'text-slate-400'}>
                            {w.isOfficial ? 'Disahkan' : 'Sementara'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {w.isOfficial && w.juara1 && w.juara1 !== '-' && (
                            <button
                              onClick={async () => {
                                await exportCertificatePDF(settings, {
                                  winnerName: w.juara1,
                                  awardLabel: 'Juara 1',
                                  competitionName: w.competitionName,
                                });
                                showToast(`Piagam Juara 1 ${w.competitionName} diunduh.`, 'success');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
                            >
                              <Award className="h-3.5 w-3.5 text-[#C8961E]" />
                              Unduh
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ClassStandingsPage />
          </div>
        );

      case 'klasemen-umum-publik':
        return <GeneralChampionshipPage publicMode />;

      case 'voting-publik':
        return <SpecialAwardsPage publicOnly />;

      case 'galeri-publik':
        return <GalleryPage readOnly />;

      case 'qr-publik':
        return <QrCodePage />;

      case 'pencarian-publik':
        return <GlobalSearchPage publicMode />;

      case 'panduan-publik':
        return <GuideAndAuditPage publicOnly />;

      case 'pengumuman-publik':
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#0F2142]">Pengumuman Panitia</h1>
              {announcements.map((a) => (
                <article key={a.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-500">
                    <span className={a.priority === 'penting' ? 'text-[#7B1124]' : ''}>
                      {a.priority === 'penting' ? 'PENGUMUMAN PENTING' : 'Informasi'}
                    </span>{' '}
                    · {formatIndonesianDate(a.date)}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#0F2142]">{a.title}</h2>
                  <p className="mt-2 text-sm text-slate-700 leading-relaxed">{a.body}</p>
                </article>
              ))}
            </div>
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0F2142]">Notifikasi Langsung</h2>
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {notifications.map((n) => (
                  <div key={n.id} className="p-4">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#7B1124]">
                      <span className="uppercase">{n.category}</span>
                      <span className="font-mono text-slate-400">{formatNotifTime(n.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-bold text-[#0F2142]">{n.title}</p>
                    <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  </div>
                ))}
                {notifications.length === 0 && (
                  <p className="p-6 text-center text-xs text-slate-500">Belum ada notifikasi terbaru.</p>
                )}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F5F2] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <button onClick={() => go('beranda')} className="flex items-center gap-2.5 text-left cursor-pointer min-w-0">
            <img src={schoolLogoSrc} alt="Logo SMAN 1 Tejakula" className="h-9 w-9 rounded-lg object-contain border border-slate-200 p-0.5 shrink-0" />
            <img src={hutLogoSrc} alt="Logo HUT ke-40" className="hidden sm:block h-9 w-9 rounded-lg object-contain border border-slate-200 p-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#0F2142]">
                HUT SMAN 1 Tejakula ke-40
              </p>
              <p className="truncate text-[11px] font-medium text-[#7B1124]">
                Portal Publik Tahun 2027
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-[#0F2142] hover:bg-slate-50 cursor-pointer"
                aria-label="Notifikasi"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#7B1124] px-1 text-[10px] font-bold text-white tabular-nums">
                    {Math.min(notifications.length, 9)}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="fixed right-4 top-16 z-50 w-80 max-w-[92vw] rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-xs font-bold text-[#0F2142]">Notifikasi Realtime</span>
                    <button onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-700">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.slice(0, 8).map((n) => (
                      <div key={n.id} className="px-4 py-3">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#7B1124]">
                          <span>{n.category}</span>
                          <span className="font-mono text-slate-400">{formatNotifTime(n.createdAt)}</span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-[#0F2142]">{n.title}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="p-6 text-center text-xs text-slate-500">Belum ada notifikasi.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {onOpenTv && (
              <button
                onClick={onOpenTv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8961E]/50 bg-[#FBF4DE] px-3 py-2 text-xs font-bold text-[#0F2142] transition hover:bg-[#F5E7BA] cursor-pointer"
                title="Buka Layar Informasi Besar (TV Mode)"
              >
                <Tv className="h-3.5 w-3.5 text-[#7B1124]" />
                <span className="hidden md:inline">TV Mode</span>
              </button>
            )}

            <button
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#193363] cursor-pointer"
            >
              {user ? <Shield className="h-3.5 w-3.5" /> : <LogIn className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{user ? 'Panel Panitia' : 'Masuk Panitia'}</span>
            </button>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-200 p-2 text-[#0F2142] lg:hidden"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Desktop 12-menu clean scroll strip */}
        <nav className="hidden border-t border-slate-100 bg-[#0F2142] lg:block">
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 scroll-clean">
            {PUBLIC_NAV.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => go(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#7B1124] text-white'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.id === 'live-score-publik' && hasLiveMatchNow && (
                    <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse" />
                  )}
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {PUBLIC_NAV.map((item) => (
                <button
                  key={item.id}
                  onClick={() => go(item.id)}
                  className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                    page === item.id
                      ? 'bg-[#7B1124] text-white'
                      : 'bg-slate-50 text-[#0F2142] hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{renderContent()}</main>

      <footer className="mt-12 border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>
            © 2027 Panitia HUT SMA Negeri 1 Tejakula ke-40 · Buleleng, Bali
          </span>
          <span>
            Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.
          </span>
        </div>
      </footer>
    </div>
  );
}
