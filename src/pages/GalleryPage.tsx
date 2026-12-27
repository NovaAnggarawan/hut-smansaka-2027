import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  Film,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, makeUniqueId, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type { GalleryCategory, GalleryItem } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatIndonesianDate } from '../utils/scoring';

interface GalleryPageProps {
  readOnly?: boolean;
}

const CATEGORIES: Array<{ id: GalleryCategory; label: string }> = [
  { id: 'pembukaan', label: 'Pembukaan' },
  { id: 'senam', label: 'Senam Irama' },
  { id: 'lbb', label: 'Baris Berbaris' },
  { id: 'paduan-suara', label: 'Paduan Suara' },
  { id: 'cerdas-cermat', label: 'Cerdas Cermat' },
  { id: 'futsal-putri', label: 'Futsal Putri' },
  { id: 'penyerahan-hadiah', label: 'Penyerahan Hadiah' },
  { id: 'penutupan', label: 'Penutupan' },
];

async function compressPhoto(file: File, maxDim = 960, maxChars = 180000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  let q = 0.82;
  let dataUrl = canvas.toDataURL('image/jpeg', q);
  while (dataUrl.length > maxChars && q > 0.35) {
    q -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', q);
  }
  return dataUrl;
}

function getYouTubeEmbed(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{6,})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}

