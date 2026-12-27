import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Play,
  Settings2,
  Unlock,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type { Competition, CompetitionStatus } from '../types';
import { getCompStatusLabel } from '../utils/scoring';

export default function ManagementPage() {
  const {
    isAdmin,
    competitions,
    settings,
    refreshAll,
    logActivity,
    pushNotification,
    showToast,
  } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);

  const updateCompetition = async (comp: Competition, patch: Partial<Competition>, notif?: {
    category: 'mulai' | 'selesai' | 'pengesahan' | 'pengumuman';
    title: string;
    message: string;
  }) => {
    if (!isAdmin) return;
    setBusyId(comp.id);
    try {
      await setDoc(
        doc(db, 'competitions', comp.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await logActivity(
        'UPDATE_COMPETITION',
        'competitions',
        comp.id,
        `Memperbarui pengaturan ${comp.name}: ${JSON.stringify(patch)}`
      );
      if (notif) {
        await pushNotification(notif.category, notif.title, notif.message);
      }
      await refreshAll();
      showToast(`Pengaturan ${comp.name} diperbarui.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `competitions/${comp.id}`);
      showToast('Gagal memperbarui cabang lomba.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const toggleBracketLock = async () => {
    if (!isAdmin) return;
    setBusyId('futsal-bracket');
    const next = !settings.futsalBracketLocked;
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
        'competitions',
        'futsal-putri',
        next ? 'Mengunci hasil undian dan bagan Futsal Putri.' : 'Membuka kunci bagan Futsal Putri.'
      );
      await pushNotification(
        'pengumuman',
        next ? 'Bagan Futsal Putri Dikunci' : 'Bagan Futsal Putri Dibuka',
        next
          ? 'Hasil undian dan bagan sistem gugur 23 tim Futsal Putri telah dikunci resmi oleh panitia.'
          : 'Panitia membuka kunci bagan Futsal Putri untuk penyesuaian teknis.'
      );
      await refreshAll();
      showToast(next ? 'Bagan Futsal Putri dikunci.' : 'Kunci bagan dibuka.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/main');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
          Kontrol Cabang Lomba
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
          Manajemen Perlombaan
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atur status pelaksanaan, penguncian penilaian, dan transparansi publikasi nilai untuk setiap cabang lomba.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {competitions.map((comp) => (
          <div
            key={comp.id}
            className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold uppercase tracking-wider text-[#7B1124]">
                    {comp.type === 'rubric' ? 'Rubrik Juri' : comp.type === 'quiz' ? 'Kuis Langsung' : 'Sistem Gugur'}
                  </span>
                  <span>·</span>
                  <span>{comp.scheduleDate || 'Jadwal belum diatur'}</span>
                  <span>·</span>
                  <span>{comp.venue || 'SMAN 1 Tejakula'}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#0F2142]">{comp.name}</h2>
                <p className="text-xs text-slate-600">
                  Status saat ini:{' '}
                  <strong
                    className={
                      comp.status === 'berlangsung'
                        ? 'text-emerald-700'
                        : comp.status === 'selesai'
                        ? 'text-[#0F2142]'
                        : 'text-amber-700'
                    }
                  >
                    {getCompStatusLabel(comp.status)}
                  </strong>{' '}
                  · Nilai Publik:{' '}
                  <strong>{comp.publishScores || settings.publishAllScores ? 'Dipublikasikan' : 'Disembunyikan'}</strong>{' '}
                  · Penilaian: <strong>{comp.isLocked ? 'Terkunci' : 'Terbuka'}</strong>
                </p>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2">
                  {/* Status buttons */}
                  <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    {(
                      [
                        { id: 'belum_dimulai', label: 'Belum' },
                        { id: 'berlangsung', label: 'Berlangsung' },
                        { id: 'selesai', label: 'Selesai' },
                      ] as Array<{ id: CompetitionStatus; label: string }>
                    ).map((st) => (
                      <button
                        key={st.id}
                        disabled={busyId === comp.id}
                        onClick={() =>
                          updateCompetition(
                            comp,
                            { status: st.id },
                            st.id === 'berlangsung'
                              ? {
                                  category: 'mulai',
                                  title: `${comp.shortName || comp.name} Dimulai`,
                                  message: `Perlombaan ${comp.name} sedang berlangsung di ${comp.venue || 'SMAN 1 Tejakula'}.`,
                                }
                              : st.id === 'selesai'
                              ? {
                                  category: 'selesai',
                                  title: `${comp.shortName || comp.name} Selesai`,
                                  message: `Pelaksanaan ${comp.name} telah selesai. Menunggu rekapitulasi dan pengesahan panitia.`,
                                }
                              : undefined
                          )
                        }
                        className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                          comp.status === st.id
                            ? 'bg-[#0F2142] text-white'
                            : 'text-slate-600 hover:text-[#0F2142]'
                        }`}
                      >
                        {st.id === 'berlangsung' && comp.status === 'berlangsung' && (
                          <Play className="mr-1 inline h-3 w-3" />
                        )}
                        {st.id === 'selesai' && comp.status === 'selesai' && (
                          <CheckCircle2 className="mr-1 inline h-3 w-3" />
                        )}
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {/* Toggle Publish Scores */}
                  {comp.type !== 'futsal' && (
                    <button
                      disabled={busyId === comp.id}
                      onClick={() => {
                        const next = !comp.publishScores;
                        updateCompetition(
                          comp,
                          { publishScores: next },
                          {
                            category: 'pengesahan',
                            title: next
                              ? `Hasil Penilaian ${comp.shortName || comp.name} Dipublikasikan`
                              : `Nilai ${comp.shortName || comp.name} Disembunyikan`,
                            message: next
                              ? `Rincian nilai dewan juri untuk ${comp.name} kini dapat dilihat secara transparan di Dashboard Publik.`
                              : `Publikasi rincian nilai ${comp.name} ditutup sementara oleh panitia.`,
                          }
                        );
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        comp.publishScores
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {comp.publishScores ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {comp.publishScores ? 'Publikasi Aktif' : 'Tutup Publikasi'}
                    </button>
                  )}

                  {/* Lock / Unlock Scoring */}
                  <button
                    disabled={busyId === comp.id}
                    onClick={() =>
                      updateCompetition(comp, { isLocked: !comp.isLocked })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      comp.isLocked
                        ? 'border-[#7B1124]/30 bg-[#7B1124]/10 text-[#7B1124]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {comp.isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    {comp.isLocked ? 'Terkunci' : 'Kunci Input'}
                  </button>

                  {/* Futsal Bracket Lock */}
                  {comp.type === 'futsal' && (
                    <button
                      disabled={busyId === 'futsal-bracket'}
                      onClick={toggleBracketLock}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        settings.futsalBracketLocked
                          ? 'border-[#C8961E]/40 bg-[#C8961E]/15 text-[#8A640E]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {settings.futsalBracketLocked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Settings2 className="h-3.5 w-3.5" />
                      )}
                      {settings.futsalBracketLocked ? 'Bagan Dikunci' : 'Kunci Bagan'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
