import React, { useEffect, useState } from 'react';
import { Database, Image as ImageIcon, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { HUT40_LOGO_URL, SCHOOL_LOGO_URL } from '../types';
import firebaseConfig from '../../firebase-applet-config.json';

async function compressImageToDataUrl(file: File, maxDim = 320, maxChars = 150000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  let quality = 0.85;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxChars && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > maxChars) {
    throw new Error('Ukuran gambar masih terlalu besar setelah dikompresi.');
  }
  return dataUrl;
}

export function SettingsPage() {
  const {
    isAdmin,
    settings,
    schoolLogoSrc,
    hutLogoSrc,
    dbOnline,
    seeding,
    seedInitialData,
    logActivity,
    showToast,
  } = useApp();

  const [form, setForm] = useState({
    schoolName: settings.schoolName || '',
    eventTitle: settings.eventTitle || '',
    eventYear: settings.eventYear || '2027',
    theme: settings.theme || '',
    tagline: settings.tagline || '',
    eventDate: settings.eventDate || '',
    venue: settings.venue || '',
    chairmanName: settings.chairmanName || '',
    chairmanNip: settings.chairmanNip || '',
    secretaryName: settings.secretaryName || '',
    principalName: settings.principalName || '',
    pointsJuara1: settings.pointsJuara1 ?? 5,
    pointsJuara2: settings.pointsJuara2 ?? 3,
    pointsJuara3: settings.pointsJuara3 ?? 1,
    publishAllScores: Boolean(settings.publishAllScores),
  });

  useEffect(() => {
    setForm({
      schoolName: settings.schoolName || '',
      eventTitle: settings.eventTitle || '',
      eventYear: settings.eventYear || '2027',
      theme: settings.theme || '',
      tagline: settings.tagline || '',
      eventDate: settings.eventDate || '',
      venue: settings.venue || '',
      chairmanName: settings.chairmanName || '',
      chairmanNip: settings.chairmanNip || '',
      secretaryName: settings.secretaryName || '',
      principalName: settings.principalName || '',
      pointsJuara1: settings.pointsJuara1 ?? 5,
      pointsJuara2: settings.pointsJuara2 ?? 3,
      pointsJuara3: settings.pointsJuara3 ?? 1,
      publishAllScores: Boolean(settings.publishAllScores),
    });
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        {
          id: 'main',
          ...form,
          pointsJuara1: Math.max(0, Number(form.pointsJuara1) || 0),
          pointsJuara2: Math.max(0, Number(form.pointsJuara2) || 0),
          pointsJuara3: Math.max(0, Number(form.pointsJuara3) || 0),
          activeFutsalMatchId: settings.activeFutsalMatchId || 'M01',
          seeded: settings.seeded ?? true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logActivity(
        'UPDATE_SETTINGS',
        'settings',
        'main',
        'Memperbarui identitas kegiatan, bobot poin klasemen, dan pengaturan publikasi nilai.'
      );
      showToast('Pengaturan kegiatan berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    }
  };

  type ImageAssetField =
    | 'schoolLogoDataUrl'
    | 'hutLogoDataUrl'
    | 'principalSignatureDataUrl'
    | 'chairmanSignatureDataUrl'
    | 'schoolStampDataUrl';

  const handleAssetUpload = async (target: ImageAssetField, file?: File | null) => {
    if (!isAdmin || !file) return;
    try {
      const maxChars =
        target === 'schoolLogoDataUrl' || target === 'hutLogoDataUrl' ? 150000 : 135000;
      const dataUrl = await compressImageToDataUrl(file, 360, maxChars);
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', [target]: dataUrl, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity('UPLOAD_ASSET', 'settings', 'main', `Mengunggah aset resmi (${target}).`);
      showToast('Aset berhasil diperbarui dan langsung aktif di seluruh aplikasi & PDF.');
    } catch (err) {
      console.error(err);
      showToast('Gagal memproses gambar. Gunakan PNG/JPG berukuran kecil.', 'error');
    }
  };

  const handleResetAsset = async (target: ImageAssetField) => {
    if (!isAdmin) return;
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        { id: 'main', [target]: '', updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast('Aset berhasil direset.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    }
  };

  return (
    <div className="space-y-6">
      {/* Logo Uploader Card */}
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#0F2142]">
          <ImageIcon className="h-5 w-5 text-[#C8961E]" />
          <h2 className="font-display text-lg font-bold">Unggah Logo Sekolah & Logo HUT ke-40</h2>
        </div>
        <p className="text-xs text-[#6B7280]">
          Gambar otomatis dikompresi agar ringan dan tampil di Dashboard Publik, Panel Panitia, laporan PDF, serta piagam penghargaan.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              key: 'schoolLogoDataUrl' as const,
              label: 'Logo SMA Negeri 1 Tejakula',
              src: schoolLogoSrc,
              isCustom: Boolean(settings.schoolLogoDataUrl),
              defaultSrc: SCHOOL_LOGO_URL,
            },
            {
              key: 'hutLogoDataUrl' as const,
              label: 'Logo HUT ke-40 Tahun 2027',
              src: hutLogoSrc,
              isCustom: Boolean(settings.hutLogoDataUrl),
              defaultSrc: HUT40_LOGO_URL,
            },
          ].map((item) => (
            <div key={item.key} className="flex items-center gap-4 rounded-xl border border-[#E4E0D9] bg-[#FAF9F6] p-4">
              <img
                src={item.src || item.defaultSrc}
                alt={item.label}
                className="h-16 w-16 rounded-lg border border-[#E4E0D9] bg-white p-1 object-contain shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-bold text-[#0F2142] truncate">{item.label}</p>
                {isAdmin && (
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      Ganti Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleAssetUpload(item.key, e.target.files?.[0])}
                      />
                    </label>
                    {item.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleResetAsset(item.key)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Official Signatures & School Stamp */}
        <div className="border-t border-[#ECE9E2] pt-4 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#0F2142]">
            Tanda Tangan Digital & Cap Resmi Sekolah (Untuk Sertifikat & Laporan)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                key: 'principalSignatureDataUrl' as const,
                label: 'TTD Kepala Sekolah',
                src: settings.principalSignatureDataUrl || '',
              },
              {
                key: 'chairmanSignatureDataUrl' as const,
                label: 'TTD Ketua Panitia',
                src: settings.chairmanSignatureDataUrl || '',
              },
              {
                key: 'schoolStampDataUrl' as const,
                label: 'Cap Resmi Sekolah',
                src: settings.schoolStampDataUrl || '',
              },
            ].map((item) => (
              <div key={item.key} className="rounded-xl border border-[#E4E0D9] bg-[#FAF9F6] p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#0F2142]">{item.label}</p>
                <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white">
                  {item.src ? (
                    <img src={item.src} alt={item.label} className="max-h-14 max-w-full object-contain" />
                  ) : (
                    <span className="text-[11px] text-slate-400">Belum diunggah</span>
                  )}
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap gap-1.5">
                    <label className="inline-flex items-center gap-1 rounded-lg bg-[#0F2142] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#193363] cursor-pointer">
                      <Upload className="h-3 w-3" />
                      Unggah
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleAssetUpload(item.key, e.target.files?.[0])}
                      />
                    </label>
                    {item.src && (
                      <button
                        type="button"
                        onClick={() => handleResetAsset(item.key)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Hapus
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Identity Settings Form */}
        <form onSubmit={handleSave} className="lg:col-span-2 bg-white border border-[#E4E0D9] rounded-xl p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-[#0F2142]">
            Identitas Kegiatan, Poin Klasemen & Publikasi
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Nama Sekolah</span>
              <input disabled={!isAdmin} value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Tahun Kegiatan</span>
              <input disabled={!isAdmin} value={form.eventYear} onChange={(e) => setForm({ ...form, eventYear: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg font-mono" />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Tanggal Pelaksanaan</span>
              <input disabled={!isAdmin} value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Judul Kegiatan</span>
              <input disabled={!isAdmin} value={form.eventTitle} onChange={(e) => setForm({ ...form, eventTitle: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Tema Kegiatan</span>
              <input disabled={!isAdmin} value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Tagline</span>
              <input disabled={!isAdmin} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Tempat Pelaksanaan</span>
              <input disabled={!isAdmin} value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Nama Ketua Panitia</span>
              <input disabled={!isAdmin} value={form.chairmanName} onChange={(e) => setForm({ ...form, chairmanName: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#374151]">NIP Ketua Panitia</span>
              <input disabled={!isAdmin} value={form.chairmanNip} onChange={(e) => setForm({ ...form, chairmanNip: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Nama Sekretaris Panitia</span>
              <input disabled={!isAdmin} value={form.secretaryName} onChange={(e) => setForm({ ...form, secretaryName: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#374151]">Nama Kepala Sekolah</span>
              <input disabled={!isAdmin} value={form.principalName} onChange={(e) => setForm({ ...form, principalName: e.target.value })} className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg" />
            </label>
          </div>

          {/* Award Points */}
          <div className="border-t border-[#ECE9E2] pt-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              Pengaturan Poin Klasemen Prestasi Antarkelas
            </h3>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#8A640E]">Poin Juara 1</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={form.pointsJuara1}
                  onChange={(e) => setForm({ ...form, pointsJuara1: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Poin Juara 2</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={form.pointsJuara2}
                  onChange={(e) => setForm({ ...form, pointsJuara2: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-amber-800">Poin Juara 3</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={form.pointsJuara3}
                  onChange={(e) => setForm({ ...form, pointsJuara3: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-[#D4CFC5] rounded-lg font-mono"
                />
              </label>
            </div>
            <label className="flex items-center gap-2.5 pt-2 text-xs font-semibold text-[#0F2142] cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.publishAllScores}
                onChange={(e) => setForm({ ...form, publishAllScores: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#7B1124]"
              />
              Publikasikan seluruh rincian nilai juri secara global di Dashboard Publik
            </label>
          </div>

          {isAdmin && (
            <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer">
              Simpan Pengaturan
            </button>
          )}
        </form>

        {/* Firebase Info & Seeding */}
        <div className="space-y-5">
          <div className="bg-white border border-[#E4E0D9] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#0F2142]">
              <ShieldCheck className="w-5 h-5 text-[#15803D]" />
              <h3 className="font-display text-sm font-bold">Konfigurasi Firebase</h3>
            </div>
            <div className="text-xs space-y-1.5 text-[#4B5563]">
              <p>
                Status Koneksi:{' '}
                <strong className={dbOnline ? 'text-[#15803D]' : 'text-[#7B1124]'}>
                  {dbOnline ? 'Terhubung (Firestore)' : 'Offline'}
                </strong>
              </p>
              <p className="break-all">
                Project ID: <span className="font-mono text-[#0F2142]">{firebaseConfig.projectId}</span>
              </p>
              <p className="break-all">
                Database ID: <span className="font-mono text-[#0F2142]">{firebaseConfig.firestoreDatabaseId}</span>
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="bg-white border border-[#E4E0D9] rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#0F2142]">
                <Database className="w-5 h-5 text-[#C8961E]" />
                <h3 className="font-display text-sm font-bold">Inisialisasi Data Awal</h3>
              </div>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                Muat ulang 23 kelas, 5 cabang lomba, kriteria penilaian, peserta contoh, dewan juri, jadwal, dan 23 tim Futsal Putri beserta bagan sistem gugur.
              </p>
              <button
                onClick={seedInitialData}
                disabled={seeding}
                className="w-full py-2.5 text-xs font-semibold text-white bg-[#0F2142] hover:bg-[#162E59] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {seeding ? 'Memuat Data Awal...' : 'Muat / Sinkron Data Awal HUT ke-40'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
