import { useMemo, useState } from 'react';
import { Award, CheckCircle2, FileText, Lock, Megaphone, Printer, Sparkles, Trophy, Tv } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { buildParticipantRecap, extractClassNameFromLabel, getCerdasTotal } from '../utils/scoring';
import { exportRecapPDF, exportWinnersPDF } from '../utils/exportUtils';

const CONFETTI_COLORS = ['#DEB342', '#7B1124', '#FFFFFF', '#F59E0B', '#38BDF8', '#34D399'];

export default function WinnerAnnouncementPage() {
  const {
    isAdmin,
    settings,
    competitions,
    participants,
    classes,
    scores,
    judgePublicProfiles,
    matches,
    winners,
    schoolLogoSrc,
    hutLogoSrc,
    logActivity,
    pushNotification,
    refreshAll,
    showToast,
  } = useApp();

  const [selectedCompId, setSelectedCompId] = useState(competitions[0]?.id || 'senam');
  const [revealOpen, setRevealOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const comp = competitions.find((c) => c.id === selectedCompId) || competitions[0];
  const savedWinner = winners.find((w) => w.competitionId === comp?.id);

  // Compute live podium recommendation directly from database scores / match results
  const computedPodium = useMemo(() => {
    if (!comp) return null;
    if (comp.type === 'futsal') {
      const fin = matches.find((m) => m.round === 'final');
      const third = matches.find((m) => m.round === 'juara_3');
      const j1 = fin?.status === 'selesai' ? fin.winnerName || '-' : savedWinner?.juara1 || '-';
      const j2 =
        fin?.status === 'selesai'
          ? fin.winnerId === fin.teamAId
            ? fin.teamBName || '-'
            : fin.teamAName || '-'
          : savedWinner?.juara2 || '-';
      const j3 = third?.status === 'selesai' ? third.winnerName || '-' : savedWinner?.juara3 || '-';
      return {
        j1: { name: j1, score: fin?.status === 'selesai' ? `${fin.scoreA}-${fin.scoreB}` : '-' },
        j2: { name: j2, score: fin?.status === 'selesai' ? 'Finalis' : '-' },
        j3: { name: j3, score: third?.status === 'selesai' ? `${third.scoreA}-${third.scoreB}` : '-' },
      };
    }

    if (comp.type === 'quiz') {
      const ranked = [...participants]
        .filter((p) => p.competitionId === comp.id)
        .sort((a, b) => getCerdasTotal(b) - getCerdasTotal(a));
      return {
        j1: { name: ranked[0]?.name || savedWinner?.juara1 || '-', score: ranked[0] ? String(getCerdasTotal(ranked[0])) : '-' },
        j2: { name: ranked[1]?.name || savedWinner?.juara2 || '-', score: ranked[1] ? String(getCerdasTotal(ranked[1])) : '-' },
        j3: { name: ranked[2]?.name || savedWinner?.juara3 || '-', score: ranked[2] ? String(getCerdasTotal(ranked[2])) : '-' },
      };
    }

    const recap = buildParticipantRecap(participants, scores, comp.id, Boolean(comp.hasPenalty)).filter(
      (r) => r.judgeCount > 0
    );
    return {
      j1: { name: recap[0]?.participant.name || savedWinner?.juara1 || '-', score: recap[0]?.finalScore.toFixed(2) || '-' },
      j2: { name: recap[1]?.participant.name || savedWinner?.juara2 || '-', score: recap[1]?.finalScore.toFixed(2) || '-' },
      j3: { name: recap[2]?.participant.name || savedWinner?.juara3 || '-', score: recap[2]?.finalScore.toFixed(2) || '-' },
    };
  }, [comp, matches, participants, scores, savedWinner]);

  const handleRatify = async () => {
    if (!isAdmin || !comp || !computedPodium) return;
    setSaving(true);
    try {
      const j1Score = Number(computedPodium.j1.score);
      const j2Score = Number(computedPodium.j2.score);
      const j3Score = Number(computedPodium.j3.score);
      await setDoc(
        doc(db, 'winners', comp.id),
        {
          id: comp.id,
          competitionId: comp.id,
          competitionName: comp.name,
          juara1: computedPodium.j1.name,
          juara2: computedPodium.j2.name,
          juara3: computedPodium.j3.name,
          juara1ClassId: extractClassNameFromLabel(computedPodium.j1.name, classes) || '',
          juara2ClassId: extractClassNameFromLabel(computedPodium.j2.name, classes) || '',
          juara3ClassId: extractClassNameFromLabel(computedPodium.j3.name, classes) || '',
          ...(Number.isFinite(j1Score) ? { juara1Score: j1Score } : {}),
          ...(Number.isFinite(j2Score) ? { juara2Score: j2Score } : {}),
          ...(Number.isFinite(j3Score) ? { juara3Score: j3Score } : {}),
          isOfficial: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logActivity('RATIFY_WINNER', 'winners', comp.id, `Mengesahkan hasil resmi ${comp.name}.`);
      await pushNotification(
        'pengesahan',
        `Hasil ${comp.shortName || comp.name} Disahkan`,
        `Dewan juri & panitia telah mengesahkan hasil resmi cabang ${comp.name}.`
      );
      await refreshAll();
      showToast(`Hasil resmi ${comp.name} berhasil disahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `winners/${comp.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handlePublishWinner = async () => {
    if (!isAdmin || !comp || !savedWinner?.isOfficial) {
      showToast('Sahkan hasil terlebih dahulu sebelum memublikasikan pemenang.', 'error');
      return;
    }
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'winners', comp.id),
        {
          ...savedWinner,
          announced: true,
          announcedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'competitions', comp.id),
        { publishScores: true, status: 'selesai', updatedAt: serverTimestamp() },
        { merge: true }
      );
      await pushNotification(
        'juara',
        `PENGUMUMAN JUARA: ${comp.name}`,
        `Juara 1: ${savedWinner.juara1} · Juara 2: ${savedWinner.juara2} · Juara 3: ${savedWinner.juara3}`
      );
      await logActivity('ANNOUNCE_WINNER', 'winners', comp.id, `Memublikasikan pengumuman juara ${comp.name}.`);
      await refreshAll();
      setRevealOpen(true);
      showToast(`Pemenang ${comp.name} resmi dipublikasikan!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `winners/${comp.id}`);
    } finally {
      setSaving(false);
    }
  };

  const isOfficial = Boolean(savedWinner?.isOfficial);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#C8961E]">
            Seremonial & Pengesahan Resmi
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
            Pengumuman Pemenang Otomatis
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Hasil hanya dapat diumumkan ke publik dan layar besar setelah disahkan secara resmi oleh admin.
          </p>
        </div>
        <select
          value={selectedCompId}
          onChange={(e) => setSelectedCompId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F2142]"
        >
          {competitions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Status + Action Buttons */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">
            Cabang: <strong className="text-[#0F2142]">{comp?.name}</strong> · Status:{' '}
            <strong className={isOfficial ? 'text-emerald-700' : 'text-amber-700'}>
              {isOfficial ? 'Disahkan Resmi' : 'Belum Disahkan'}
            </strong>
            {savedWinner?.announced && (
              <span className="ml-2 text-xs font-semibold text-[#7B1124]">· Sudah Diumumkan</span>
            )}
          </p>
          <p className="text-xs text-slate-500">
            Rekomendasi juara ditarik otomatis dari nilai juri / skor akhir pertandingan terbaru.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <>
              <button
                onClick={handleRatify}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-4 py-2 text-xs font-bold text-white hover:bg-[#193363] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                SAHKAN HASIL
              </button>
              <button
                onClick={handlePublishWinner}
                disabled={!isOfficial || saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-bold text-white hover:bg-[#620D1D] disabled:opacity-40 cursor-pointer"
              >
                <Megaphone className="h-4 w-4" />
                PUBLIKASIKAN PEMENANG
              </button>
            </>
          )}
          <button
            onClick={() => isOfficial && setRevealOpen(true)}
            disabled={!isOfficial}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8961E] px-4 py-2 text-xs font-bold text-[#0F2142] hover:bg-[#B08316] disabled:opacity-40 cursor-pointer"
          >
            <Tv className="h-4 w-4" />
            Tampilkan Animasi
          </button>
          <button
            onClick={() =>
              comp &&
              exportRecapPDF(
                settings,
                comp,
                judgePublicProfiles,
                buildParticipantRecap(participants, scores, comp.id, Boolean(comp.hasPenalty)),
                true
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            CETAK BERITA ACARA
          </button>
          <button
            onClick={() => exportWinnersPDF(settings, winners)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            CETAK DAFTAR JUARA
          </button>
        </div>
      </div>

      {/* Podium Preview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        {/* Juara 2 */}
        <div className="order-2 md:order-1 rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-2">
          <Award className="mx-auto h-9 w-9 text-slate-400" />
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Juara 2</p>
          <p className="font-display text-xl font-bold text-[#0F2142]">
            {computedPodium?.j2.name || '-'}
          </p>
          <p className="font-mono text-lg font-bold tabular-nums text-slate-600">
            Nilai: {computedPodium?.j2.score || '-'}
          </p>
        </div>

        {/* Juara 1 */}
        <div className="order-1 md:order-2 rounded-2xl border-2 border-[#C8961E] bg-gradient-to-b from-[#FFFDF5] to-white p-8 text-center space-y-2 shadow-sm">
          <Trophy className="mx-auto h-12 w-12 text-[#C8961E]" />
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A640E]">Juara 1</p>
          <p className="font-display text-2xl font-bold text-[#0F2142]">
            {computedPodium?.j1.name || '-'}
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#7B1124]">
            Nilai: {computedPodium?.j1.score || '-'}
          </p>
        </div>

        {/* Juara 3 */}
        <div className="order-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-6 text-center space-y-2">
          <Award className="mx-auto h-9 w-9 text-amber-700" />
          <p className="text-xs font-bold uppercase tracking-widest text-amber-800">Juara 3</p>
          <p className="font-display text-xl font-bold text-[#0F2142]">
            {computedPodium?.j3.name || '-'}
          </p>
          <p className="font-mono text-lg font-bold tabular-nums text-amber-900">
            Nilai: {computedPodium?.j3.score || '-'}
          </p>
        </div>
      </div>

      {!isOfficial && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Lock className="h-4 w-4 shrink-0" />
          Animasi pengumuman layar besar dan publikasi pemenang terkunci sampai admin menekan tombol <strong>SAHKAN HASIL</strong>.
        </div>
      )}

      {/* Fullscreen Animated Reveal Modal */}
      {revealOpen && isOfficial && comp && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#091326] text-white p-6 overflow-hidden">
          {/* Confetti sparkles */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 28 }).map((_, i) => (
              <span
                key={i}
                className="animate-confetti absolute top-0 block h-3 w-2 rounded-xs"
                style={{
                  left: `${(i * 3.7) % 100}%`,
                  backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                  animationDelay: `${(i * 0.22) % 3.5}s`,
                  animationDuration: `${3.6 + (i % 4) * 0.5}s`,
                }}
              />
            ))}
          </div>

          <div className="relative z-10 w-full max-w-5xl text-center space-y-6">
            <div className="flex items-center justify-center gap-4">
              <img src={schoolLogoSrc} alt="Logo Sekolah" className="h-14 w-14 rounded-xl bg-white p-1 object-contain" />
              <img src={hutLogoSrc} alt="Logo HUT ke-40" className="h-14 w-14 rounded-xl bg-white p-1 object-contain" />
            </div>
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.28em] text-[#DEB342]">
                <Sparkles className="h-4 w-4" />
                Pengumuman Juara Resmi
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold">{comp.name}</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end pt-4">
              <div className="animate-podium-2 order-2 md:order-1 rounded-2xl border border-slate-300/40 bg-white/10 p-6 backdrop-blur-xs">
                <p className="text-xs font-bold tracking-widest text-slate-300">JUARA 2</p>
                <p className="mt-2 font-display text-2xl font-bold">{savedWinner?.juara2}</p>
                {savedWinner?.juara2Score !== undefined && (
                  <p className="mt-1 font-mono text-lg text-[#DEB342] tabular-nums">{savedWinner.juara2Score}</p>
                )}
              </div>

              <div className="animate-podium-1 order-1 md:order-2 rounded-2xl border-2 border-[#DEB342] bg-gradient-to-b from-[#C8961E]/35 to-[#7B1124]/45 p-8 shadow-2xl backdrop-blur-xs">
                <Trophy className="mx-auto h-14 w-14 text-[#DEB342]" />
                <p className="mt-2 text-sm font-bold tracking-[0.25em] text-[#DEB342]">JUARA 1</p>
                <p className="mt-2 font-display text-3xl sm:text-4xl font-bold">{savedWinner?.juara1}</p>
                {savedWinner?.juara1Score !== undefined && (
                  <p className="mt-1 font-mono text-2xl font-bold text-[#DEB342] tabular-nums">{savedWinner.juara1Score}</p>
                )}
              </div>

              <div className="animate-podium-3 order-3 rounded-2xl border border-amber-400/40 bg-amber-900/25 p-6 backdrop-blur-xs">
                <p className="text-xs font-bold tracking-widest text-amber-300">JUARA 3</p>
                <p className="mt-2 font-display text-2xl font-bold">{savedWinner?.juara3}</p>
                {savedWinner?.juara3Score !== undefined && (
                  <p className="mt-1 font-mono text-lg text-[#DEB342] tabular-nums">{savedWinner.juara3Score}</p>
                )}
              </div>
            </div>

            <button
              onClick={() => setRevealOpen(false)}
              className="mt-6 rounded-xl bg-white/15 px-6 py-2.5 text-sm font-bold text-white hover:bg-white/25 cursor-pointer"
            >
              Tutup Layar Pengumuman
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
