import React, { useMemo, useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ActivityLogPage() {
  const { isAdmin, activityLogs, refreshAdminLists } = useApp();
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activityLogs;
    return activityLogs.filter(
      (l) =>
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q) ||
        l.targetType.toLowerCase().includes(q)
    );
  }, [activityLogs, search]);

  const formatTime = (ts: unknown) => {
    if (!ts) return '-';
    try {
      const date =
        typeof (ts as { toDate?: () => Date }).toDate === 'function'
          ? (ts as { toDate: () => Date }).toDate()
          : new Date(ts as string | number);
      return date.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '-';
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <History className="mx-auto mb-2 h-8 w-8 text-slate-300" />
        <p className="font-semibold text-[#0F2142]">Akses Terbatas</p>
        <p className="mt-1 text-sm text-slate-500">
          Log aktivitas hanya dapat dilihat oleh Super Admin panitia.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            Audit & Keamanan
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
            Log Aktivitas Sistem
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Riwayat perubahan nilai, pengesahan pemenang, pengelolaan kelas, dan aktivitas petugas panitia.
          </p>
        </div>
        <button
          onClick={async () => {
            setRefreshing(true);
            await refreshAdminLists();
            setRefreshing(false);
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Muat Ulang Log
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari petugas, jenis aksi, atau keterangan..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0F2142] focus:bg-white"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Waktu</th>
                <th className="px-4 py-3 font-semibold">Petugas</th>
                <th className="px-4 py-3 font-semibold">Aksi</th>
                <th className="px-4 py-3 font-semibold">Target</th>
                <th className="px-4 py-3 font-semibold">Rincian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Belum ada log aktivitas yang tercatat.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                      {formatTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0F2142]">{log.actorName}</div>
                      <div className="text-xs text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#7B1124]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{log.targetType}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{log.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
