import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Download,
  Heart,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  Vote,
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
import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type {
  SportsmanshipResult,
  VotingAuthMode,
} from '../types';
import {
  aggregateSportsmanshipByClass,
  calculateSportsmanshipAverage,
  resolveSpecialAwards,
  type SpecialAwardSummary,
} from '../utils/championship';
import {
  exportCertificatePDF,
  type CertificateTemplateType,
} from '../utils/exportUtils';

interface SpecialAwardsPageProps {
  publicOnly?: boolean;
}

type AwardsTab = 'penghargaan' | 'voting' | 'sportivitas';

const AWARD_TEMPLATE_MAP: Record<SpecialAwardSummary['key'], CertificateTemplateType> = {
  general1: 'Juara Umum 1',
  general2: 'Juara Umum 2',
  general3: 'Juara Umum 3',
  bestArt: 'Kelas Terbaik Bidang Seni',
  bestSport: 'Kelas Terbaik Bidang Olahraga',
  mostSporty: 'Kelas Paling Sportif',
  favorite: 'Kelas Terfavorit',
};

const AWARD_SETTING_FIELD: Record<SpecialAwardSummary['key'], string> = {
  general1: 'awardGeneral1Enabled',
  general2: 'awardGeneral2Enabled',
  general3: 'awardGeneral3Enabled',
  bestArt: 'awardBestArtEnabled',
  bestSport: 'awardBestSportEnabled',
  mostSporty: 'awardMostSportyEnabled',
  favorite: 'awardFavoriteEnabled',
};

const SPORTSMANSHIP_ASPECTS = [
  { key: 'compliance' as const, label: 'Kepatuhan Peraturan', desc: 'Menaati tata tertib & jadwal lomba.' },
  { key: 'respectOpponent' as const, label: 'Menghormati Lawan', desc: 'Sikap sportif, ramah, & tidak mengejek lawan.' },
  { key: 'respectOfficials' as const, label: 'Menghormati Juri & Panitia', desc: 'Menerima keputusan juri dan arahan panitia.' },
  { key: 'honesty' as const, label: 'Kejujuran', desc: 'Bermain jujur tanpa manipulasi peserta/skor.' },
  { key: 'orderCleanliness' as const, label: 'Ketertiban & Kebersihan', desc: 'Menjaga barisan, area duduk, dan kebersihan.' },
];

