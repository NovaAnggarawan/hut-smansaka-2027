import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, makeUniqueId, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { FUTSAL_ARENA_URL, type MatchPeriod, type MatchResult } from '../types';
import {
  computeLiveRemainingSeconds,
  formatTimerMMSS,
  getElapsedMatchMinute,
  getMatchStatusLabel,
  getPeriodLabel,
} from '../utils/bracketGenerator';
import { ConfirmModal } from '../components/ConfirmModal';

interface LiveScorePageProps {
  publicMode?: boolean;
}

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

export function LiveScorePage({ publicMode = false }: LiveScorePageProps) {
  const {
    user,
    isAdmin,
    dbOnline,
    canOperateLive,
    settings,
    matches,
    players,
    liveEvents,
    logActivity,
    pushNotification,
    refreshAll,
    showToast,
  } = useApp();

  const canControl = !publicMode && canOperateLive;

  // Browser online/offline status combined with Firestore startup status
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  useEffect(() => {
    const onUp = () => setBrowserOnline(true);
    const onDown = () => setBrowserOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);
  const isConnected = browserOnline && dbOnline;

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const lastLocalWriteRef = useRef<number>(0);
  const [concurrentNotice, setConcurrentNotice] = useState(false);

  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) => a.matchNumber - b.matchNumber),
    [matches]
  );

  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const activeMatchId =
    selectedMatchId ||
    settings.activeFutsalMatchId ||
    sortedMatches.find((m) => m.status === 'berlangsung')?.id ||
    sortedMatches[0]?.id ||
    '';

  const match = sortedMatches.find((m) => m.id === activeMatchId);
  const hasBothTeams = Boolean(match?.teamAId && match?.teamBId);
  const isDuplicateTeam = Boolean(hasBothTeams && match?.teamAId === match?.teamBId);

  // Soft warning when another operator updates the same match while open
  const prevUpdatedRef = useRef<string>('');
  useEffect(() => {
    if (!match) return;
    const marker = `${match.id}:${match.scoreA}:${match.scoreB}:${match.status}`;
    if (prevUpdatedRef.current && prevUpdatedRef.current !== marker) {
      if (Date.now() - lastLocalWriteRef.current > 3500 && canControl) {
        setConcurrentNotice(true);
        const t = setTimeout(() => setConcurrentNotice(false), 5000);
        return () => clearTimeout(t);
      }
    }
    prevUpdatedRef.current = marker;
  }, [match?.id, match?.scoreA, match?.scoreB, match?.status, canControl]);

  // Local smooth ticking clock derived from authoritative Firestore timerStartedAtMs
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const remainingSeconds = match ? computeLiveRemainingSeconds(match, nowMs) : 0;
  const elapsedMinute = match ? getElapsedMatchMinute(match, remainingSeconds) : 1;

  const matchEvents = useMemo(
    () => liveEvents.filter((e) => e.scope === 'futsal' && e.matchId === activeMatchId),
    [liveEvents, activeMatchId]
  );

  const prevMatch = useMemo(() => {
    if (!match) return undefined;
    const finished = sortedMatches.filter((m) => m.matchNumber < match.matchNumber && m.status === 'selesai');
    return finished[finished.length - 1] || sortedMatches.find((m) => m.matchNumber === match.matchNumber - 1);
  }, [match, sortedMatches]);

  const nextMatch = useMemo(() => {
    if (!match) return undefined;
    return sortedMatches.find((m) => m.matchNumber > match.matchNumber && m.status !== 'selesai');
  }, [match, sortedMatches]);

  // Operator states
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [penA, setPenA] = useState(0);
  const [penB, setPenB] = useState(0);
  const [durationDraft, setDurationDraft] = useState({ half: 15, brk: 5, extra: 5 });
  const [decrementTarget, setDecrementTarget] = useState<'A' | 'B' | null>(null);

  // Admin correction / cancellation modal state
  const [adminEditOpen, setAdminEditOpen] = useState(false);
  const [adminEditMode, setAdminEditMode] = useState<'koreksi' | 'batal'>('koreksi');
  const [adminScoreA, setAdminScoreA] = useState(0);
  const [adminScoreB, setAdminScoreB] = useState(0);
  const [adminPenA, setAdminPenA] = useState(0);
  const [adminPenB, setAdminPenB] = useState(0);
  const [adminReason, setAdminReason] = useState('');

  useEffect(() => {
    if (!match) return;
    setDurationDraft({
      half: match.halfDurationMinutes || 15,
      brk: match.breakDurationMinutes || 5,
      extra: match.extraTimeMinutes || 5,
    });
    setPenA(match.penaltyA || 0);
    setPenB(match.penaltyB || 0);
    setAdminScoreA(match.scoreA || 0);
    setAdminScoreB(match.scoreB || 0);
    setAdminPenA(match.penaltyA || 0);
    setAdminPenB(match.penaltyB || 0);
  }, [match?.id]);

  const teamAPlayers = players.filter((p) => p.teamId && p.teamId === match?.teamAId);
  const teamBPlayers = players.filter((p) => p.teamId && p.teamId === match?.teamBId);

  const recordEvent = async (
    targetMatch: MatchResult,
    type:
      | 'gol'
      | 'kurang_gol'
      | 'kartu_kuning'
      | 'kartu_merah'
      | 'mulai'
      | 'istirahat'
      | 'perpanjangan'
      | 'penalti'
      | 'selesai',
    teamSide: 'A' | 'B' | '',
    teamName: string,
    note: string,
    player?: { id: string; name: string; jerseyNumber: number }
  ) => {
    if (!user) return;
    const evId = makeUniqueId('ev');
    await setDoc(doc(db, 'liveScoreEvents', evId), {
      id: evId,
      scope: 'futsal',
      matchId: targetMatch.id,
      type,
      teamSide,
      teamId: teamSide === 'A' ? targetMatch.teamAId || '' : teamSide === 'B' ? targetMatch.teamBId || '' : '',
      teamName: teamName.slice(0, 120),
      playerId: player?.id || '',
      playerName: player?.name || '',
      jerseyNumber: player?.jerseyNumber ?? 0,
      minute: elapsedMinute,
      period: getPeriodLabel(targetMatch.period),
      note: note.slice(0, 240),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
    });
  };

  const handleTimerAction = async (action: 'start' | 'pause' | 'resume' | 'stop' | 'reset') => {
    if (!canOperateLive || !match) return;
    if (!isConnected) {
      showToast('Koneksi internet terputus. Perubahan tidak dapat dikirim.', 'error');
      return;
    }
    if ((action === 'start' || action === 'resume') && (!hasBothTeams || isDuplicateTeam)) {
      showToast('Pertandingan belum dapat dimulai: kedua tim wajib terisi dan berbeda.', 'error');
      return;
    }
    lastLocalWriteRef.current = Date.now();
    setSaveState('saving');
    try {
      const ref = doc(db, 'matchResults', match.id);
      if (action === 'start' || action === 'resume') {
        await updateDoc(ref, {
          status: match.period === 'ET1' || match.period === 'ET2' ? 'perpanjangan' : 'berlangsung',
          timerRunning: true,
          timerStartedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        if (action === 'start') {
          await recordEvent(match, 'mulai', '', 'Pertandingan', `${getPeriodLabel(match.period)} dimulai.`);
          await pushNotification(
            'mulai',
            `Kick-off Futsal #${match.matchNumber}`,
            `${match.teamAName || 'Tim A'} vs ${match.teamBName || 'Tim B'} (${match.roundLabel}) telah dimulai!`
          );
        }
      } else if (action === 'pause') {
        await updateDoc(ref, {
          timerSeconds: remainingSeconds,
          timerRunning: false,
          timerStartedAtMs: 0,
          updatedAt: serverTimestamp(),
        });
      } else if (action === 'stop') {
        await updateDoc(ref, {
          status: 'istirahat',
          timerSeconds: remainingSeconds,
          timerRunning: false,
          timerStartedAtMs: 0,
          updatedAt: serverTimestamp(),
        });
        await recordEvent(match, 'istirahat', '', 'Pertandingan', 'Pertandingan dihentikan / istirahat.');
      } else if (action === 'reset') {
        const mins = match.period === 'ET1' || match.period === 'ET2' ? durationDraft.extra : durationDraft.half;
        await updateDoc(ref, {
          timerSeconds: mins * 60,
          timerRunning: false,
          timerStartedAtMs: 0,
          updatedAt: serverTimestamp(),
        });
      }
      setSaveState('saved');
      showToast(`Timer ${action.toUpperCase()} diterapkan.`);
    } catch (err) {
      setSaveState('error');
      handleFirestoreError(err, OperationType.UPDATE, `matchResults/${match.id}`);
    }
  };

  const handlePeriodChange = async (period: MatchPeriod) => {
    if (!canOperateLive || !match) return;
    const mins = period === 'ET1' || period === 'ET2' ? durationDraft.extra : durationDraft.half;
    try {
      await updateDoc(doc(db, 'matchResults', match.id), {
        period,
        status: period === 'PEN' ? 'penalti' : period === 'ET1' || period === 'ET2' ? 'perpanjangan' : 'berlangsung',
        timerSeconds: mins * 60,
        timerRunning: false,
        timerStartedAtMs: 0,
        updatedAt: serverTimestamp(),
      });
      showToast(`Babak diubah ke ${getPeriodLabel(period)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `matchResults/${match.id}`);
    }
  };

  const handleScoreDelta = async (side: 'A' | 'B', delta: 1 | -1) => {
    if (!canOperateLive || !match) return;
    if (!isConnected) {
      showToast('Koneksi terputus. Perubahan skor ditahan agar tidak kehilangan data.', 'error');
      return;
    }
    if (!hasBothTeams || isDuplicateTeam) {
      showToast('Skor tidak dapat diubah sebelum kedua tim ditetapkan secara valid.', 'error');
      return;
    }
    const cur = side === 'A' ? match.scoreA : match.scoreB;
    const next = Math.max(0, Math.min(99, cur + delta));
    const pool = side === 'A' ? teamAPlayers : teamBPlayers;
    const pickedPlayer = pool.find((p) => p.id === selectedPlayerId);
    const teamName = side === 'A' ? match.teamAName || 'Tim A' : match.teamBName || 'Tim B';

    lastLocalWriteRef.current = Date.now();
    setSaveState('saving');
    try {
      await updateDoc(doc(db, 'matchResults', match.id), {
        [side === 'A' ? 'scoreA' : 'scoreB']: next,
        updatedAt: serverTimestamp(),
      });
      if (pickedPlayer) {
        await updateDoc(doc(db, 'players', pickedPlayer.id), {
          goals: increment(delta === 1 ? 1 : pickedPlayer.goals > 0 ? -1 : 0),
          updatedAt: serverTimestamp(),
        });
      }
      await recordEvent(
        match,
        delta === 1 ? 'gol' : 'kurang_gol',
        side,
        teamName,
        delta === 1
          ? `GOL ${pickedPlayer ? `oleh ${pickedPlayer.name} (#${pickedPlayer.jerseyNumber})` : teamName}!`
          : `Koreksi gol -1 untuk ${teamName}`,
        pickedPlayer
      );
      await refreshAll();
      setSaveState('saved');
      showToast(delta === 1 ? `GOL untuk ${teamName}!` : `Gol ${teamName} dikurangi.`);
    } catch (err) {
      setSaveState('error');
      handleFirestoreError(err, OperationType.UPDATE, `matchResults/${match.id}`);
    }
  };

  const handleCard = async (side: 'A' | 'B', cardType: 'kartu_kuning' | 'kartu_merah') => {
    if (!canOperateLive || !match) return;
    const pool = side === 'A' ? teamAPlayers : teamBPlayers;
    const pickedPlayer = pool.find((p) => p.id === selectedPlayerId);
    const teamName = side === 'A' ? match.teamAName || 'Tim A' : match.teamBName || 'Tim B';
    try {
      if (pickedPlayer) {
        await updateDoc(doc(db, 'players', pickedPlayer.id), {
          [cardType === 'kartu_kuning' ? 'yellowCards' : 'redCards']: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await recordEvent(
        match,
        cardType,
        side,
        teamName,
        `${cardType === 'kartu_kuning' ? 'Kartu Kuning' : 'Kartu Merah'} ${pickedPlayer ? `${pickedPlayer.name} (#${pickedPlayer.jerseyNumber})` : teamName}`,
        pickedPlayer
      );
      await refreshAll();
      showToast(`${cardType === 'kartu_kuning' ? 'Kartu kuning' : 'Kartu merah'} dicatat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'liveScoreEvents/card');
    }
  };

  const handleSetPublicActive = async () => {
    if (!canOperateLive || !match) return;
    try {
      await updateDoc(doc(db, 'settings', 'main'), {
        activeFutsalMatchId: match.id,
        updatedAt: serverTimestamp(),
      });
      showToast(`Pertandingan #${match.matchNumber} ditampilkan di layar publik.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'settings/main');
    }
  };

  const handleFinishMatch = async () => {
    if (!canOperateLive || !match) return;
    if (!isConnected) {
      showToast('Koneksi terputus. Tidak dapat mengesahkan hasil saat offline.', 'error');
      return;
    }
    if (!hasBothTeams || isDuplicateTeam) {
      showToast('Pertandingan tidak dapat diakhiri sebelum kedua tim terisi valid.', 'error');
      return;
    }
    const isTie = match.scoreA === match.scoreB;
    if (isTie && penA === penB) {
      showToast('Skor seri! Masukkan skor adu penalti yang berbeda untuk menentukan pemenang.', 'error');
      return;
    }

    const aWins = isTie ? penA > penB : match.scoreA > match.scoreB;
    const winnerId = aWins ? match.teamAId || '' : match.teamBId || '';
    const winnerName = aWins ? match.teamAName || 'Tim A' : match.teamBName || 'Tim B';
    const winnerColor = aWins ? match.teamAColor || '#0F2142' : match.teamBColor || '#0F2142';
    const winnerCode = aWins ? match.teamACode || 'TM' : match.teamBCode || 'TM';

    const loserId = aWins ? match.teamBId || '' : match.teamAId || '';
    const loserName = aWins ? match.teamBName || 'Tim B' : match.teamAName || 'Tim A';
    const loserColor = aWins ? match.teamBColor || '#64748B' : match.teamAColor || '#64748B';
    const loserCode = aWins ? match.teamBCode || 'TM' : match.teamACode || 'TM';

    try {
      await updateDoc(doc(db, 'matchResults', match.id), {
        status: 'selesai',
        timerRunning: false,
        timerSeconds: 0,
        timerStartedAtMs: 0,
        penaltyA: isTie ? penA : 0,
        penaltyB: isTie ? penB : 0,
        winnerId,
        winnerName,
        updatedAt: serverTimestamp(),
      });

      // Automatically advance winner to next bracket match!
      if (match.nextMatchId && match.nextSlot) {
        const prefix = match.nextSlot === 'teamA' ? 'teamA' : 'teamB';
        await updateDoc(doc(db, 'matchResults', match.nextMatchId), {
          [`${prefix}Id`]: winnerId,
          [`${prefix}Name`]: winnerName,
          [`${prefix}Color`]: winnerColor,
          [`${prefix}Code`]: winnerCode,
          updatedAt: serverTimestamp(),
        });
      }

      // Automatically send semifinal loser to 3rd place match!
      if (match.loserNextMatchId && match.loserNextSlot) {
        const lPrefix = match.loserNextSlot === 'teamA' ? 'teamA' : 'teamB';
        await updateDoc(doc(db, 'matchResults', match.loserNextMatchId), {
          [`${lPrefix}Id`]: loserId,
          [`${lPrefix}Name`]: loserName,
          [`${lPrefix}Color`]: loserColor,
          [`${lPrefix}Code`]: loserCode,
          updatedAt: serverTimestamp(),
        });
      }

      // Update official podium when Final or Juara 3 completes (Admin only per security rules)
      if (isAdmin && (match.round === 'final' || match.round === 'juara_3')) {
        const third = sortedMatches.find((m) => m.round === 'juara_3');
        const fin = sortedMatches.find((m) => m.round === 'final');
        await setDoc(
          doc(db, 'winners', 'futsal-putri'),
          {
            id: 'futsal-putri',
            competitionId: 'futsal-putri',
            competitionName: 'Futsal Putri',
            juara1: match.round === 'final' ? winnerName : fin?.winnerName || 'Menunggu Final',
            juara2: match.round === 'final' ? loserName : fin?.status === 'selesai' ? (fin.winnerId === fin.teamAId ? fin.teamBName || '-' : fin.teamAName || '-') : 'Menunggu Final',
            juara3: match.round === 'juara_3' ? winnerName : third?.winnerName || 'Menunggu Perebutan Juara 3',
            isOfficial: match.round === 'final',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      await recordEvent(
        match,
        'selesai',
        aWins ? 'A' : 'B',
        winnerName,
        `Pertandingan selesai! Pemenang: ${winnerName} (${match.scoreA}-${match.scoreB}${isTie ? `, Pen ${penA}-${penB}` : ''}).`
      );
      await pushNotification(
        'selesai',
        `Hasil Akhir Futsal #${match.matchNumber}`,
        `${match.teamAName || 'Tim A'} ${match.scoreA} – ${match.scoreB} ${match.teamBName || 'Tim B'}. Pemenang: ${winnerName}!`
      );
      await logActivity('FINISH_MATCH', 'matchResult', match.id, `Menyelesaikan laga #${match.matchNumber}: ${winnerName} lolos.`);
      setFinishModalOpen(false);
      await refreshAll();
      setSaveState('saved');
      showToast(`Pertandingan selesai! ${winnerName} otomatis melaju ke babak berikutnya.`);
    } catch (err) {
      setSaveState('error');
      handleFirestoreError(err, OperationType.UPDATE, `matchResults/${match.id}`);
    }
  };

  const handleAdminCancelOrCorrect = async () => {
    if (!isAdmin || !match) return;
    const reason = adminReason.trim();
    if (reason.length < 5) {
      showToast('Wajib isi alasan koreksi/pembatalan minimal 5 karakter untuk audit log.', 'error');
      return;
    }
    if (!isConnected) {
      showToast('Koneksi terputus. Coba lagi saat online.', 'error');
      return;
    }
    lastLocalWriteRef.current = Date.now();
    setSaveState('saving');
    try {
      if (adminEditMode === 'batal') {
        await updateDoc(doc(db, 'matchResults', match.id), {
          status: 'terjadwal',
          scoreA: 0,
          scoreB: 0,
          penaltyA: 0,
          penaltyB: 0,
          winnerId: '',
          winnerName: '',
          period: '1',
          timerSeconds: (match.halfDurationMinutes || 15) * 60,
          timerRunning: false,
          timerStartedAtMs: 0,
          updatedAt: serverTimestamp(),
        });
        if (match.nextMatchId && match.nextSlot) {
          const prefix = match.nextSlot === 'teamA' ? 'teamA' : 'teamB';
          await updateDoc(doc(db, 'matchResults', match.nextMatchId), {
            [`${prefix}Id`]: '',
            [`${prefix}Name`]: `Pemenang ${match.id}`,
            [`${prefix}Color`]: '#64748B',
            [`${prefix}Code`]: match.id,
            updatedAt: serverTimestamp(),
          });
        }
        if (match.loserNextMatchId && match.loserNextSlot) {
          const lPrefix = match.loserNextSlot === 'teamA' ? 'teamA' : 'teamB';
          await updateDoc(doc(db, 'matchResults', match.loserNextMatchId), {
            [`${lPrefix}Id`]: '',
            [`${lPrefix}Name`]: `Kalah ${match.id}`,
            [`${lPrefix}Color`]: '#64748B',
            [`${lPrefix}Code`]: match.id,
            updatedAt: serverTimestamp(),
          });
        }
        await logActivity(
          'CANCEL_MATCH',
          'matchResult',
          match.id,
          `Membatalkan hasil laga #${match.matchNumber} dan mereset slot bagan. Alasan: ${reason}`
        );
        showToast(`Hasil laga #${match.matchNumber} dibatalkan dan dicatat di log audit.`);
      } else {
        const sA = Math.max(0, Math.min(99, Number(adminScoreA) || 0));
        const sB = Math.max(0, Math.min(99, Number(adminScoreB) || 0));
        const pA = Math.max(0, Math.min(50, Number(adminPenA) || 0));
        const pB = Math.max(0, Math.min(50, Number(adminPenB) || 0));
        const isTie = sA === sB;
        if (isTie && pA === pB) {
          setSaveState('idle');
          showToast('Skor seri: masukkan hasil penalti berbeda untuk menentukan pemenang.', 'error');
          return;
        }
        const aWins = isTie ? pA > pB : sA > sB;
        const winnerId = aWins ? match.teamAId || '' : match.teamBId || '';
        const winnerName = aWins ? match.teamAName || 'Tim A' : match.teamBName || 'Tim B';
        const winnerColor = aWins ? match.teamAColor || '#0F2142' : match.teamBColor || '#0F2142';
        const winnerCode = aWins ? match.teamACode || 'TM' : match.teamBCode || 'TM';
        const loserId = aWins ? match.teamBId || '' : match.teamAId || '';
        const loserName = aWins ? match.teamBName || 'Tim B' : match.teamAName || 'Tim A';
        const loserColor = aWins ? match.teamBColor || '#64748B' : match.teamAColor || '#64748B';
        const loserCode = aWins ? match.teamBCode || 'TM' : match.teamACode || 'TM';

        await updateDoc(doc(db, 'matchResults', match.id), {
          status: 'selesai',
          scoreA: sA,
          scoreB: sB,
          penaltyA: isTie ? pA : 0,
          penaltyB: isTie ? pB : 0,
          winnerId,
          winnerName,
          timerRunning: false,
          timerStartedAtMs: 0,
          updatedAt: serverTimestamp(),
        });
        if (match.nextMatchId && match.nextSlot) {
          const prefix = match.nextSlot === 'teamA' ? 'teamA' : 'teamB';
          await updateDoc(doc(db, 'matchResults', match.nextMatchId), {
            [`${prefix}Id`]: winnerId,
            [`${prefix}Name`]: winnerName,
            [`${prefix}Color`]: winnerColor,
            [`${prefix}Code`]: winnerCode,
            updatedAt: serverTimestamp(),
          });
        }
        if (match.loserNextMatchId && match.loserNextSlot) {
          const lPrefix = match.loserNextSlot === 'teamA' ? 'teamA' : 'teamB';
          await updateDoc(doc(db, 'matchResults', match.loserNextMatchId), {
            [`${lPrefix}Id`]: loserId,
            [`${lPrefix}Name`]: loserName,
            [`${lPrefix}Color`]: loserColor,
            [`${lPrefix}Code`]: loserCode,
            updatedAt: serverTimestamp(),
          });
        }
        await logActivity(
          'CORRECT_MATCH_SCORE',
          'matchResult',
          match.id,
          `Koreksi hasil laga #${match.matchNumber}: ${match.scoreA}-${match.scoreB} -> ${sA}-${sB}${isTie ? ` (Pen ${pA}-${pB})` : ''}. Alasan: ${reason}`
        );
        showToast(`Skor laga #${match.matchNumber} dikoreksi & dicatat di log audit.`);
      }
      setAdminEditOpen(false);
      setAdminReason('');
      await refreshAll();
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      handleFirestoreError(err, OperationType.UPDATE, `matchResults/${match.id}`);
    }
  };

  if (!match) {
    return (
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-10 text-center text-sm text-[#6B7280]">
        Belum ada pertandingan Futsal Putri yang tersedia. Muat data awal atau buat bagan dari menu Futsal Putri.
      </div>
    );
  }

  const isLiveNow = match.status === 'berlangsung' || match.status === 'perpanjangan' || match.status === 'penalti';

  return (
    <div className="space-y-6">
      {/* Realtime Connection & Sync Warnings */}
      {!isConnected && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <WifiOff className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
          <span>
            <strong>Koneksi terputus!</strong> Data skor yang tampil saat ini bukan pembaruan langsung terbaru. Kontrol operator dinonaktifkan sementara hingga koneksi pulih.
          </span>
        </div>
      )}
      {concurrentNotice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <span>
            Pertandingan ini baru saja diperbarui oleh petugas lain atau perangkat lain. Pastikan tidak ada dua operator menginput skor laga yang sama secara bersamaan.
          </span>
        </div>
      )}
      {/* Match Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <label className="text-xs font-semibold text-[#4B5563] whitespace-nowrap">
            Pilih Laga:
          </label>
          <select
            value={activeMatchId}
            onChange={(e) => setSelectedMatchId(e.target.value)}
            className="flex-1 max-w-md px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white text-[#0F2142]"
          >
            {sortedMatches.map((m) => (
              <option key={m.id} value={m.id}>
                #{m.matchNumber} ({m.roundLabel}) — {m.teamAName || 'TBD'} vs {m.teamBName || 'TBD'} [{getMatchStatusLabel(m.status)}]
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
              isConnected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {isConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isConnected ? 'Terhubung Realtime' : 'Offline'}
          </span>
          {canControl && saveState !== 'idle' && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                saveState === 'saving'
                  ? 'bg-amber-50 text-amber-800'
                  : saveState === 'error'
                  ? 'bg-red-50 text-red-800'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {saveState === 'saving' ? 'Menyimpan...' : saveState === 'error' ? 'Gagal simpan' : 'Tersimpan'}
            </span>
          )}
          {canControl && (
            <button
              onClick={handleSetPublicActive}
              disabled={!isConnected}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0F2142] text-white rounded-lg hover:bg-[#162E59] cursor-pointer whitespace-nowrap disabled:opacity-45"
            >
              Jadikan Layar Utama Publik
            </button>
          )}
        </div>
      </div>

      {/* BROADCAST-GRADE REALTIME SCOREBOARD */}
      <section className="relative overflow-hidden rounded-2xl bg-[#091326] text-white shadow-lg">
        <img
          src={FUTSAL_ARENA_URL}
          alt="Lapangan Futsal Putri SMAN 1 Tejakula"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#091326]/80 via-[#0F2142]/75 to-[#091326]/95" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-6">
          {/* Top metadata */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-white/85">
              {isLiveNow && (
                <span className="inline-flex items-center gap-1.5 font-bold text-[#FCA5A5]">
                  <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
                  LANGSUNG
                </span>
              )}
              <span>Futsal Putri HUT ke-40</span>
              <span aria-hidden="true">·</span>
              <span>Match #{match.matchNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{match.roundLabel}</span>
            </div>
            <span className="font-bold tracking-wider text-[#DEB342]">
              {getExplicitStatus(match.status)} · {getPeriodLabel(match.period)}
            </span>
          </div>

          {/* Center Scoreboard Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-6 py-2">
            {/* Team A */}
            <div className="flex flex-col items-center text-center gap-3">
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl flex items-center justify-center text-white font-display font-bold text-xl border-2 border-white/25 shadow-md"
                style={{ backgroundColor: match.teamAColor || '#7B1124' }}
              >
                {match.teamACode || 'A'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight">
                {match.teamAName || 'TBD'}
              </h2>
            </div>

            {/* Score & Clock */}
            <div className="flex flex-col items-center gap-3">
              <div className="flex items-center gap-4 sm:gap-6">
                <span className="font-mono text-5xl sm:text-7xl font-bold tabular-nums leading-none">
                  {match.scoreA}
                </span>
                <span className="font-mono text-3xl text-white/40">:</span>
                <span className="font-mono text-5xl sm:text-7xl font-bold tabular-nums leading-none">
                  {match.scoreB}
                </span>
              </div>

              {Boolean(match.penaltyA || match.penaltyB) && (
                <p className="text-xs font-mono text-[#DEB342] tabular-nums">
                  Adu Penalti: {match.penaltyA} – {match.penaltyB}
                </p>
              )}

              <div className="mt-1 px-6 py-2 rounded-lg bg-black/45 border border-white/15 font-mono text-2xl sm:text-3xl font-bold tracking-wider text-[#DEB342] tabular-nums">
                {formatTimerMMSS(remainingSeconds)}
              </div>
            </div>

            {/* Team B */}
            <div className="flex flex-col items-center text-center gap-3">
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl flex items-center justify-center text-white font-display font-bold text-xl border-2 border-white/25 shadow-md"
                style={{ backgroundColor: match.teamBColor || '#1E3E75' }}
              >
                {match.teamBCode || 'B'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight">
                {match.teamBName || 'TBD'}
              </h2>
            </div>
          </div>

          <div className="pt-4 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-white/75">
            <span>
              {prevMatch
                ? `Sebelumnya: #${prevMatch.matchNumber} ${prevMatch.teamAName || 'TBD'} ${prevMatch.scoreA}–${prevMatch.scoreB} ${prevMatch.teamBName || 'TBD'}`
                : `${match.court || 'Lapangan Utama SMAN 1 Tejakula'} · ${match.scheduledDate} · ${match.scheduledTime}`}
            </span>
            <span className="sm:text-right">
              {nextMatch
                ? `Berikutnya: #${nextMatch.matchNumber} ${nextMatch.teamAName || 'TBD'} vs ${nextMatch.teamBName || 'TBD'} (${nextMatch.scheduledTime})`
                : 'Belum ada pertandingan berikutnya.'}
            </span>
          </div>
        </div>
      </section>

      {/* OPERATOR CONTROL PANEL (Admin & Operator only) */}
      {canControl && (
        <section className="bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2142]">
                Panel Operator Pertandingan
              </h3>
              <p className="text-xs text-[#6B7280]">
                Setiap perubahan skor, kartu, dan timer langsung tampil pada layar publik tanpa refresh.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#6B7280]">Babak:</span>
              {(['1', '2', 'ET1', 'ET2', 'PEN'] as MatchPeriod[]).map((p) => (
                <button
                  key={p}
                  onClick={() => handlePeriodChange(p)}
                  disabled={match.status === 'selesai'}
                  className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                    match.period === p
                      ? 'bg-[#0F2142] text-white border-[#0F2142]'
                      : 'bg-white text-[#4B5563] border-[#D4CFC5]'
                  } disabled:opacity-40`}
                >
                  {p === '1' ? 'B1' : p === '2' ? 'B2' : p}
                </button>
              ))}
            </div>
          </div>

          {(!hasBothTeams || isDuplicateTeam) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <span>
                {isDuplicateTeam
                  ? 'Tim A dan Tim B tidak boleh sama. Perbaiki bagan terlebih dahulu.'
                  : 'Pertandingan menunggu pemenang laga sebelumnya (TBD). Tombol mulai dan akhiri dikunci hingga kedua tim lengkap.'}
              </span>
            </div>
          )}

          {/* Timer Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => handleTimerAction('start')} disabled={!isConnected || !hasBothTeams || isDuplicateTeam || match.status === 'selesai'} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg cursor-pointer disabled:opacity-40">
              <Play className="w-3.5 h-3.5" /> START
            </button>
            <button onClick={() => handleTimerAction('pause')} disabled={!isConnected || !match.timerRunning} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F2142] bg-[#FBF4DE] border border-[#DEB342]/50 rounded-lg cursor-pointer disabled:opacity-40">
              <Pause className="w-3.5 h-3.5" /> PAUSE
            </button>
            <button onClick={() => handleTimerAction('resume')} disabled={!isConnected || !hasBothTeams || isDuplicateTeam || match.timerRunning || match.status === 'selesai'} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0F2142] rounded-lg cursor-pointer disabled:opacity-40">
              <Play className="w-3.5 h-3.5" /> RESUME
            </button>
            <button onClick={() => handleTimerAction('stop')} disabled={!isConnected || match.status === 'selesai'} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#475569] rounded-lg cursor-pointer disabled:opacity-40">
              <Square className="w-3.5 h-3.5" /> STOP
            </button>
            <button onClick={() => handleTimerAction('reset')} disabled={!isConnected || match.status === 'selesai'} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#7B1124] bg-[#FBECEF] rounded-lg cursor-pointer disabled:opacity-40">
              <RotateCcw className="w-3.5 h-3.5" /> RESET TIMER
            </button>

            <div className="ml-auto flex flex-wrap gap-2">
              {isAdmin && (
                <button
                  onClick={() => {
                    setAdminScoreA(match.scoreA || 0);
                    setAdminScoreB(match.scoreB || 0);
                    setAdminPenA(match.penaltyA || 0);
                    setAdminPenB(match.penaltyB || 0);
                    setAdminReason('');
                    setAdminEditMode('koreksi');
                    setAdminEditOpen(true);
                  }}
                  disabled={!isConnected}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F2142] bg-[#F6F5F2] border border-[#D4CFC5] hover:bg-[#ECE9E2] rounded-lg cursor-pointer disabled:opacity-40"
                >
                  Koreksi / Batalkan Laga
                </button>
              )}
              <button
                onClick={() => setFinishModalOpen(true)}
                disabled={!isConnected || !hasBothTeams || isDuplicateTeam || match.status === 'selesai'}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer disabled:opacity-40"
              >
                <Flag className="w-3.5 h-3.5" /> AKHIRI PERTANDINGAN
              </button>
            </div>
          </div>

          {/* Player Selector for Goals / Cards */}
          <div className="pt-4 border-t border-[#ECE9E2] grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
            <div className="lg:col-span-1">
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Pilih Pemain (Gol / Kartu)
              </label>
              <select
                value={selectedPlayerId}
                onChange={(e) => setSelectedPlayerId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D4CFC5] rounded-lg bg-white"
              >
                <option value="">— Tanpa nama pemain spesifik —</option>
                {teamAPlayers.length > 0 && (
                  <optgroup label={match.teamAName || 'Tim A'}>
                    {teamAPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.jerseyNumber} {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {teamBPlayers.length > 0 && (
                  <optgroup label={match.teamBName || 'Tim B'}>
                    {teamBPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.jerseyNumber} {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button onClick={() => handleScoreDelta('A', 1)} disabled={!isConnected || !hasBothTeams || isDuplicateTeam || match.status === 'selesai'} className="py-2.5 text-xs font-bold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer disabled:opacity-40">
                + GOL TIM A
              </button>
              <button onClick={() => handleScoreDelta('B', 1)} disabled={!isConnected || !hasBothTeams || isDuplicateTeam || match.status === 'selesai'} className="py-2.5 text-xs font-bold text-white bg-[#0F2142] hover:bg-[#162E59] rounded-lg cursor-pointer disabled:opacity-40">
                + GOL TIM B
              </button>
              <button onClick={() => setDecrementTarget('A')} disabled={!isConnected || !hasBothTeams || match.scoreA <= 0 || match.status === 'selesai'} className="py-2.5 text-xs font-semibold text-[#374151] bg-[#F6F5F2] border border-[#D4CFC5] rounded-lg cursor-pointer disabled:opacity-40">
                − Gol Tim A
              </button>
              <button onClick={() => setDecrementTarget('B')} disabled={!isConnected || !hasBothTeams || match.scoreB <= 0 || match.status === 'selesai'} className="py-2.5 text-xs font-semibold text-[#374151] bg-[#F6F5F2] border border-[#D4CFC5] rounded-lg cursor-pointer disabled:opacity-40">
                − Gol Tim B
              </button>
              <button onClick={() => handleCard('A', 'kartu_kuning')} disabled={match.status === 'selesai'} className="py-2.5 text-xs font-bold text-[#78350F] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg cursor-pointer disabled:opacity-40">
                Kartu Kuning (A)
              </button>
              <button onClick={() => handleCard('B', 'kartu_kuning')} disabled={match.status === 'selesai'} className="py-2.5 text-xs font-bold text-[#78350F] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg cursor-pointer disabled:opacity-40">
                Kartu Kuning (B)
              </button>
              <button onClick={() => handleCard('A', 'kartu_merah')} disabled={match.status === 'selesai'} className="py-2.5 text-xs font-bold text-[#7F1D1D] bg-[#FEE2E2] border border-[#EF4444] rounded-lg cursor-pointer disabled:opacity-40">
                Kartu Merah (A)
              </button>
              <button onClick={() => handleCard('B', 'kartu_merah')} disabled={match.status === 'selesai'} className="py-2.5 text-xs font-bold text-[#7F1D1D] bg-[#FEE2E2] border border-[#EF4444] rounded-lg cursor-pointer disabled:opacity-40">
                Kartu Merah (B)
              </button>
            </div>
          </div>

          {/* Match duration config (Super Admin only) */}
          {isAdmin && (
            <div className="pt-4 border-t border-[#ECE9E2] flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-[#374151]">Durasi Pertandingan (menit):</span>
              <label className="inline-flex items-center gap-1.5">
                Babak <input type="number" min={1} max={45} value={durationDraft.half} onChange={(e) => setDurationDraft({ ...durationDraft, half: Number(e.target.value) })} className="w-14 px-2 py-1 border border-[#D4CFC5] rounded font-mono" />
              </label>
              <label className="inline-flex items-center gap-1.5">
                Istirahat <input type="number" min={1} max={20} value={durationDraft.brk} onChange={(e) => setDurationDraft({ ...durationDraft, brk: Number(e.target.value) })} className="w-14 px-2 py-1 border border-[#D4CFC5] rounded font-mono" />
              </label>
              <label className="inline-flex items-center gap-1.5">
                Extra Time <input type="number" min={1} max={20} value={durationDraft.extra} onChange={(e) => setDurationDraft({ ...durationDraft, extra: Number(e.target.value) })} className="w-14 px-2 py-1 border border-[#D4CFC5] rounded font-mono" />
              </label>
              <button
                onClick={async () => {
                  if (!isAdmin || !match) return;
                  try {
                    await updateDoc(doc(db, 'matchResults', match.id), {
                      halfDurationMinutes: Math.max(1, Math.min(60, durationDraft.half)),
                      breakDurationMinutes: Math.max(1, Math.min(30, durationDraft.brk)),
                      extraTimeMinutes: Math.max(1, Math.min(30, durationDraft.extra)),
                      updatedAt: serverTimestamp(),
                    });
                    showToast('Durasi pertandingan disimpan.');
                  } catch (err) {
                    handleFirestoreError(err, OperationType.UPDATE, `matchResults/${match.id}`);
                  }
                }}
                className="px-3 py-1 rounded bg-[#0F2142] text-white font-semibold cursor-pointer"
              >
                Simpan Durasi
              </button>
            </div>
          )}
        </section>
      )}

      {/* Match Events Timeline */}
      <section className="bg-white border border-[#E4E0D9] rounded-xl p-6">
        <h3 className="font-display text-base font-bold text-[#0F2142] mb-4">
          Kronologi Kejadian Pertandingan
        </h3>
        {matchEvents.length === 0 ? (
          <p className="text-sm text-[#6B7280]">
            Belum ada gol, kartu, atau kejadian tercatat pada pertandingan ini.
          </p>
        ) : (
          <div className="divide-y divide-[#ECE9E2]">
            {matchEvents.map((ev) => (
              <div key={ev.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#0F2142] bg-[#F6F5F2] border border-[#E4E0D9] px-2 py-1 rounded tabular-nums shrink-0">
                    {ev.minute ?? 0}&prime;
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F2142] truncate">
                      {ev.type === 'gol' && 'GOL — '}
                      {ev.type === 'kartu_kuning' && 'KARTU KUNING — '}
                      {ev.type === 'kartu_merah' && 'KARTU MERAH — '}
                      {ev.teamName}
                    </p>
                    <p className="text-xs text-[#6B7280]">{ev.note}</p>
                  </div>
                </div>
                <span className="text-xs text-[#6B7280] shrink-0">{ev.period}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Finish Match Modal (handles penalty shootout if tied) */}
      {finishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <div className="w-full max-w-md bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2.5 text-[#0F2142]">
              <Trophy className="w-5 h-5 text-[#C8961E]" />
              <h3 className="font-display text-lg font-bold">Akhiri Pertandingan #{match.matchNumber}</h3>
            </div>
            <p className="text-sm text-[#4B5563]">
              Skor akhir: <strong>{match.teamAName} ({match.scoreA})</strong> vs <strong>({match.scoreB}) {match.teamBName}</strong>.
            </p>
            {match.scoreA === match.scoreB && (
              <div className="p-4 rounded-lg bg-[#FEFBF2] border border-[#DEB342]/40 space-y-3">
                <p className="text-xs font-semibold text-[#8A6508]">
                  Pertandingan berakhir seri — masukkan hasil adu penalti:
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs space-y-1">
                    <span className="block truncate">{match.teamAName}</span>
                    <input type="number" min={0} value={penA} onChange={(e) => setPenA(Number(e.target.value))} className="w-full px-3 py-1.5 font-mono text-sm border border-[#D4CFC5] rounded-lg bg-white" />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="block truncate">{match.teamBName}</span>
                    <input type="number" min={0} value={penB} onChange={(e) => setPenB(Number(e.target.value))} className="w-full px-3 py-1.5 font-mono text-sm border border-[#D4CFC5] rounded-lg bg-white" />
                  </label>
                </div>
              </div>
            )}
            <p className="text-xs text-[#6B7280]">
              Tim pemenang akan otomatis ditempatkan pada pertandingan babak berikutnya di bagan sistem gugur.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setFinishModalOpen(false)} className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer">Batal</button>
              <button onClick={handleFinishMatch} className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer">Sahkan & Lanjutkan Bagan</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(decrementTarget)}
        title="Konfirmasi Koreksi Skor (−1)"
        description={`Yakin ingin mengurangi 1 gol untuk ${decrementTarget === 'A' ? match.teamAName || 'Tim A' : match.teamBName || 'Tim B'}? Perubahan ini tercatat pada kronologi pertandingan.`}
        confirmLabel="Ya, Kurangi 1 Gol"
        cancelLabel="Batal"
        danger
        onConfirm={async () => {
          const side = decrementTarget;
          setDecrementTarget(null);
          if (side) await handleScoreDelta(side, -1);
        }}
        onCancel={() => setDecrementTarget(null)}
      />

      {/* Admin-only Match Correction / Cancellation Modal */}
      {adminEditOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <div className="w-full max-w-md bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#0F2142]">
              Koreksi / Pembatalan Laga #{match.matchNumber} (Admin)
            </h3>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#EAE7E0]">
              <button
                type="button"
                onClick={() => setAdminEditMode('koreksi')}
                className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  adminEditMode === 'koreksi' ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563]'
                }`}
              >
                Koreksi Skor Resmi
              </button>
              <button
                type="button"
                onClick={() => setAdminEditMode('batal')}
                className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  adminEditMode === 'batal' ? 'bg-white text-[#7B1124] shadow-sm' : 'text-[#4B5563]'
                }`}
              >
                Batalkan & Reset Laga
              </button>
            </div>

            {adminEditMode === 'koreksi' ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0F2142] truncate block">{match.teamAName || 'Tim A'}</span>
                    <input type="number" min={0} max={99} value={adminScoreA} onChange={(e) => setAdminScoreA(Number(e.target.value))} className="w-full px-3 py-1.5 font-mono text-sm border border-[#D4CFC5] rounded-lg" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0F2142] truncate block">{match.teamBName || 'Tim B'}</span>
                    <input type="number" min={0} max={99} value={adminScoreB} onChange={(e) => setAdminScoreB(Number(e.target.value))} className="w-full px-3 py-1.5 font-mono text-sm border border-[#D4CFC5] rounded-lg" />
                  </label>
                </div>
                {adminScoreA === adminScoreB && (
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-[#FEFBF2] border border-[#DEB342]/40">
                    <label className="space-y-1">
                      <span>Penalti A</span>
                      <input type="number" min={0} max={50} value={adminPenA} onChange={(e) => setAdminPenA(Number(e.target.value))} className="w-full px-3 py-1.5 font-mono text-sm border border-[#D4CFC5] rounded-lg bg-white" />
                    </label>
                    <label className="space-y-1">
                      <span>Penalti B</span>
                      <input type="number" min={0} max={50} value={adminPenB} onChange={(e) => setAdminPenB(Number(e.target.value))} className="w-full px-3 py-1.5 font-mono text-sm border border-[#D4CFC5] rounded-lg bg-white" />
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
                Skor akan direset ke 0–0, status kembali menjadi <strong>Terjadwal</strong>, dan slot pemenang pada babak berikutnya akan dikosongkan kembali.
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1">
                Alasan Wajib (Dicatat di Log Aktivitas)
              </label>
              <textarea
                rows={2}
                required
                value={adminReason}
                onChange={(e) => setAdminReason(e.target.value)}
                placeholder="Contoh: Koreksi keputusan wasit / input skor ganda oleh operator..."
                className="w-full px-3 py-2 text-xs border border-[#D4CFC5] rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setAdminEditOpen(false)} className="px-4 py-2 text-xs border border-[#D4CFC5] rounded-lg cursor-pointer">Batal</button>
              <button
                onClick={handleAdminCancelOrCorrect}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer"
              >
                {adminEditMode === 'batal' ? 'Batalkan Laga' : 'Simpan Koreksi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
