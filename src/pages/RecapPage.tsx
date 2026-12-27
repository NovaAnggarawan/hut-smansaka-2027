import { useState } from 'react';
import { Award, Download, Lock, Printer, Unlock } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type { WinnerRecord } from '../types';
import { buildParticipantRecap } from '../utils/scoring';
import { exportCertificatePDF, exportRecapPDF, exportWinnersPDF } from '../utils/exportUtils';
import ClassStandingsPage from './ClassStandingsPage';

export function RecapPage() {
  const {
    isAdmin,
    settings,
    competitions,
    participants,
    classes,
    scores,
    judgePublicProfiles,
    winners,
    refreshAll,
    logActivity,
    pushNotification,
    showToast,
  } = useApp();

  const [editing, setEditing] = useState<WinnerRecord | null>(null);

  const handleSaveWinner = async (w: WinnerRecord) => {
    if (!isAdmin) return;
    try {
      await setDoc(doc(db, 'winners', w.id), { ...w, updatedAt: serverTimestamp() });
      await logActivity('UPDATE_WINNER', 'winner', w.id, `Memperbarui pemenang ${w.competitionName}`);
      await refreshAll();
      setEditing(null);
      showToast('Data pemenang berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `winners/${w.id}`);
    }
  };

  const handleToggleOfficial = async (w: WinnerRecord) => {
    if (!isAdmin) return;
    const nextOfficial = !w.isOfficial;
    try {
      await setDoc(doc(db, 'winners', w.id), {
        ...w,
        isOfficial: nextOfficial,
        updatedAt: serverTimestamp(),
      });
      await logActivity(
        'LOCK_WINNER',
        'winner',
        w.id,
        `${nextOfficial ? 'Mengesahkan' : 'Membuka pengesahan'} pemenang ${w.competitionName}`
      );
      if (nextOfficial) {
        await pushNotification(
          'juara',
          `Pemenang Resmi ${w.competitionName}`,
          `Juara 1: ${w.juara1 || '-'} · Juara 2: ${w.juara2 || '-'} · Juara 3: ${w.juara3 || '-'}`
        );
      }
      await refreshAll();
      showToast(nextOfficial ? 'Hasil resmi dikunci & disahkan.' : 'Kunci hasil dibuka.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `winners/${w.id}`);
    }
  };

  const rubricComps = competitions.filter((c) => c.type === 'rubric');

  return (
    <div className="space-y-8">
      {/* Main Overall Winners Table */}
      <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F2142]">
              Rekapitulasi Keseluruhan Juara
            </h2>
            <p className="text-xs text-[#6B7280]">
              HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027 · Hubungkan tiap juara ke kelas untuk perhitungan klasemen otomatis.
            </p>
          </div>
          <button
            onClick={() => exportWinnersPDF(settings, winners)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Daftar Pemenang PDF
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                <th className="py-3 px-4 text-center w-12">No</th>
                <th className="py-3 px-4 text-left">Cabang Lomba</th>
                <th className="py-3 px-4 text-left">Juara 1</th>
                <th className="py-3 px-4 text-left">Juara 2</th>
                <th className="py-3 px-4 text-left">Juara 3</th>
                <th className="py-3 px-4 text-left">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E2]">
              {winners.map((w, idx) => (
                <tr key={w.id} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 px-4 text-center font-mono text-xs text-[#6B7280]">{idx + 1}</td>
                  <td className="py-3 px-4 font-semibold text-[#0F2142]">{w.competitionName}</td>
                  <td className="py-3 px-4 font-semibold text-[#8A6508]">{w.juara1}</td>
                  <td className="py-3 px-4 text-[#334155]">{w.juara2}</td>
                  <td className="py-3 px-4 text-[#334155]">{w.juara3}</td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {w.isOfficial ? (
                      <span className="inline-flex items-center gap-1 text-[#15803D]">
                        <Lock className="w-3 h-3" /> Disahkan
                      </span>
                    ) : (
                      <span className="text-[#6B7280]">Sementara</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    {w.isOfficial && w.juara1 && w.juara1 !== '-' && (
                      <button
                        onClick={async () => {
                          await exportCertificatePDF(settings, {
                            winnerName: w.juara1,
                            awardLabel: 'Juara 1',
                            competitionName: w.competitionName,
                          });
                          showToast(`Piagam Juara 1 ${w.competitionName} diunduh.`);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6508] hover:underline cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Piagam
                      </button>
                    )}
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => setEditing({ ...w })}
                          className="text-xs font-semibold text-[#0F2142] hover:underline cursor-pointer"
                        >
                          Ubah
                        </button>
                        <button
                          onClick={() => handleToggleOfficial(w)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
                        >
                          {w.isOfficial ? (
                            <>
                              <Unlock className="w-3 h-3" /> Buka
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" /> Sahkan
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Klasemen Prestasi Antarkelas */}
      <ClassStandingsPage />

      {/* Detailed Branch Score Reports */}
      <div className="space-y-4">
        <h3 className="font-display text-base font-bold text-[#0F2142]">
          Rincian Hasil Penilaian per Cabang
        </h3>
        <div className="grid grid-cols-1 gap-5">
          {rubricComps.map((comp) => {
            const rows = buildParticipantRecap(participants, scores, comp.id, Boolean(comp.hasPenalty));
            const topRows = rows.slice(0, 5);
            return (
              <div key={comp.id} className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-[#E4E0D9] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#C8961E]" />
                    <h4 className="font-display text-sm font-bold text-[#0F2142]">{comp.name}</h4>
                  </div>
                  <button
                    onClick={() => exportRecapPDF(settings, comp, judgePublicProfiles, rows, true)}
                    className="text-xs font-semibold text-[#7B1124] hover:underline cursor-pointer"
                  >
                    Unduh Berita Acara PDF
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-[#4B5563]">
                        <th className="py-2.5 px-4 text-center w-12">Rank</th>
                        <th className="py-2.5 px-4 text-left">Peserta</th>
                        <th className="py-2.5 px-4 text-right">Rata-Rata</th>
                        {comp.hasPenalty && <th className="py-2.5 px-4 text-right">Pengurangan</th>}
                        <th className="py-2.5 px-4 text-right">Nilai Akhir</th>
                        <th className="py-2.5 px-4 text-left">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE9E2]">
                      {topRows.map((r) => (
                        <tr key={r.participant.id}>
                          <td className="py-2.5 px-4 text-center font-mono font-bold text-[#0F2142]">
                            {r.rank > 0 ? r.rank : '-'}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-[#0F2142]">{r.participant.name}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {r.judgeCount > 0 ? r.averageScore.toFixed(2) : '—'}
                          </td>
                          {comp.hasPenalty && (
                            <td className="py-2.5 px-4 text-right font-mono text-[#7B1124] tabular-nums">
                              {r.penaltyPoints > 0 ? `-${r.penaltyPoints.toFixed(2)}` : '0'}
                            </td>
                          )}
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-[#7B1124] tabular-nums">
                            {r.judgeCount > 0 ? r.finalScore.toFixed(2) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-[#4B5563]">{r.awardLabel}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Winner Modal with Class Linking */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <div className="w-full max-w-lg bg-white rounded-xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#0F2142]">
              Ubah Juara — {editing.competitionName}
            </h3>
            {([1, 2, 3] as const).map((rank) => {
              const nameKey = rank === 1 ? 'juara1' : rank === 2 ? 'juara2' : 'juara3';
              const classKey =
                rank === 1 ? 'juara1ClassId' : rank === 2 ? 'juara2ClassId' : 'juara3ClassId';
              return (
                <div key={rank} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block text-xs space-y-1">
                    <span className="font-semibold">Juara {rank}</span>
                    <input
                      value={editing[nameKey]}
                      onChange={(e) => setEditing({ ...editing, [nameKey]: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
                    />
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="font-semibold">Tautkan Kelas</span>
                    <select
                      value={editing[classKey] || ''}
                      onChange={(e) => setEditing({ ...editing, [classKey]: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white"
                    >
                      <option value="">— Deteksi Otomatis —</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              );
            })}
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => handleSaveWinner(editing)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
