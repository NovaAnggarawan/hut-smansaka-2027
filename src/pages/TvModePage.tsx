import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Megaphone,
  Minimize2,
  Pause,
  Play,
  Radio,
  Trophy,
  Tv,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FUTSAL_ARENA_URL } from '../types';
import { buildClassStandings, buildParticipantRecap, formatIndonesianDate, getCerdasTotal } from '../utils/scoring';
import { computeLiveRemainingSeconds, formatTimerMMSS, getPeriodLabel } from '../utils/bracketGenerator';

interface TvModePageProps {
  onExit: () => void;
}

type TvSlide = 'opening' | 'live' | 'standings' | 'results' | 'announcements';

const SLIDES: Array<{ id: TvSlide; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'opening', label: 'Pembuka', icon: Tv },
  { id: 'live', label: 'Live Score', icon: Radio },
  { id: 'standings', label: 'Klasemen', icon: Trophy },
  { id: 'results', label: 'Hasil Lomba', icon: Award },
  { id: 'announcements', label: 'Pengumuman', icon: Megaphone },
];

function getExplicitStatus(status: string): string {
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

export default function TvModePage({ onExit }: TvModePageProps) {
  const {
    settings,
    competitions,
    participants,
    classes,
    scores,
    matches,
    winners,
    schedules,
    announcements,
    notifications,
    schoolLogoSrc,
    hutLogoSrc,
  } = useApp();

  const [slide, setSlide] = useState<TvSlide>('opening');
  const [autoPlay, setAutoPlay] = useState(true);
  const [intervalSec, setIntervalSec] = useState(10);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [resultBranchIdx, setResultBranchIdx] = useState(0);

  // Realtime clock tick derived locally from Firestore authoritative timerStartedAtMs
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  // Auto-rotation timer
  useEffect(() => {
    if (!autoPlay) return;
    const t = setInterval(() => {
      setSlide((prev) => {
        const idx = SLIDES.findIndex((s) => s.id === prev);
        return SLIDES[(idx + 1) % SLIDES.length].id;
      });
    }, intervalSec * 1000);
    return () => clearInterval(t);
  }, [autoPlay, intervalSec]);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  };

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => a.matchNumber - b.matchNumber),
    [matches]
  );
  const liveMatch =
    sortedMatches.find((m) => m.status === 'berlangsung' || m.status === 'perpanjangan' || m.status === 'penalti') ||
    sortedMatches.find((m) => m.id === settings.activeFutsalMatchId) ||
    sortedMatches[0] ||
    null;

  const remainingSeconds = liveMatch ? computeLiveRemainingSeconds(liveMatch, nowMs) : 0;

  const standings = useMemo(
    () =>
      buildClassStandings(classes, winners, {
        j1: settings.pointsJuara1 ?? 5,
        j2: settings.pointsJuara2 ?? 3,
        j3: settings.pointsJuara3 ?? 1,
      }),
    [classes, winners, settings.pointsJuara1, settings.pointsJuara2, settings.pointsJuara3]
  );

  const nonFutsalComps = useMemo(() => competitions.filter((c) => c.type !== 'futsal'), [competitions]);
  const activeResultComp = nonFutsalComps[resultBranchIdx % Math.max(1, nonFutsalComps.length)] || null;
  const activeWinner = activeResultComp
    ? winners.find((w) => w.competitionId === activeResultComp.id)
    : undefined;

  const resultRows = useMemo(() => {
    if (!activeResultComp) return [];
    if (activeResultComp.type === 'quiz') {
      return [...participants]
        .filter((p) => p.competitionId === activeResultComp.id)
        .sort((a, b) => getCerdasTotal(b) - getCerdasTotal(a))
        .slice(0, 6)
        .map((p, i) => ({
          rank: i + 1,
          name: `${p.name} (${p.className})`,
          score: getCerdasTotal(p).toFixed(0),
        }));
    }
    return buildParticipantRecap(participants, scores, activeResultComp.id, Boolean(activeResultComp.hasPenalty))
      .slice(0, 6)
      .map((r) => ({
        rank: r.rank || 0,
        name: `${r.participant.name} (${r.participant.className})`,
        score: r.judgeCount > 0 ? r.finalScore.toFixed(2) : '-',
      }));
  }, [activeResultComp, participants, scores]);

  const upcomingSchedules = useMemo(
    () => schedules.filter((s) => s.status !== 'selesai').slice(0, 4),
    [schedules]
  );

  const clockStr = new Date(nowMs).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const stepSlide = (dir: -1 | 1) => {
    const idx = SLIDES.findIndex((s) => s.id === slide);
    const nextIdx = (idx + dir + SLIDES.length) % SLIDES.length;
    setSlide(SLIDES[nextIdx].id);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#081224] text-white overflow-hidden select-none">
      {/* Subtle Background Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(123,17,36,0.38),transparent_42%),radial-gradient(circle_at_85%_80%,rgba(200,150,30,0.22),transparent_45%)]"
      />

      {/* Top TV Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 border-b border-white/10 bg-[#081224]/80 px-6 py-3 backdrop-blur-xs">
        <div className="flex items-center gap-3 min-w-0">
          <img src={schoolLogoSrc} alt="Logo Sekolah" className="h-10 w-10 rounded-lg bg-white p-0.5 object-contain shrink-0" />
          <img src={hutLogoSrc} alt="Logo HUT ke-40" className="h-10 w-10 rounded-lg bg-white p-0.5 object-contain shrink-0" />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-[#DEB342] tracking-wide">
              {settings.schoolName || 'SMA Negeri 1 Tejakula'} · TV MODE
            </p>
            <p className="truncate text-xs text-white/75">
              {settings.eventTitle || `HUT SMA Negeri 1 Tejakula ke-40 Tahun ${settings.eventYear || '2027'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span className="hidden sm:inline font-mono text-lg font-bold tabular-nums text-[#DEB342]">
            {clockStr} WITA
          </span>
          <button
            onClick={toggleFullscreen}
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B1124] px-3 py-2 text-xs font-bold text-white hover:bg-[#991B30] cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      {/* Main Slide Canvas */}
      <main className="relative z-10 flex-1 overflow-y-auto px-6 py-6 sm:px-10 sm:py-8 flex items-center justify-center">
        {/* A. LAYAR PEMBUKA */}
        {slide === 'opening' && (
          <div key="opening" className="animate-tv-fade max-w-4xl text-center space-y-6">
            <div className="flex items-center justify-center gap-6">
              <img
                src={schoolLogoSrc}
                alt="Logo SMA Negeri 1 Tejakula"
                className="h-28 w-28 sm:h-36 sm:w-36 rounded-2xl bg-white p-2 object-contain shadow-2xl"
              />
              <img
                src={hutLogoSrc}
                alt="Logo HUT ke-40"
                className="h-28 w-28 sm:h-36 sm:w-36 rounded-2xl bg-white p-2 object-contain shadow-2xl"
              />
            </div>
            <p className="text-sm sm:text-base font-bold uppercase tracking-[0.28em] text-[#DEB342]">
              {settings.schoolName || 'SMA Negeri 1 Tejakula'}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold leading-tight text-white">
              {settings.eventTitle || `HUT SMA Negeri 1 Tejakula ke-40 Tahun ${settings.eventYear || '2027'}`}
            </h1>
            <p className="mx-auto max-w-2xl text-base sm:text-xl text-white/85 leading-relaxed">
              &ldquo;{settings.theme || 'Meneguhkan Jati Diri, Meraih Prestasi, Membangun Kebersamaan Menuju Generasi Emas 2027'}&rdquo;
            </p>
            <div className="pt-2 text-xs sm:text-sm font-medium text-white/70">
              {settings.eventDate || '16 – 21 Agustus 2027'} · {settings.venue || 'Tejakula, Buleleng, Bali'}
            </div>
          </div>
        )}

        {/* B. LAYAR LIVE SCORE FUTSAL */}
        {slide === 'live' && (
          <div key="live" className="animate-tv-fade w-full max-w-5xl space-y-6">
            {liveMatch ? (
              <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#091326] p-8 sm:p-12 shadow-2xl">
                <img
                  src={FUTSAL_ARENA_URL}
                  alt="Arena Futsal"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                />
                <div className="relative space-y-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-bold tracking-widest text-[#FCA5A5]">
                      {getExplicitStatus(liveMatch.status)}
                    </span>
                    <span className="font-semibold text-[#DEB342]">
                      Futsal Putri · Match #{liveMatch.matchNumber} · {liveMatch.roundLabel} · {getPeriodLabel(liveMatch.period)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-8 text-center">
                    <div className="space-y-4">
                      <div
                        className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-white/30 font-display text-2xl font-bold shadow-lg"
                        style={{ backgroundColor: liveMatch.teamAColor || '#7B1124' }}
                      >
                        {liveMatch.teamACode || 'A'}
                      </div>
                      <p className="font-display text-2xl sm:text-3xl font-bold">{liveMatch.teamAName || 'TBD'}</p>
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center justify-center gap-5 font-mono text-7xl sm:text-8xl font-bold tabular-nums leading-none">
                        <span>{liveMatch.scoreA}</span>
                        <span className="text-white/30">:</span>
                        <span>{liveMatch.scoreB}</span>
                      </div>
                      {Boolean(liveMatch.penaltyA || liveMatch.penaltyB) && (
                        <p className="font-mono text-base text-[#DEB342]">
                          Penalti: {liveMatch.penaltyA} – {liveMatch.penaltyB}
                        </p>
                      )}
                      <div className="inline-block rounded-xl border border-[#DEB342]/40 bg-black/55 px-8 py-3 font-mono text-4xl sm:text-5xl font-bold tracking-wider text-[#DEB342] tabular-nums">
                        {formatTimerMMSS(remainingSeconds)}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div
                        className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-white/30 font-display text-2xl font-bold shadow-lg"
                        style={{ backgroundColor: liveMatch.teamBColor || '#1E3E75' }}
                      >
                        {liveMatch.teamBCode || 'B'}
                      </div>
                      <p className="font-display text-2xl sm:text-3xl font-bold">{liveMatch.teamBName || 'TBD'}</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-center text-xl text-white/70">Belum ada pertandingan Futsal Putri terjadwal.</p>
            )}
          </div>
        )}

        {/* C. LAYAR KLASEMEN */}
        {slide === 'standings' && (
          <div key="standings" className="animate-tv-fade w-full max-w-5xl space-y-5">
            <div className="flex items-end justify-between border-b border-white/15 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#DEB342]">
                  Klasemen Resmi Antarkelas
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold">
                  Perolehan Juara & Poin Kelas
                </h2>
              </div>
              <p className="text-xs text-white/65">
                J1 = {settings.pointsJuara1 ?? 5} · J2 = {settings.pointsJuara2 ?? 3} · J3 = {settings.pointsJuara3 ?? 1}
              </p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/5 backdrop-blur-xs">
              <table className="w-full text-left text-base sm:text-lg">
                <thead className="border-b border-white/15 bg-white/10 text-xs sm:text-sm uppercase tracking-wider text-[#DEB342]">
                  <tr>
                    <th className="px-5 py-3.5 text-center">Rank</th>
                    <th className="px-5 py-3.5">Kelas</th>
                    <th className="px-5 py-3.5 text-center">Juara 1</th>
                    <th className="px-5 py-3.5 text-center">Juara 2</th>
                    <th className="px-5 py-3.5 text-center">Juara 3</th>
                    <th className="px-5 py-3.5 text-center">Total Poin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {standings.slice(0, 8).map((row) => (
                    <tr key={row.classRoom.id} className={row.rank <= 3 && row.totalPoints > 0 ? 'bg-[#DEB342]/10' : ''}>
                      <td className="px-5 py-3.5 text-center font-mono font-bold tabular-nums">
                        {row.totalPoints > 0 ? row.rank : '-'}
                      </td>
                      <td className="px-5 py-3.5 font-display font-bold">{row.classRoom.name}</td>
                      <td className="px-5 py-3.5 text-center font-mono tabular-nums text-[#DEB342]">{row.juara1}</td>
                      <td className="px-5 py-3.5 text-center font-mono tabular-nums text-white/85">{row.juara2}</td>
                      <td className="px-5 py-3.5 text-center font-mono tabular-nums text-amber-300">{row.juara3}</td>
                      <td className="px-5 py-3.5 text-center font-mono text-2xl font-bold tabular-nums text-white">
                        {row.totalPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* D. LAYAR HASIL PERLOMBAAN */}
        {slide === 'results' && (
          <div key="results" className="animate-tv-fade w-full max-w-5xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#DEB342]">
                  Hasil Perlombaan
                </p>
                <h2 className="font-display text-3xl font-bold">
                  {activeResultComp?.name || 'Rekapitulasi Hasil'}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {nonFutsalComps.map((c, idx) => (
                  <button
                    key={c.id}
                    onClick={() => setResultBranchIdx(idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      idx === resultBranchIdx % Math.max(1, nonFutsalComps.length)
                        ? 'bg-[#DEB342] text-[#0F2142]'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {c.shortName || c.name}
                  </button>
                ))}
              </div>
            </div>

            {activeWinner?.isOfficial && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { label: 'JUARA 1', name: activeWinner.juara1, cls: 'from-[#C8961E]/35 to-[#C8961E]/10 border-[#DEB342]/60' },
                  { label: 'JUARA 2', name: activeWinner.juara2, cls: 'from-slate-400/25 to-slate-400/10 border-slate-300/40' },
                  { label: 'JUARA 3', name: activeWinner.juara3, cls: 'from-amber-700/35 to-amber-700/10 border-amber-500/40' },
                ].map((p) => (
                  <div key={p.label} className={`rounded-2xl border bg-gradient-to-b p-5 text-center ${p.cls}`}>
                    <p className="text-xs font-bold tracking-widest text-[#DEB342]">{p.label}</p>
                    <p className="mt-2 font-display text-xl font-bold">{p.name || '-'}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/5">
              <table className="w-full text-left text-base">
                <thead className="border-b border-white/15 bg-white/10 text-xs uppercase text-[#DEB342]">
                  <tr>
                    <th className="px-5 py-3 text-center w-24">Peringkat</th>
                    <th className="px-5 py-3">Peserta / Kelas</th>
                    <th className="px-5 py-3 text-right">Nilai Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {resultRows.map((r, i) => (
                    <tr key={`${r.name}-${i}`}>
                      <td className="px-5 py-3 text-center font-mono font-bold tabular-nums">{r.rank || '-'}</td>
                      <td className="px-5 py-3 font-semibold">{r.name}</td>
                      <td className="px-5 py-3 text-right font-mono text-xl font-bold text-[#DEB342] tabular-nums">
                        {r.score}
                      </td>
                    </tr>
                  ))}
                  {resultRows.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-5 py-8 text-center text-white/60">
                        Belum ada data nilai tercatat untuk cabang ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* E. LAYAR PENGUMUMAN */}
        {slide === 'announcements' && (
          <div key="announcements" className="animate-tv-fade w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#DEB342]">Pengumuman & Pemenang Terbaru</h2>
              <div className="space-y-3">
                {announcements.slice(0, 3).map((a) => (
                  <div key={a.id} className="rounded-2xl border border-white/15 bg-white/8 p-5">
                    <p className="text-xs font-semibold text-[#DEB342]">
                      {a.priority === 'penting' ? 'PENTING' : 'INFO'} · {formatIndonesianDate(a.date)}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold">{a.title}</h3>
                    <p className="mt-1 text-sm text-white/80">{a.body}</p>
                  </div>
                ))}
                {notifications.slice(0, 2).map((n) => (
                  <div key={n.id} className="rounded-xl border border-[#DEB342]/30 bg-[#7B1124]/25 p-4">
                    <p className="text-[11px] font-bold uppercase text-[#DEB342]">{n.category}</p>
                    <p className="font-bold text-sm">{n.title}</p>
                    <p className="text-xs text-white/80">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#DEB342]">Jadwal Berikutnya</h2>
              <div className="space-y-3">
                {upcomingSchedules.map((s) => (
                  <div key={s.id} className="rounded-2xl border border-white/15 bg-white/8 p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#DEB342]">
                        {s.date} · {s.time}{s.endTime ? ` – ${s.endTime}` : ''}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold">{s.title}</h3>
                      <p className="text-xs text-white/75">{s.venue}</p>
                    </div>
                  </div>
                ))}
                {upcomingSchedules.length === 0 && (
                  <p className="rounded-2xl border border-white/15 bg-white/5 p-6 text-white/60">
                    Seluruh jadwal yang tercatat telah selesai.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Controls Bar */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#081224]/90 px-6 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SLIDES.map((s) => {
            const Icon = s.icon;
            const active = slide === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setSlide(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active ? 'bg-[#DEB342] text-[#0F2142]' : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => stepSlide(-1)}
            className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Slide sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => setAutoPlay((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoPlay ? 'Auto' : 'Jeda'}
          </button>
          <select
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value))}
            className="rounded-lg border border-white/15 bg-[#0F2142] px-2 py-1.5 text-xs text-white"
          >
            <option value={5}>5 dtk</option>
            <option value={10}>10 dtk</option>
            <option value={15}>15 dtk</option>
            <option value={20}>20 dtk</option>
          </select>
          <button
            onClick={() => stepSlide(1)}
            className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Slide berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
