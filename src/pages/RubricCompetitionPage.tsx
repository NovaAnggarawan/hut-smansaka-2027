import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FlaskConical,
  Lock,
  Pencil,
  Plus,
  Printer,
  Shuffle,
  Trash2,
  Unlock,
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
import type { CompetitionStatus, Participant } from '../types';
import {
  buildParticipantRecap,
  calculateWeightedTotal,
  getCompStatusLabel,
  validateCriteriaWeights,
  validateScoreValue,
} from '../utils/scoring';
import {
  exportJudgeFormPDF,
  exportParticipantsPDF,
  exportRecapPDF,
} from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';

interface RubricCompetitionPageProps {
  competitionId: 'senam' | 'lbb' | 'paduan-suara';
}

type TabKey = 'peserta' | 'penilaian' | 'rekap' | 'pengaturan';

export function RubricCompetitionPage({ competitionId }: RubricCompetitionPageProps) {
  const {
    user,
    isAdmin,
    isJudge,
    assignedCompetitionId,
    canScoreCompetition,
    settings,
    competitions,
    participants,
    criteria,
    scores,
    judgePublicProfiles,
    schedules,
    logActivity,
    refreshAll,
    showToast,
  } = useApp();

  const comp = competitions.find((c) => c.id === competitionId);
  const compCriteria = useMemo(
    () =>
      criteria
        .filter((c) => c.competitionId === competitionId)
        .sort((a, b) => a.order - b.order),
    [criteria, competitionId]
  );
  const compParticipants = useMemo(
    () =>
      participants
        .filter((p) => p.competitionId === competitionId)
        .sort((a, b) => (a.drawNumber || 999) - (b.drawNumber || 999)),
    [participants, competitionId]
  );
  const compJudges = useMemo(
    () => judgePublicProfiles.filter((j) => j.competitionId === competitionId && j.isActive),
    [judgePublicProfiles, competitionId]
  );
  const compSchedules = useMemo(
    () => schedules.filter((s) => s.competitionId === competitionId),
    [schedules, competitionId]
  );

  const hasPenalty = Boolean(comp?.hasPenalty);
  const recap = useMemo(
    () => buildParticipantRecap(participants, scores, competitionId, hasPenalty),
    [participants, scores, competitionId, hasPenalty]
  );

  const canScore = canScoreCompetition(competitionId);
  const [tab, setTab] = useState<TabKey>('rekap');

  // Add/Edit Participant Modal state
  const [pModalOpen, setPModalOpen] = useState(false);
  const [editingP, setEditingP] = useState<Participant | null>(null);
  const [pForm, setPForm] = useState({
    name: '',
    className: '',
    drawNumber: 1,
    members: '',
    coachName: '',
    penaltyPoints: 0,
    penaltyNote: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<Participant | null>(null);

  // Scoring state — keep unentered criteria strictly as empty string '' (never auto-fill 80 or 0)
  const [selectedJudgeId, setSelectedJudgeId] = useState('');
  const [selectedParticipantId, setSelectedParticipantId] = useState('');
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState('');
  const [savingScore, setSavingScore] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);
  const [simValues, setSimValues] = useState<Record<string, string>>({});
  const [simPenalty, setSimPenalty] = useState('0');

  const weightCheck = useMemo(() => validateCriteriaWeights(compCriteria), [compCriteria]);

  const activeJudgeId = selectedJudgeId || compJudges[0]?.id || '';
  const activeJudge = compJudges.find((j) => j.id === activeJudgeId);
  const activeParticipantId = selectedParticipantId || compParticipants[0]?.id || '';
  const activeParticipant = compParticipants.find((p) => p.id === activeParticipantId);

  const existingScore = useMemo(() => {
    if (!activeJudgeId || !activeParticipantId) return undefined;
    return scores.find(
      (s) =>
        s.competitionId === competitionId &&
        s.participantId === activeParticipantId &&
        s.judgeId === activeJudgeId
    );
  }, [scores, competitionId, activeParticipantId, activeJudgeId]);

  const loadDraftFor = (pId: string, jId: string) => {
    setSelectedParticipantId(pId);
    setSelectedJudgeId(jId);
    const found = scores.find(
      (s) => s.competitionId === competitionId && s.participantId === pId && s.judgeId === jId
    );
    const nextVals: Record<string, string> = {};
    for (const c of compCriteria) {
      const saved = found?.criteriaScores?.[c.id];
      nextVals[c.id] = saved !== undefined && saved !== null ? String(saved) : '';
    }
    setDraftValues(nextVals);
    setDraftNotes(found?.notes || '');
  };

  const currentRawValues = useMemo(() => {
    const out: Record<string, string> = {};
    for (const c of compCriteria) {
      if (Object.prototype.hasOwnProperty.call(draftValues, c.id)) {
        out[c.id] = draftValues[c.id];
      } else {
        const saved = existingScore?.criteriaScores?.[c.id];
        out[c.id] = saved !== undefined && saved !== null ? String(saved) : '';
      }
    }
    return out;
  }, [compCriteria, draftValues, existingScore]);

  const criteriaValidation = useMemo(() => {
    const map: Record<string, ReturnType<typeof validateScoreValue>> = {};
    const validNumbers: Record<string, number> = {};
    let filledCount = 0;
    let invalidCount = 0;
    for (const c of compCriteria) {
      const res = validateScoreValue(currentRawValues[c.id]);
      map[c.id] = res;
      if (res.valid && res.value !== undefined) {
        validNumbers[c.id] = res.value;
        filledCount += 1;
      } else if (String(currentRawValues[c.id] ?? '').trim() !== '') {
        invalidCount += 1;
      }
    }
    const allValid = compCriteria.length > 0 && filledCount === compCriteria.length && invalidCount === 0;
    return { map, validNumbers, filledCount, invalidCount, allValid };
  }, [compCriteria, currentRawValues]);

  const liveWeightedTotal = criteriaValidation.allValid
    ? calculateWeightedTotal(compCriteria, criteriaValidation.validNumbers)
    : null;
  const isScoreLocked = Boolean(existingScore?.isLocked) || Boolean(comp?.isLocked);

  const simTotal = useMemo(() => {
    const nums: Record<string, number> = {};
    for (const c of compCriteria) {
      const res = validateScoreValue(simValues[c.id]);
      if (!res.valid || res.value === undefined) return null;
      nums[c.id] = res.value;
    }
    const base = calculateWeightedTotal(compCriteria, nums);
    const pen = hasPenalty ? Math.max(0, Number(simPenalty) || 0) : 0;
    return { base, pen, final: Math.max(0, Math.round((base - pen) * 100) / 100) };
  }, [compCriteria, simValues, hasPenalty, simPenalty]);

  const openAddParticipant = () => {
    setEditingP(null);
    setPForm({
      name: '',
      className: '',
      drawNumber: compParticipants.length + 1,
      members: '',
      coachName: '',
      penaltyPoints: 0,
      penaltyNote: '',
    });
    setPModalOpen(true);
  };

  const openEditParticipant = (p: Participant) => {
    setEditingP(p);
    setPForm({
      name: p.name,
      className: p.className,
      drawNumber: p.drawNumber,
      members: p.members || '',
      coachName: p.coachName || '',
      penaltyPoints: p.penaltyPoints || 0,
      penaltyNote: p.penaltyNote || '',
    });
    setPModalOpen(true);
  };

  const handleSaveParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!pForm.name.trim()) {
      showToast('Nama peserta wajib diisi.', 'error');
      return;
    }
    try {
      const id = editingP?.id || makeUniqueId(`p-${competitionId}`);
      const payload = {
        id,
        competitionId,
        name: pForm.name.trim().slice(0, 120),
        className: pForm.className.trim().slice(0, 60),
        drawNumber: Number(pForm.drawNumber) || 1,
        members: pForm.members.trim().slice(0, 400),
        coachName: pForm.coachName.trim().slice(0, 100),
        penaltyPoints: hasPenalty ? Math.max(0, Math.min(100, Number(pForm.penaltyPoints) || 0)) : 0,
        penaltyNote: hasPenalty ? pForm.penaltyNote.trim().slice(0, 240) : '',
        isLocked: editingP?.isLocked ?? false,
        updatedAt: serverTimestamp(),
      };
      if (editingP) {
        await updateDoc(doc(db, 'participants', id), payload);
        await logActivity('UPDATE_PESERTA', 'participant', id, `Mengubah peserta ${payload.name} (${comp?.shortName})`);
        showToast('Data peserta berhasil diperbarui.');
      } else {
        await setDoc(doc(db, 'participants', id), { ...payload, createdAt: serverTimestamp() });
        await logActivity('CREATE_PESERTA', 'participant', id, `Menambah peserta ${payload.name} (${comp?.shortName})`);
        showToast('Peserta baru berhasil ditambahkan.');
      }
      setPModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants');
    }
  };

  const handleDeleteParticipant = async () => {
    if (!deleteTarget || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'participants', deleteTarget.id));
      await logActivity('DELETE_PESERTA', 'participant', deleteTarget.id, `Menghapus peserta ${deleteTarget.name}`);
      showToast('Peserta berhasil dihapus.');
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `participants/${deleteTarget.id}`);
    }
  };

  const handleShuffleDraw = async () => {
    if (!isAdmin || compParticipants.length < 2) return;
    try {
      const nums = compParticipants.map((_, i) => i + 1);
      for (let i = nums.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [nums[i], nums[j]] = [nums[j], nums[i]];
      }
      const batch = writeBatch(db);
      compParticipants.forEach((p, idx) => {
        batch.update(doc(db, 'participants', p.id), {
          drawNumber: nums[idx],
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await logActivity('SHUFFLE_DRAW', 'competition', competitionId, `Mengacak ulang nomor undian ${comp?.shortName}`);
      showToast('Nomor undian berhasil diacak ulang.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants/shuffle');
    }
  };

  const handleSaveScore = async (lockAfter = false) => {
    if (!canScore || !user || !activeJudge || !activeParticipant) {
      showToast('Anda tidak memiliki kewenangan menginput nilai.', 'error');
      return;
    }
    if (isScoreLocked && !isAdmin) {
      showToast('Nilai atau cabang lomba sudah dikunci. Hanya Super Admin yang dapat mengubah.', 'error');
      return;
    }
    if (!weightCheck.valid) {
      showToast(`Tidak dapat menyimpan: ${weightCheck.message}`, 'error');
      return;
    }
    if (!criteriaValidation.allValid) {
      const missingNames = compCriteria
        .filter((c) => !criteriaValidation.map[c.id]?.valid)
        .map((c) => c.name);
      showToast(`Isi seluruh nilai dengan benar (0–100). Belum valid: ${missingNames.join(', ')}.`, 'error');
      return;
    }
    setSavingScore(true);
    try {
      const scoreId = `${competitionId}_${activeParticipant.id}_${activeJudge.id}`;
      const cleanCriteriaScores: Record<string, number> = { ...criteriaValidation.validNumbers };
      const weightedTotal = calculateWeightedTotal(compCriteria, cleanCriteriaScores);
      const docRef = doc(db, 'scores', scoreId);
      const payload = {
        id: scoreId,
        competitionId,
        participantId: activeParticipant.id,
        judgeId: activeJudge.id,
        judgeName: activeJudge.name.slice(0, 120),
        criteriaScores: cleanCriteriaScores,
        weightedTotal,
        notes: draftNotes.trim().slice(0, 400),
        isLocked: lockAfter ? true : isAdmin ? (existingScore?.isLocked ?? false) : false,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (existingScore) {
        await updateDoc(docRef, payload);
      } else {
        await setDoc(docRef, { ...payload, createdAt: serverTimestamp() });
      }
      await logActivity(
        lockAfter ? 'LOCK_SCORE' : existingScore ? 'UPDATE_SCORE' : 'CREATE_SCORE',
        'score',
        scoreId,
        `${activeJudge.name} memberi nilai ${weightedTotal.toFixed(2)} untuk ${activeParticipant.name}`
      );
      await refreshAll();
      showToast(
        lockAfter
          ? `Nilai ${weightedTotal.toFixed(2)} disimpan & dikunci.`
          : `Nilai ${weightedTotal.toFixed(2)} berhasil disimpan.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'scores');
    } finally {
      setSavingScore(false);
    }
  };

  const handleToggleLockScore = async (scoreId: string, currentLocked: boolean) => {
    if (!isAdmin || !user) return;
    try {
      await updateDoc(doc(db, 'scores', scoreId), {
        isLocked: !currentLocked,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      await logActivity(
        !currentLocked ? 'LOCK_SCORE' : 'UNLOCK_SCORE',
        'score',
        scoreId,
        `${!currentLocked ? 'Mengunci' : 'Membuka kunci'} nilai ${scoreId}`
      );
      await refreshAll();
      showToast(!currentLocked ? 'Nilai berhasil dikunci.' : 'Kunci nilai dibuka oleh Admin.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `scores/${scoreId}`);
    }
  };

  const handleSavePenalty = async (p: Participant, pts: number, note: string) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'participants', p.id), {
        penaltyPoints: Math.max(0, Math.min(100, pts)),
        penaltyNote: note.slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      await logActivity('UPDATE_PENALTY', 'participant', p.id, `Pengurangan nilai ${p.name}: -${pts} (${note})`);
      showToast(`Pengurangan nilai ${p.name} disimpan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `participants/${p.id}`);
    }
  };

  const handlePublishWinners = async () => {
    if (!isAdmin || !comp) return;
    const ranked = recap.filter((r) => r.rank > 0);
    if (ranked.length === 0) {
      showToast('Belum ada nilai masuk untuk ditetapkan sebagai juara.', 'error');
      return;
    }
    try {
      await setDoc(doc(db, 'winners', comp.id), {
        id: comp.id,
        competitionId: comp.id,
        competitionName: comp.name,
        juara1: ranked[0]?.participant.name || '-',
        juara2: ranked[1]?.participant.name || '-',
        juara3: ranked[2]?.participant.name || '-',
        harapan1: ranked[3]?.participant.name || '',
        isOfficial: true,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'competitions', comp.id), {
        status: 'selesai',
        updatedAt: serverTimestamp(),
      });
      await logActivity('PUBLISH_WINNERS', 'winner', comp.id, `Mengesahkan juara ${comp.shortName}: J1 ${ranked[0]?.participant.name}`);
      await refreshAll();
      showToast(`Juara ${comp.shortName} resmi disahkan ke rekapitulasi.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `winners/${comp.id}`);
    }
  };

  const handleStatusChange = async (newStatus: CompetitionStatus) => {
    if (!isAdmin || !comp) return;
    try {
      await updateDoc(doc(db, 'competitions', comp.id), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      await logActivity('UPDATE_STATUS', 'competition', comp.id, `Mengubah status ${comp.shortName} menjadi ${newStatus}`);
      await refreshAll();
      showToast('Status lomba diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `competitions/${comp.id}`);
    }
  };

  if (!comp) {
    return (
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-8 text-center text-sm text-[#6B7280]">
        Cabang lomba belum tersedia. Silakan muat data awal dari Dashboard Utama.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Branch Header */}
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
            <span>{comp.venue}</span>
            <span aria-hidden="true">·</span>
            <span>{comp.scheduleDate}</span>
            <span aria-hidden="true">·</span>
            <span>{comp.scheduleTime}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#7B1124]">{getCompStatusLabel(comp.status)}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F2142]">
            {comp.name}
          </h2>
          <p className="text-sm text-[#4B5563] max-w-3xl">{comp.description}</p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={() => exportJudgeFormPDF(settings, comp, compCriteria, compParticipants)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2142] bg-[#F6F5F2] border border-[#E4E0D9] hover:bg-[#ECE9E2] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Form Juri PDF
          </button>
          <button
            onClick={() => exportRecapPDF(settings, comp, judgePublicProfiles, recap, true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Berita Acara PDF
          </button>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: 'rekap', label: 'Rekap & Peringkat' },
            { id: 'penilaian', label: 'Input Nilai Juri' },
            { id: 'peserta', label: `Peserta & Undian (${compParticipants.length})` },
            { id: 'pengaturan', label: 'Format & Jadwal' },
          ] as Array<{ id: TabKey; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'bg-white text-[#0F2142] shadow-sm'
                : 'text-[#4B5563] hover:text-[#0F2142]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: REKAP & PERINGKAT */}
      {tab === 'rekap' && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2142]">
                Rekapitulasi Nilai & Peringkat Otomatis
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Nilai akhir adalah rata-rata seluruh juri{hasPenalty ? ' dikurangi poin pelanggaran panitia' : ''}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => exportRecapPDF(settings, comp, judgePublicProfiles, recap, false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F6F5F2] border border-[#E4E0D9] text-[#0F2142] rounded-lg hover:bg-[#ECE9E2] cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Rekap PDF
              </button>
              {isAdmin && (
                <button
                  onClick={handlePublishWinners}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0F2142] text-white rounded-lg hover:bg-[#162E59] cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5 text-[#DEB342]" />
                  Sahkan & Tetapkan Juara
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 text-center w-14">Rank</th>
                  <th className="py-3 px-4 text-center w-16">Undian</th>
                  <th className="py-3 px-4 text-left">Peserta / Kelas</th>
                  {compJudges.map((j) => (
                    <th key={j.id} className="py-3 px-3 text-right whitespace-nowrap">
                      {j.code}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right whitespace-nowrap">Rata-Rata</th>
                  {hasPenalty && <th className="py-3 px-4 text-right whitespace-nowrap">Pengurangan</th>}
                  <th className="py-3 px-4 text-right whitespace-nowrap">Nilai Akhir</th>
                  <th className="py-3 px-4 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {recap.length === 0 ? (
                  <tr>
                    <td colSpan={7 + compJudges.length} className="py-10 text-center text-sm text-[#6B7280]">
                      Belum ada peserta terdaftar pada cabang ini.
                    </td>
                  </tr>
                ) : (
                  recap.map((r) => (
                    <tr key={r.participant.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 text-center font-mono font-bold text-[#0F2142] tabular-nums">
                        {r.rank > 0 ? r.rank : '-'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs text-[#6B7280] tabular-nums">
                        #{r.participant.drawNumber}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0F2142]">{r.participant.name}</p>
                        <p className="text-xs text-[#6B7280]">Kelas {r.participant.className}</p>
                      </td>
                      {compJudges.map((j) => (
                        <td key={j.id} className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#334155]">
                          {r.judgeTotals[j.id] !== undefined ? r.judgeTotals[j.id].toFixed(2) : '—'}
                        </td>
                      ))}
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#334155]">
                        {r.judgeCount > 0 ? r.averageScore.toFixed(2) : '—'}
                      </td>
                      {hasPenalty && (
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#7B1124]">
                          {r.penaltyPoints > 0 ? `-${r.penaltyPoints.toFixed(2)}` : '0'}
                        </td>
                      )}
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                        {r.judgeCount > 0 ? r.finalScore.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {r.isTie ? (
                          <span className="text-[#8A6508] font-semibold">Seri — Tinjau Dewan Juri</span>
                        ) : r.rank === 1 ? (
                          <span className="text-[#8A6508] font-semibold">{r.awardLabel}</span>
                        ) : r.rank > 0 ? (
                          <span className="text-[#0F2142]">{r.awardLabel}</span>
                        ) : (
                          <span className="text-[#6B7280]">Belum Dinilai</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: INPUT NILAI JURI */}
      {tab === 'penilaian' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-5">
            {!canScore && (
              <div className="p-3.5 rounded-lg bg-[#FEFBF2] border border-[#DEB342]/40 text-xs text-[#8A6508]">
                {isJudge && assignedCompetitionId !== competitionId
                  ? 'Akun Juri Anda tidak ditugaskan pada cabang lomba ini. Tampilan hanya-baca.'
                  : 'Masuk sebagai Super Admin atau Juri cabang ini untuk menginput nilai.'}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  Pilih Juri Penilai
                </label>
                <select
                  value={activeJudgeId}
                  onChange={(e) => loadDraftFor(activeParticipantId, e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#D4CFC5] rounded-lg bg-white text-[#0F2142]"
                >
                  {compJudges.length === 0 && <option value="">Belum ada juri</option>}
                  {compJudges.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.code} — {j.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                  Pilih Peserta / Regu
                </label>
                <select
                  value={activeParticipantId}
                  onChange={(e) => loadDraftFor(e.target.value, activeJudgeId)}
                  className="w-full px-3 py-2.5 text-sm border border-[#D4CFC5] rounded-lg bg-white text-[#0F2142]"
                >
                  {compParticipants.length === 0 && <option value="">Belum ada peserta</option>}
                  {compParticipants.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.drawNumber} — {p.name} ({p.className})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isScoreLocked && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#FBECEF] text-[#7B1124] text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Lock className="w-3.5 h-3.5" />
                  Nilai ini telah dikunci. {isAdmin ? 'Super Admin dapat membuka kunci atau mengoreksi.' : 'Tidak dapat diubah.'}
                </span>
                {isAdmin && existingScore && (
                  <button
                    onClick={() => handleToggleLockScore(existingScore.id, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white rounded border border-[#7B1124]/30 font-semibold cursor-pointer"
                  >
                    <Unlock className="w-3 h-3" /> Buka Kunci
                  </button>
                )}
              </div>
            )}

            {!weightCheck.valid && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <span>
                  <strong>Bobot Penilaian Belum 100%:</strong> {weightCheck.message} Penyimpanan nilai dikunci hingga total bobot diperbaiki menjadi tepat 100%.
                </span>
              </div>
            )}

            <div className="divide-y divide-[#ECE9E2]">
              {compCriteria.map((c, idx) => {
                const rawVal = currentRawValues[c.id] ?? '';
                const v = criteriaValidation.map[c.id];
                const isBlank = rawVal.trim() === '';
                const hasError = !isBlank && !v?.valid;
                const contrib = v?.valid && v.value !== undefined ? ((v.value * c.weight) / 100).toFixed(2) : '—';
                return (
                  <div key={c.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#0F2142]">
                        {idx + 1}. {c.name}
                      </p>
                      <p className="text-xs text-[#6B7280]">
                        Bobot {c.weight}% · Kontribusi: <span className="font-mono tabular-nums">{contrib}</span>
                      </p>
                      {hasError && (
                        <p className="text-[11px] font-medium text-red-600 mt-0.5">{v?.error}</p>
                      )}
                      {isBlank && (
                        <p className="text-[11px] text-amber-700 mt-0.5">Belum diisi (tidak dihitung sebagai 0).</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        disabled={!canScore || (isScoreLocked && !isAdmin)}
                        value={v?.valid && v.value !== undefined ? v.value : 0}
                        onChange={(e) =>
                          setDraftValues((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        className="w-28 accent-[#7B1124]"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        placeholder="0–100"
                        disabled={!canScore || (isScoreLocked && !isAdmin)}
                        value={rawVal}
                        onChange={(e) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [c.id]: e.target.value,
                          }))
                        }
                        className={`w-20 px-2.5 py-1.5 text-sm font-mono font-semibold text-right border rounded-lg tabular-nums ${
                          hasError
                            ? 'border-red-500 bg-red-50 text-red-800'
                            : isBlank
                            ? 'border-amber-300 bg-amber-50/40'
                            : 'border-[#D4CFC5]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                Catatan Evaluasi Juri (Opsional)
              </label>
              <textarea
                rows={2}
                disabled={!canScore || (isScoreLocked && !isAdmin)}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Catatan singkat penampilan peserta..."
                className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white"
              />
            </div>

            <div className="pt-3 border-t border-[#ECE9E2] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#6B7280]">
                  Total Nilai Berbobot ({criteriaValidation.filledCount}/{compCriteria.length} kriteria terisi)
                </p>
                <p className="font-mono text-3xl font-bold text-[#7B1124] tabular-nums">
                  {liveWeightedTotal !== null ? liveWeightedTotal.toFixed(2) : '—'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowSimulator((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#0F2142] bg-[#FBF4DE] border border-[#DEB342]/60 hover:bg-[#F5E7BA] rounded-lg cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-[#7B1124]" />
                  {showSimulator ? 'Tutup Simulasi' : 'Simulasi Nilai'}
                </button>
                <button
                  onClick={() => handleSaveScore(false)}
                  disabled={
                    !canScore ||
                    savingScore ||
                    !weightCheck.valid ||
                    !criteriaValidation.allValid ||
                    (isScoreLocked && !isAdmin) ||
                    !activeJudge ||
                    !activeParticipant
                  }
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2142] hover:bg-[#162E59] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingScore ? 'Menyimpan...' : 'Simpan Nilai'}
                </button>
                <button
                  onClick={() => handleSaveScore(true)}
                  disabled={
                    !canScore ||
                    savingScore ||
                    !weightCheck.valid ||
                    !criteriaValidation.allValid ||
                    (isScoreLocked && !isAdmin) ||
                    !activeJudge ||
                    !activeParticipant
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Lock className="w-4 h-4" />
                  Simpan & Kunci
                </button>
              </div>
            </div>

            {showSimulator && (
              <div className="mt-2 rounded-xl border border-[#DEB342]/60 bg-[#FEFBF2] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#7B1124]">
                      Kalkulator Simulasi Nilai (Tidak Disimpan ke Database)
                    </h4>
                    <p className="text-[11px] text-[#6B7280]">
                      Uji perhitungan bobot {comp?.shortName} dengan aman sebelum input resmi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const sample: Record<string, string> = {};
                      compCriteria.forEach((c, i) => {
                        sample[c.id] = String(Math.min(100, 82 + (i % 4) * 3));
                      });
                      setSimValues(sample);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#DEB342] rounded text-[#0F2142] cursor-pointer"
                  >
                    Isi Contoh
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {compCriteria.map((c) => (
                    <label key={c.id} className="flex items-center justify-between gap-2 bg-white border border-[#ECE9E2] rounded-lg px-3 py-2 text-xs">
                      <span className="truncate text-[#0F2142]">{c.name} ({c.weight}%)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        placeholder="0–100"
                        value={simValues[c.id] ?? ''}
                        onChange={(e) => setSimValues((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        className="w-16 px-2 py-1 font-mono text-right border border-[#D4CFC5] rounded"
                      />
                    </label>
                  ))}
                  {hasPenalty && (
                    <label className="flex items-center justify-between gap-2 bg-white border border-[#ECE9E2] rounded-lg px-3 py-2 text-xs">
                      <span className="text-[#7B1124] font-semibold">Simulasi Pengurangan</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={simPenalty}
                        onChange={(e) => setSimPenalty(e.target.value)}
                        className="w-16 px-2 py-1 font-mono text-right border border-[#D4CFC5] rounded"
                      />
                    </label>
                  )}
                </div>
                <div className="text-right text-xs text-[#0F2142]">
                  {simTotal ? (
                    <span>
                      Total Berbobot: <strong className="font-mono text-sm text-[#0F2142]">{simTotal.base.toFixed(2)}</strong>
                      {hasPenalty && simTotal.pen > 0 && (
                        <> − <strong className="font-mono text-[#7B1124]">{simTotal.pen.toFixed(2)}</strong></>
                      )}{' '}
                      = <strong className="font-mono text-base text-[#7B1124]">{simTotal.final.toFixed(2)}</strong>
                    </span>
                  ) : (
                    <span className="text-[#6B7280]">Lengkapi seluruh angka simulasi (0–100) untuk melihat hasil.</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Penalty (for LBB) & Judge History */}
          <div className="space-y-6">
            {hasPenalty && activeParticipant && (
              <div className="bg-white border border-[#E4E0D9] rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0F2142]">
                  Pengurangan Nilai Pelanggaran (LBB)
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Peserta: <span className="font-semibold text-[#0F2142]">{activeParticipant.name}</span>
                </p>
                <PenaltyEditor
                  key={activeParticipant.id}
                  participant={activeParticipant}
                  disabled={!isAdmin}
                  onSave={handleSavePenalty}
                />
              </div>
            )}

            <div className="bg-white border border-[#E4E0D9] rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-[#0F2142] mb-3">
                Status Penilaian Juri
              </h3>
              <div className="space-y-2 max-h-96 overflow-y-auto scroll-clean">
                {compParticipants.map((p) => {
                  const judgeScores = scores.filter(
                    (s) => s.competitionId === competitionId && s.participantId === p.id
                  );
                  return (
                    <button
                      key={p.id}
                      onClick={() => loadDraftFor(p.id, activeJudgeId)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                        p.id === activeParticipantId
                          ? 'border-[#7B1124] bg-[#FDF6F7]'
                          : 'border-[#ECE9E2] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F2142] truncate">
                          #{p.drawNumber} {p.name}
                        </span>
                        <span className="font-mono text-[#6B7280] tabular-nums shrink-0">
                          {judgeScores.length}/{compJudges.length} juri
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: PESERTA & UNDIAN */}
      {tab === 'peserta' && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2142]">
                Data Peserta & Nomor Undian
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Daftar seluruh regu peserta cabang {comp.shortName}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() =>
                  exportParticipantsPDF(
                    settings,
                    comp.name,
                    compParticipants.map((p) => ({
                      drawNumber: p.drawNumber,
                      name: p.name,
                      className: p.className,
                      detail: p.members || '-',
                      coach: p.coachName || '-',
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F6F5F2] border border-[#E4E0D9] text-[#0F2142] rounded-lg hover:bg-[#ECE9E2] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak PDF
              </button>
              {isAdmin && (
                <>
                  <button
                    onClick={handleShuffleDraw}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#FBF4DE] text-[#8A6508] rounded-lg hover:bg-[#F5E6B8] cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Acak Undian
                  </button>
                  <button
                    onClick={openAddParticipant}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#7B1124] text-white rounded-lg hover:bg-[#630C1C] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Peserta
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 w-20 text-center">Undian</th>
                  <th className="py-3 px-4 text-left">Nama Peserta / Regu</th>
                  <th className="py-3 px-4 text-left">Kelas</th>
                  <th className="py-3 px-4 text-left">Anggota</th>
                  <th className="py-3 px-4 text-left">Pendamping</th>
                  {hasPenalty && <th className="py-3 px-4 text-right">Pengurangan</th>}
                  {isAdmin && <th className="py-3 px-4 text-right w-24">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {compParticipants.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#7B1124] tabular-nums">
                      #{p.drawNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2142]">{p.name}</td>
                    <td className="py-3 px-4 text-[#4B5563]">{p.className}</td>
                    <td className="py-3 px-4 text-xs text-[#4B5563] max-w-xs truncate">{p.members || '-'}</td>
                    <td className="py-3 px-4 text-xs text-[#4B5563]">{p.coachName || '-'}</td>
                    {hasPenalty && (
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#7B1124] tabular-nums">
                        {p.penaltyPoints > 0 ? `-${p.penaltyPoints}` : '0'}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditParticipant(p)}
                            className="p-1.5 rounded text-[#0F2142] hover:bg-[#E8EEF7] cursor-pointer"
                            aria-label="Ubah peserta"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 rounded text-[#7B1124] hover:bg-[#FBECEF] cursor-pointer"
                            aria-label="Hapus peserta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: FORMAT & JADWAL */}
      {tab === 'pengaturan' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E4E0D9] rounded-xl p-6">
            <h3 className="font-display text-base font-bold text-[#0F2142] mb-4">
              Komponen & Bobot Penilaian
            </h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E0D9] text-xs text-[#6B7280]">
                  <th className="py-2 text-left w-10">No</th>
                  <th className="py-2 text-left">Aspek Penilaian</th>
                  <th className="py-2 text-right w-20">Bobot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {compCriteria.map((c, idx) => (
                  <tr key={c.id}>
                    <td className="py-2.5 font-mono text-xs text-[#6B7280]">{idx + 1}</td>
                    <td className="py-2.5 text-[#0F2142]">{c.name}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[#7B1124] tabular-nums">
                      {c.weight}%
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-[#0F2142] font-bold">
                  <td className="py-2.5" colSpan={2}>Total Bobot</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#0F2142]">
                    {compCriteria.reduce((acc, c) => acc + c.weight, 0)}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-6">
            {isAdmin && (
              <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-[#0F2142]">
                  Status Pelaksanaan Lomba
                </h3>
                <div className="flex flex-wrap gap-2">
                  {(['belum_dimulai', 'berlangsung', 'selesai'] as CompetitionStatus[]).map((st) => (
                    <button
                      key={st}
                      onClick={() => handleStatusChange(st)}
                      className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        comp.status === st
                          ? 'bg-[#0F2142] text-white border-[#0F2142]'
                          : 'bg-white text-[#4B5563] border-[#D4CFC5] hover:bg-[#F6F5F2]'
                      }`}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 inline mr-1.5 ${comp.status === st ? 'text-[#DEB342]' : 'hidden'}`} />
                      {getCompStatusLabel(st)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-[#E4E0D9] rounded-xl p-6">
              <h3 className="font-display text-base font-bold text-[#0F2142] mb-3">
                Jadwal Cabang Ini
              </h3>
              {compSchedules.length === 0 ? (
                <p className="text-sm text-[#6B7280]">Belum ada jadwal khusus terdaftar.</p>
              ) : (
                <div className="divide-y divide-[#ECE9E2]">
                  {compSchedules.map((s) => (
                    <div key={s.id} className="py-2.5">
                      <p className="text-xs text-[#6B7280]">
                        {s.date} · {s.time} · {s.venue}
                      </p>
                      <p className="text-sm font-semibold text-[#0F2142]">{s.title}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Participant Create/Edit Modal */}
      {pModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form
            onSubmit={handleSaveParticipant}
            className="w-full max-w-lg bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F2142]">
              {editingP ? 'Ubah Data Peserta' : 'Tambah Peserta Baru'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#374151] mb-1">Nama Peserta / Regu</label>
                <input
                  required
                  value={pForm.name}
                  onChange={(e) => setPForm({ ...pForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">Asal Kelas</label>
                <input
                  required
                  value={pForm.className}
                  onChange={(e) => setPForm({ ...pForm, className: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#374151] mb-1">Nomor Undian</label>
                <input
                  type="number"
                  min={1}
                  value={pForm.drawNumber}
                  onChange={(e) => setPForm({ ...pForm, drawNumber: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#374151] mb-1">Daftar Anggota</label>
                <input
                  value={pForm.members}
                  onChange={(e) => setPForm({ ...pForm, members: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#374151] mb-1">Nama Pendamping / Pembina</label>
                <input
                  value={pForm.coachName}
                  onChange={(e) => setPForm({ ...pForm, coachName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
                />
              </div>
              {hasPenalty && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Pengurangan Poin</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={pForm.penaltyPoints}
                      onChange={(e) => setPForm({ ...pForm, penaltyPoints: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Keterangan Pelanggaran</label>
                    <input
                      value={pForm.penaltyNote}
                      onChange={(e) => setPForm({ ...pForm, penaltyNote: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPModalOpen(false)}
                className="px-4 py-2 text-sm text-[#374151] border border-[#D4CFC5] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Peserta?"
        description={`Yakin ingin menghapus ${deleteTarget?.name}? Tindakan ini tercatat pada log aktivitas.`}
        confirmLabel="Hapus"
        danger
        onConfirm={handleDeleteParticipant}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function PenaltyEditor({
  participant,
  disabled,
  onSave,
}: {
  participant: Participant;
  disabled: boolean;
  onSave: (p: Participant, pts: number, note: string) => void;
}) {
  const [pts, setPts] = useState(participant.penaltyPoints || 0);
  const [note, setNote] = useState(participant.penaltyNote || '');
  return (
    <div className="space-y-2.5">
      <div>
        <label className="block text-xs text-[#4B5563] mb-1">Poin Pengurangan</label>
        <input
          type="number"
          min={0}
          max={100}
          step="0.5"
          disabled={disabled}
          value={pts}
          onChange={(e) => setPts(Number(e.target.value) || 0)}
          className="w-full px-3 py-1.5 text-sm font-mono border border-[#D4CFC5] rounded-lg"
        />
      </div>
      <div>
        <label className="block text-xs text-[#4B5563] mb-1">Alasan Pelanggaran</label>
        <input
          disabled={disabled}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Contoh: melewati garis / lebih waktu"
          className="w-full px-3 py-1.5 text-sm border border-[#D4CFC5] rounded-lg"
        />
      </div>
      {!disabled && (
        <button
          onClick={() => onSave(participant, pts, note)}
          className="w-full py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer"
        >
          Simpan Pengurangan
        </button>
      )}
    </div>
  );
}
