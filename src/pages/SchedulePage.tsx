import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  List,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, makeUniqueId, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type { MatchScheduleItem } from '../types';
import { exportSchedulePDF } from '../utils/exportUtils';
import { formatIndonesianDate, getCompStatusLabel } from '../utils/scoring';

type ViewMode = 'daftar' | 'harian' | 'mingguan' | 'bulanan';

function parseMinutes(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh > 23 || mm > 59) return null;
  return hh * 60 + mm;
}

function normalizeVenue(v?: string): string {
  return (v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function schedulesConflict(a: MatchScheduleItem, b: MatchScheduleItem): boolean {
  if (a.id === b.id) return false;
  if (!a.date || a.date !== b.date) return false;
  const va = normalizeVenue(a.venue);
  const vb = normalizeVenue(b.venue);
  if (!va || !vb || va !== vb) return false;

  const startA = parseMinutes(a.time);
  const startB = parseMinutes(b.time);
  if (startA === null || startB === null) return false;
  const endA = parseMinutes(a.endTime) ?? startA + 60;
  const endB = parseMinutes(b.endTime) ?? startB + 60;
  return startA < endB && startB < endA;
}

export function SchedulePage() {
  const {
    isAdmin,
    isOperator,
    settings,
    competitions,
    schedules,
    announcements,
    pushNotification,
    refreshAll,
    showToast,
  } = useApp();

  const [filterComp, setFilterComp] = useState('all');
  const [viewMode, setViewMode] = useState<ViewMode>('daftar');
  const [selectedDate, setSelectedDate] = useState(
    schedules[0]?.date || '2027-08-18'
  );
  const [schedModal, setSchedModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [annModal, setAnnModal] = useState(false);

  const [sForm, setSForm] = useState({
    competitionId: 'senam',
    title: '',
    date: '2027-08-18',
    time: '08.00 WITA',
    endTime: '09.30 WITA',
    venue: '',
    picName: '',
    notes: '',
  });
  const [aForm, setAForm] = useState({
    title: '',
    body: '',
    date: '2027-08-18',
    priority: 'info' as 'info' | 'penting',
  });

  const compMap = useMemo(
    () => Object.fromEntries(competitions.map((c) => [c.id, c.shortName])),
    [competitions]
  );
  const visibleSchedules = useMemo(
    () =>
      filterComp === 'all'
        ? schedules
        : schedules.filter((s) => s.competitionId === filterComp),
    [filterComp, schedules]
  );

  // Automatic conflict detection across ALL schedules
  const conflictPairs = useMemo(() => {
    const pairs: Array<[MatchScheduleItem, MatchScheduleItem]> = [];
    for (let i = 0; i < schedules.length; i++) {
      for (let j = i + 1; j < schedules.length; j++) {
        if (schedulesConflict(schedules[i], schedules[j])) {
          pairs.push([schedules[i], schedules[j]]);
        }
      }
    }
    return pairs;
  }, [schedules]);

  const conflictIds = useMemo(() => {
    const set = new Set<string>();
    conflictPairs.forEach(([a, b]) => {
      set.add(a.id);
      set.add(b.id);
    });
    return set;
  }, [conflictPairs]);

  // Unique dates for calendar views
  const uniqueDates = useMemo(
    () => Array.from(new Set(visibleSchedules.map((s) => s.date))).sort(),
    [visibleSchedules]
  );

  // Group by week bucket (ISO week start Monday)
  const weeklyGroups = useMemo(() => {
    const map = new Map<string, MatchScheduleItem[]>();
    for (const s of visibleSchedules) {
      const d = new Date(`${s.date}T00:00:00`);
      if (Number.isNaN(d.getTime())) continue;
      const day = (d.getDay() + 6) % 7;
      const monday = new Date(d);
      monday.setDate(d.getDate() - day);
      const key = monday.toISOString().slice(0, 10);
      const arr = map.get(key) || [];
      arr.push(s);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [visibleSchedules]);

  // Monthly calendar grid for selectedDate's month
  const monthGrid = useMemo(() => {
    const base = selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ? selectedDate : '2027-08-18';
    const [yr, mo] = base.split('-').map(Number);
    const first = new Date(yr, mo - 1, 1);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const cells: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < offset; i++) cells.push({ day: null, iso: '' });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    const label = first.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    return { label, cells };
  }, [selectedDate]);

  const openCreateModal = () => {
    setEditingId(null);
    setSForm({
      competitionId: competitions[0]?.id || 'senam',
      title: '',
      date: selectedDate || '2027-08-18',
      time: '08.00 WITA',
      endTime: '09.30 WITA',
      venue: '',
      picName: '',
      notes: '',
    });
    setSchedModal(true);
  };

  const openEditModal = (s: MatchScheduleItem) => {
    setEditingId(s.id);
    setSForm({
      competitionId: s.competitionId,
      title: s.title,
      date: s.date,
      time: s.time,
      endTime: s.endTime || '',
      venue: s.venue,
      picName: s.picName || '',
      notes: s.notes || '',
    });
    setSchedModal(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      const id = editingId || makeUniqueId('sch');
      const existing = editingId ? schedules.find((s) => s.id === editingId) : undefined;
      const payload = {
        id,
        competitionId: sForm.competitionId,
        title: sForm.title.trim(),
        date: sForm.date,
        time: sForm.time.trim(),
        endTime: sForm.endTime.trim(),
        venue: sForm.venue.trim(),
        picName: sForm.picName.trim(),
        notes: sForm.notes.trim(),
        status: existing?.status || ('terjadwal' as const),
        createdAt: existing?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'matchSchedule', id), payload);

      // Warn if conflict detected against saved list
      const simulated: MatchScheduleItem = { ...payload };
      const clash = schedules.find((other) => schedulesConflict(simulated, other));
      await pushNotification(
        'jadwal',
        `${editingId ? 'Jadwal Diperbarui' : 'Jadwal Baru'}: ${sForm.title}`,
        `${sForm.date} · ${sForm.time}${sForm.endTime ? `–${sForm.endTime}` : ''} di ${sForm.venue}`
      );
      await refreshAll();
      setSchedModal(false);
      setEditingId(null);
      if (clash) {
        showToast(
          `Jadwal tersimpan, namun terdeteksi bentrok lokasi & jam dengan "${clash.title}".`,
          'info'
        );
      } else {
        showToast(editingId ? 'Jadwal berhasil diperbarui.' : 'Jadwal baru berhasil ditambahkan.');
      }
    } catch (err) {
      handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.CREATE, 'matchSchedule');
    }
  };

  const handleStatusChange = async (id: string, status: 'terjadwal' | 'berlangsung' | 'selesai') => {
    if (!isAdmin && !isOperator) return;
    try {
      await updateDoc(doc(db, 'matchSchedule', id), { status, updatedAt: serverTimestamp() });
      const target = schedules.find((s) => s.id === id);
      if (target) {
        await pushNotification(
          status === 'berlangsung' ? 'mulai' : status === 'selesai' ? 'selesai' : 'jadwal',
          `Status Jadwal: ${target.title}`,
          `${getCompStatusLabel(status)} · ${target.venue}`
        );
      }
      await refreshAll();
      showToast('Status jadwal diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `matchSchedule/${id}`);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    if (!isAdmin) return;
    try {
      const target = schedules.find((s) => s.id === id);
      await deleteDoc(doc(db, 'matchSchedule', id));
      if (target) {
        await pushNotification('jadwal', `Jadwal Dihapus: ${target.title}`, `Agenda pada ${target.date} dibatalkan/dihapus.`);
      }
      await refreshAll();
      showToast('Jadwal dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `matchSchedule/${id}`);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      const id = makeUniqueId('ann');
      await setDoc(doc(db, 'announcements', id), {
        id,
        ...aForm,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushNotification('pengumuman', aForm.title, aForm.body);
      await refreshAll();
      setAForm({ title: '', body: '', date: '2027-08-18', priority: 'info' });
      setAnnModal(false);
      showToast('Pengumuman berhasil diterbitkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'announcements', id));
      await refreshAll();
      showToast('Pengumuman dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Conflict Detection Banner */}
      {conflictPairs.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-900">
            <p className="font-bold">
              Peringatan Bentrok Jadwal ({conflictPairs.length} konflik terdeteksi)
            </p>
            <ul className="list-disc pl-4 space-y-0.5">
              {conflictPairs.slice(0, 4).map(([a, b]) => (
                <li key={`${a.id}-${b.id}`}>
                  <strong>{a.title}</strong> ({a.time}) dan <strong>{b.title}</strong> ({b.time}) memakai lokasi sama (<strong>{a.venue}</strong>) pada {a.date}.
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Main Schedule Card */}
      <div className="bg-white border border-[#E4E0D9] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F2142]">
              Manajemen Jadwal Terpadu
            </h2>
            <p className="text-xs text-[#6B7280]">
              {settings.eventDate} · {settings.venue}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterComp}
              onChange={(e) => setFilterComp(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#D4CFC5] rounded-lg bg-white"
            >
              <option value="all">Semua Cabang</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName}
                </option>
              ))}
            </select>
            <button
              onClick={() => exportSchedulePDF(settings, visibleSchedules, compMap)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F6F5F2] border border-[#E4E0D9] text-[#0F2142] rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak PDF
            </button>
            {isAdmin && (
              <button
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#7B1124] text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Jadwal
              </button>
            )}
          </div>
        </div>

        {/* View Tabs: Daftar / Harian / Mingguan / Bulanan */}
        <div className="px-6 py-2.5 bg-[#FAF9F6] border-b border-[#E4E0D9] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'daftar', label: 'Daftar Tabel', icon: List },
                { id: 'harian', label: 'Harian', icon: CalendarDays },
                { id: 'mingguan', label: 'Mingguan', icon: CalendarDays },
                { id: 'bulanan', label: 'Bulanan', icon: CalendarDays },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    viewMode === tab.id
                      ? 'bg-[#0F2142] text-white'
                      : 'bg-white border border-[#E4E0D9] text-[#0F2142] hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          {(viewMode === 'harian' || viewMode === 'bulanan') && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1 text-xs border border-[#D4CFC5] rounded-lg bg-white"
            />
          )}
        </div>

        {viewMode === 'daftar' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-xs font-semibold text-[#4B5563]">
                  <th className="py-3 px-4 text-left">Tanggal & Waktu</th>
                  <th className="py-3 px-4 text-left">Cabang</th>
                  <th className="py-3 px-4 text-left">Agenda & PIC</th>
                  <th className="py-3 px-4 text-left">Lokasi</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  {isAdmin && <th className="py-3 px-4 text-right w-24">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE9E2]">
                {visibleSchedules.map((s) => {
                  const isClash = conflictIds.has(s.id);
                  return (
                    <tr
                      key={s.id}
                      className={isClash ? 'bg-amber-50/70' : 'hover:bg-[#FAF9F6]'}
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <p className="font-semibold text-[#0F2142]">{s.date}</p>
                        <p className="text-[#6B7280] font-mono">
                          {s.time}
                          {s.endTime ? ` – ${s.endTime}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#7B1124]">
                        {compMap[s.competitionId] || s.competitionId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-[#0F2142]">{s.title}</p>
                          {isClash && (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          )}
                        </div>
                        {s.picName && (
                          <p className="text-[11px] font-medium text-[#0F2142]/70">
                            PIC: {s.picName}
                          </p>
                        )}
                        {s.notes && <p className="text-xs text-[#6B7280]">{s.notes}</p>}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563]">{s.venue}</td>
                      <td className="py-3 px-4 text-xs">
                        {isAdmin || isOperator ? (
                          <select
                            value={s.status}
                            onChange={(e) =>
                              handleStatusChange(
                                s.id,
                                e.target.value as 'terjadwal' | 'berlangsung' | 'selesai'
                              )
                            }
                            className="px-2 py-1 text-xs border border-[#D4CFC5] rounded bg-white"
                          >
                            <option value="terjadwal">Terjadwal</option>
                            <option value="berlangsung">Berlangsung</option>
                            <option value="selesai">Selesai</option>
                          </select>
                        ) : (
                          <span>{getCompStatusLabel(s.status)}</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => openEditModal(s)}
                            className="p-1.5 text-[#0F2142] hover:bg-slate-100 rounded cursor-pointer mr-1"
                            title="Edit jadwal"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteSchedule(s.id)}
                            className="p-1.5 text-[#7B1124] hover:bg-[#FBECEF] rounded cursor-pointer"
                            title="Hapus jadwal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {viewMode === 'harian' && (
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {uniqueDates.map((d) => (
                <button
                  key={d}
                  onClick={() => setSelectedDate(d)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    selectedDate === d
                      ? 'bg-[#7B1124] text-white'
                      : 'bg-slate-100 text-[#0F2142] hover:bg-slate-200'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <h3 className="font-display text-base font-bold text-[#0F2142]">
              {formatIndonesianDate(selectedDate)}
            </h3>
            <div className="space-y-2.5">
              {visibleSchedules
                .filter((s) => s.date === selectedDate)
                .map((s) => (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      conflictIds.has(s.id)
                        ? 'border-amber-300 bg-amber-50'
                        : 'border-[#E4E0D9] bg-[#FAF9F6]'
                    }`}
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-[#7B1124]">
                        {s.time}
                        {s.endTime ? ` – ${s.endTime}` : ''} · {compMap[s.competitionId] || s.competitionId}
                      </p>
                      <p className="font-display text-sm font-bold text-[#0F2142] mt-0.5">
                        {s.title}
                      </p>
                      <p className="text-xs text-slate-600">
                        Lokasi: {s.venue}
                        {s.picName ? ` · PIC: ${s.picName}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#0F2142]">
                      {getCompStatusLabel(s.status)}
                    </span>
                  </div>
                ))}
              {visibleSchedules.filter((s) => s.date === selectedDate).length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  Tidak ada agenda pada tanggal ini.
                </p>
              )}
            </div>
          </div>
        )}

        {viewMode === 'mingguan' && (
          <div className="p-6 space-y-5">
            {weeklyGroups.map(([mondayIso, items]) => (
              <div key={mondayIso} className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#7B1124]">
                  Pekan Mulai {formatIndonesianDate(mondayIso)}
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((s) => (
                    <div
                      key={s.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        conflictIds.has(s.id)
                          ? 'border-amber-300 bg-amber-50'
                          : 'border-[#E4E0D9] bg-[#FAF9F6]'
                      }`}
                    >
                      <p className="font-mono font-bold text-[#0F2142]">
                        {s.date} · {s.time}
                      </p>
                      <p className="mt-1 font-bold text-[#7B1124]">{s.title}</p>
                      <p className="text-slate-600">{s.venue}</p>
                      {s.picName && <p className="text-slate-500 mt-0.5">PIC: {s.picName}</p>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {weeklyGroups.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">Belum ada jadwal.</p>
            )}
          </div>
        )}

        {viewMode === 'bulanan' && (
          <div className="p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#0F2142] capitalize">
              {monthGrid.label}
            </h3>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGrid.cells.map((cell, idx) => {
                if (!cell.day) return <div key={`empty-${idx}`} className="h-20 sm:h-24 rounded-lg bg-slate-50/50" />;
                const dayEvents = visibleSchedules.filter((s) => s.date === cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setSelectedDate(cell.iso);
                      setViewMode('harian');
                    }}
                    className={`h-20 sm:h-24 rounded-lg border p-1.5 text-left flex flex-col overflow-hidden cursor-pointer ${
                      cell.iso === selectedDate
                        ? 'border-[#7B1124] bg-[#FBECEF]/40'
                        : 'border-[#E4E0D9] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-[11px] font-bold text-[#0F2142]">{cell.day}</span>
                    <div className="mt-1 space-y-0.5 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`truncate rounded px-1 py-0.5 text-[10px] font-medium ${
                            conflictIds.has(ev.id)
                              ? 'bg-amber-200 text-amber-950'
                              : 'bg-[#0F2142] text-white'
                          }`}
                        >
                          {ev.time.slice(0, 5)} {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="text-[10px] text-[#7B1124] font-semibold">
                          +{dayEvents.length - 2} lagi
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Announcements */}
      <div className="bg-white border border-[#E4E0D9] rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-bold text-[#0F2142]">Pengumuman Panitia</h3>
          {isAdmin && (
            <button
              onClick={() => setAnnModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0F2142] text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Pengumuman
            </button>
          )}
        </div>
        <div className="divide-y divide-[#ECE9E2]">
          {announcements.map((a) => (
            <div key={a.id} className="py-3.5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#6B7280] mb-0.5">
                  <span className={a.priority === 'penting' ? 'text-[#7B1124] font-semibold' : ''}>
                    {a.priority === 'penting' ? 'Penting' : 'Informasi'}
                  </span>{' '}
                  · {formatIndonesianDate(a.date)}
                </p>
                <h4 className="font-display text-sm font-bold text-[#0F2142]">{a.title}</h4>
                <p className="text-xs text-[#4B5563] mt-1">{a.body}</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => handleDeleteAnnouncement(a.id)}
                  className="p-1.5 text-[#7B1124] hover:bg-[#FBECEF] rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Add / Edit Schedule Modal */}
      {schedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form
            onSubmit={handleSaveSchedule}
            className="w-full max-w-md bg-white rounded-xl p-6 space-y-3 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F2142]">
              {editingId ? 'Edit Jadwal Lomba' : 'Tambah Jadwal Lomba'}
            </h3>
            <select
              value={sForm.competitionId}
              onChange={(e) => setSForm({ ...sForm, competitionId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white"
            >
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Nama Agenda"
              value={sForm.title}
              onChange={(e) => setSForm({ ...sForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                required
                value={sForm.date}
                onChange={(e) => setSForm({ ...sForm, date: e.target.value })}
                className="px-2.5 py-2 text-xs border border-[#D4CFC5] rounded-lg"
              />
              <input
                required
                placeholder="Mulai 08.00"
                value={sForm.time}
                onChange={(e) => setSForm({ ...sForm, time: e.target.value })}
                className="px-2.5 py-2 text-xs border border-[#D4CFC5] rounded-lg"
              />
              <input
                placeholder="Selesai 09.30"
                value={sForm.endTime}
                onChange={(e) => setSForm({ ...sForm, endTime: e.target.value })}
                className="px-2.5 py-2 text-xs border border-[#D4CFC5] rounded-lg"
              />
            </div>
            <input
              required
              placeholder="Lokasi / Lapangan"
              value={sForm.venue}
              onChange={(e) => setSForm({ ...sForm, venue: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
            />
            <input
              placeholder="Penanggung Jawab (PIC)"
              value={sForm.picName}
              onChange={(e) => setSForm({ ...sForm, picName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
            />
            <input
              placeholder="Catatan tambahan"
              value={sForm.notes}
              onChange={(e) => setSForm({ ...sForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSchedModal(false)}
                className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#7B1124] rounded-lg cursor-pointer"
              >
                {editingId ? 'Simpan Perubahan' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {annModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4">
          <form
            onSubmit={handleSaveAnnouncement}
            className="w-full max-w-md bg-white rounded-xl p-6 space-y-3 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F2142]">Buat Pengumuman</h3>
            <input
              required
              placeholder="Judul Pengumuman"
              value={aForm.title}
              onChange={(e) => setAForm({ ...aForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
            />
            <textarea
              required
              rows={3}
              placeholder="Isi pengumuman..."
              value={aForm.body}
              onChange={(e) => setAForm({ ...aForm, body: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={aForm.date}
                onChange={(e) => setAForm({ ...aForm, date: e.target.value })}
                className="px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg"
              />
              <select
                value={aForm.priority}
                onChange={(e) =>
                  setAForm({ ...aForm, priority: e.target.value as 'info' | 'penting' })
                }
                className="px-3 py-2 text-sm border border-[#D4CFC5] rounded-lg bg-white"
              >
                <option value="info">Informasi</option>
                <option value="penting">Penting</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAnnModal(false)}
                className="px-4 py-2 text-sm border border-[#D4CFC5] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2142] rounded-lg cursor-pointer"
              >
                Terbitkan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

