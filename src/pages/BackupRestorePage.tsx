import React, { useState } from 'react';
import {
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { downloadJsonBackup, exportFullExcelWorkbook } from '../utils/exportUtils';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const RESTORABLE_COLLECTIONS = [
  'classes',
  'competitions',
  'judgingCriteria',
  'participants',
  'teams',
  'players',
  'judgePublicProfiles',
  'scores',
  'matchSchedule',
  'matchResults',
  'winners',
  'announcements',
  'gallery',
  'sportsmanshipEvaluators',
  'sportsmanshipScores',
  'sportsmanshipResults',
  'votingConfig',
  'voteTallies',
] as const;

type RestorableCollectionKey = (typeof RESTORABLE_COLLECTIONS)[number];

const COLLECTION_LABELS: Record<RestorableCollectionKey, string> = {
  classes: 'Data Kelas',
  competitions: 'Cabang Lomba',
  judgingCriteria: 'Kriteria Penilaian',
  participants: 'Peserta Lomba',
  teams: 'Tim Futsal Putri',
  players: 'Pemain Futsal',
  judgePublicProfiles: 'Profil Publik Juri',
  scores: 'Nilai Juri',
  matchSchedule: 'Jadwal Perlombaan',
  matchResults: 'Hasil Pertandingan',
  winners: 'Daftar Pemenang',
  announcements: 'Pengumuman',
  gallery: 'Galeri Dokumentasi',
  sportsmanshipEvaluators: 'Penilai Sportivitas',
  sportsmanshipScores: 'Nilai Sportivitas',
  sportsmanshipResults: 'Hasil Sportivitas Resmi',
  votingConfig: 'Konfigurasi Voting',
  voteTallies: 'Perolehan Voting Favorit',
};

interface ParsedBackup {
  meta?: { exportedAt?: string; schoolName?: string; version?: string };
  settings?: Record<string, unknown>;
  collections: Partial<Record<RestorableCollectionKey, Array<Record<string, unknown>>>>;
}

export default function BackupRestorePage() {
  const {
    isAdmin,
    user,
    profile,
    settings,
    classes,
    competitions,
    criteria,
    participants,
    teams,
    players,
    judgePublicProfiles,
    scores,
    schedules,
    matches,
    winners,
    announcements,
    gallery,
    sportsmanshipEvaluators,
    sportsmanshipScores,
    sportsmanshipResults,
    votingConfig,
    voteTallies,
    usersList,
    logActivity,
    refreshAll,
    refreshV5Data,
    showToast,
  } = useApp();

  const [pendingBackup, setPendingBackup] = useState<ParsedBackup | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const handleDownloadJson = async () => {
    if (!isAdmin) return;
    setBackingUp(true);
    try {
      const exportedAt = new Date().toISOString();
      const actor = profile?.displayName || user?.email || 'Super Admin';

      const payload = {
        meta: {
          version: 'V5',
          exportedAt,
          exportedBy: actor,
          schoolName: settings.schoolName || 'SMA Negeri 1 Tejakula',
        },
        settings,
        collections: {
          classes,
          competitions,
          judgingCriteria: criteria,
          participants,
          teams,
          players,
          judgePublicProfiles,
          scores,
          matchSchedule: schedules,
          matchResults: matches,
          winners,
          announcements,
          gallery,
          sportsmanshipEvaluators,
          sportsmanshipScores,
          sportsmanshipResults,
          votingConfig: votingConfig ? [votingConfig] : [],
          voteTallies,
        },
      };

      downloadJsonBackup(payload);

      await setDoc(
        doc(db, 'settings', 'main'),
        {
          id: 'main',
          lastBackupAt: exportedAt,
          lastBackupBy: actor.slice(0, 120),
          lastBackupStatus: 'berhasil',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logActivity('BACKUP_JSON', 'system', 'main', `Backup JSON lengkap diunduh oleh ${actor}.`);
      showToast('Backup JSON berhasil diunduh dan waktu cadangan tercatat.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setBackingUp(false);
    }
  };

  const handleExportExcel = () => {
    try {
      exportFullExcelWorkbook({
        competitions,
        participants,
        teams,
        players,
        scores,
        matches,
        schedules,
        winners,
      });
      showToast('Workbook Excel lengkap berhasil diekspor.');
    } catch (err) {
      console.error(err);
      showToast('Gagal mengekspor Excel.', 'error');
    }
  };

  const stamp = new Date().toISOString().slice(0, 10);

  const handleExportParticipantsCsv = () => {
    downloadCsv(
      `backup_peserta_hut40_${stamp}.csv`,
      ['ID', 'Cabang', 'Kelas', 'Nama Peserta/Tim', 'Undian', 'Anggota', 'Pendamping', 'Pengurangan'],
      participants.map((p) => [
        p.id,
        p.competitionId,
        p.className,
        p.name,
        p.drawNumber,
        p.members || '',
        p.coachName || '',
        p.penaltyPoints || 0,
      ])
    );
    showToast('Backup CSV Data Peserta diunduh.');
  };

  const handleExportScoresCsv = () => {
    downloadCsv(
      `backup_nilai_juri_hut40_${stamp}.csv`,
      ['ID', 'Cabang', 'ID Peserta', 'ID Juri', 'Nama Juri', 'Nilai Berbobot', 'Terkunci', 'Catatan'],
      scores.map((s) => [
        s.id,
        s.competitionId,
        s.participantId,
        s.judgeId,
        s.judgeName,
        s.weightedTotal,
        s.isLocked ? 'Ya' : 'Tidak',
        s.notes || '',
      ])
    );
    showToast('Backup CSV Nilai Juri diunduh.');
  };

  const handleExportMatchesCsv = () => {
    downloadCsv(
      `backup_pertandingan_futsal_hut40_${stamp}.csv`,
      ['ID', 'No Laga', 'Babak', 'Tim A', 'Skor A', 'Skor B', 'Tim B', 'Pen A', 'Pen B', 'Pemenang', 'Status', 'Jadwal'],
      matches.map((m) => [
        m.id,
        m.matchNumber,
        m.roundLabel,
        m.teamAName || 'TBD',
        m.scoreA,
        m.scoreB,
        m.teamBName || 'TBD',
        m.penaltyA || 0,
        m.penaltyB || 0,
        m.winnerName || '',
        m.status,
        `${m.scheduledDate || ''} ${m.scheduledTime || ''}`.trim(),
      ])
    );
    showToast('Backup CSV Pertandingan Futsal diunduh.');
  };

  const handleExportUsersSafeJson = () => {
    const safeUsers = usersList.map((u) => ({
      uid: u.uid,
      displayName: u.displayName,
      role: u.role,
      assignedCompetitionId: u.assignedCompetitionId || '',
      judgeCode: u.judgeCode || '',
      institution: u.institution || '',
    }));
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), note: 'Tanpa email/password/token rahasia', users: safeUsers }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_pengguna_aman_hut40_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Backup daftar pengguna (tanpa data rahasia) diunduh.');
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const rawCols = (parsed.collections || parsed) as Record<string, unknown>;
      const collections: Partial<Record<RestorableCollectionKey, Array<Record<string, unknown>>>> = {};
      for (const key of RESTORABLE_COLLECTIONS) {
        if (Array.isArray(rawCols[key])) {
          collections[key] = rawCols[key] as Array<Record<string, unknown>>;
        }
      }
      const totalDocs = Object.values(collections).reduce((sum, arr) => sum + (arr?.length || 0), 0);
      if (totalDocs === 0) {
        showToast('File JSON tidak memuat koleksi data yang valid untuk dipulihkan.', 'error');
        return;
      }
      setPendingBackup({
        meta: parsed.meta as ParsedBackup['meta'],
        settings:
          parsed.settings && typeof parsed.settings === 'object'
            ? (parsed.settings as Record<string, unknown>)
            : undefined,
        collections,
      });
    } catch (err) {
      console.error(err);
      showToast('Format file JSON tidak dapat dibaca.', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!isAdmin || !pendingBackup) return;
    setRestoring(true);
    try {
      const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
      for (const key of RESTORABLE_COLLECTIONS) {
        const docs = pendingBackup.collections[key];
        if (!docs) continue;
        for (const raw of docs) {
          const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
          if (!id) continue;
          const sanitized: Record<string, unknown> = { ...raw };
          delete sanitized.createdAt;
          delete sanitized.updatedAt;
          if (key === 'scores' && user?.uid) {
            sanitized.updatedByUid = user.uid;
          }
          if (key === 'gallery' && user?.uid) {
            sanitized.createdByUid = user.uid;
          }
          ops.push({ col: key, id, data: sanitized });
        }
      }

      // Safe merge write in chunks of 350 operations (never wipes unrelated collections)
      const CHUNK = 350;
      const now = serverTimestamp();
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        const slice = ops.slice(i, i + CHUNK);
        for (const op of slice) {
          const withTimestamps: Record<string, unknown> = { ...op.data, updatedAt: now };
          if (
            [
              'classes',
              'competitions',
              'participants',
              'teams',
              'players',
              'scores',
              'matchSchedule',
              'announcements',
              'gallery',
            ].includes(op.col)
          ) {
            withTimestamps.createdAt = now;
          }
          batch.set(doc(db, op.col, op.id), withTimestamps, { merge: true });
        }
        await batch.commit();
      }

      await setDoc(
        doc(db, 'settings', 'main'),
        {
          id: 'main',
          lastRestoreAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logActivity(
        'RESTORE_JSON',
        'system',
        'main',
        `Memulihkan (merge aman) ${ops.length} dokumen dari file backup JSON.`
      );
      await refreshAll();
      await refreshV5Data();
      setConfirmOpen(false);
      setPendingBackup(null);
      showToast(`Pemulihan selesai: ${ops.length} dokumen digabung secara aman.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'backup_restore');
    } finally {
      setRestoring(false);
    }
  };

  const pendingCounts = pendingBackup
    ? RESTORABLE_COLLECTIONS.filter((k) => (pendingBackup.collections[k]?.length || 0) > 0).map(
        (k) => ({ key: k, label: COLLECTION_LABELS[k], count: pendingBackup.collections[k]?.length || 0 })
      )
    : [];
  const totalPendingDocs = pendingCounts.reduce((s, r) => s + r.count, 0);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-10 text-center">
        <ShieldAlert className="mx-auto mb-3 h-9 w-9 text-[#7B1124]" />
        <h2 className="font-display text-lg font-bold text-[#0F2142]">Akses Khusus Super Admin</h2>
        <p className="mt-1 text-sm text-slate-600">
          Fitur Backup dan Pemulihan Database hanya dapat diakses oleh Super Admin untuk menjaga keamanan data perlombaan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
          <DatabaseBackup className="h-4 w-4 text-[#C8961E]" />
          Keamanan & Cadangan Database
        </div>
        <h2 className="mt-1 font-display text-xl font-bold text-[#0F2142]">
          Backup & Pemulihan Data HUT ke-40
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Simpan seluruh data perlombaan ke format JSON atau Excel. Proses pemulihan menggunakan metode <strong>penggabungan aman (merge)</strong> sehingga tidak menghapus koleksi lain secara tidak sengaja.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {settings.lastBackupAt && (
            <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
              <span>
                Backup terakhir:{' '}
                <strong>
                  {new Date(settings.lastBackupAt).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </strong>
              </span>
              {settings.lastBackupBy && <span>oleh <strong>{settings.lastBackupBy}</strong></span>}
              {settings.lastBackupStatus && (
                <span className="font-semibold uppercase text-emerald-700">· {settings.lastBackupStatus}</span>
              )}
            </div>
          )}
          {settings.lastRestoreAt && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
              Pemulihan terakhir:{' '}
              <strong>
                {new Date(settings.lastRestoreAt).toLocaleString('id-ID', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Export Actions */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F2142] text-[#DEB342]">
              <FileJson className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Unduh Backup Lengkap (JSON)
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Mencakup 23 kelas, 5 cabang lomba, kriteria, peserta, tim & pemain futsal, nilai juri, jadwal, hasil pertandingan, pemenang, pengumuman, dan galeri dokumentasi.
            </p>
          </div>
          <button
            onClick={handleDownloadJson}
            disabled={backingUp}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2142] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#193363] cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {backingUp ? 'Menyiapkan Backup...' : 'Unduh File Backup JSON'}
          </button>
        </div>

        <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Ekspor Workbook Excel (.xlsx)
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Menghasilkan satu berkas Excel dengan beberapa lembar kerja terstruktur (Rekap Juara, Peserta, Nilai Juri, Tim Futsal, Pertandingan, Statistik Pemain, dan Jadwal).
            </p>
          </div>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Unduh Workbook Excel
          </button>
        </div>
      </div>

      {/* Per-Category Backups */}
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#0F2142]">
            Backup Per Kategori (CSV / JSON Aman)
          </h3>
          <p className="text-xs text-slate-600">
            Unduh cadangan spesifik untuk arsip panitia. File pengguna tidak menyertakan kata sandi, email pribadi, atau kredensial rahasia.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            onClick={handleExportParticipantsCsv}
            className="rounded-xl border border-[#E4E0D9] bg-[#F6F5F2] p-4 text-left hover:border-[#0F2142] cursor-pointer"
          >
            <p className="text-xs font-bold text-[#0F2142]">Data Peserta (CSV)</p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">{participants.length} data</p>
          </button>
          <button
            onClick={handleExportScoresCsv}
            className="rounded-xl border border-[#E4E0D9] bg-[#F6F5F2] p-4 text-left hover:border-[#0F2142] cursor-pointer"
          >
            <p className="text-xs font-bold text-[#0F2142]">Nilai Juri (CSV)</p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">{scores.length} data</p>
          </button>
          <button
            onClick={handleExportMatchesCsv}
            className="rounded-xl border border-[#E4E0D9] bg-[#F6F5F2] p-4 text-left hover:border-[#0F2142] cursor-pointer"
          >
            <p className="text-xs font-bold text-[#0F2142]">Pertandingan Futsal (CSV)</p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">{matches.length} laga</p>
          </button>
          <button
            onClick={handleExportUsersSafeJson}
            className="rounded-xl border border-[#E4E0D9] bg-[#F6F5F2] p-4 text-left hover:border-[#0F2142] cursor-pointer"
          >
            <p className="text-xs font-bold text-[#0F2142]">Profil Pengguna (JSON Aman)</p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">{usersList.length} akun</p>
          </button>
        </div>
      </div>

      {/* Restore Section */}
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              Pulihkan Data dari File Backup JSON
            </h3>
            <p className="text-xs text-slate-600">
              Unggah file `.json` hasil backup untuk melihat pratinjau isi data sebelum melakukan penggabungan ke database.
            </p>
          </div>
          <label className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#620D1D] cursor-pointer shrink-0">
            <Upload className="h-4 w-4" />
            Pilih File JSON
            <input type="file" accept="application/json,.json" className="hidden" onChange={handleFilePick} />
          </label>
        </div>

        {pendingBackup && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#0F2142]">
                  Pratinjau Data Siap Dipulihkan ({totalPendingDocs} dokumen)
                </p>
                <p className="text-xs text-slate-600">
                  {pendingBackup.meta?.exportedAt
                    ? `Tanggal backup: ${new Date(pendingBackup.meta.exportedAt).toLocaleString('id-ID')}`
                    : 'Sumber: File JSON manual'}
                </p>
              </div>
              <button
                onClick={() => setPendingBackup(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Batalkan
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {pendingCounts.map((item) => (
                <div key={item.key} className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs">
                  <p className="text-slate-500">{item.label}</p>
                  <p className="font-mono text-sm font-bold text-[#0F2142] tabular-nums">
                    {item.count} data
                  </p>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-semibold text-white hover:bg-[#620D1D] cursor-pointer"
              >
                <DatabaseBackup className="h-4 w-4" />
                Lanjutkan Pemulihan Aman (Merge)
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Konfirmasi Pemulihan Database"
        description={`Sistem akan menggabungkan ${totalPendingDocs} dokumen dari file backup JSON ke database aktif tanpa menghapus koleksi lain yang tidak terdapat dalam file. Lanjutkan proses?`}
        confirmLabel="Ya, Pulihkan Data"
        cancelLabel="Batal"
        loading={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