function generateAccessCode(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function downloadCodesCsv(codes: Array<{ id: string; label?: string; isUsed: boolean; usedAt?: string }>) {
  const esc = (v: string) => (v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [
    ['Kode Voting', 'Keterangan', 'Status', 'Waktu Dipakai'].join(','),
    ...codes.map((c) =>
      [esc(c.id), esc(c.label || ''), c.isUsed ? 'Sudah Dipakai' : 'Tersedia', esc(c.usedAt || '')].join(',')
    ),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Kode-Voting-Kelas-Terfavorit-HUT40.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function SpecialAwardsPage({ publicOnly = false }: SpecialAwardsPageProps) {
  const {
    user,
    profile,
    isAdmin,
    isSportsmanshipEvaluatorUser,
    settings,
    classes,
    winners,
    usersList,
    sportsmanshipEvaluators,
    sportsmanshipScores,
    sportsmanshipResults,
    votingConfig,
    voteTallies,
    voteAccessCodes,
    loginWithGoogle,
    refreshV5Data,
    logActivity,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<AwardsTab>('penghargaan');
  const [busy, setBusy] = useState(false);

  // Voting state
  const [selectedVoteClassId, setSelectedVoteClassId] = useState('');
  const [voteAuthChoice, setVoteAuthChoice] = useState<'login' | 'code'>('login');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [hasLoginVoted, setHasLoginVoted] = useState(false);
  const [loginVotedClass, setLoginVotedClass] = useState('');
  const [checkingVote, setCheckingVote] = useState(false);

  // Admin voting config form
  const [vcTitle, setVcTitle] = useState(votingConfig.title || '');
  const [vcDesc, setVcDesc] = useState(votingConfig.description || '');
  const [vcStart, setVcStart] = useState(votingConfig.startAt || '');
  const [vcEnd, setVcEnd] = useState(votingConfig.endAt || '');
  const [vcMode, setVcMode] = useState<VotingAuthMode>(votingConfig.authMode || 'both');
  const [vcShowLive, setVcShowLive] = useState<boolean>(votingConfig.showLiveResults !== false);
  const [codeCount, setCodeCount] = useState(10);
  const [codePrefix, setCodePrefix] = useState('HUT40-');
  const [codeLabel, setCodeLabel] = useState('Siswa / Pengunjung');

  // Sportsmanship evaluator form
  const [spClassId, setSpClassId] = useState(classes[0]?.id || '');
  const [spCompliance, setSpCompliance] = useState(85);
  const [spRespectOpp, setSpRespectOpp] = useState(85);
  const [spRespectOff, setSpRespectOff] = useState(85);
  const [spHonesty, setSpHonesty] = useState(85);
  const [spOrder, setSpOrder] = useState(85);
  const [spNotes, setSpNotes] = useState('');
  const [selectedEvalUid, setSelectedEvalUid] = useState('');
  const [evalRoleLabel, setEvalRoleLabel] = useState('Panitia Disiplin / Juri');

  useEffect(() => {
    setVcTitle(votingConfig.title || '');
    setVcDesc(votingConfig.description || '');
    setVcStart(votingConfig.startAt || '');
    setVcEnd(votingConfig.endAt || '');
    setVcMode(votingConfig.authMode || 'both');
    setVcShowLive(votingConfig.showLiveResults !== false);
    if (votingConfig.authMode === 'code') setVoteAuthChoice('code');
    if (votingConfig.authMode === 'login') setVoteAuthChoice('login');
  }, [votingConfig]);

  useEffect(() => {
    if (!spClassId && classes.length > 0) setSpClassId(classes[0].id);
  }, [classes, spClassId]);

  // Check whether current logged-in user already cast a ballot via login mode
  useEffect(() => {
    let mounted = true;
    const check = async () => {
      if (!user) {
        if (mounted) {
          setHasLoginVoted(false);
          setLoginVotedClass('');
        }
        return;
      }
      setCheckingVote(true);
      try {
        const snap = await getDoc(doc(db, 'favoriteVotes', user.uid));
        if (mounted) {
          if (snap.exists()) {
            setHasLoginVoted(true);
            setLoginVotedClass(String(snap.data().className || ''));
          } else {
            setHasLoginVoted(false);
            setLoginVotedClass('');
          }
        }
      } catch {
        if (mounted) setHasLoginVoted(false);
      } finally {
        if (mounted) setCheckingVote(false);
      }
    };
    check();
    return () => {
      mounted = false;
    };
  }, [user]);

  // Hydrate sportsmanship form when changing selected class
  useEffect(() => {
    if (!user || !spClassId) return;
    const existing = sportsmanshipScores.find(
      (s) => s.classId === spClassId && s.evaluatorUid === user.uid
    );
    if (existing) {
      setSpCompliance(existing.compliance);
      setSpRespectOpp(existing.respectOpponent);
      setSpRespectOff(existing.respectOfficials);
      setSpHonesty(existing.honesty);
      setSpOrder(existing.orderCleanliness);
      setSpNotes(existing.notes || '');
    } else {
      setSpCompliance(85);
      setSpRespectOpp(85);
      setSpRespectOff(85);
      setSpHonesty(85);
      setSpOrder(85);
      setSpNotes('');
    }
  }, [spClassId, user, sportsmanshipScores]);

  const awards = useMemo(
    () =>
      resolveSpecialAwards({
        settings,
        classes,
        winners,
        sportsmanshipResults,
        voteTallies,
        votingLocked: Boolean(votingConfig.isLocked),
      }),
    [settings, classes, winners, sportsmanshipResults, voteTallies, votingConfig.isLocked]
  );

  const liveSportsmanshipAgg = useMemo(
    () => aggregateSportsmanshipByClass(classes, sportsmanshipScores),
    [classes, sportsmanshipScores]
  );

  const sortedTallies = useMemo(
    () => [...voteTallies].sort((a, b) => b.count - a.count),
    [voteTallies]
  );
  const totalVotesCast = useMemo(
    () => sortedTallies.reduce((sum, item) => sum + (item.count || 0), 0),
    [sortedTallies]
  );

  const canEvaluateSportsmanship = !publicOnly && (isAdmin || isSportsmanshipEvaluatorUser);
  const canEditVotingAdmin = !publicOnly && isAdmin;
  const visibleAwards = publicOnly ? awards.filter((a) => a.enabled) : awards;

  // Voting open check including optional date range
  const votingPeriodState = useMemo(() => {
    if (votingConfig.isLocked) return { open: false, label: 'Ditutup & Dikunci Final' };
    if (!votingConfig.isOpen) return { open: false, label: 'Belum Dibuka Panitia' };
    const now = Date.now();
    if (votingConfig.startAt) {
      const startMs = Date.parse(votingConfig.startAt);
      if (!Number.isNaN(startMs) && now < startMs) {
        return { open: false, label: 'Menunggu Waktu Mulai' };
      }
    }
    if (votingConfig.endAt) {
      const endMs = Date.parse(votingConfig.endAt);
      if (!Number.isNaN(endMs) && now > endMs) {
        return { open: false, label: 'Periode Voting Berakhir' };
      }
    }
    return { open: true, label: 'Voting Sedang Dibuka' };
  }, [votingConfig]);

  // --- ADMIN: Special awards toggle & winner override ---
  const toggleAwardEnabled = async (award: SpecialAwardSummary) => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      const field = AWARD_SETTING_FIELD[award.key];
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', [field]: !award.enabled, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity(
        'TOGGLE_AWARD',
        'settings',
        'main',
        `Mengubah status kategori "${award.title}" menjadi ${!award.enabled ? 'Aktif' : 'Nonaktif'}.`
      );
      showToast(`Kategori "${award.title}" ${!award.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setBusy(false);
    }
  };

  const handleSetManualAwardWinner = async (
    field: 'sportsmanshipWinnerClassId' | 'favoriteWinnerClassId',
    classId: string,
    label: string
  ) => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', [field]: classId, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity('SET_AWARD_WINNER', 'settings', 'main', `Menetapkan pemenang ${label}: ${classId || 'otomatis'}.`);
      showToast(`Pemenang ${label} berhasil diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setBusy(false);
    }
  };

  const handleExportAwardCert = async (award: SpecialAwardSummary) => {
    if (!award.winnerName || award.winnerName === '-') {
      showToast('Belum ada kelas pemenang untuk kategori ini.', 'error');
      return;
    }
    setBusy(true);
    try {
      await exportCertificatePDF(settings, {
        winnerName: `Kelas ${award.winnerName}`,
        awardLabel: award.title,
        competitionName: award.subtitle,
        template: AWARD_TEMPLATE_MAP[award.key],
      });
      showToast(`Piagam ${award.title} berhasil diunduh.`);
    } catch (err) {
      console.error(err);
      showToast('Gagal mengunduh piagam PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // --- ADMIN: Voting config & tally sync ---
  const syncVoteTallies = async (silent = false) => {
    if (!isAdmin) return;
    if (!silent) setBusy(true);
    try {
      const existingIds = new Set(voteTallies.map((t) => t.classId));
      const missing = classes.filter((c) => !existingIds.has(c.id));
      if (missing.length === 0) {
        if (!silent) showToast('Seluruh kelas sudah terdaftar pada tabel voting.');
        return;
      }
      const batch = writeBatch(db);
      for (const cls of missing) {
        batch.set(doc(db, 'voteTallies', cls.id), {
          id: cls.id,
          classId: cls.id,
          className: cls.name,
          count: 0,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await logActivity('SYNC_VOTE_TALLIES', 'voteTallies', 'all', `Menambahkan ${missing.length} dokumen tally kelas untuk voting.`);
      await refreshV5Data();
      if (!silent) showToast(`${missing.length} kelas disinkronkan ke sistem voting.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'voteTallies');
    } finally {
      if (!silent) setBusy(false);
    }
  };

  const handleSaveVotingConfig = async (overrides?: Partial<{ isOpen: boolean; isLocked: boolean }>) => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await syncVoteTallies(true);
      const nextIsOpen = overrides?.isOpen ?? votingConfig.isOpen;
      const nextIsLocked = overrides?.isLocked ?? votingConfig.isLocked;
      await setDoc(doc(db, 'votingConfig', 'main'), {
        id: 'main',
        title: (vcTitle.trim() || 'Voting Kelas Terfavorit HUT ke-40').slice(0, 160),
        description: vcDesc.trim().slice(0, 400),
        startAt: vcStart.trim(),
        endAt: vcEnd.trim(),
        isOpen: nextIsLocked ? false : Boolean(nextIsOpen),
        isLocked: Boolean(nextIsLocked),
        authMode: vcMode,
        showLiveResults: Boolean(vcShowLive),
        updatedAt: serverTimestamp(),
      });
      await logActivity(
        'UPDATE_VOTING_CONFIG',
        'votingConfig',
        'main',
        `Voting: buka=${String(nextIsLocked ? false : nextIsOpen)}, kunci=${String(nextIsLocked)}, mode=${vcMode}.`
      );
      await refreshV5Data();
      showToast('Pengaturan voting berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'votingConfig/main');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateCodes = async () => {
    if (!isAdmin) return;
    const qty = Math.min(100, Math.max(1, Math.floor(Number(codeCount) || 10)));
    setBusy(true);
    try {
      const batch = writeBatch(db);
      const created: string[] = [];
      const existing = new Set(voteAccessCodes.map((c) => c.id));
      const cleanPrefix = codePrefix.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 10);
      for (let i = 0; i < qty; i++) {
        let code = `${cleanPrefix}${generateAccessCode(6)}`.slice(0, 40);
        while (existing.has(code)) {
          code = `${cleanPrefix}${generateAccessCode(6)}`.slice(0, 40);
        }
        existing.add(code);
        created.push(code);
        batch.set(doc(db, 'voteAccessCodes', code), {
          id: code,
          label: (codeLabel.trim() || 'Pemilih').slice(0, 80),
          isUsed: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await logActivity('GENERATE_VOTE_CODES', 'voteAccessCodes', 'batch', `Membuat ${created.length} kode unik voting sekali pakai.`);
      await refreshV5Data();
      showToast(`${created.length} kode voting unik berhasil dibuat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'voteAccessCodes');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUnusedCode = async (codeId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'voteAccessCodes', codeId));
      await refreshV5Data();
      showToast(`Kode ${codeId} dihapus.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `voteAccessCodes/${codeId}`);
    }
  };

  // --- PUBLIC: Atomic cast ballot (runTransaction matches Firestore rules atomicity) ---
  const handleCastVote = async () => {
    if (!votingPeriodState.open) {
      showToast(`Voting tidak aktif: ${votingPeriodState.label}.`, 'error');
      return;
    }
    const targetClass = classes.find((c) => c.id === selectedVoteClassId);
    if (!targetClass) {
      showToast('Pilih salah satu kelas favorit Anda terlebih dahulu.', 'error');
      return;
    }

    const mode: 'login' | 'code' =
      votingConfig.authMode === 'login'
        ? 'login'
        : votingConfig.authMode === 'code'
        ? 'code'
        : voteAuthChoice;

    if (mode === 'login') {
      if (!user) {
        showToast('Silakan masuk dengan akun Google terlebih dahulu untuk memilih.', 'error');
        return;
      }
      if (hasLoginVoted) {
        showToast('Akun Google ini sudah pernah memberikan suara.', 'error');
        return;
      }
    }

    const normalizedCode = accessCodeInput.trim().toUpperCase();
    if (mode === 'code') {
      if (normalizedCode.length < 4) {
        showToast('Masukkan kode unik voting yang valid.', 'error');
        return;
      }
    }

    setBusy(true);
    try {
      const voteId = mode === 'login' ? user!.uid : `code_${normalizedCode}`;
      const tallyRef = doc(db, 'voteTallies', targetClass.id);
      const ballotRef = doc(db, 'favoriteVotes', voteId);
      const codeRef = mode === 'code' ? doc(db, 'voteAccessCodes', normalizedCode) : null;

      await runTransaction(db, async (tx) => {
        const tallySnap = await tx.get(tallyRef);
        if (!tallySnap.exists()) {
          throw new Error('Daftar perolehan kelas belum disinkronkan oleh panitia.');
        }
        const existingBallot = await tx.get(ballotRef);
        if (existingBallot.exists()) {
          throw new Error(
            mode === 'login'
              ? 'Akun ini sudah menggunakan hak pilih.'
              : 'Kode voting ini sudah pernah digunakan.'
          );
        }

        if (codeRef) {
          const codeSnap = await tx.get(codeRef);
          if (!codeSnap.exists()) {
            throw new Error('Kode voting tidak ditemukan. Periksa kembali penulisan kode.');
          }
          if (codeSnap.data().isUsed) {
            throw new Error('Kode voting ini sudah pernah digunakan.');
          }
          tx.update(codeRef, {
            isUsed: true,
            usedByKey: voteId,
            usedAt: new Date().toISOString(),
            updatedAt: serverTimestamp(),
          });
        }

        const currentCount = Number(tallySnap.data().count || 0);
        tx.set(
          ballotRef,
          mode === 'login'
            ? {
                id: voteId,
                classId: targetClass.id,
                className: targetClass.name,
                authMethod: 'login',
                voterUid: user!.uid,
                createdAt: serverTimestamp(),
              }
            : {
                id: voteId,
                classId: targetClass.id,
                className: targetClass.name,
                authMethod: 'code',
                accessCode: normalizedCode,
                createdAt: serverTimestamp(),
              }
        );

        tx.update(tallyRef, {
          count: currentCount + 1,
          lastVoteKey: voteId,
          updatedAt: serverTimestamp(),
        });
      });

      if (mode === 'login') {
        setHasLoginVoted(true);
        setLoginVotedClass(targetClass.name);
      } else {
        setAccessCodeInput('');
      }
      await refreshV5Data();
      showToast(`Terima kasih! Suara Anda untuk Kelas ${targetClass.name} telah tercatat.`);
    } catch (err) {
      const msg = (err as { message?: string })?.message || '';
      if (
        msg.includes('sudah') ||
        msg.includes('tidak ditemukan') ||
        msg.includes('disinkronkan')
      ) {
        showToast(msg, 'error');
      } else {
        showToast('Suara gagal disimpan. Pastikan voting masih dibuka dan akun/kode belum digunakan.', 'error');
        console.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  // --- SPORTSMANSHIP: Evaluators & scoring ---
  const currentSpAvg = calculateSportsmanshipAverage({
    compliance: spCompliance,
    respectOpponent: spRespectOpp,
    respectOfficials: spRespectOff,
    honesty: spHonesty,
    orderCleanliness: spOrder,
  });

  const handleSaveSportsmanshipScore = async () => {
    if (!user || !canEvaluateSportsmanship) return;
    if (settings.sportsmanshipLocked && !isAdmin) {
      showToast('Penilaian sportivitas sudah dikunci oleh Super Admin.', 'error');
      return;
    }
    const cls = classes.find((c) => c.id === spClassId);
    if (!cls) return;

    setBusy(true);
    try {
      const scoreId = `${cls.id}__${user.uid}`;
      const existing = sportsmanshipScores.find((s) => s.id === scoreId);
      const clamp = (n: number) => Math.min(100, Math.max(1, Math.round(Number(n) || 1)));
      const payloadValues = {
        compliance: clamp(spCompliance),
        respectOpponent: clamp(spRespectOpp),
        respectOfficials: clamp(spRespectOff),
        honesty: clamp(spHonesty),
        orderCleanliness: clamp(spOrder),
      };
      const avg = calculateSportsmanshipAverage(payloadValues);

      if (existing) {
        await setDoc(
          doc(db, 'sportsmanshipScores', scoreId),
          {
            ...payloadValues,
            average: avg,
            notes: spNotes.trim().slice(0, 400),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        const newDoc: Record<string, unknown> = {
          id: scoreId,
          classId: cls.id,
          className: cls.name,
          evaluatorUid: user.uid,
          evaluatorName: (profile?.displayName || user.displayName || 'Penilai Sportivitas').slice(0, 120),
          ...payloadValues,
          average: avg,
          notes: spNotes.trim().slice(0, 400),
          isLocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'sportsmanshipScores', scoreId), newDoc);
      }

      await logActivity(
        'SCORE_SPORTSMANSHIP',
        'sportsmanshipScores',
        scoreId,
        `Nilai sportivitas Kelas ${cls.name}: ${avg.toFixed(2)}.`
      );
      await refreshV5Data();
      showToast(`Penilaian sportivitas Kelas ${cls.name} tersimpan (${avg.toFixed(2)}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sportsmanshipScores');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignEvaluator = async () => {
    if (!isAdmin || !selectedEvalUid) return;
    const u = usersList.find((x) => x.uid === selectedEvalUid);
    if (!u) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'sportsmanshipEvaluators', u.uid), {
        id: u.uid,
        name: u.displayName.slice(0, 120),
        roleLabel: (evalRoleLabel.trim() || 'Penilai Sportivitas').slice(0, 80),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('ASSIGN_SPORTSMANSHIP_EVAL', 'sportsmanshipEvaluators', u.uid, `Menunjuk ${u.displayName} sebagai penilai sportivitas.`);
      await refreshV5Data();
      showToast(`${u.displayName} ditunjuk sebagai penilai sportivitas.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sportsmanshipEvaluators');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEvaluator = async (evId: string, currentActive: boolean, name: string) => {
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'sportsmanshipEvaluators', evId),
        { isActive: !currentActive, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await refreshV5Data();
      showToast(`Status penilai ${name} diubah menjadi ${!currentActive ? 'Aktif' : 'Nonaktif'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sportsmanshipEvaluators/${evId}`);
    }
  };

  const handleRatifySportsmanship = async () => {
    if (!isAdmin) return;
    if (liveSportsmanshipAgg.length === 0) {
      showToast('Belum ada nilai sportivitas yang masuk untuk disahkan.', 'error');
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const r of liveSportsmanshipAgg) {
        const docData: SportsmanshipResult = { ...r, isOfficial: true };
        batch.set(doc(db, 'sportsmanshipResults', r.classId), {
          ...docData,
          updatedAt: serverTimestamp(),
        });
      }
      const winner = liveSportsmanshipAgg[0];
      batch.set(
        doc(db, 'settings', 'main'),
        {
          id: 'main',
          sportsmanshipPublished: true,
          sportsmanshipWinnerClassId: settings.sportsmanshipWinnerClassId || winner.classId,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await batch.commit();
      await logActivity(
        'RATIFY_SPORTSMANSHIP',
        'sportsmanshipResults',
        'all',
        `Mengesahkan ${liveSportsmanshipAgg.length} hasil sportivitas resmi. Tertinggi: ${winner.className} (${winner.finalScore.toFixed(2)}).`
      );
      await refreshV5Data();
      showToast(`Hasil sportivitas (${liveSportsmanshipAgg.length} kelas) resmi disahkan & dipublikasikan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sportsmanshipResults');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSportsmanshipLock = async () => {
    if (!isAdmin) return;
    const next = !settings.sportsmanshipLocked;
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', sportsmanshipLocked: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity('LOCK_SPORTSMANSHIP', 'settings', 'main', `Penilaian sportivitas ${next ? 'DIKUNCI' : 'DIBUKA'}.`);
      showToast(`Penilaian sportivitas ${next ? 'dikunci' : 'dibuka kembali'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    }
  };

  const showLiveChart = canEditVotingAdmin || votingConfig.showLiveResults || votingConfig.isLocked;
  const chartVotes = sortedTallies.slice(0, 12).map((t) => ({ name: t.className, suara: t.count }));
  const usedCodesCount = voteAccessCodes.filter((c) => c.isUsed).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
              <Sparkles className="h-4 w-4 text-[#C8961E]" />
              Penghargaan Khusus · Voting · Sportivitas
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-[#0F2142]">
              {publicOnly
                ? 'Penghargaan Khusus & Voting Kelas Terfavorit'
                : 'Manajemen Penghargaan Khusus, Voting & Sportivitas'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              7 kategori penghargaan resmi HUT ke-40. Voting Kelas Terfavorit sepenuhnya <strong>terpisah dari poin Juara Umum</strong>.
            </p>
          </div>
          {!publicOnly && (
            <button
              onClick={() => refreshV5Data()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Muat Ulang
            </button>
          )}
        </div>

        {/* Sub-navigation */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
          {[
            { id: 'penghargaan' as const, label: '7 Penghargaan Khusus', icon: Award },
            { id: 'voting' as const, label: 'Voting Kelas Terfavorit', icon: Vote },
            { id: 'sportivitas' as const, label: 'Penilaian Sportivitas', icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#7B1124] text-white'
                    : 'border border-slate-200 bg-[#F6F5F2] text-[#0F2142] hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: 7 SPECIAL AWARDS */}
      {tab === 'penghargaan' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleAwards.map((award) => (
            <div
              key={award.key}
              className={`rounded-2xl border bg-white p-5 flex flex-col justify-between gap-4 transition ${
                award.enabled ? 'border-[#E4E0D9]' : 'border-dashed border-slate-300 opacity-65'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7B1124]">
                    {award.isOfficial ? 'Resmi Disahkan' : 'Menunggu Pengesahan'}
                    {award.isTie && <span className="ml-1.5 text-amber-700">· Seri</span>}
                  </div>
                  {!publicOnly && isAdmin && (
                    <button
                      onClick={() => toggleAwardEnabled(award)}
                      disabled={busy}
                      className="text-[11px] font-semibold text-slate-600 hover:text-[#0F2142] underline cursor-pointer shrink-0"
                    >
                      {award.enabled ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  )}
                </div>

                <h3 className="font-display text-base font-bold text-[#0F2142]">{award.title}</h3>
                <p className="text-xs text-slate-500">{award.subtitle}</p>

                <div className="rounded-xl bg-[#F6F5F2] px-4 py-3 border border-[#EAE6DE]">
                  <p className="text-[11px] text-slate-500">Peraih Saat Ini</p>
                  <p className="mt-0.5 font-display text-xl font-bold text-[#0F2142]">
                    {award.winnerName !== '-' ? `Kelas ${award.winnerName}` : 'Belum Ditetapkan'}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#7B1124]">{award.metricLabel}</p>
                </div>
              </div>

              <div className="space-y-2">
                {!publicOnly && isAdmin && award.key === 'mostSporty' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Penetapan Resmi (Opsional Override)
                    </span>
                    <select
                      value={settings.sportsmanshipWinnerClassId || ''}
                      onChange={(e) =>
                        handleSetManualAwardWinner('sportsmanshipWinnerClassId', e.target.value, 'Kelas Paling Sportif')
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Otomatis (Skor Sportivitas Tertinggi)</option>
                      {sportsmanshipResults.map((r) => (
                        <option key={r.classId} value={r.classId}>
                          {r.className} ({r.finalScore.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {!publicOnly && isAdmin && award.key === 'favorite' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Penetapan Resmi (Jika Seri / Final)
                    </span>
                    <select
                      value={settings.favoriteWinnerClassId || ''}
                      onChange={(e) =>
                        handleSetManualAwardWinner('favoriteWinnerClassId', e.target.value, 'Kelas Terfavorit')
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Otomatis (Suara Terbanyak Saat Terkunci)</option>
                      {sortedTallies.map((t) => (
                        <option key={t.classId} value={t.classId}>
                          {t.className} ({t.count} suara)
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {award.winnerName !== '-' && (award.isOfficial || (!publicOnly && isAdmin)) && (
                  <button
                    onClick={() => handleExportAwardCert(award)}
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C8961E]/60 bg-[#FBF4DE] px-3 py-2 text-xs font-bold text-[#0F2142] hover:bg-[#F5E7BA] cursor-pointer disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5 text-[#7B1124]" />
                    Unduh Piagam PDF
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: FAVORITE CLASS VOTING */}
      {tab === 'voting' && (
        <div className="space-y-6">
          {/* Separation Banner */}
          <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4 shrink-0 text-[#7B1124]" />
              <span>
                <strong>Terpisah dari poin Juara Umum:</strong> Jumlah suara voting hanya menentukan penghargaan <strong>Kelas Terfavorit</strong> dan tidak menambah poin klasemen utama.
              </span>
            </div>
            <span className="font-mono font-bold uppercase text-[#0F2142] shrink-0">
              {votingPeriodState.label}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Voter Box */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-4">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F2142]">
                    {votingConfig.title || 'Voting Kelas Terfavorit HUT ke-40'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {votingConfig.description || 'Berikan 1 suara untuk kelas favorit Anda.'}
                  </p>
                  {(votingConfig.startAt || votingConfig.endAt) && (
                    <p className="mt-2 font-mono text-[11px] text-slate-500">
                      Periode: {votingConfig.startAt || '-'} s/d {votingConfig.endAt || '-'}
                    </p>
                  )}
                </div>

                {/* Auth Mode Switcher if both */}
                {votingConfig.authMode === 'both' && (
                  <div className="flex gap-1 rounded-lg bg-[#EAE7E0] p-1">
                    <button
                      onClick={() => setVoteAuthChoice('login')}
                      className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                        voteAuthChoice === 'login'
                          ? 'bg-white text-[#0F2142] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Akun Google
                    </button>
                    <button
                      onClick={() => setVoteAuthChoice('code')}
                      className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                        voteAuthChoice === 'code'
                          ? 'bg-white text-[#0F2142] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Kode Unik
                    </button>
                  </div>
                )}

                {/* Login status / Code input */}
                {(votingConfig.authMode === 'login' ||
                  (votingConfig.authMode === 'both' && voteAuthChoice === 'login')) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                    {!user ? (
                      <>
                        <p className="text-slate-600">
                          Satu akun Google hanya dapat memberikan <strong>1 suara</strong>.
                        </p>
                        <button
                          onClick={loginWithGoogle}
                          className="w-full rounded-lg bg-[#0F2142] px-3 py-2 font-semibold text-white hover:bg-[#193363] cursor-pointer"
                        >
                          Masuk dengan Google untuk Memilih
                        </button>
                      </>
                    ) : checkingVote ? (
                      <p className="text-slate-500">Memeriksa status hak pilih...</p>
                    ) : hasLoginVoted ? (
                      <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          Anda sudah memilih{loginVotedClass ? ` Kelas ${loginVotedClass}` : ''}. Terima kasih!
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-700">
                        <UserCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span className="truncate">
                          Siap memilih sebagai <strong>{user.email || user.displayName}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {(votingConfig.authMode === 'code' ||
                  (votingConfig.authMode === 'both' && voteAuthChoice === 'code')) && (
                  <label className="block space-y-1">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <KeyRound className="h-3.5 w-3.5 text-[#C8961E]" />
                      Kode Unik Voting (Sekali Pakai)
                    </span>
                    <input
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: HUT40-ABCD12"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase outline-none focus:border-[#0F2142]"
                    />
                  </label>
                )}

                {/* Class Selector */}
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Pilih Kelas Favorit (23 Kelas)</span>
                  <select
                    value={selectedVoteClassId}
                    onChange={(e) => setSelectedVoteClassId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-[#0F2142]"
                  >
                    <option value="">-- Pilih Kelas --</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kelas {c.name} (Wali: {c.homeroomTeacher})
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  onClick={handleCastVote}
                  disabled={
                    busy ||
                    !votingPeriodState.open ||
                    ((votingConfig.authMode === 'login' ||
                      (votingConfig.authMode === 'both' && voteAuthChoice === 'login')) &&
                      (!user || hasLoginVoted))
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#620D1D] cursor-pointer disabled:opacity-50"
                >
                  <Vote className="h-4 w-4" />
                  {busy ? 'Mengirim Suara...' : 'Kirim Suara Sekarang'}
                </button>
              </div>
            </div>

            {/* Live Voting Chart & Leaderboard */}
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0F2142]">
                      Hasil Voting Kelas Terfavorit
                    </h3>
                    <p className="text-xs text-slate-500">
                      Total suara sah tercatat: <strong className="font-mono text-[#0F2142]">{totalVotesCast}</strong> suara
                    </p>
                  </div>
                  {votingConfig.isLocked && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <Lock className="h-3.5 w-3.5" />
                      Hasil Akhir Dikunci
                    </span>
                  )}
                </div>

                {!showLiveChart ? (
                  <div className="rounded-xl bg-slate-50 p-10 text-center text-xs text-slate-500">
                    Hasil sementara disembunyikan oleh panitia hingga voting selesai dan dikunci.
                  </div>
                ) : chartVotes.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 p-10 text-center text-xs text-slate-500">
                    Belum ada data kelas pada papan voting. Admin perlu menekan <strong>Sinkronkan 23 Kelas Voting</strong>.
                  </div>
                ) : (
                  <>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartVotes} margin={{ top: 8, right: 8, left: -18, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DE" />
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#334155' }} />
                          <Tooltip />
                          <Bar dataKey="suara" name="Suara" radius={[6, 6, 0, 0]}>
                            {chartVotes.map((_, idx) => (
                              <Cell
                                key={idx}
                                fill={idx === 0 ? '#7B1124' : idx === 1 ? '#C8961E' : '#0F2142'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {sortedTallies.map((t, idx) => {
                        const pct = totalVotesCast > 0 ? Math.round((t.count / totalVotesCast) * 100) : 0;
                        return (
                          <div key={t.id} className="flex items-center justify-between px-4 py-2 text-xs">
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold text-slate-400 w-5">{idx + 1}</span>
                              <span className="font-bold text-[#0F2142]">Kelas {t.className}</span>
                            </div>
                            <div className="flex items-center gap-3 font-mono tabular-nums">
                              <span className="text-slate-500">{pct}%</span>
                              <span className="font-bold text-[#7B1124]">{t.count} suara</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* ADMIN CONTROLS FOR VOTING */}
          {canEditVotingAdmin && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0F2142]">
                  Pengaturan Voting (Super Admin)
                </h3>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Judul Voting</span>
                  <input
                    value={vcTitle}
                    onChange={(e) => setVcTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Deskripsi</span>
                  <textarea
                    rows={2}
                    value={vcDesc}
                    onChange={(e) => setVcDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Mulai (Opsional)</span>
                    <input
                      type="datetime-local"
                      value={vcStart}
                      onChange={(e) => setVcStart(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Selesai (Opsional)</span>
                    <input
                      type="datetime-local"
                      value={vcEnd}
                      onChange={(e) => setVcEnd(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3 items-center">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Mode Verifikasi</span>
                    <select
                      value={vcMode}
                      onChange={(e) => setVcMode(e.target.value as VotingAuthMode)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="both">Login Google & Kode Unik</option>
                      <option value="login">Hanya Login Google</option>
                      <option value="code">Hanya Kode Unik</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-2 pt-4 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vcShowLive}
                      onChange={(e) => setVcShowLive(e.target.checked)}
                    />
                    Tampilkan hasil live ke publik
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    onClick={() => handleSaveVotingConfig()}
                    disabled={busy}
                    className="rounded-lg bg-[#0F2142] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer disabled:opacity-50"
                  >
                    Simpan Pengaturan
                  </button>
                  <button
                    onClick={() => syncVoteTallies(false)}
                    disabled={busy}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    Sinkronkan 23 Kelas Voting
                  </button>
                  <button
                    onClick={() =>
                      handleSaveVotingConfig({ isOpen: !votingConfig.isOpen, isLocked: false })
                    }
                    disabled={busy}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                      votingConfig.isOpen ? 'bg-amber-700 hover:bg-amber-800' : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    {votingConfig.isOpen ? 'Tutup Voting' : 'Buka Voting'}
                  </button>
                  <button
                    onClick={() =>
                      handleSaveVotingConfig({ isOpen: false, isLocked: !votingConfig.isLocked })
                    }
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#7B1124] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#620D1D] cursor-pointer disabled:opacity-50"
                  >
                    {votingConfig.isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {votingConfig.isLocked ? 'Buka Kunci Hasil' : 'Kunci Hasil Akhir'}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#0F2142]">
                      Kode Unik Voting Sekali Pakai
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Total {voteAccessCodes.length} kode · Terpakai {usedCodesCount} · Tersedia {voteAccessCodes.length - usedCodesCount}
                    </p>
                  </div>
                  {voteAccessCodes.length > 0 && (
                    <button
                      onClick={() => downloadCodesCsv(voteAccessCodes)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={codeCount}
                    onChange={(e) => setCodeCount(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    placeholder="Jumlah"
                  />
                  <input
                    value={codePrefix}
                    onChange={(e) => setCodePrefix(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase"
                    placeholder="Prefix"
                  />
                  <input
                    value={codeLabel}
                    onChange={(e) => setCodeLabel(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    placeholder="Label"
                  />
                </div>
                <button
                  onClick={handleGenerateCodes}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Buat Kode Voting Baru
                </button>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {voteAccessCodes.slice(0, 60).map((c) => (
                    <div key={c.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-[#0F2142]">{c.id}</span>
                        <span className={c.isUsed ? 'text-slate-400' : 'text-emerald-700 font-semibold'}>
                          {c.isUsed ? 'Terpakai' : 'Tersedia'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(c.id);
                            showToast(`Kode ${c.id} disalin.`);
                          }}
                          className="p-1 text-slate-500 hover:text-[#0F2142] cursor-pointer"
                          title="Salin kode"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {!c.isUsed && (
                          <button
                            onClick={() => handleDeleteUnusedCode(c.id)}
                            className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                            title="Hapus kode"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {voteAccessCodes.length === 0 && (
                    <p className="p-4 text-center text-xs text-slate-500">Belum ada kode unik yang dibuat.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SPORTSMANSHIP ASSESSMENT */}
      {tab === 'sportivitas' && (
        <div className="space-y-6">
          {canEvaluateSportsmanship && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0F2142]">
                      Formulir Penilaian Sportivitas (Skala 1–100)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Hanya panitia/juri yang ditunjuk Super Admin yang dapat menilai.
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Rata-rata</p>
                    <p className="font-mono text-2xl font-bold tabular-nums text-[#7B1124]">
                      {currentSpAvg.toFixed(2)}
                    </p>
                  </div>
                </div>

                {settings.sportsmanshipLocked && !isAdmin && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                    Penilaian sportivitas telah dikunci oleh Super Admin dan tidak dapat diubah lagi.
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Pilih Kelas yang Dinilai</span>
                  <select
                    value={spClassId}
                    onChange={(e) => setSpClassId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kelas {c.name} — {c.homeroomTeacher}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-3">
                  {SPORTSMANSHIP_ASPECTS.map((aspect) => {
                    const value =
                      aspect.key === 'compliance'
                        ? spCompliance
                        : aspect.key === 'respectOpponent'
                        ? spRespectOpp
                        : aspect.key === 'respectOfficials'
                        ? spRespectOff
                        : aspect.key === 'honesty'
                        ? spHonesty
                        : spOrder;
                    const setter =
                      aspect.key === 'compliance'
                        ? setSpCompliance
                        : aspect.key === 'respectOpponent'
                        ? setSpRespectOpp
                        : aspect.key === 'respectOfficials'
                        ? setSpRespectOff
                        : aspect.key === 'honesty'
                        ? setSpHonesty
                        : setSpOrder;
                    return (
                      <div key={aspect.key} className="rounded-xl border border-slate-200 bg-[#F9F8F6] p-3">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div>
                            <p className="text-xs font-bold text-[#0F2142]">{aspect.label}</p>
                            <p className="text-[11px] text-slate-500">{aspect.desc}</p>
                          </div>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={value}
                            onChange={(e) => setter(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono text-sm font-bold text-[#0F2142]"
                          />
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={100}
                          value={value}
                          onChange={(e) => setter(Number(e.target.value))}
                          className="w-full accent-[#7B1124]"
                        />
                      </div>
                    );
                  })}
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Catatan Evaluasi (Opsional)</span>
                  <textarea
                    rows={2}
                    value={spNotes}
                    onChange={(e) => setSpNotes(e.target.value)}
                    placeholder="Contoh: Sangat tertib saat upacara & menjaga kebersihan area tribun."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </label>

                <button
                  onClick={handleSaveSportsmanshipScore}
                  disabled={busy || (Boolean(settings.sportsmanshipLocked) && !isAdmin)}
                  className="w-full rounded-lg bg-[#7B1124] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#620D1D] cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Nilai Sportivitas'}
                </button>
              </div>

              {/* Admin Evaluator Assignment & Ratification */}
              {isAdmin && (
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0F2142]">
                      <Users className="h-4 w-4 text-[#C8961E]" />
                      Penilai Sportivitas Resmi
                    </div>
                    <select
                      value={selectedEvalUid}
                      onChange={(e) => setSelectedEvalUid(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      <option value="">-- Pilih Akun Pengguna Terdaftar --</option>
                      {usersList.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} ({u.role})
                        </option>
                      ))}
                    </select>
                    <input
                      value={evalRoleLabel}
                      onChange={(e) => setEvalRoleLabel(e.target.value)}
                      placeholder="Peran penilai (mis: Koordinator Ketertiban)"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      onClick={handleAssignEvaluator}
                      disabled={busy || !selectedEvalUid}
                      className="w-full rounded-lg bg-[#0F2142] px-3 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer disabled:opacity-50"
                    >
                      Tunjuk sebagai Penilai
                    </button>

                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {sportsmanshipEvaluators.map((ev) => (
                        <div key={ev.id} className="flex items-center justify-between px-3 py-2 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#0F2142]">{ev.name}</p>
                            <p className="truncate text-[11px] text-slate-500">{ev.roleLabel}</p>
                          </div>
                          <button
                            onClick={() => handleToggleEvaluator(ev.id, ev.isActive, ev.name)}
                            className={`text-[11px] font-semibold cursor-pointer ${
                              ev.isActive ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {ev.isActive ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </div>
                      ))}
                      {sportsmanshipEvaluators.length === 0 && (
                        <p className="p-3 text-center text-[11px] text-slate-500">
                          Belum ada penilai tambahan ditunjuk (Super Admin selalu dapat menilai).
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold text-[#0F2142]">
                      Pengesahan Hasil Sportivitas
                    </h4>
                    <p className="text-xs text-slate-600">
                      {sportsmanshipScores.length} formulir nilai masuk dari {liveSportsmanshipAgg.length} kelas. Publik hanya melihat hasil setelah Anda menekan tombol pengesahan.
                    </p>
                    <button
                      onClick={handleRatifySportsmanship}
                      disabled={busy || liveSportsmanshipAgg.length === 0}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Sahkan & Publikasikan Hasil Sportivitas
                    </button>
                    <button
                      onClick={handleToggleSportsmanshipLock}
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
                    >
                      {settings.sportsmanshipLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      {settings.sportsmanshipLocked ? 'Buka Kunci Penilaian' : 'Kunci Penilaian Sportivitas'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Official / Aggregated Table */}
          <div className="rounded-2xl border border-[#E4E0D9] bg-white overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="font-display text-base font-bold text-[#0F2142]">
                {publicOnly
                  ? 'Hasil Resmi Penilaian Sportivitas'
                  : 'Rekapitulasi Skor Sportivitas'}
              </h3>
              <p className="text-xs text-slate-500">
                {publicOnly
                  ? 'Menampilkan rata-rata nilai dari penilai resmi yang telah disahkan panitia.'
                  : 'Pratinjau gabungan langsung untuk admin (publik hanya melihat hasil yang sudah disahkan).'}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-center">Rank</th>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-3 py-3 text-right">Kepatuhan</th>
                    <th className="px-3 py-3 text-right">Hormat Lawan</th>
                    <th className="px-3 py-3 text-right">Hormat Juri</th>
                    <th className="px-3 py-3 text-right">Kejujuran</th>
                    <th className="px-3 py-3 text-right">Ketertiban</th>
                    <th className="px-3 py-3 text-center">Penilai</th>
                    <th className="px-4 py-3 text-right">Nilai Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(publicOnly || !isAdmin ? sportsmanshipResults : liveSportsmanshipAgg).map(
                    (row, idx) => (
                      <tr key={row.classId} className={idx === 0 ? 'bg-amber-50/40' : ''}>
                        <td className="px-4 py-3 text-center font-mono font-bold text-[#0F2142]">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0F2142]">Kelas {row.className}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{row.avgCompliance.toFixed(1)}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{row.avgRespectOpponent.toFixed(1)}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{row.avgRespectOfficials.toFixed(1)}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{row.avgHonesty.toFixed(1)}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{row.avgOrderCleanliness.toFixed(1)}</td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums">{row.evaluatorCount}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                          {row.finalScore.toFixed(2)}
                        </td>
                      </tr>
                    )
                  )}
                  {(publicOnly || !isAdmin ? sportsmanshipResults : liveSportsmanshipAgg).length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                        Belum ada hasil penilaian sportivitas yang tersedia.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
