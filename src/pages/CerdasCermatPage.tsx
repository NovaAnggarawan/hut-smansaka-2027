import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Minus,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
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
import type { CerdasRound, Participant } from '../types';
import { formatTimerMMSS } from '../utils/bracketGenerator';
import { getCerdasTotal } from '../utils/scoring';
import { exportParticipantsPDF } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';

type QuestionKind = 'wajib' | 'lemparan' | 'rebutan';

export function CerdasCermatPage() {
  const {
    user,
    isAdmin,
    canOperateLive,
    settings,
    competitions,
    participants,
    liveEvents,
    logActivity,
    refreshAll,
    showToast,
  } = useApp();

  const comp = competitions.find((c) => c.id === 'cerdas-cermat');
  const teams = useMemo(
    () =>
      participants
        .filter((p) => p.competitionId === 'cerdas-cermat')
        .sort((a, b) => getCerdasTotal(b) - getCerdasTotal(a)),
    [participants]
  );

  const history = useMemo(
    () => liveEvents.filter((e) => e.scope === 'cerdas_cermat').slice(0, 40),
    [liveEvents]
  );

  const [round, setRound] = useState<CerdasRound>('final');
  const [questionKind, setQuestionKind] = useState<QuestionKind>('wajib');
  const [timerSec, setTimerSec] = useState<number>(comp?.cerdasTimerSeconds || 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [newTeam, setNewTeam] = useState({ name: '', className: '', members: '', coachName: '' });
  const [deleteTarget, setDeleteTarget] = useState<Participant | null>(null);

  const [ruleDraft, setRuleDraft] = useState({
    cerdasCorrectWajib: comp?.cerdasCorrectWajib ?? 100,
    cerdasWrongWajib: comp?.cerdasWrongWajib ?? 0,
    cerdasCorrectLemparan: comp?.cerdasCorrectLemparan ?? 100,
    cerdasWrongLemparan: comp?.cerdasWrongLemparan ?? 0,
    cerdasCorrectRebutan: comp?.cerdasCorrectRebutan ?? 100,
    cerdasWrongRebutan: comp?.cerdasWrongRebutan ?? -50,
    cerdasNoAnswer: comp?.cerdasNoAnswer ?? 0,
    cerdasTimerSeconds: comp?.cerdasTimerSeconds ?? 60,
  });

  useEffect(() => {
    if (!comp) return;
    setRuleDraft({
      cerdasCorrectWajib: comp.cerdasCorrectWajib ?? 100,
      cerdasWrongWajib: comp.cerdasWrongWajib ?? 0,
      cerdasCorrectLemparan: comp.cerdasCorrectLemparan ?? 100,
      cerdasWrongLemparan: comp.cerdasWrongLemparan ?? 0,
      cerdasCorrectRebutan: comp.cerdasCorrectRebutan ?? 100,
      cerdasWrongRebutan: comp.cerdasWrongRebutan ?? -50,
      cerdasNoAnswer: comp.cerdasNoAnswer ?? 0,
      cerdasTimerSeconds: comp.cerdasTimerSeconds ?? 60,
    });
  }, [comp]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const getRoundField = (r: CerdasRound): 'scorePenyisihan' | 'scoreSemifinal' | 'scoreFinal' => {
    if (r === 'penyisihan') return 'scorePenyisihan';
    if (r === 'semifinal') return 'scoreSemifinal';
    return 'scoreFinal';
  };

  const getDelta = (outcome: 'benar' | 'salah' | 'lewat'): number => {
    if (outcome === 'lewat') return ruleDraft.cerdasNoAnswer;
    if (questionKind === 'wajib') {
      return outcome === 'benar' ? ruleDraft.cerdasCorrectWajib : ruleDraft.cerdasWrongWajib;
    }
    if (questionKind === 'lemparan') {
      return outcome === 'benar' ? ruleDraft.cerdasCorrectLemparan : ruleDraft.cerdasWrongLemparan;
    }
    return outcome === 'benar' ? ruleDraft.cerdasCorrectRebutan : ruleDraft.cerdasWrongRebutan;
  };

  const applyScore = async (
    team: Participant,
    delta: number,
    eventType: 'cerdas_benar' | 'cerdas_salah' | 'cerdas_lewat' | 'cerdas_adjust',
    note: string
  ) => {
    if (!canOperateLive || !user) {
      showToast('Masuk sebagai Super Admin atau Operator untuk mengubah skor.', 'error');
      return;
    }
    const field = getRoundField(round);
    const current = Number(team[field] ?? 0);
    const nextVal = current + delta;
    try {
      await updateDoc(doc(db, 'participants', team.id), {
        [field]: nextVal,
        cerdasRound: round,
        updatedAt: serverTimestamp(),
      });
      const evId = makeUniqueId('cc');
      await setDoc(doc(db, 'liveScoreEvents', evId), {
        id: evId,
        scope: 'cerdas_cermat',
        matchId: 'cerdas-cermat',
        type: eventType,
        teamId: team.id,
        teamName: team.name,
        period: round,
        delta,
        note: `${note} (${delta >= 0 ? `+${delta}` : delta})`.slice(0, 240),
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`${team.name}: ${delta >= 0 ? `+${delta}` : delta} poin (${round})`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants/cerdas-cermat');
    }
  };

  const handleSaveRules = async () => {
    if (!isAdmin || !comp) return;
    try {
      await updateDoc(doc(db, 'competitions', comp.id), {
        ...ruleDraft,
        updatedAt: serverTimestamp(),
      });
      setTimerSec(ruleDraft.cerdasTimerSeconds);
      await logActivity('UPDATE_RULES', 'competition', comp.id, 'Memperbarui aturan skor & timer Cerdas Cermat.');
      await refreshAll();
      showToast('Pengaturan skor dan timer berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'competitions/cerdas-cermat');
    }
  };

  const handleResetScores = async () => {
    if (!isAdmin) return;
    try {
      const batch = writeBatch(db);
      for (const t of teams) {
        batch.update(doc(db, 'participants', t.id), {
          scorePenyisihan: 0,
          scoreSemifinal: 0,
          scoreFinal: 0,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await logActivity('RESET_CERDAS_CERMAT', 'competition', 'cerdas-cermat', 'Mereset seluruh skor babak Cerdas Cermat ke 0.');
      setResetOpen(false);
      showToast('Seluruh skor Cerdas Cermat berhasil direset.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants/reset');
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newTeam.name.trim()) return;
    try {
      const id = makeUniqueId('p-cc');
      await setDoc(doc(db, 'participants', id), {
        id,
        competitionId: 'cerdas-cermat',
        name: newTeam.name.trim().slice(0, 120),
        className: newTeam.className.trim().slice(0, 60),
        drawNumber: teams.length + 1,
        members: newTeam.members.trim().slice(0, 400),
        coachName: newTeam.coachName.trim().slice(0, 100),
        penaltyPoints: 0,
        cerdasRound: round,
        scorePenyisihan: 0,
        scoreSemifinal: 0,
        scoreFinal: 0,
        isLocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('CREATE_PESERTA', 'participant', id, `Menambah regu Cerdas Cermat ${newTeam.name}`);
      setNewTeam({ name: '', className: '', members: '', coachName: '' });
      setTeamModalOpen(false);
      showToast('Regu Cerdas Cermat berhasil ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'participants');
    }
  };

  const handleDeleteTeam = async () => {
    if (!deleteTarget || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'participants', deleteTarget.id));
      showToast('Regu berhasil dihapus.');
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `participants/${deleteTarget.id}`);
    }
  };

  const handlePublishWinners = async () => {
    if (!isAdmin || teams.length === 0) return;
    try {
      await setDoc(doc(db, 'winners', 'cerdas-cermat'), {
        id: 'cerdas-cermat',
        competitionId: 'cerdas-cermat',
        competitionName: 'Cerdas Cermat',
        juara1: teams[0]?.name || '-',
        juara2: teams[1]?.name || '-',
        juara3: teams[2]?.name || '-',
        isOfficial: true,
        updatedAt: serverTimestamp(),
      });
      await logActivity('PUBLISH_WINNERS', 'winner', 'cerdas-cermat', `Mengesahkan pemenang Cerdas Cermat: J1 ${teams[0]?.name}`);
      await refreshAll();
      showToast('Pemenang Cerdas Cermat resmi disahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'winners/cerdas-cermat');
    }
  };

  const roundLabels: Record<CerdasRound, string> = {
    penyisihan: 'Babak Penyisihan',
    semifinal: 'Babak Semifinal',
    final: 'Babak Final',
  };

  return (
    <div className="space-y-6">
      {/* Live Console Header */}
      <div className="bg-[#0F2142] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs text-[#DEB342] font-medium">
            Papan Skor Langsung · {roundLabels[round]} · Jenis Soal: {questionKind.toUpperCase()}
          </p>
          <h2 className="font-display text-2xl font-bold">Lomba Cerdas Cermat</h2>
          <p className="text-xs text-white/75">
            Aturan aktif — Wajib +{ruleDraft.cerdasCorrectWajib}/{ruleDraft.cerdasWrongWajib} · Lemparan +{ruleDraft.cerdasCorrectLemparan}/{ruleDraft.cerdasWrongLemparan} · Rebutan +{ruleDraft.cerdasCorrectRebutan}/{ruleDraft.cerdasWrongRebutan}
          </p>
        </div>

        {/* Countdown Timer */}
        <div className="flex flex-wrap items-center gap-4 bg-[#091326] rounded-xl px-5 py-3.5 border border-white/10">
          <div className="font-mono text-4xl font-bold tracking-wider tabular-nums text-[#DEB342] min-w-[116px] text-center">
            {formatTimerMMSS(timerSec)}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTimerRunning((v) => !v)}
              className="p-2.5 rounded-lg bg-[#7B1124] hover:bg-[#991B30] text-white cursor-pointer"
              aria-label={timerRunning ? 'Jeda Timer' : 'Mulai Timer'}
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                setTimerRunning(false);
                setTimerSec(ruleDraft.cerdasTimerSeconds);
              }}
              className="p-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Reset Timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Round & Question Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg">
            {(['penyisihan', 'semifinal', 'final'] as CerdasRound[]).map((r) => (
              <button
                key={r}
                onClick={() => setRound(r)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  round === r ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563]'
                }`}
              >
                {roundLabels[r]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg">
            {(['wajib', 'lemparan', 'rebutan'] as QuestionKind[]).map((q) => (
              <button
                key={q}
                onClick={() => setQuestionKind(q)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer whitespace-nowrap ${
                  questionKind === q ? 'bg-[#7B1124] text-white shadow-sm' : 'text-[#4B5563]'
                }`}
              >
                Soal {q}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              exportParticipantsPDF(
                settings,
                'Cerdas Cermat',
                teams.map((t) => ({
                  drawNumber: t.drawNumber,
                  name: t.name,
                  className: t.className,
                  detail: `${t.members || '-'} (Total: ${getCerdasTotal(t)})`,
                  coach: t.coachName || '-',
                }))
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E4E0D9] text-[#0F2142] rounded-lg hover:bg-[#F6F5F2] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Hasil
          </button>
          {isAdmin && (
            <>
              <button
                onClick={() => setTeamModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0F2142] text-white rounded-lg hover:bg-[#162E59] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Regu
              </button>
              <button
                onClick={handlePublishWinners}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#C8961E] text-[#0F2142] rounded-lg hover:bg-[#DEB342] cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                Sahkan Juara
              </button>
              <button
                onClick={() => setResetOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#FBECEF] text-[#7B1124] border border-[#7B1124]/25 rounded-lg hover:bg-[#F5D3DA] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Skor
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Team Scoreboards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {teams.length === 0 ? (
          <div className="md:col-span-3 bg-white border border-[#E4E0D9] rounded-xl p-10 text-center text-sm text-[#6B7280]">
            Belum ada regu Cerdas Cermat terdaftar.
          </div>
        ) : (
          teams.map((t, idx) => {
            const roundVal = Number(t[getRoundField(round)] ?? 0);
            const total = getCerdasTotal(t);
            return (
              <div key={t.id} className="bg-white border border-[#E4E0D9] rounded-xl p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#8A6508]">
                      Peringkat {idx + 1} · Kelas {t.className}
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#0F2142] mt-0.5">
                      {t.name}
                    </h3>
                    <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-2">{t.members}</p>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => setDeleteTarget(t)}
                      className="p-1.5 text-[#7B1124] hover:bg-[#FBECEF] rounded cursor-pointer"
                      aria-label="Hapus regu"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="bg-[#F6F5F2] rounded-lg p-4 text-center border border-[#E4E0D9]">
                  <p className="text-[11px] text-[#6B7280]">{roundLabels[round]}</p>
                  <p className="font-mono text-4xl font-bold text-[#7B1124] tabular-nums mt-0.5">
                    {roundVal}
                  </p>
                  <p className="text-xs text-[#4B5563] mt-1">
                    Total 3 Babak: <span className="font-mono font-semibold text-[#0F2142] tabular-nums">{total}</span>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    disabled={!canOperateLive}
                    onClick={() => applyScore(t, getDelta('benar'), 'cerdas_benar', `Benar (${questionKind})`)}
                    className="flex flex-col items-center py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <Check className="w-4 h-4" />
                    <span>Benar ({getDelta('benar') >= 0 ? `+${getDelta('benar')}` : getDelta('benar')})</span>
                  </button>
                  <button
                    disabled={!canOperateLive}
                    onClick={() => applyScore(t, getDelta('salah'), 'cerdas_salah', `Salah (${questionKind})`)}
                    className="flex flex-col items-center py-2.5 rounded-lg bg-[#7B1124] hover:bg-[#630C1C] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <X className="w-4 h-4" />
                    <span>Salah ({getDelta('salah')})</span>
                  </button>
                  <button
                    disabled={!canOperateLive}
                    onClick={() => applyScore(t, getDelta('lewat'), 'cerdas_lewat', 'Tidak menjawab')}
                    className="flex flex-col items-center py-2.5 rounded-lg bg-[#475569] hover:bg-[#334155] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <Minus className="w-4 h-4" />
                    <span>Lewat ({getDelta('lewat')})</span>
                  </button>
                </div>

                {canOperateLive && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#ECE9E2]">
                    <button
                      onClick={() => applyScore(t, -50, 'cerdas_adjust', 'Penyesuaian manual')}
                      className="flex-1 py-1.5 text-xs font-mono font-semibold text-[#7B1124] border border-[#E4E0D9] rounded-md hover:bg-[#FBECEF] cursor-pointer"
                    >
                      -50
                    </button>
                    <button
                      onClick={() => applyScore(t, 50, 'cerdas_adjust', 'Penyesuaian manual')}
                      className="flex-1 py-1.5 text-xs font-mono font-semibold text-[#0F2142] border border-[#E4E0D9] rounded-md hover:bg-[#E8EEF7] cursor-pointer"
                    >
                      +50
                    </button>
                    <button
                      onClick={() => applyScore(t, 100, 'cerdas_adjust', 'Penyesuaian manual')}
                      className="flex-1 py-1.5 text-xs font-mono font-semibold text-[#15803D] border border-[#E4E0D9] rounded-md hover:bg-[#DCFCE7] cursor-pointer"
                    >
                      +100
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Split: Recap Table + History & Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E0D9]">
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Rekap Nilai Seluruh Babak
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 text-center w-14">Rank</th>
                  <th className="py-3 px-4 text-left">Nama Regu</th>
                  <th className="py-3 px-4 text-right">Penyisihan</th>
                  <th className="py-3 px-4 text-right">Semifinal</th>
                  <th className="py-3 px-4 text-right">Final</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {teams.map((t, i) => (
                  <tr key={t.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#0F2142]">{i + 1}</td>
                    <td className="py-3 px-4 font-semibold text-[#0F2142]">{t.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{t.scorePenyisihan ?? 0}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{t.scoreSemifinal ?? 0}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{t.scoreFinal ?? 0}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                      {getCerdasTotal(t)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-4 border-t border-[#E4E0D9]">
            <h4 className="font-display text-sm font-bold text-[#0F2142] mb-2">
              Riwayat Jawaban & Perubahan Skor
            </h4>
            <div className="max-h-56 overflow-y-auto scroll-clean divide-y divide-[#ECE9E2]">
              {history.length === 0 ? (
                <p className="py-3 text-xs text-[#6B7280]">Belum ada riwayat perubahan skor.</p>
              ) : (
                history.map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#0F2142]">{h.teamName}</span>
                      <span className="text-[#6B7280]"> · {h.period} · {h.note}</span>
                    </div>
                    <span className={`font-mono font-bold tabular-nums shrink-0 ${(h.delta ?? 0) >= 0 ? 'text-[#15803D]' : 'text-[#7B1124]'}`}>
                      {(h.delta ?? 0) >= 0 ? `+${h.delta ?? 0}` : h.delta ?? 0}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Admin Scoring Rule Settings */}
        <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0F2142]">
            Pengaturan Skor & Timer
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#4B5563]">Wajib Benar</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasCorrectWajib} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasCorrectWajib: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Wajib Salah</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasWrongWajib} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasWrongWajib: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Lemparan Benar</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasCorrectLemparan} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasCorrectLemparan: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Lemparan Salah</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasWrongLemparan} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasWrongLemparan: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Rebutan Benar</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasCorrectRebutan} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasCorrectRebutan: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Rebutan Salah</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasWrongRebutan} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasWrongRebutan: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Tidak Menjawab</span>
              <input type="number" disabled={!isAdmin} value={ruleDraft.cerdasNoAnswer} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasNoAnswer: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-[#4B5563]">Timer (detik)</span>
              <input type="number" min={5} disabled={!isAdmin} value={ruleDraft.cerdasTimerSeconds} onChange={(e) => setRuleDraft({ ...ruleDraft, cerdasTimerSeconds: Number(e.target.value) })} className="w-full px-2.5 py-1.5 font-mono border border-[#D4CFC5] rounded-lg" />
            </label>
          </div>
          {isAdmin && (
            <button
              onClick={handleSaveRules}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F2142] hover:bg-[#162E59] rounded-lg cursor-pointer"
            >
              Simpan Pengaturan Soal
            </button>
          )}
        </div>
      </div>

      {/* Add Team Modal */}
      {teamModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form
            onSubmit={handleAddTeam}
            className="w-full max-w-md bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F2142]">Tambah Regu Cerdas Cermat</h3>
            <input required placeholder="Nama Regu (mis. Regu D — XI-3)" value={newTeam.name} onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input required placeholder="Kelas" value={newTeam.className} onChange={(e) => setNewTeam({ ...newTeam, className: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input placeholder="Nama Anggota (pisahkan koma)" value={newTeam.members} onChange={(e) => setNewTeam({ ...newTeam, members: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input placeholder="Guru Pendamping" value={newTeam.coachName} onChange={(e) => setNewTeam({ ...newTeam, coachName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTeamModalOpen(false)} className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer">Simpan</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={resetOpen}
        title="Reset Seluruh Skor Cerdas Cermat?"
        description="Tindakan ini akan mengatur ulang skor Penyisihan, Semifinal, dan Final seluruh regu menjadi 0. Hanya Super Admin yang dapat melakukan reset."
        confirmLabel="Ya, Reset Skor"
        danger
        onConfirm={handleResetScores}
        onCancel={() => setResetOpen(false)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Regu?"
        description={`Yakin ingin menghapus ${deleteTarget?.name}?`}
        confirmLabel="Hapus"
        danger
        onConfirm={handleDeleteTeam}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
