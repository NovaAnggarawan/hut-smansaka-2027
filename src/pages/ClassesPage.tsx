import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, sanitizeId } from '../firebase';
import { useApp } from '../context/AppContext';
import { SEED_CLASSES } from '../data/seedData';
import type { ClassRoom } from '../types';
import { exportClassesPDF } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';

const EMPTY_FORM: {
  id: string;
  name: string;
  grade: 'X' | 'XI' | 'XII';
  homeroomTeacher: string;
  classLeader: string;
  companionName: string;
  participationStatus: 'aktif' | 'tidak_aktif';
  competitionIds: string[];
} = {
  id: '',
  name: '',
  grade: 'X',
  homeroomTeacher: '',
  classLeader: '',
  companionName: '',
  participationStatus: 'aktif',
  competitionIds: ['senam', 'lbb', 'paduan-suara', 'cerdas-cermat', 'futsal-putri'],
};

export default function ClassesPage() {
  const {
    isAdmin,
    classes,
    competitions,
    participants,
    teams,
    settings,
    refreshAll,
    logActivity,
    showToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | 'X' | 'XI' | 'XII'>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [syncingSeed, setSyncingSeed] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClassRoom | null>(null);

  const compMap = useMemo(() => {
    const m: Record<string, string> = {};
    competitions.forEach((c) => {
      m[c.id] = c.shortName || c.name;
    });
    return m;
  }, [competitions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((c) => {
      if (gradeFilter !== 'ALL' && c.grade !== gradeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.homeroomTeacher.toLowerCase().includes(q) ||
        c.classLeader.toLowerCase().includes(q) ||
        (c.companionName || '').toLowerCase().includes(q)
      );
    });
  }, [classes, gradeFilter, search]);

  const gradeCounts = useMemo(
    () => ({
      X: classes.filter((c) => c.grade === 'X').length,
      XI: classes.filter((c) => c.grade === 'XI').length,
      XII: classes.filter((c) => c.grade === 'XII').length,
      aktif: classes.filter((c) => c.participationStatus === 'aktif').length,
    }),
    [classes]
  );

  const getLinkedCount = (cls: ClassRoom) => {
    const pCount = participants.filter(
      (p) => p.classId === cls.id || p.className.toUpperCase() === cls.name.toUpperCase()
    ).length;
    const tCount = teams.filter(
      (t) => t.classId === cls.id || t.className.toUpperCase() === cls.name.toUpperCase()
    ).length;
    return pCount + tCount;
  };

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      competitionIds: competitions.length
        ? competitions.map((c) => c.id)
        : ['senam', 'lbb', 'paduan-suara', 'cerdas-cermat', 'futsal-putri'],
    });
    setShowModal(true);
  };

  const openEdit = (cls: ClassRoom) => {
    setEditingId(cls.id);
    setForm({
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      homeroomTeacher: cls.homeroomTeacher,
      classLeader: cls.classLeader,
      companionName: cls.companionName || '',
      participationStatus: cls.participationStatus,
      competitionIds: [...(cls.competitionIds || [])],
    });
    setShowModal(true);
  };

  const toggleCompetition = (compId: string) => {
    setForm((prev) => ({
      ...prev,
      competitionIds: prev.competitionIds.includes(compId)
        ? prev.competitionIds.filter((id) => id !== compId)
        : [...prev.competitionIds, compId],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!form.name.trim()) {
      showToast('Nama kelas wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = editingId || sanitizeId(`kls-${form.name}`);
      const payload: ClassRoom = {
        id,
        name: form.name.trim().slice(0, 40),
        grade: form.grade,
        homeroomTeacher: (form.homeroomTeacher.trim() || '-').slice(0, 120),
        classLeader: (form.classLeader.trim() || '-').slice(0, 120),
        companionName: form.companionName.trim().slice(0, 120),
        participationStatus: form.participationStatus,
        competitionIds: form.competitionIds,
        updatedAt: serverTimestamp(),
        ...(editingId ? {} : { createdAt: serverTimestamp() }),
      };
      await setDoc(doc(db, 'classes', id), payload, { merge: true });
      await logActivity(
        editingId ? 'UPDATE_CLASS' : 'CREATE_CLASS',
        'classes',
        id,
        `Menyimpan data kelas ${payload.name} (Tingkat ${payload.grade})`
      );
      await refreshAll();
      setShowModal(false);
      showToast(`Data kelas ${payload.name} berhasil disimpan.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'classes');
      showToast('Gagal menyimpan data kelas.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'classes', deleteTarget.id));
      await logActivity('DELETE_CLASS', 'classes', deleteTarget.id, `Menghapus kelas ${deleteTarget.name}`);
      await refreshAll();
      showToast(`Kelas ${deleteTarget.name} berhasil dihapus.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `classes/${deleteTarget.id}`);
      showToast('Gagal menghapus kelas.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleSeed23Classes = async () => {
    if (!isAdmin) return;
    setSyncingSeed(true);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      for (const cls of SEED_CLASSES) {
        batch.set(doc(db, 'classes', cls.id), { ...cls, createdAt: now, updatedAt: now }, { merge: true });
      }
      await batch.commit();
      await logActivity('SEED_CLASSES', 'classes', 'all', 'Memuat 23 kelas default SMAN 1 Tejakula (X-1 s.d. XII-7).');
      await refreshAll();
      showToast('23 kelas default berhasil dimuat ke database.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'classes/seed');
      showToast('Gagal memuat 23 kelas default.', 'error');
    } finally {
      setSyncingSeed(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            Database Peserta Inti
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
            Data 23 Kelas SMAN 1 Tejakula
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola identitas wali kelas, ketua kelas, pendamping, serta keterhubungan cabang lomba setiap kelas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportClassesPDF(settings, classes, compMap)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Cetak Daftar Kelas PDF
          </button>
          {isAdmin && classes.length < 23 && (
            <button
              onClick={handleSeed23Classes}
              disabled={syncingSeed}
              className="inline-flex items-center gap-2 rounded-lg border border-[#C8961E]/40 bg-[#C8961E]/10 px-3.5 py-2 text-xs font-semibold text-[#8A640E] transition hover:bg-[#C8961E]/20 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {syncingSeed ? 'Memuat...' : 'Muat 23 Kelas Default'}
            </button>
          )}
          {isAdmin && (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-lg bg-[#7B1124] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#620D1D]"
            >
              <Plus className="h-4 w-4" />
              Tambah Kelas
            </button>
          )}
        </div>
      </div>

      {/* Metric strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Kelas Terdaftar</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F2142]">
            {classes.length}
            <span className="ml-1.5 text-xs font-medium text-slate-400">/ 23 target</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Sebaran Tingkat</p>
          <p className="mt-1 font-display text-lg font-bold tabular-nums text-[#0F2142]">
            X: {gradeCounts.X} · XI: {gradeCounts.XI} · XII: {gradeCounts.XII}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Status Aktif</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-700">
            {gradeCounts.aktif}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Tim Futsal Terhubung</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#7B1124]">
            {teams.length}
          </p>
        </div>
      </div>

      {/* Search & Grade Filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kelas, wali kelas, atau ketua kelas..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-[#0F2142] focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'X', 'XI', 'XII'] as const).map((g) => (
            <button
              key={g}
              onClick={() => setGradeFilter(g)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                gradeFilter === g
                  ? 'bg-[#0F2142] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {g === 'ALL' ? `Semua (${classes.length})` : `Kelas ${g}`}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">No</th>
                <th className="px-4 py-3 font-semibold">Kelas & Tingkat</th>
                <th className="px-4 py-3 font-semibold">Wali Kelas</th>
                <th className="px-4 py-3 font-semibold">Ketua Kelas & Pendamping</th>
                <th className="px-4 py-3 font-semibold">Cabang Diikuti</th>
                <th className="px-4 py-3 font-semibold text-center">Entri Terhubung</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-12 text-center text-slate-500">
                    <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    <p className="font-medium text-slate-700">Belum ada data kelas yang sesuai.</p>
                    {isAdmin && classes.length === 0 && (
                      <p className="mt-1 text-xs text-slate-500">
                        Klik tombol &quot;Muat 23 Kelas Default&quot; untuk menambahkan X-1 sampai XII-7 secara otomatis.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((cls, idx) => (
                  <tr key={cls.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 tabular-nums text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F2142]">{cls.name}</div>
                      <div className="text-xs text-slate-500">Tingkat {cls.grade}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{cls.homeroomTeacher}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{cls.classLeader}</div>
                      {cls.companionName && (
                        <div className="text-xs text-slate-500">Pendamping: {cls.companionName}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {(cls.competitionIds || []).length > 0
                        ? cls.competitionIds.map((id) => compMap[id] || id).join(' · ')
                        : '-'}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums font-medium text-[#0F2142]">
                      {getLinkedCount(cls)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`text-xs font-semibold ${
                          cls.participationStatus === 'aktif' ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {cls.participationStatus === 'aktif' ? 'Aktif' : 'Non-aktif'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(cls)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2142]"
                            title="Ubah kelas"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(cls)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            title="Hapus kelas"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2142]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="font-display text-lg font-bold text-[#0F2142]">
                {editingId ? 'Ubah Data Kelas' : 'Tambah Kelas Baru'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Kelas *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: X-1 atau XII-7"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tingkat Kelas
                  </label>
                  <select
                    value={form.grade}
                    onChange={(e) =>
                      setForm({ ...form, grade: e.target.value as 'X' | 'XI' | 'XII' })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
                  >
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Wali Kelas
                </label>
                <input
                  value={form.homeroomTeacher}
                  onChange={(e) => setForm({ ...form, homeroomTeacher: e.target.value })}
                  placeholder="Nama lengkap wali kelas beserta gelar"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Ketua Kelas
                  </label>
                  <input
                    value={form.classLeader}
                    onChange={(e) => setForm({ ...form, classLeader: e.target.value })}
                    placeholder="Nama ketua kelas"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Pendamping
                  </label>
                  <input
                    value={form.companionName}
                    onChange={(e) => setForm({ ...form, companionName: e.target.value })}
                    placeholder="Opsional"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Status Keikutsertaan
                </label>
                <select
                  value={form.participationStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      participationStatus: e.target.value as 'aktif' | 'tidak_aktif',
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
                >
                  <option value="aktif">Aktif Mengikuti Lomba</option>
                  <option value="tidak_aktif">Tidak Aktif</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700">
                  Cabang Lomba yang Diikuti
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(competitions.length > 0
                    ? competitions
                    : [
                        { id: 'senam', name: 'Senam Irama' },
                        { id: 'lbb', name: 'LBB' },
                        { id: 'paduan-suara', name: 'Paduan Suara' },
                        { id: 'cerdas-cermat', name: 'Cerdas Cermat' },
                        { id: 'futsal-putri', name: 'Futsal Putri' },
                      ]
                  ).map((c) => (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.competitionIds.includes(c.id)}
                        onChange={() => toggleCompetition(c.id)}
                        className="h-4 w-4 rounded border-slate-300 text-[#7B1124] focus:ring-[#7B1124]"
                      />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-semibold text-white hover:bg-[#620D1D] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Kelas"
        description={`Yakin ingin menghapus data kelas ${deleteTarget?.name || ''}? Peserta yang sudah tercatat tetap aman di database lomba.`}
        confirmLabel="Hapus Kelas"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
