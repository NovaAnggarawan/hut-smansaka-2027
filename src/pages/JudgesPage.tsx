import React, { useMemo, useState } from 'react';
import { KeyRound, Plus, Search, Shield, Trash2, Users } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, makeUniqueId, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type { Judge, UserProfile, UserRole } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

export function JudgesPage() {
  const {
    isAdmin,
    competitions,
    judges,
    judgePublicProfiles,
    usersList,
    refreshAll,
    refreshAdminLists,
    logActivity,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'juri' | 'akun'>('juri');
  const [userSearch, setUserSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Judge | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    competitionId: 'senam',
    institution: '',
    assignedEmail: '',
    username: '',
  });

  const compMap = Object.fromEntries(competitions.map((c) => [c.id, c.shortName]));
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [usersList, userSearch]);

  const handleAddJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !form.name.trim() || !form.code.trim()) return;
    try {
      const id = makeUniqueId('j');
      const now = serverTimestamp();
      await setDoc(doc(db, 'judges', id), {
        id,
        code: form.code.trim().slice(0, 32),
        name: form.name.trim().slice(0, 120),
        competitionId: form.competitionId,
        institution: form.institution.trim().slice(0, 140),
        assignedEmail: form.assignedEmail.trim().toLowerCase().slice(0, 160),
        username: form.username.trim().slice(0, 64),
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'judgePublicProfiles', id), {
        id,
        code: form.code.trim().slice(0, 32),
        name: form.name.trim().slice(0, 120),
        competitionId: form.competitionId,
        institution: form.institution.trim().slice(0, 140),
        isActive: true,
        updatedAt: now,
      });
      await logActivity('CREATE_JUDGE', 'judge', id, `Menambah juri ${form.name} (${compMap[form.competitionId] || form.competitionId})`);
      await refreshAll();
      await refreshAdminLists();
      setForm({ code: '', name: '', competitionId: 'senam', institution: '', assignedEmail: '', username: '' });
      setModalOpen(false);
      showToast('Data juri berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'judges');
    }
  };

  const handleDeleteJudge = async () => {
    if (!deleteTarget || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'judges', deleteTarget.id));
      await deleteDoc(doc(db, 'judgePublicProfiles', deleteTarget.id));
      await logActivity('DELETE_JUDGE', 'judge', deleteTarget.id, `Menghapus juri ${deleteTarget.name}`);
      await refreshAll();
      await refreshAdminLists();
      setDeleteTarget(null);
      showToast('Data juri berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `judges/${deleteTarget.id}`);
    }
  };

  const handleUpdateUserRole = async (u: UserProfile, role: UserRole, assignedCompetitionId: string) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        role,
        assignedCompetitionId: role === 'juri' ? assignedCompetitionId : '',
        updatedAt: serverTimestamp(),
      });
      await logActivity('UPDATE_USER_ROLE', 'user', u.uid, `Mengubah peran ${u.displayName} menjadi ${role}${assignedCompetitionId ? ` (${assignedCompetitionId})` : ''}`);
      await refreshAdminLists();
      showToast(`Peran ${u.displayName} diperbarui menjadi ${role}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F2142]">
            Pengelolaan Dewan Juri & Hak Akses
          </h2>
          <p className="text-sm text-[#4B5563] mt-0.5">
            Setiap juri hanya dapat menginput nilai pada cabang lomba yang ditugaskan.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Juri
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg w-fit">
        <button
          onClick={() => setTab('juri')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md cursor-pointer ${
            tab === 'juri' ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Daftar Dewan Juri ({judgePublicProfiles.length})
        </button>
        {isAdmin && (
          <button
            onClick={() => setTab('akun')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'akun' ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Akun & Peran ({usersList.length})
          </button>
        )}
      </div>

      {tab === 'juri' && (
        <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 text-left w-24">Kode</th>
                  <th className="py-3 px-4 text-left">Nama Juri</th>
                  <th className="py-3 px-4 text-left">Cabang Lomba</th>
                  <th className="py-3 px-4 text-left">Jabatan / Instansi</th>
                  {isAdmin && <th className="py-3 px-4 text-left">Email Google</th>}
                  {isAdmin && <th className="py-3 px-4 text-right w-20">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {(isAdmin ? judges : judgePublicProfiles).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#6B7280]">
                      Belum ada data dewan juri.
                    </td>
                  </tr>
                ) : (
                  (isAdmin ? judges : judgePublicProfiles).map((j) => (
                    <tr key={j.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-[#7B1124]">{j.code}</td>
                      <td className="py-3 px-4 font-semibold text-[#0F2142]">{j.name}</td>
                      <td className="py-3 px-4 text-[#334155]">{compMap[j.competitionId] || j.competitionId}</td>
                      <td className="py-3 px-4 text-xs text-[#4B5563]">{j.institution}</td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-xs font-mono text-[#6B7280]">
                          {(j as Judge).assignedEmail || '-'}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setDeleteTarget(j as Judge)}
                            className="p-1.5 text-[#7B1124] hover:bg-[#FBECEF] rounded cursor-pointer"
                            aria-label="Hapus juri"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'akun' && isAdmin && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-[#DEB342]/50 bg-[#FEFBF2] p-4 text-xs text-[#0F2142]">
            <KeyRound className="h-4 w-4 shrink-0 text-[#7B1124] mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Keamanan Autentikasi & Reset Kata Sandi</p>
              <p className="text-[#4B5563] leading-relaxed">
                Aplikasi ini menggunakan <strong>Google Sign-In (Firebase Authentication)</strong> sehingga <strong>tidak ada password yang disimpan dalam database</strong>. Penggantian atau reset kata sandi dikelola langsung secara aman melalui akun Google masing-masing pengguna (<code>myaccount.google.com/security</code>). Untuk mencabut akses petugas, cukup ubah peran akun menjadi <strong>Pengunjung Publik</strong>.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[#4B5563]">
                Pengguna yang login menggunakan Google otomatis muncul di sini dengan peran awal <strong>Publik</strong>. Atur peran menjadi <strong>Super Admin</strong>, <strong>Juri</strong> (beserta cabangnya), atau <strong>Operator Lomba</strong>.
              </p>
              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama / email / peran..."
                  className="w-full rounded-lg border border-[#D4CFC5] bg-[#F6F5F2] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#0F2142] focus:bg-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                    <th className="py-3 px-4 text-left">Nama</th>
                    <th className="py-3 px-4 text-left">Email Google</th>
                    <th className="py-3 px-4 text-left">Peran Akses</th>
                    <th className="py-3 px-4 text-left">Cabang Tugas (Juri)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E2]">
                  {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 font-semibold text-[#0F2142]">{u.displayName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#4B5563]">{u.email}</td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          handleUpdateUserRole(u, e.target.value as UserRole, u.assignedCompetitionId || 'senam')
                        }
                        className="px-2.5 py-1.5 text-xs border border-[#D4CFC5] rounded-lg bg-white"
                      >
                        <option value="publik">Pengunjung Publik</option>
                        <option value="operator">Operator Lomba</option>
                        <option value="juri">Dewan Juri</option>
                        <option value="super_admin">Super Admin / Panitia</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      {u.role === 'juri' ? (
                        <select
                          value={u.assignedCompetitionId || 'senam'}
                          onChange={(e) => handleUpdateUserRole(u, 'juri', e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-[#D4CFC5] rounded-lg bg-white"
                        >
                          {competitions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.shortName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form onSubmit={handleAddJudge} className="w-full max-w-md bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#0F2142]">Tambah Data Juri</h3>
            <div className="grid grid-cols-3 gap-3">
              <input required placeholder="Kode (JS-03)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="px-3 py-2 text-sm font-mono border border-[#D4CFC5] rounded-lg" />
              <select value={form.competitionId} onChange={(e) => setForm({ ...form, competitionId: e.target.value })} className="col-span-2 px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white">
                {competitions.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <input required placeholder="Nama Lengkap & Gelar Juri" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input required placeholder="Jabatan / Instansi" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <input type="email" placeholder="Email Google Juri (opsional)" value={form.assignedEmail} onChange={(e) => setForm({ ...form, assignedEmail: e.target.value })} className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer">Simpan Juri</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Juri?"
        description={`Yakin ingin menghapus ${deleteTarget?.name} dari daftar dewan juri?`}
        confirmLabel="Hapus"
        danger
        onConfirm={handleDeleteJudge}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
