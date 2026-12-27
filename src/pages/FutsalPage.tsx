import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Printer,
  Radio,
  Shuffle,
  Trash2,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, makeUniqueId, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type { ActivePage, FutsalPlayer, FutsalRound, FutsalTeam, MatchResult } from '../types';
import {
  generateKnockoutBracket,
  getMatchStatusLabel,
  validateBracketIntegrity,
} from '../utils/bracketGenerator';
import { exportBracketPDF, exportFutsalResultsPDF, exportParticipantsPDF } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';

interface FutsalPageProps {
  onNavigate: (page: ActivePage) => void;
}

type FutsalTab = 'bagan' | 'hasil' | 'tim' | 'statistik';

const ROUND_ORDER: Array<{ key: FutsalRound; label: string }> = [
  { key: 'pendahuluan', label: 'Babak Pendahuluan' },
  { key: '16_besar', label: '16 Besar' },
  { key: 'perempat_final', label: 'Perempat Final' },
  { key: 'semifinal', label: 'Semifinal' },
  { key: 'final', label: 'Final' },
  { key: 'juara_3', label: 'Perebutan Juara 3' },
];

export function FutsalPage({ onNavigate }: FutsalPageProps) {
  const {
    isAdmin,
    canOperateLive,
    settings,
    teams,
    players,
    matches,
    logActivity,
    refreshAll,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<FutsalTab>('bagan');
  const [roundFilter, setRoundFilter] = useState<string>('all');
  const [regenOpen, setRegenOpen] = useState(false);
  const [shuffleBeforeGen, setShuffleBeforeGen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // Team modal
  const [teamModal, setTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    name: '',
    className: '',
    captainName: '',
    coachName: '',
    isBye: false,
    logoColor: '#7B1124',
  });
  const [deleteTeamTarget, setDeleteTeamTarget] = useState<FutsalTeam | null>(null);

  // Player management drawer/modal
  const [selectedTeamForPlayers, setSelectedTeamForPlayers] = useState<FutsalTeam | null>(null);
  const [newPlayer, setNewPlayer] = useState({ name: '', jerseyNumber: 1, position: 'Flank' as FutsalPlayer['position'] });

  const filteredMatches = useMemo(() => {
    const sorted = [...matches].sort((a, b) => a.matchNumber - b.matchNumber);
    if (roundFilter === 'all') return sorted;
    return sorted.filter((m) => m.round === roundFilter);
  }, [matches, roundFilter]);

  const topScorers = useMemo(
    () => [...players].filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 15),
    [players]
  );

  const cardPlayers = useMemo(
    () =>
      [...players]
        .filter((p) => p.yellowCards > 0 || p.redCards > 0)
        .sort((a, b) => b.redCards * 3 + b.yellowCards - (a.redCards * 3 + a.yellowCards)),
    [players]
  );

  const finalMatch = matches.find((m) => m.round === 'final');
  const thirdMatch = matches.find((m) => m.round === 'juara_3');
  const juara1 = finalMatch?.status === 'selesai' ? finalMatch.winnerName : '-';
  const juara2 =
    finalMatch?.status === 'selesai'
      ? finalMatch.winnerId === finalMatch.teamAId
        ? finalMatch.teamBName
        : finalMatch.teamAName
      : '-';
  const juara3 = thirdMatch?.status === 'selesai' ? thirdMatch.winnerName : '-';

  const openLiveMatch = async (matchId: string) => {
    if (canOperateLive) {
      try {
        await updateDoc(doc(db, 'settings', 'main'), {
          activeFutsalMatchId: matchId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error(err);
      }
    }
    onNavigate('live-score');
  };

  const bracketLocked = Boolean(settings.futsalBracketLocked);

  const handleToggleBracketLock = async () => {
    if (!isAdmin) return;
    const next = !bracketLocked;
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        { futsalBracketLocked: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await setDoc(
        doc(db, 'competitions', 'futsal-putri'),
        { bracketLocked: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity(
        next ? 'LOCK_BRACKET' : 'UNLOCK_BRACKET',
        'competition',
        'futsal-putri',
        next ? 'Mengunci hasil undian dan bagan Futsal Putri.' : 'Membuka kunci bagan Futsal Putri.'
      );
      await refreshAll();
      showToast(next ? 'Undian & bagan Futsal Putri dikunci.' : 'Kunci bagan Futsal Putri dibuka.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    }
  };

  const handleRegenerateBracket = async () => {
    if (!isAdmin || teams.length < 2) return;
    if (bracketLocked) {
      showToast('Bagan sedang dikunci. Buka kunci terlebih dahulu untuk mengundi ulang.', 'error');
      return;
    }
    setRegenerating(true);
    try {
      let pool = [...teams];
      if (shuffleBeforeGen) {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        pool = pool.map((t, idx) => ({ ...t, drawNumber: idx + 1 }));
      }
      const newMatches = generateKnockoutBracket(pool, {
        halfMinutes: 15,
        breakMinutes: 5,
        extraMinutes: 5,
        startDate: '2027-08-18',
      });
      const batch = writeBatch(db);
      // Clear old match docs
      for (const old of matches) {
        batch.delete(doc(db, 'matchResults', old.id));
      }
      // Save updated drawNumbers if shuffled
      if (shuffleBeforeGen) {
        for (const t of pool) {
          batch.update(doc(db, 'teams', t.id), {
            drawNumber: t.drawNumber,
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const m of newMatches) {
        batch.set(doc(db, 'matchResults', m.id), { ...m, updatedAt: serverTimestamp() });
      }
      batch.set(
        doc(db, 'settings', 'main'),
        { id: 'main', activeFutsalMatchId: newMatches[0]?.id || 'M01', updatedAt: serverTimestamp() },
        { merge: true }
      );
      await batch.commit();
      await logActivity(
        'REGENERATE_BRACKET',
        'competition',
        'futsal-putri',
        `Membuat ulang bagan sistem gugur untuk ${pool.length} tim (${shuffleBeforeGen ? 'diundi acak' : 'sesuai urutan undian'}).`
      );
      await refreshAll();
      setRegenOpen(false);
      showToast(`Bagan baru berhasil dibuat untuk ${pool.length} tim (${newMatches.length} laga).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'matchResults/regenerate');
    } finally {
      setRegenerating(false);
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !teamForm.name.trim()) return;
    const normalizedClass = teamForm.className.trim().toUpperCase();
    if (!normalizedClass) {
      showToast('Asal kelas wajib diisi.', 'error');
      return;
    }
    const existingClassTeam = teams.find(
      (t) => (t.className || '').trim().toUpperCase() === normalizedClass
    );
    if (existingClassTeam) {
      showToast(
        `Kelas ${teamForm.className.trim()} sudah memiliki tim futsal (${existingClassTeam.name}). Setiap kelas maksimal 1 tim.`,
        'error'
      );
      return;
    }
    try {
      const id = makeUniqueId('team');
      await setDoc(doc(db, 'teams', id), {
        id,
        name: teamForm.name.trim().slice(0, 100),
        className: teamForm.className.trim().slice(0, 40),
        captainName: teamForm.captainName.trim().slice(0, 100),
        coachName: teamForm.coachName.trim().slice(0, 100),
        drawNumber: teams.length + 1,
        isBye: teamForm.isBye,
        logoColor: teamForm.logoColor,
        logoCode: teamForm.className.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'TM',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('CREATE_TEAM', 'team', id, `Menambah tim futsal ${teamForm.name}`);
      await refreshAll();
      setTeamForm({ name: '', className: '', captainName: '', coachName: '', isBye: false, logoColor: '#7B1124' });
      setTeamModal(false);
      showToast('Tim futsal baru ditambahkan. Klik Buat Ulang Bagan bila jumlah tim berubah.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'teams');
    }
  };

  const handleToggleBye = async (team: FutsalTeam) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'teams', team.id), {
        isBye: !team.isBye,
        updatedAt: serverTimestamp(),
      });
      await refreshAll();
      showToast(`${team.name}: ${!team.isBye ? 'Ditetapkan BYE (16 Besar)' : 'Masuk Babak Pendahuluan'}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teams/${team.id}`);
    }
  };

  const handleDeleteTeam = async () => {
    if (!deleteTeamTarget || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'teams', deleteTeamTarget.id));
      await logActivity('DELETE_TEAM', 'team', deleteTeamTarget.id, `Menghapus tim ${deleteTeamTarget.name}`);
      await refreshAll();
      setDeleteTeamTarget(null);
      showToast('Tim berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teams/${deleteTeamTarget.id}`);
    }
  };

  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !selectedTeamForPlayers || !newPlayer.name.trim()) return;
    try {
      const id = makeUniqueId('pl');
      await setDoc(doc(db, 'players', id), {
        id,
        teamId: selectedTeamForPlayers.id,
        teamName: selectedTeamForPlayers.name,
        name: newPlayer.name.trim().slice(0, 100),
        jerseyNumber: Number(newPlayer.jerseyNumber) || 1,
        position: newPlayer.position || 'Flank',
        goals: 0,
        yellowCards: 0,
        redCards: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshAll();
      setNewPlayer({ name: '', jerseyNumber: 1, position: 'Flank' });
      showToast('Pemain berhasil ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'players');
    }
  };

  const byeCount = teams.filter((t) => t.isBye).length;
  const prelimCount = matches.filter((m) => m.round === 'pendahuluan').length;
  const finishedMatchesCount = matches.filter((m) => m.status === 'selesai').length;
  const bracketCheck = useMemo(() => validateBracketIntegrity(teams, matches), [teams, matches]);

  return (
    <div className="space-y-6">
      {/* Live Bracket Integrity Status */}
      {matches.length > 0 && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
            bracketCheck.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          {bracketCheck.valid ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
          )}
          <div>
            {bracketCheck.valid ? (
              <span>
                <strong>Validasi Bagan OK:</strong> {bracketCheck.teamCount} tim (1 tim per kelas), {bracketCheck.matchCount} pertandingan sesuai rumus sistem gugur, tidak ada tim ganda.
              </span>
            ) : (
              <div>
                <strong>Ditemukan Masalah Integritas Bagan:</strong>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {bracketCheck.issues.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Header Summary */}
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
            <span>Sistem Gugur (Knockout)</span>
            <span aria-hidden="true">·</span>
            <span>{teams.length} Tim Terdaftar</span>
            <span aria-hidden="true">·</span>
            <span>{byeCount} Tim BYE</span>
            <span aria-hidden="true">·</span>
            <span>{prelimCount} Laga Pendahuluan</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F2142]">
            Turnamen Futsal Putri HUT ke-40
          </h2>
          <p className="text-sm text-[#4B5563]">
            Pemenang otomatis melaju ke babak berikutnya menuju Semifinal, Perebutan Juara 3, dan Final.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={() => onNavigate('live-score')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" />
            Buka Live Score
          </button>
          <button
            onClick={() => exportBracketPDF(settings, matches)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2142] bg-[#F6F5F2] border border-[#E4E0D9] hover:bg-[#ECE9E2] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Bagan PDF
          </button>
          <button
            onClick={() => exportFutsalResultsPDF(settings, matches, players)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2142] bg-[#F6F5F2] border border-[#E4E0D9] hover:bg-[#ECE9E2] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Hasil PDF
          </button>
          {isAdmin && (
            <>
              <button
                onClick={handleToggleBracketLock}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap border ${
                  bracketLocked
                    ? 'bg-[#7B1124]/10 text-[#7B1124] border-[#7B1124]/30'
                    : 'bg-white text-[#0F2142] border-[#E4E0D9] hover:bg-[#F6F5F2]'
                }`}
              >
                {bracketLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {bracketLocked ? 'Bagan Terkunci' : 'Kunci Undian'}
              </button>
              <button
                disabled={bracketLocked}
                onClick={() => {
                  setShuffleBeforeGen(false);
                  setRegenOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#8A6508] bg-[#FBF4DE] hover:bg-[#F5E6B8] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Buat Ulang Bagan
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: 'bagan', label: 'Bagan Pertandingan' },
            { id: 'hasil', label: `Hasil Pertandingan (${matches.length})` },
            { id: 'tim', label: `Tim & Pemain (${teams.length})` },
            { id: 'statistik', label: 'Top Scorer & Kartu' },
          ] as Array<{ id: FutsalTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563] hover:text-[#0F2142]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: BAGAN PERTANDINGAN */}
      {tab === 'bagan' && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 overflow-x-auto scroll-clean">
          {matches.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#6B7280]">
              Bagan belum dibuat. Tambahkan tim dan klik &ldquo;Buat Ulang Bagan&rdquo;.
            </div>
          ) : (
            <div className="flex items-start gap-6 min-w-[1160px] pb-4">
              {ROUND_ORDER.filter((r) => matches.some((m) => m.round === r.key)).map((r) => {
                const roundMatches = matches
                  .filter((m) => m.round === r.key)
                  .sort((a, b) => a.slotInRound - b.slotInRound);
                return (
                  <div key={r.key} className="w-[235px] shrink-0 flex flex-col gap-3">
                    <div className="pb-2 border-b-2 border-[#0F2142]">
                      <h3 className="font-display text-xs font-bold text-[#0F2142] tracking-wide">
                        {r.label}
                      </h3>
                      <p className="text-[11px] text-[#6B7280]">{roundMatches.length} pertandingan</p>
                    </div>
                    <div className="flex flex-col gap-4 justify-around">
                      {roundMatches.map((m) => (
                        <BracketCard key={m.id} match={m} onOpen={() => openLiveMatch(m.id)} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: HASIL PERTANDINGAN */}
      {tab === 'hasil' && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Daftar Seluruh Pertandingan
            </h3>
            <select
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#D4CFC5] rounded-lg bg-white"
            >
              <option value="all">Semua Babak</option>
              {ROUND_ORDER.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 w-14 text-center">No</th>
                  <th className="py-3 px-4 text-left">Pertandingan</th>
                  <th className="py-3 px-4 text-right">Tim A</th>
                  <th className="py-3 px-4 text-center w-28">Skor</th>
                  <th className="py-3 px-4 text-left">Tim B</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {filteredMatches.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 text-center font-mono text-xs text-[#6B7280] tabular-nums">
                      {m.matchNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F2142] text-xs">{m.roundLabel}</p>
                      <p className="text-[11px] text-[#6B7280]">
                        {m.scheduledDate} · {m.scheduledTime}
                      </p>
                    </td>
                    <td
                      className={`py-3 px-4 text-right ${
                        m.winnerId && m.winnerId === m.teamAId
                          ? 'font-bold text-[#0F2142]'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      {m.teamAName || 'TBD'}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#7B1124] tabular-nums">
                      {m.scoreA} – {m.scoreB}
                      {Boolean(m.penaltyA || m.penaltyB) && (
                        <span className="block text-[10px] text-[#6B7280]">
                          Pen {m.penaltyA}-{m.penaltyB}
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-3 px-4 text-left ${
                        m.winnerId && m.winnerId === m.teamBId
                          ? 'font-bold text-[#0F2142]'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      {m.teamBName || 'TBD'}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          m.status === 'selesai'
                            ? 'text-[#15803D]'
                            : m.status === 'berlangsung'
                            ? 'text-[#7B1124] font-semibold'
                            : 'text-[#6B7280]'
                        }
                      >
                        {getMatchStatusLabel(m.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => openLiveMatch(m.id)}
                        className="text-xs font-semibold text-[#0F2142] hover:text-[#7B1124] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Live Score
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DATA 23 TIM & PEMAIN */}
      {tab === 'tim' && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2142]">
                Daftar Tim Futsal Putri ({teams.length} Tim)
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {byeCount} tim berstatus BYE langsung ke 16 Besar · {teams.length - byeCount} tim di Babak Pendahuluan
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  exportParticipantsPDF(
                    settings,
                    'Futsal Putri',
                    teams.map((t) => ({
                      drawNumber: t.drawNumber,
                      name: t.name,
                      className: t.className,
                      detail: `Kapten: ${t.captainName} (${t.isBye ? 'BYE 16 Besar' : 'Pendahuluan'})`,
                      coach: t.coachName || '-',
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F6F5F2] border border-[#E4E0D9] text-[#0F2142] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak PDF
              </button>
              {isAdmin && (
                <button
                  onClick={() => setTeamModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#7B1124] text-white rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Tim
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 w-16 text-center">Undian</th>
                  <th className="py-3 px-4 text-left">Nama Tim</th>
                  <th className="py-3 px-4 text-left">Kelas</th>
                  <th className="py-3 px-4 text-left">Kapten</th>
                  <th className="py-3 px-4 text-left">Status Bagan</th>
                  <th className="py-3 px-4 text-right">Pemain</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {teams.map((t) => {
                  const pCount = players.filter((p) => p.teamId === t.id).length;
                  return (
                    <tr key={t.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 text-center font-mono text-xs font-bold text-[#7B1124]">
                        #{t.drawNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-7 h-7 rounded-md text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: t.logoColor || '#0F2142' }}
                          >
                            {t.logoCode || t.className.slice(0, 3)}
                          </span>
                          <span className="font-semibold text-[#0F2142]">{t.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#4B5563]">{t.className}</td>
                      <td className="py-3 px-4 text-xs text-[#4B5563]">{t.captainName}</td>
                      <td className="py-3 px-4 text-xs">
                        {isAdmin ? (
                          <button
                            onClick={() => handleToggleBye(t)}
                            className={`font-semibold cursor-pointer hover:underline ${
                              t.isBye ? 'text-[#8A6508]' : 'text-[#4B5563]'
                            }`}
                          >
                            {t.isBye ? 'BYE (16 Besar)' : 'Pendahuluan'}
                          </button>
                        ) : (
                          <span className={t.isBye ? 'text-[#8A6508] font-semibold' : 'text-[#4B5563]'}>
                            {t.isBye ? 'BYE (16 Besar)' : 'Pendahuluan'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedTeamForPlayers(t)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2142] hover:underline cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5" />
                          {pCount}
                        </button>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setDeleteTeamTarget(t)}
                            className="p-1.5 rounded text-[#7B1124] hover:bg-[#FBECEF] cursor-pointer"
                            aria-label="Hapus tim"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: STATISTIK & TOP SCORER */}
      {tab === 'statistik' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E4E0D9] rounded-xl p-5">
              <p className="text-xs text-[#8A6508] font-semibold flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" /> Juara 1 Futsal Putri
              </p>
              <p className="font-display text-lg font-bold text-[#0F2142] mt-1">{juara1 || '-'}</p>
            </div>
            <div className="bg-white border border-[#E4E0D9] rounded-xl p-5">
              <p className="text-xs text-[#475569] font-semibold">Juara 2 Futsal Putri</p>
              <p className="font-display text-lg font-bold text-[#0F2142] mt-1">{juara2 || '-'}</p>
            </div>
            <div className="bg-white border border-[#E4E0D9] rounded-xl p-5">
              <p className="text-xs text-[#7B1124] font-semibold">Juara 3 Futsal Putri</p>
              <p className="font-display text-lg font-bold text-[#0F2142] mt-1">{juara3 || '-'}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4E0D9]">
                <h3 className="font-display text-base font-bold text-[#0F2142]">
                  Pencetak Gol Terbanyak (Top Scorer)
                </h3>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs text-[#4B5563]">
                    <th className="py-2.5 px-4 text-center w-12">No</th>
                    <th className="py-2.5 px-4 text-left">Pemain</th>
                    <th className="py-2.5 px-4 text-left">Tim</th>
                    <th className="py-2.5 px-4 text-right">Gol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E2]">
                  {topScorers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs text-[#6B7280]">
                        Belum ada gol yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    topScorers.map((p, i) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 text-center font-mono text-xs text-[#6B7280]">{i + 1}</td>
                        <td className="py-2.5 px-4 font-semibold text-[#0F2142]">
                          {p.name} <span className="font-mono text-xs text-[#6B7280]">#{p.jerseyNumber}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#4B5563]">{p.teamName}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                          {p.goals}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E4E0D9]">
                <h3 className="font-display text-base font-bold text-[#0F2142]">
                  Rekap Kartu Kuning & Merah
                </h3>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs text-[#4B5563]">
                    <th className="py-2.5 px-4 text-left">Pemain</th>
                    <th className="py-2.5 px-4 text-left">Tim</th>
                    <th className="py-2.5 px-4 text-right">Kuning</th>
                    <th className="py-2.5 px-4 text-right">Merah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E2]">
                  {cardPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs text-[#6B7280]">
                        Belum ada kartu pelanggaran tercatat.
                      </td>
                    </tr>
                  ) : (
                    cardPlayers.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-semibold text-[#0F2142]">{p.name}</td>
                        <td className="py-2.5 px-4 text-xs text-[#4B5563]">{p.teamName}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#B45309] tabular-nums">
                          {p.yellowCards}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#B91C1C] tabular-nums">
                          {p.redCards}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Team Modal */}
      {teamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form onSubmit={handleAddTeam} className="w-full max-w-md bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#0F2142]">Tambah Tim Futsal Putri</h3>
            <input required placeholder="Nama Tim" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input required placeholder="Asal Kelas (mis. XII-8)" value={teamForm.className} onChange={(e) => setTeamForm({ ...teamForm, className: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input required placeholder="Nama Kapten" value={teamForm.captainName} onChange={(e) => setTeamForm({ ...teamForm, captainName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input placeholder="Nama Pelatih / Pendamping" value={teamForm.coachName} onChange={(e) => setTeamForm({ ...teamForm, coachName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-[#374151]">
                <input type="checkbox" checked={teamForm.isBye} onChange={(e) => setTeamForm({ ...teamForm, isBye: e.target.checked })} />
                Dapatkan BYE (langsung 16 Besar)
              </label>
              <input type="color" value={teamForm.logoColor} onChange={(e) => setTeamForm({ ...teamForm, logoColor: e.target.value })} className="w-8 h-8 rounded border border-[#D4CFC5]" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTeamModal(false)} className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer">Simpan Tim</button>
            </div>
          </form>
        </div>
      )}

      {/* Player Roster Modal */}
      {selectedTeamForPlayers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <div className="w-full max-w-lg bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F2142]">{selectedTeamForPlayers.name}</h3>
                <p className="text-xs text-[#6B7280]">Daftar Pemain & Statistik</p>
              </div>
              <button onClick={() => setSelectedTeamForPlayers(null)} className="text-xs text-[#6B7280] hover:text-[#0F2142] cursor-pointer">Tutup</button>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E4E0D9] text-[#6B7280]">
                  <th className="py-2 text-left">No</th>
                  <th className="py-2 text-left">Nama</th>
                  <th className="py-2 text-left">Posisi</th>
                  <th className="py-2 text-right">Gol</th>
                  <th className="py-2 text-right">K / M</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {players
                  .filter((p) => p.teamId === selectedTeamForPlayers.id)
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-mono font-bold text-[#7B1124]">#{p.jerseyNumber}</td>
                      <td className="py-2 font-medium text-[#0F2142]">{p.name}</td>
                      <td className="py-2 text-[#6B7280]">{p.position || '-'}</td>
                      <td className="py-2 text-right font-mono">{p.goals}</td>
                      <td className="py-2 text-right font-mono">{p.yellowCards} / {p.redCards}</td>
                    </tr>
                  ))}
              </tbody>
            </table>

            {isAdmin && (
              <form onSubmit={handleAddPlayer} className="pt-3 border-t border-[#ECE9E2] grid grid-cols-3 gap-2">
                <input required placeholder="Nama pemain" value={newPlayer.name} onChange={(e) => setNewPlayer({ ...newPlayer, name: e.target.value })} className="col-span-2 px-2.5 py-1.5 text-xs border border-[#D4CFC5] rounded-lg" />
                <input type="number" min={0} max={99} placeholder="No." value={newPlayer.jerseyNumber} onChange={(e) => setNewPlayer({ ...newPlayer, jerseyNumber: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs font-mono border border-[#D4CFC5] rounded-lg" />
                <select value={newPlayer.position} onChange={(e) => setNewPlayer({ ...newPlayer, position: e.target.value as FutsalPlayer['position'] })} className="col-span-2 px-2.5 py-1.5 text-xs border border-[#D4CFC5] rounded-lg bg-white">
                  <option value="Kiper">Kiper</option>
                  <option value="Anchor">Anchor</option>
                  <option value="Flank">Flank</option>
                  <option value="Pivot">Pivot</option>
                </select>
                <button type="submit" className="py-1.5 text-xs font-semibold text-white bg-[#0F2142] rounded-lg cursor-pointer">Tambah</button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Regenerate Bracket Modal */}
      {regenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <div className="w-full max-w-md bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#0F2142]">Buat Ulang Bagan Sistem Gugur</h3>
            <p className="text-sm text-[#4B5563]">
              Sistem akan menyusun ulang seluruh pertandingan untuk <strong>{teams.length} tim</strong> terdaftar (BYE & Babak Pendahuluan otomatis disesuaikan). Skor pertandingan sebelumnya akan direset.
            </p>
            {finishedMatchesCount > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900">
                <strong>Peringatan:</strong> Terdapat <strong>{finishedMatchesCount} pertandingan selesai</strong> yang hasilnya akan hilang jika bagan dibuat ulang!
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-[#0F2142]">
              <input
                type="checkbox"
                checked={shuffleBeforeGen}
                onChange={(e) => setShuffleBeforeGen(e.target.checked)}
              />
              Acak ulang nomor undian seluruh tim terlebih dahulu
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setRegenOpen(false)} className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer">Batal</button>
              <button onClick={handleRegenerateBracket} disabled={regenerating} className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer disabled:opacity-60">
                {regenerating ? 'Menyusun...' : 'Buat Bagan Baru'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTeamTarget)}
        title="Hapus Tim Futsal?"
        description={`Yakin ingin menghapus ${deleteTeamTarget?.name}?`}
        confirmLabel="Hapus"
        danger
        onConfirm={handleDeleteTeam}
        onCancel={() => setDeleteTeamTarget(null)}
      />
    </div>
  );
}

function BracketCard({ match, onOpen }: { match: MatchResult; onOpen: () => void }) {
  const isFinished = match.status === 'selesai';
  const isLive = match.status === 'berlangsung' || match.status === 'perpanjangan' || match.status === 'penalti';
  const aWon = isFinished && match.winnerId && match.winnerId === match.teamAId;
  const bWon = isFinished && match.winnerId && match.winnerId === match.teamBId;

  return (
    <button
      onClick={onOpen}
      className={`w-full text-left bg-white border rounded-lg overflow-hidden transition-colors cursor-pointer hover:border-[#7B1124] ${
        isLive ? 'border-[#7B1124] ring-1 ring-[#7B1124]/20' : 'border-[#E4E0D9]'
      }`}
    >
      <div className="px-3 py-1.5 bg-[#F6F5F2] border-b border-[#ECE9E2] flex items-center justify-between text-[10px] text-[#6B7280]">
        <span className="font-mono font-semibold">#{match.matchNumber} ({match.id})</span>
        <span className={isLive ? 'text-[#7B1124] font-bold' : isFinished ? 'text-[#15803D] font-semibold' : ''}>
          {getMatchStatusLabel(match.status)}
        </span>
      </div>
      <div className="divide-y divide-[#ECE9E2] text-xs">
        <div className={`px-3 py-2 flex items-center justify-between gap-2 ${aWon ? 'bg-[#FEFBF2]' : ''}`}>
          <span className={`truncate ${aWon ? 'font-bold text-[#0F2142]' : bWon ? 'text-[#94A3B8] line-through' : 'text-[#0F2142]'}`}>
            {match.teamAName || 'TBD'}
          </span>
          <span className="font-mono font-bold tabular-nums text-[#0F2142] shrink-0">
            {match.scoreA}
          </span>
        </div>
        <div className={`px-3 py-2 flex items-center justify-between gap-2 ${bWon ? 'bg-[#FEFBF2]' : ''}`}>
          <span className={`truncate ${bWon ? 'font-bold text-[#0F2142]' : aWon ? 'text-[#94A3B8] line-through' : 'text-[#0F2142]'}`}>
            {match.teamBName || 'TBD'}
          </span>
          <span className="font-mono font-bold tabular-nums text-[#0F2142] shrink-0">
            {match.scoreB}
          </span>
        </div>
      </div>
    </button>
  );
}
