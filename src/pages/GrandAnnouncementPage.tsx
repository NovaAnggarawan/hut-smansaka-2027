import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  Music,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import {
  buildGeneralChampionshipStandings,
  getPointConfig,
  MAIN_COMPETITION_IDS,
  resolveSpecialAwards,
  type GeneralStandingRow,
} from '../utils/championship';

type RevealStage = 'ready' | 'third' | 'second' | 'first' | 'summary';

const CONFETTI_COLORS = ['#DEB342', '#7B1124', '#FBF4DE', '#E5C158', '#FFFFFF'];

export default function GrandAnnouncementPage() {
  const {
    isAdmin,
    settings,
    classes,
    competitions,
    winners,
    sportsmanshipResults,
    voteTallies,
    votingConfig,
    schoolLogoSrc,
    hutLogoSrc,
    logActivity,
    showToast,
  } = useApp();

  const stageRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [stage, setStage] = useState<RevealStage>('ready');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [musicUrlInput, setMusicUrlInput] = useState(settings.ceremonyMusicUrl || '');
  const [musicEnabledInput, setMusicEnabledInput] = useState(Boolean(settings.ceremonyMusicEnabled));
  const [savingMusic, setSavingMusic] = useState(false);

  useEffect(() => {
    setMusicUrlInput(settings.ceremonyMusicUrl || '');
    setMusicEnabledInput(Boolean(settings.ceremonyMusicEnabled));
  }, [settings.ceremonyMusicUrl, settings.ceremonyMusicEnabled]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const reqPub = Boolean(settings.requirePublishedForStandings);
  const compStatusList = useMemo(
    () =>
      MAIN_COMPETITION_IDS.map((id) => {
        const comp = competitions.find((c) => c.id === id);
        const w = winners.find((item) => item.competitionId === id);
        const ready = Boolean(w?.isOfficial && (!reqPub || w.announced));
        return {
          id,
          name: comp?.shortName || comp?.name || id,
          ready,
        };
      }),
    [competitions, winners, reqPub]
  );
  const allMainRatified = compStatusList.every((c) => c.ready);

  const standings = useMemo(
    () =>
      buildGeneralChampionshipStandings(classes, winners, {
        points: getPointConfig(settings),
        requirePublished: reqPub,
      }).rows,
    [classes, winners, settings, reqPub]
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
      }).filter((a) => a.enabled),
    [settings, classes, winners, sportsmanshipResults, voteTallies, votingConfig.isLocked]
  );

  const champion1: GeneralStandingRow | null = standings[0] && standings[0].totalPoints > 0 ? standings[0] : null;
  const champion2: GeneralStandingRow | null = standings[1] && standings[1].totalPoints > 0 ? standings[1] : null;
  const champion3: GeneralStandingRow | null = standings[2] && standings[2].totalPoints > 0 ? standings[2] : null;

  const canUseMusic = Boolean(settings.ceremonyMusicEnabled && settings.ceremonyMusicUrl?.trim());

  const tryPlayMusic = () => {
    if (!canUseMusic || !audioRef.current) return;
    audioRef.current.volume = muted ? 0 : 0.65;
    audioRef.current
      .play()
      .then(() => setPlayingAudio(true))
      .catch(() => setPlayingAudio(false));
  };

  const toggleMusic = () => {
    if (!audioRef.current) return;
    if (playingAudio) {
      audioRef.current.pause();
      setPlayingAudio(false);
    } else {
      tryPlayMusic();
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.volume = next ? 0 : 0.65;
      return next;
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && stageRef.current) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Browser membatasi mode layar penuh otomatis.', 'info');
    }
  };

  const advanceStage = () => {
    if (!allMainRatified) {
      showToast('Seluruh 5 cabang lomba utama wajib disahkan terlebih dahulu.', 'error');
      return;
    }
    if (stage === 'ready') {
      tryPlayMusic();
      setStage('third');
    } else if (stage === 'third') {
      setStage('second');
    } else if (stage === 'second') {
      setStage('first');
    } else if (stage === 'first') {
      setStage('summary');
    }
  };

  const handleSaveMusicConfig = async () => {
    if (!isAdmin) return;
    setSavingMusic(true);
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        {
          id: 'main',
          ceremonyMusicUrl: musicUrlInput.trim().slice(0, 600),
          ceremonyMusicEnabled: Boolean(musicEnabledInput && musicUrlInput.trim()),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logActivity(
        'UPDATE_CEREMONY_MUSIC',
        'settings',
        'main',
        `Pengaturan musik pengumuman juara umum: aktif=${String(musicEnabledInput)}.`
      );
      showToast('Pengaturan musik panggung berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setSavingMusic(false);
    }
  };

  const activeChampion =
    stage === 'third' ? champion3 : stage === 'second' ? champion2 : stage === 'first' ? champion1 : null;
  const activeRankLabel =
    stage === 'third' ? 'JUARA UMUM 3' : stage === 'second' ? 'JUARA UMUM 2' : 'JUARA UMUM 1';
  const showConfetti = stage === 'first' || stage === 'summary';

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E4E0D9] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            <Sparkles className="h-4 w-4 text-[#C8961E]" />
            Panggung Pengumuman Juara Umum
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-[#0F2142]">
            Pengumuman Juara Umum HUT ke-40 Tahun {settings.eventYear || '2027'}
          </h2>
          <p className="text-xs text-slate-600">
            Alur animasi berurutan Juara Umum 3 → 2 → 1 → Ringkasan Penghargaan Khusus untuk layar proyektor.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canUseMusic && (
            <>
              <button
                onClick={toggleMusic}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
              >
                <Music className="h-3.5 w-3.5 text-[#C8961E]" />
                {playingAudio ? 'Jeda Musik' : 'Putar Musik'}
              </button>
              <button
                onClick={toggleMute}
                className="rounded-lg border border-slate-200 bg-white p-2 text-[#0F2142] hover:bg-slate-50 cursor-pointer"
                aria-label="Bisukan musik"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </>
          )}
          <button
            onClick={() => setStage('ready')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Ulangi
          </button>
          <button
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-4 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {isFullscreen ? 'Keluar Layar Penuh' : 'Mode Proyektor'}
          </button>
        </div>
      </div>

      {canUseMusic && (
        <audio ref={audioRef} src={settings.ceremonyMusicUrl} loop preload="none" />
      )}

      {/* Stage Area */}
      <div
        ref={stageRef}
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F2142] via-[#1B2B4B] to-[#7B1124] text-white ${
          isFullscreen ? 'flex min-h-screen flex-col justify-center p-10' : 'min-h-[540px] p-6 sm:p-10 flex flex-col justify-between'
        }`}
      >
        {/* Decorative rings */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-[#DEB342]/15" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full border border-[#DEB342]/10" />

        {/* Subtle confetti when champion 1 or summary is revealed */}
        {showConfetti && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
            {Array.from({ length: 28 }).map((_, i) => (
              <span
                key={i}
                className="animate-confetti absolute top-0 block h-3 w-2 rounded-xs opacity-90"
                style={{
                  left: `${(i * 3.7) % 100}%`,
                  backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                  animationDelay: `${(i * 0.17) % 2.4}s`,
                  animationDuration: `${3 + (i % 4) * 0.7}s`,
                }}
              />
            ))}
          </div>
        )}

        {/* Top Crest */}
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={schoolLogoSrc} alt="Logo SMAN 1 Tejakula" className="h-12 w-12 rounded-xl bg-white p-1 object-contain" />
            <img src={hutLogoSrc} alt="Logo HUT ke-40" className="h-12 w-12 rounded-xl bg-white p-1 object-contain" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#DEB342]">
                {settings.schoolName || 'SMA Negeri 1 Tejakula'}
              </p>
              <p className="font-display text-sm font-bold text-white">
                {settings.eventTitle || `HUT ke-40 Tahun ${settings.eventYear || '2027'}`}
              </p>
            </div>
          </div>

          {!isFullscreen && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              {(['ready', 'third', 'second', 'first', 'summary'] as RevealStage[]).map((st) => (
                <button
                  key={st}
                  disabled={!allMainRatified && st !== 'ready'}
                  onClick={() => setStage(st)}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer disabled:opacity-35 ${
                    stage === st ? 'bg-[#DEB342] text-[#0F2142]' : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  {st === 'ready'
                    ? 'Siap'
                    : st === 'third'
                    ? 'JU 3'
                    : st === 'second'
                    ? 'JU 2'
                    : st === 'first'
                    ? 'JU 1'
                    : 'Ringkasan'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center Content */}
        <div className="relative my-8 flex-1 flex flex-col items-center justify-center text-center">
          {!allMainRatified ? (
            <div className="max-w-lg space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 border border-[#DEB342]/40">
                <Lock className="h-8 w-8 text-[#DEB342]" />
              </div>
              <div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Pengumuman Masih Terkunci
                </h3>
                <p className="mt-2 text-sm text-white/80">
                  Mode pengumuman seremonial akan terbuka secara otomatis setelah seluruh <strong>5 cabang lomba utama</strong> disahkan resmi oleh panitia.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-left text-xs">
                {compStatusList.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                      c.ready
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                        : 'border-white/15 bg-white/5 text-white/75'
                    }`}
                  >
                    <span className="font-semibold">{c.name}</span>
                    <span>{c.ready ? 'Sah' : 'Belum'}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : stage === 'ready' ? (
            <div className="max-w-2xl space-y-5">
              <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#DEB342]">
                Seluruh 5 Cabang Lomba Telah Disahkan
              </p>
              <h3 className="font-display text-3xl sm:text-5xl font-bold leading-tight text-white">
                Penganugerahan Juara Umum
                <span className="block text-[#DEB342]">HUT ke-40 Tahun {settings.eventYear || '2027'}</span>
              </h3>
              <p className="text-sm text-white/80">
                Klik tombol di bawah untuk memulai pengumuman secara berurutan mulai dari Juara Umum 3 hingga Juara Umum 1.
              </p>
              <button
                onClick={advanceStage}
                className="inline-flex items-center gap-2 rounded-xl bg-[#DEB342] px-6 py-3.5 text-sm font-bold text-[#0F2142] hover:bg-[#C8961E] cursor-pointer shadow-lg"
              >
                <Trophy className="h-5 w-5" />
                Umumkan Juara Umum 3
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : stage === 'summary' ? (
            <div className="w-full max-w-5xl space-y-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#DEB342]">
                  Podium Resmi Juara Umum
                </p>
                <h3 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-white">
                  Selamat Kepada Para Juara HUT ke-40
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-end">
                {[
                  { item: champion2, title: 'Juara Umum 2', anim: 'animate-podium-2', accent: 'border-slate-300/60 bg-white/10' },
                  { item: champion1, title: 'Juara Umum 1', anim: 'animate-podium-1', accent: 'border-[#DEB342] bg-[#DEB342]/20 md:py-8' },
                  { item: champion3, title: 'Juara Umum 3', anim: 'animate-podium-3', accent: 'border-amber-600/60 bg-white/10' },
                ].map(({ item, title, anim, accent }) => (
                  <div key={title} className={`${anim} rounded-2xl border p-5 ${accent}`}>
                    <p className="text-xs font-bold uppercase tracking-widest text-[#DEB342]">{title}</p>
                    <p className="mt-2 font-display text-3xl font-bold text-white">
                      {item ? `Kelas ${item.classRoom.name}` : '-'}
                    </p>
                    {item && (
                      <p className="mt-1 font-mono text-sm text-white/85 tabular-nums">
                        {item.totalPoints} poin ({item.juara1} J1 · {item.juara2} J2 · {item.juara3} J3)
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-left">
                {awards
                  .filter((a) => !a.key.startsWith('general'))
                  .map((a) => (
                    <div key={a.key} className="rounded-xl border border-white/15 bg-black/20 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#DEB342]">
                        {a.title}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold text-white">
                        {a.winnerName !== '-' ? `Kelas ${a.winnerName}` : '-'}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div
              key={stage}
              className="animate-podium-1 max-w-2xl space-y-5 motion-reduce:animate-none"
            >
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#DEB342] bg-[#DEB342]/15">
                <Trophy className="h-10 w-10 text-[#DEB342]" />
              </div>
              <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.3em] text-[#DEB342]">
                {activeRankLabel}
              </p>
              <h3 className="font-display text-5xl sm:text-7xl font-bold text-white tracking-tight">
                {activeChampion ? `KELAS ${activeChampion.classRoom.name}` : 'BELUM TERSEDIA'}
              </h3>
              {activeChampion && (
                <>
                  <p className="font-mono text-xl sm:text-2xl font-bold text-[#DEB342] tabular-nums">
                    {activeChampion.totalPoints} POIN
                    <span className="ml-3 text-sm font-normal text-white/80">
                      ({activeChampion.juara1} J1 · {activeChampion.juara2} J2 · {activeChampion.juara3} J3)
                    </span>
                  </p>
                  {activeChampion.achievements.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {activeChampion.achievements.map((ach, i) => (
                        <span
                          key={i}
                          className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Award className="mr-1 inline h-3.5 w-3.5 text-[#DEB342]" />
                          {ach.label} {ach.competitionName}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
              <div className="pt-3">
                <button
                  onClick={advanceStage}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#DEB342] px-6 py-3 text-sm font-bold text-[#0F2142] hover:bg-[#C8961E] cursor-pointer"
                >
                  {stage === 'third'
                    ? 'Lanjut: Juara Umum 2'
                    : stage === 'second'
                    ? 'Lanjut: Juara Umum 1'
                    : 'Lihat Ringkasan Podium'}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Tagline */}
        <div className="relative text-center text-xs text-white/60">
          {settings.theme || 'Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.'}
        </div>
      </div>

      {/* Optional Music Config (Admin Only) */}
      {isAdmin && (
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Music className="h-4 w-4 text-[#C8961E]" />
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              Pengaturan Musik Latar Pengumuman (Opsional)
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Musik hanya akan ditampilkan dan dapat diputar apabila Anda memasukkan tautan file audio (MP3/WAV) yang sah dan mengaktifkan sakelar di bawah.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              value={musicUrlInput}
              onChange={(e) => setMusicUrlInput(e.target.value)}
              placeholder="https://contoh.com/fanfare-hut40.mp3"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={musicEnabledInput}
                onChange={(e) => setMusicEnabledInput(e.target.checked)}
              />
              Aktifkan Musik
            </label>
            <button
              onClick={handleSaveMusicConfig}
              disabled={savingMusic}
              className="rounded-lg bg-[#0F2142] px-4 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer disabled:opacity-50 shrink-0"
            >
              {savingMusic ? 'Menyimpan...' : 'Simpan Musik'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
