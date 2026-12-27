import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, Search, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AdminPage } from '../types';
import { exportParticipantsPDF } from '../utils/exportUtils';

interface ParticipantsHubPageProps {
  onNavigate?: (page: AdminPage) => void;
}

export default function ParticipantsHubPage({ onNavigate }: ParticipantsHubPageProps) {
  const { competitions, participants, teams, classes, settings } = useApp();
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const compMap = useMemo(() => {
    const m: Record<string, string> = {};
    competitions.forEach((c) => {
      m[c.id] = c.name;
    });
    return m;
  }, [competitions]);

  const combinedRows = useMemo(() => {
    const list: Array<{
      id: string;
      competitionId: string;
      compName: string;
      drawNumber: number;
      name: string;
      className: string;
      detail: string;
      coach: string;
      targetPage: AdminPage;
    }> = [];

    participants.forEach((p) => {
      const targetPage: AdminPage =
        p.competitionId === 'senam'
          ? 'senam'
          : p.competitionId === 'lbb'
          ? 'lbb'
          : p.competitionId === 'paduan-suara'
          ? 'paduan-suara'
          : 'cerdas-cermat';
      list.push({
        id: p.id,
        competitionId: p.competitionId,
        compName: compMap[p.competitionId] || p.competitionId,
        drawNumber: p.drawNumber || 0,
        name: p.name,
        className: p.className,
        detail: p.members || '-',
        coach: p.coachName || '-',
        targetPage,
      });
    });

    teams.forEach((t) => {
      list.push({
        id: `futsal-${t.id}`,
        competitionId: 'futsal-putri',
        compName: compMap['futsal-putri'] || 'Futsal Putri',
        drawNumber: t.drawNumber || 0,
        name: t.name,
        className: t.className,
        detail: `Kapten: ${t.captainName || '-'}${t.isBye ? ' (BYE 16 Besar)' : ''}`,
        coach: t.coachName || '-',
        targetPage: 'bagan-pertandingan',
      });
    });

    const q = search.trim().toLowerCase();
    return list
      .filter((r) => {
        if (branchFilter !== 'ALL' && r.competitionId !== branchFilter) return false;
        if (classFilter !== 'ALL' && r.className.toUpperCase() !== classFilter.toUpperCase()) return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.className.toLowerCase().includes(q) ||
          r.compName.toLowerCase().includes(q) ||
          r.detail.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.compName.localeCompare(b.compName) || a.drawNumber - b.drawNumber);
  }, [participants, teams, compMap, branchFilter, classFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            Direktori Terpadu
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
            Data Peserta Seluruh Cabang
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Menampilkan gabungan seluruh peserta lomba dan 23 tim Futsal Putri yang terhubung dengan identitas kelas.
          </p>
        </div>
        <button
          onClick={() =>
            exportParticipantsPDF(
              settings,
              branchFilter === 'ALL' ? 'Semua Cabang' : compMap[branchFilter] || branchFilter,
              combinedRows
            )
          }
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Cetak Daftar Peserta PDF
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari peserta, tim, atau kelas..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0F2142] focus:bg-white"
          />
        </div>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
        >
          <option value="ALL">Semua Cabang Lomba</option>
          {competitions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
        >
          <option value="ALL">Semua Kelas ({classes.length})</option>
          {classes.map((c) => (
            <option key={c.id} value={c.name}>
              Kelas {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-center">Undian</th>
                <th className="px-4 py-3 font-semibold">Cabang Lomba</th>
                <th className="px-4 py-3 font-semibold">Nama Peserta / Tim</th>
                <th className="px-4 py-3 font-semibold">Kelas</th>
                <th className="px-4 py-3 font-semibold">Keterangan / Kapten</th>
                <th className="px-4 py-3 font-semibold">Pendamping</th>
                {onNavigate && <th className="px-4 py-3 font-semibold text-right">Kelola</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {combinedRows.length === 0 ? (
                <tr>
                  <td colSpan={onNavigate ? 7 : 6} className="px-4 py-12 text-center text-slate-500">
                    <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    Belum ada peserta yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                combinedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-center tabular-nums font-bold text-[#0F2142]">
                      {row.drawNumber}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#7B1124]">{row.compName}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{row.name}</td>
                    <td className="px-4 py-3 text-slate-700">{row.className}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.detail}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.coach}</td>
                    {onNavigate && (
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => onNavigate(row.targetPage)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F2142] hover:bg-slate-100"
                        >
                          Buka
                          <ArrowRight className="h-3.5 w-3.5" />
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
    </div>
  );
}
