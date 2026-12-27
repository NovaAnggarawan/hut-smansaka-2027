import { useMemo, useState } from 'react';
import { Award, Building2, Filter, Search, Trophy, UserCheck, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildClassStandings, getCompStatusLabel } from '../utils/scoring';
import { getMatchStatusLabel } from '../utils/bracketGenerator';

interface GlobalSearchPageProps {
  publicMode?: boolean;
}

export default function GlobalSearchPage({ publicMode = false }: GlobalSearchPageProps) {
  const {
    settings,
    classes,
    competitions,
    participants,
    teams,
    judgePublicProfiles,
    matches,
    winners,
  } = useApp();

  const [queryText, setQueryText] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [rankFilter, setRankFilter] = useState('ALL');

  const compMap = useMemo(() => {
    const m: Record<string, string> = {};
    competitions.forEach((c) => {
      m[c.id] = c.shortName || c.name;
    });
    return m;
  }, [competitions]);

  const standings = useMemo(
    () =>
      buildClassStandings(classes, winners, {
        j1: settings.pointsJuara1 ?? 5,
        j2: settings.pointsJuara2 ?? 3,
        j3: settings.pointsJuara3 ?? 1,
      }),
    [classes, winners, settings.pointsJuara1, settings.pointsJuara2, settings.pointsJuara3]
  );

  const q = queryText.trim().toLowerCase();

  const matchedClasses = useMemo(() => {
    return classes.filter((c) => {
      if (classFilter !== 'ALL' && c.name.toUpperCase() !== classFilter.toUpperCase()) return false;
      if (branchFilter !== 'ALL' && !c.competitionIds.includes(branchFilter)) return false;
      if (rankFilter !== 'ALL') {
        const st = standings.find((s) => s.classRoom.id === c.id);
        if (!st || String(st.rank) !== rankFilter) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.homeroomTeacher.toLowerCase().includes(q) ||
        c.classLeader.toLowerCase().includes(q)
      );
    });
  }, [classes, classFilter, branchFilter, rankFilter, standings, q]);

  const matchedParticipants = useMemo(() => {
    const all = [
      ...participants.map((p) => ({
        id: p.id,
        type: 'Peserta',
        competitionId: p.competitionId,
        name: p.name,
        className: p.className,
        detail: `No. Undian ${p.drawNumber}${p.members ? ` · ${p.members}` : ''}`,
      })),
      ...teams.map((t) => ({
        id: `t-${t.id}`,
        type: 'Tim Futsal',
        competitionId: 'futsal-putri',
        name: t.name,
        className: t.className,
        detail: `No. Undian ${t.drawNumber} · Kapten: ${t.captainName || '-'}`,
      })),
    ];
    return all.filter((r) => {
      if (branchFilter !== 'ALL' && r.competitionId !== branchFilter) return false;
      if (classFilter !== 'ALL' && r.className.toUpperCase() !== classFilter.toUpperCase()) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q)
      );
    });
  }, [participants, teams, branchFilter, classFilter, q]);

  // Always use judgePublicProfiles (no PII emails)
  const matchedJudges = useMemo(() => {
    return judgePublicProfiles.filter((j) => {
      if (branchFilter !== 'ALL' && j.competitionId !== branchFilter) return false;
      if (!q) return true;
      return (
        j.name.toLowerCase().includes(q) ||
        j.code.toLowerCase().includes(q) ||
        j.institution.toLowerCase().includes(q)
      );
    });
  }, [judgePublicProfiles, branchFilter, q]);

  const matchedMatches = useMemo(() => {
    return matches.filter((m) => {
      if (branchFilter !== 'ALL' && branchFilter !== 'futsal-putri') return false;
      if (dateFilter && m.scheduledDate !== dateFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (classFilter !== 'ALL') {
        const up = classFilter.toUpperCase();
        const inA = (m.teamAName || '').toUpperCase().includes(up);
        const inB = (m.teamBName || '').toUpperCase().includes(up);
        if (!inA && !inB) return false;
      }
      if (!q) return true;
      return (
        (m.teamAName || '').toLowerCase().includes(q) ||
        (m.teamBName || '').toLowerCase().includes(q) ||
        m.roundLabel.toLowerCase().includes(q) ||
        `#${m.matchNumber}`.includes(q)
      );
    });
  }, [matches, branchFilter, dateFilter, statusFilter, classFilter, q]);

  const matchedWinners = useMemo(() => {
    return winners.filter((w) => {
      if (branchFilter !== 'ALL' && w.competitionId !== branchFilter) return false;
      if (classFilter !== 'ALL') {
        const up = classFilter.toUpperCase();
        const joined = `${w.juara1} ${w.juara2} ${w.juara3}`.toUpperCase();
        if (!joined.includes(up)) return false;
      }
      if (!q) return true;
      return (
        w.competitionName.toLowerCase().includes(q) ||
        w.juara1.toLowerCase().includes(q) ||
        w.juara2.toLowerCase().includes(q) ||
        w.juara3.toLowerCase().includes(q)
      );
    });
  }, [winners, branchFilter, classFilter, q]);

  const matchedComps = useMemo(() => {
    return competitions.filter((c) => {
      if (branchFilter !== 'ALL' && c.id !== branchFilter) return false;
      if (dateFilter && c.scheduleDate !== dateFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.venue || '').toLowerCase().includes(q)
      );
    });
  }, [competitions, branchFilter, dateFilter, q]);

  const totalHits =
    matchedClasses.length +
    matchedParticipants.length +
    matchedJudges.length +
    matchedMatches.length +
    matchedWinners.length +
    matchedComps.length;

  const resetFilters = () => {
    setQueryText('');
    setBranchFilter('ALL');
    setClassFilter('ALL');
    setDateFilter('');
    setStatusFilter('ALL');
    setRankFilter('ALL');
  };

  return (
    <div className="space-y-5">
      {/* Header & Search Bar */}
      <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
              Pencarian Terpadu {publicMode ? 'Publik' : 'Panitia'}
            </p>
            <h1 className="mt-0.5 font-display text-xl font-bold text-[#0F2142]">
              Cari Kelas, Peserta, Juri, Pertandingan & Pemenang
            </h1>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {totalHits} hasil ditemukan
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Ketik nama kelas (mis. X-1), nama tim/peserta, dewan juri, atau cabang lomba..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none focus:border-[#0F2142] focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">Semua Cabang</option>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>{c.shortName || c.name}</option>
            ))}
          </select>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>Kelas {c.name}</option>
            ))}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <select
            value={rankFilter}
            onChange={(e) => setRankFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">Semua Peringkat</option>
            <option value="1">Peringkat 1</option>
            <option value="2">Peringkat 2</option>
            <option value="3">Peringkat 3</option>
            <option value="4">Peringkat 4</option>
            <option value="5">Peringkat 5</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">Semua Status Laga</option>
            <option value="terjadwal">Terjadwal</option>
            <option value="berlangsung">Berlangsung</option>
            <option value="selesai">Selesai</option>
          </select>
          <button
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-100 cursor-pointer"
          >
            <Filter className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Results Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Winners */}
        <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F2142]">
            <Award className="h-4 w-4 text-[#C8961E]" />
            Pemenang ({matchedWinners.length})
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {matchedWinners.map((w) => (
              <div key={w.id} className="py-2.5 space-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F2142]">{w.competitionName}</span>
                  <span className={w.isOfficial ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                    {w.isOfficial ? 'Disahkan' : 'Sementara'}
                  </span>
                </div>
                <p className="text-slate-600">
                  J1: <strong>{w.juara1 || '-'}</strong> · J2: <strong>{w.juara2 || '-'}</strong> · J3: <strong>{w.juara3 || '-'}</strong>
                </p>
              </div>
            ))}
            {matchedWinners.length === 0 && (
              <p className="py-6 text-center text-slate-400">Tidak ada pemenang cocok.</p>
            )}
          </div>
        </section>

        {/* Classes */}
        <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F2142]">
            <Building2 className="h-4 w-4 text-[#0F2142]" />
            Kelas ({matchedClasses.length})
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
            {matchedClasses.map((c) => {
              const st = standings.find((s) => s.classRoom.id === c.id);
              return (
                <div key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-bold text-[#0F2142]">Kelas {c.name}</p>
                    <p className="truncate text-slate-500">
                      Wali: {c.homeroomTeacher} · Ketua: {c.classLeader}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[#7B1124]">
                    Rank #{st?.rank ?? '-'} ({st?.totalPoints ?? 0} pt)
                  </span>
                </div>
              );
            })}
            {matchedClasses.length === 0 && (
              <p className="py-6 text-center text-slate-400">Tidak ada kelas cocok.</p>
            )}
          </div>
        </section>

        {/* Participants & Teams */}
        <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F2142]">
            <Users className="h-4 w-4 text-[#7B1124]" />
            Peserta & Tim ({matchedParticipants.length})
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
            {matchedParticipants.slice(0, 40).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#0F2142]">
                    {p.name} <span className="font-normal text-slate-500">({p.className})</span>
                  </p>
                  <p className="truncate text-slate-500">{p.detail}</p>
                </div>
                <span className="shrink-0 font-semibold text-[#7B1124]">
                  {compMap[p.competitionId] || p.competitionId}
                </span>
              </div>
            ))}
            {matchedParticipants.length === 0 && (
              <p className="py-6 text-center text-slate-400">Tidak ada peserta/tim cocok.</p>
            )}
          </div>
        </section>

        {/* Judges (public profiles only, zero PII email) */}
        <section className="rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F2142]">
            <UserCheck className="h-4 w-4 text-emerald-700" />
            Dewan Juri ({matchedJudges.length})
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
            {matchedJudges.map((j) => (
              <div key={j.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#0F2142]">
                    {j.code} · {j.name}
                  </p>
                  <p className="truncate text-slate-500">{j.institution}</p>
                </div>
                <span className="shrink-0 font-semibold text-[#0F2142]">
                  {compMap[j.competitionId] || j.competitionId}
                </span>
              </div>
            ))}
            {matchedJudges.length === 0 && (
              <p className="py-6 text-center text-slate-400">Tidak ada juri cocok.</p>
            )}
          </div>
        </section>

        {/* Futsal Matches */}
        <section className="lg:col-span-2 rounded-2xl border border-[#E4E0D9] bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F2142]">
            <Trophy className="h-4 w-4 text-[#C8961E]" />
            Hasil Pertandingan Futsal ({matchedMatches.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">No</th>
                  <th className="px-3 py-2">Babak</th>
                  <th className="px-3 py-2">Tanggal</th>
                  <th className="px-3 py-2 text-right">Tim A</th>
                  <th className="px-3 py-2 text-center">Skor</th>
                  <th className="px-3 py-2">Tim B</th>
                  <th className="px-3 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matchedMatches.slice(0, 25).map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 font-mono text-slate-500">#{m.matchNumber}</td>
                    <td className="px-3 py-2 font-semibold text-[#0F2142]">{m.roundLabel}</td>
                    <td className="px-3 py-2 text-slate-500">{m.scheduledDate || '-'}</td>
                    <td className="px-3 py-2 text-right font-semibold">{m.teamAName || 'TBD'}</td>
                    <td className="px-3 py-2 text-center font-mono font-bold text-[#7B1124]">
                      {m.scoreA} – {m.scoreB}
                    </td>
                    <td className="px-3 py-2 font-semibold">{m.teamBName || 'TBD'}</td>
                    <td className="px-3 py-2 text-center text-slate-600">{getMatchStatusLabel(m.status)}</td>
                  </tr>
                ))}
                {matchedMatches.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                      Tidak ada pertandingan sesuai filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Competitions summary */}
        {matchedComps.length > 0 && (
          <section className="lg:col-span-2 rounded-2xl border border-[#E4E0D9] bg-white p-5">
            <h3 className="mb-3 text-sm font-bold text-[#0F2142]">
              Cabang Lomba ({matchedComps.length})
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {matchedComps.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="font-bold text-[#0F2142]">{c.name}</p>
                  <p className="mt-0.5 text-slate-500">
                    {c.venue || 'SMAN 1 Tejakula'} · {getCompStatusLabel(c.status)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