export default function GalleryPage({ readOnly = false }: GalleryPageProps) {
  const { isAdmin, gallery, classes, refreshAll, logActivity, showToast } = useApp();
  const canManage = !readOnly && isAdmin;

  const [catFilter, setCatFilter] = useState<'ALL' | GalleryCategory>('ALL');
  const [search, setSearch] = useState('');
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<GalleryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    mediaType: 'foto' as 'foto' | 'video',
    mediaUrl: '',
    mediaDataUrl: '',
    category: 'pembukaan' as GalleryCategory,
    className: '',
    teamName: '',
    eventDate: '2027-08-18',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gallery.filter((g) => {
      if (catFilter !== 'ALL' && g.category !== catFilter) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q) ||
        (g.className || '').toLowerCase().includes(q) ||
        (g.teamName || '').toLowerCase().includes(q)
      );
    });
  }, [gallery, catFilter, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      mediaType: 'foto',
      mediaUrl: '',
      mediaDataUrl: '',
      category: 'pembukaan',
      className: '',
      teamName: '',
      eventDate: new Date().toISOString().slice(0, 10),
    });
    setShowModal(true);
  };

  const openEdit = (item: GalleryItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description || '',
      mediaType: item.mediaType,
      mediaUrl: item.mediaUrl || '',
      mediaDataUrl: item.mediaDataUrl || '',
      category: item.category,
      className: item.className || '',
      teamName: item.teamName || '',
      eventDate: item.eventDate,
    });
    setShowModal(true);
  };

  const handleFileChange = async (file?: File | null) => {
    if (!file) return;
    try {
      if (form.mediaType === 'foto') {
        const compressed = await compressPhoto(file);
        setForm((prev) => ({ ...prev, mediaDataUrl: compressed }));
        showToast('Foto siap diunggah (otomatis dioptimasi).');
      } else {
        if (file.size > 320 * 1024) {
          showToast('Untuk video >320KB, gunakan tautan YouTube / MP4 agar database tetap cepat.', 'error');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string' && reader.result.length <= 440000) {
            setForm((prev) => ({ ...prev, mediaDataUrl: reader.result as string }));
            showToast('Klip video siap diunggah.');
          }
        };
        reader.readAsDataURL(file);
      }
    } catch {
      showToast('Gagal membaca file media.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !auth.currentUser) return;
    if (!form.title.trim()) {
      showToast('Judul dokumentasi wajib diisi.', 'error');
      return;
    }
    if (!form.mediaDataUrl && !form.mediaUrl.trim()) {
      showToast('Unggah file media atau masukkan tautan foto/video.', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = editing?.id || makeUniqueId('gal');
      const payload: GalleryItem = {
        id,
        title: form.title.trim().slice(0, 160),
        description: form.description.trim().slice(0, 500),
        mediaType: form.mediaType,
        mediaUrl: form.mediaUrl.trim().slice(0, 600),
        mediaDataUrl: form.mediaDataUrl,
        category: form.category,
        className: form.className.trim().slice(0, 60),
        teamName: form.teamName.trim().slice(0, 100),
        eventDate: form.eventDate || '2027-08-18',
        createdByUid: editing?.createdByUid || auth.currentUser.uid,
        createdAt: editing?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'gallery', id), payload);
      await logActivity(
        editing ? 'UPDATE_GALLERY' : 'CREATE_GALLERY',
        'gallery',
        id,
        `Menyimpan dokumentasi ${payload.mediaType}: ${payload.title}`
      );
      await refreshAll();
      setShowModal(false);
      showToast('Dokumentasi berhasil disimpan ke Galeri HUT ke-40.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'gallery');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canManage) return;
    try {
      await deleteDoc(doc(db, 'gallery', deleteTarget.id));
      await logActivity('DELETE_GALLERY', 'gallery', deleteTarget.id, `Menghapus dokumentasi ${deleteTarget.title}`);
      await refreshAll();
      showToast('Dokumentasi dihapus.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `gallery/${deleteTarget.id}`);
    } finally {
      setDeleteTarget(null);
    }
  };

  const getCatLabel = (cat: GalleryCategory) =>
    CATEGORIES.find((c) => c.id === cat)?.label || cat;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            Dokumentasi Resmi
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
            Galeri HUT ke-40
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Koleksi foto dan video rangkaian perlombaan, pembukaan, penyerahan hadiah, dan penutupan.
          </p>
        </div>
        {canManage && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#620D1D] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tambah Dokumentasi
          </button>
        )}
      </div>

      {/* Category Filter & Search */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCatFilter('ALL')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              catFilter === 'ALL' ? 'bg-[#0F2142] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua ({gallery.length})
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCatFilter(c.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                catFilter === c.id ? 'bg-[#7B1124] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, kelas, atau tim..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0F2142] focus:bg-white"
          />
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Camera className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="font-semibold text-[#0F2142]">Belum ada dokumentasi pada kategori ini.</p>
          <p className="mt-1 text-xs text-slate-500">
            {canManage
              ? 'Klik "Tambah Dokumentasi" untuk mengunggah foto atau tautan video kegiatan.'
              : 'Dokumentasi akan segera ditambahkan oleh panitia HUT ke-40.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const src = item.mediaDataUrl || item.mediaUrl || '';
            const yt = getYouTubeEmbed(item.mediaUrl);
            return (
              <div
                key={item.id}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white flex flex-col"
              >
                <button
                  onClick={() => setLightbox(item)}
                  className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left cursor-pointer"
                >
                  {item.mediaType === 'foto' && src ? (
                    <img
                      src={src}
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : yt ? (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-[#0F2142] text-white gap-2">
                      <Film className="h-10 w-10 text-[#DEB342]" />
                      <span className="text-xs font-semibold">Putar Video</span>
                    </div>
                  ) : src ? (
                    <video src={src} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Film className="h-8 w-8" />
                    </div>
                  )}
                </button>
                <div className="flex flex-1 flex-col justify-between p-4 space-y-2">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#7B1124]">
                      <span>{getCatLabel(item.category)}</span>
                      <span className="text-slate-400 font-normal inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {item.eventDate}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-sm font-bold text-[#0F2142]">{item.title}</h2>
                    {item.description && (
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.description}</p>
                    )}
                    {(item.className || item.teamName) && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        {[item.className && `Kelas ${item.className}`, item.teamName].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  {canManage && (
                    <div className="flex justify-end gap-1 border-t border-slate-100 pt-2">
                      <button
                        onClick={() => openEdit(item)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2142]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(item)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Viewer */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative w-full max-w-4xl rounded-2xl bg-[#0F2142] p-4 sm:p-5 text-white shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#DEB342]">
                  {getCatLabel(lightbox.category)} · {formatIndonesianDate(lightbox.eventDate)}
                </p>
                <h2 className="font-display text-lg font-bold">{lightbox.title}</h2>
              </div>
              <button
                onClick={() => setLightbox(null)}
                className="rounded-lg bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-hidden rounded-xl bg-black aspect-video flex items-center justify-center">
              {lightbox.mediaType === 'foto' ? (
                <img
                  src={lightbox.mediaDataUrl || lightbox.mediaUrl}
                  alt={lightbox.title}
                  className="max-h-[70vh] w-auto object-contain"
                />
              ) : getYouTubeEmbed(lightbox.mediaUrl) ? (
                <iframe
                  src={getYouTubeEmbed(lightbox.mediaUrl)!}
                  title={lightbox.title}
                  className="h-full w-full"
                  allowFullScreen
                />
              ) : (
                <video
                  src={lightbox.mediaDataUrl || lightbox.mediaUrl}
                  controls
                  autoPlay
                  className="max-h-[70vh] w-full"
                />
              )}
            </div>
            {lightbox.description && <p className="text-sm text-white/85">{lightbox.description}</p>}
          </div>
        </div>
      )}

      {/* Upload / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="font-display text-lg font-bold text-[#0F2142]">
                {editing ? 'Edit Dokumentasi' : 'Tambah Dokumentasi Galeri'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-2">
                {(['foto', 'video'] as const).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setForm((p) => ({ ...p, mediaType: t }))}
                    className={`rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                      form.mediaType === t
                        ? 'border-[#0F2142] bg-[#0F2142] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {t === 'foto' ? 'Foto' : 'Video'}
                  </button>
                ))}
              </div>

              <input
                required
                placeholder="Judul dokumentasi *"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Keterangan singkat..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as GalleryCategory })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={form.eventDate}
                  onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.className}
                  onChange={(e) => setForm({ ...form, className: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="">— Pilih Kelas (Opsional) —</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <input
                  placeholder="Nama Tim (Opsional)"
                  value={form.teamName}
                  onChange={(e) => setForm({ ...form, teamName: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                <label className="inline-flex items-center gap-2 rounded-lg bg-[#0F2142] px-3 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {form.mediaType === 'foto' ? 'Unggah Foto (Otomatis Kompres)' : 'Unggah Klip Pendek (≤320KB)'}
                  <input
                    type="file"
                    accept={form.mediaType === 'foto' ? 'image/*' : 'video/mp4,video/webm'}
                    className="hidden"
                    onChange={(e) => handleFileChange(e.target.files?.[0])}
                  />
                </label>
                <input
                  placeholder={form.mediaType === 'foto' ? 'Atau tempel tautan URL gambar...' : 'Atau tempel tautan YouTube / MP4...'}
                  value={form.mediaUrl}
                  onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                {form.mediaDataUrl && form.mediaType === 'foto' && (
                  <img src={form.mediaDataUrl} alt="Pratinjau" className="h-28 rounded-lg object-cover border border-slate-200" />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Dokumentasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Dokumentasi?"
        description={`Yakin ingin menghapus "${deleteTarget?.title || ''}" dari galeri?`}
        confirmLabel="Hapus"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
