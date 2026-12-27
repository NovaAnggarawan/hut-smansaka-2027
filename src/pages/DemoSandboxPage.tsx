import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FlaskConical,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import {
  SEED_CLASSES,
  SEED_COMPETITIONS,
  SEED_CRITERIA,
  SEED_FUTSAL_TEAMS,
  SEED_PARTICIPANTS,
} from '../data/seedData';
import type { FutsalTeam, MatchResult } from '../types';
import {
  formatTimerMMSS,
  generateKnockoutBracket,
  validateBracketIntegrity,
} from '../utils/bracketGenerator';
import {
  calculateWeightedTotal,
  validateCriteriaWeights,
  validateScoreValue,
} from '../utils/scoring';

type DemoTab = 'kelas' | 'penilaian' | 'futsal' | 'live' | 'juara';

function buildInitialDemoMatches(): MatchResult[] {
  const raw = generateKnockoutBracket(SEED_FUTSAL_TEAMS as FutsalTeam[], {
    halfMinutes: 15,
    breakMinutes: 5,
    extraMinutes: 5,
    startDate: '2027-08-18',
  });
  return raw.map((m) => ({ ...m, updatedAt: new Date().toISOString() }));
}

export default function DemoSandboxPage() {
  const [demoActive, setDemoActive] = useState(false);
  const [tab, setTab] = useState<DemoTab>('futsal');

  // Fully isolated in-memory state — ZERO Firestore writes!
  const [demoMatches, setDemoMatches] = useState<MatchResult[]>(() => buildInitialDemoMatches());
  const [simCompId, setSimCompId] = useState<'senam' | 'lbb' | 'paduan-suara'>('senam');
  const [simScores, setSimScores] = useState<Record<string, string>>({});
  const [simPenalty, setSimPenalty] = useState('0');

  // Local Live Score sandbox state
  const [liveScoreA, setLiveScoreA] = useState(2);
  const [liveScoreB, setLiveScoreB] = useState(1);
  const [liveSeconds, setLiveSeconds] = useState(12 * 60 + 30);
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveLog, setLiveLog] = useState<string[]>([
    '05\' — GOL Simulasi XII-1 oleh Pemain Demo A',
    '09\' — GOL Simulasi XI-2 oleh Pemain Demo B',
    '11\' — GOL Simulasi XII-1 oleh Pemain Demo C',
  ]);

  useEffect(() => {
    if (!demoActive || !liveRunning) return;
    const id = setInterval(() => {
      setLiveSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [demoActive, liveRunning]);

  const demoCriteria = useMemo(
    () => SEED_CRITERIA.filter((c) => c.competitionId === simCompId).sort((a, b) => a.order - b.order),
    [simCompId]
  );
  const demoWeightCheck = useMemo(() => validateCriteriaWeights(demoCriteria), [demoCriteria]);
  const demoBracketCheck = useMemo(
    () => validateBracketIntegrity(SEED_FUTSAL_TEAMS as FutsalTeam[], demoMatches),
    [demoMatches]
  );

  const simEval = useMemo(() => {
    const nums: Record<string, number> = {};
    for (const c of demoCriteria) {
      const check = validateScoreValue(simScores[c.id]);
      if (!check.valid || check.value === undefined) return { ready: false, total: 0, pen: 0, final: 0 };
      nums[c.id] = check.value;
    }
    const total = calculateWeightedTotal(demoCriteria, nums);
    const pen = simCompId === 'lbb' ? Math.max(0, Number(simPenalty) || 0) : 0;
    return { ready: true, total, pen, final: Math.max(0, Math.round((total - pen) * 100) / 100) };
  }, [demoCriteria, simScores, simCompId, simPenalty]);

  const simulateMatchesBatch = (roundOnly: boolean) => {
    setDemoMatches((prev) => {
      const next = prev.map((m) => ({ ...m }));
      const byId = new Map(next.map((m) => [m.id, m]));

      const playMatch = (m: MatchResult) => {
        if (m.status === 'selesai' || !m.teamAId || !m.teamBId) return false;
        const sA = Math.floor(Math.random() * 5);
        const sB = Math.floor(Math.random() * 5);
        let pA = 0;
        let pB = 0;
        if (sA === sB) {
          pA = 3 + Math.floor(Math.random() * 3);
          pB = Math.floor(Math.random() * 3);
          if (pA === pB) pA += 1;
        }
        const aWins = sA === sB ? pA > pB : sA > sB;
        const wId = aWins ? m.teamAId : m.teamBId;
        const wName = aWins ? m.teamAName : m.teamBName;
        const wColor = aWins ? m.teamAColor : m.teamBColor;
        const wCode = aWins ? m.teamACode : m.teamBCode;

        const lId = aWins ? m.teamBId : m.teamAId;
        const lName = aWins ? m.teamBName : m.teamAName;
        const lColor = aWins ? m.teamBColor : m.teamAColor;
        const lCode = aWins ? m.teamBCode : m.teamACode;

        m.scoreA = sA;
        m.scoreB = sB;
        m.penaltyA = pA;
        m.penaltyB = pB;
        m.winnerId = wId;
        m.winnerName = wName;
        m.status = 'selesai';
        m.timerSeconds = 0;
        m.timerRunning = false;

        if (m.nextMatchId && m.nextSlot) {
          const target = byId.get(m.nextMatchId);
          if (target) {
            if (m.nextSlot === 'teamA') {
              target.teamAId = wId;
              target.teamAName = wName;
              target.teamAColor = wColor;
              target.teamACode = wCode;
            } else {
              target.teamBId = wId;
              target.teamBName = wName;
              target.teamBColor = wColor;
              target.teamBCode = wCode;
            }
          }
        }
        if (m.loserNextMatchId && m.loserNextSlot) {
          const lTarget = byId.get(m.loserNextMatchId);
          if (lTarget) {
            if (m.loserNextSlot === 'teamA') {
              lTarget.teamAId = lId;
              lTarget.teamAName = lName;
              lTarget.teamAColor = lColor;
              lTarget.teamACode = lCode;
            } else {
              lTarget.teamBId = lId;
              lTarget.teamBName = lName;
              lTarget.teamBColor = lColor;
              lTarget.teamBCode = lCode;
            }
          }
        }
        return true;
      };

      const ready = next
        .filter((m) => m.status !== 'selesai' && m.teamAId && m.teamBId)
        .sort((a, b) => a.roundOrder - b.roundOrder || a.matchNumber - b.matchNumber);

      if (ready.length === 0) return next;

      if (roundOnly) {
        const minRound = ready[0].roundOrder;
        ready.filter((m) => m.roundOrder === minRound).forEach(playMatch);
      } else {
        let guard = 0;
        while (guard++ < 30) {
          const pending = next.filter((m) => m.status !== 'selesai' && m.teamAId && m.teamBId);
          if (pending.length === 0) break;
          pending.forEach(playMatch);
        }
      }
      return next;
    });
  };

  const resetDemoBracket = () => {
    setDemoMatches(buildInitialDemoMatches());
  };

  const finalDemo = demoMatches.find((m) => m.round === 'final');
  const thirdDemo = demoMatches.find((m) => m.round === 'juara_3');
  const finishedDemoCount = demoMatches.filter((m) => m.status === 'selesai').length;
  const demoJ1 = finalDemo?.status === 'selesai' ? finalDemo.winnerName : 'Belum selesai';
  const demoJ2 =
    finalDemo?.status === 'selesai'
      ? finalDemo.winnerId === finalDemo.teamAId
        ? finalDemo.teamBName
        : finalDemo.teamAName
      : 'Belum selesai';
  const demoJ3 = thirdDemo?.status === 'selesai' ? thirdDemo.winnerName : 'Belum selesai';

  if (!demoActive) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-[#DEB342]/70 bg-[#FEFBF2] p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F2142] text-[#DEB342]">
            <FlaskConical className="h-7 w-7" />
          </div>
          <div className="space-y-1.5 max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-widest text-[#7B1124]">
              Lingkungan Uji Terisolasi (Sandbox)
            </p>
            <h2 className="font-display text-2xl font-bold text-[#0F2142]">
              Mode DEMO & Simulasi HUT ke-40
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Uji alur 23 kelas, perhitungan bobot nilai, simulasi turnamen Futsal Putri 23 tim (7 pendahuluan + 9 BYE = 23 laga), papan Live Score, dan pratinjau pengumuman juara <strong>tanpa pernah mengubah atau menulis data resmi ke database Firebase</strong>.
            </p>
          </div>
          <div className="pt-2">
            <button
              onClick={() => setDemoActive(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7B1124] px-6 py-3 text-sm font-bold text-white hover:bg-[#620D1D] cursor-pointer shadow-sm"
            >
              <Play className="h-4 w-4" />
              AKTIFKAN MODE DEMO
            </button>
          </div>
          <div className="pt-2 inline-flex items-center gap-2 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            Database resmi aman 100% — seluruh simulasi hanya berjalan di memori sementara perangkat ini.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Persistent Sandbox Banner */}
      <div className="rounded-xl border-2 border-[#7B1124] bg-[#7B1124] px-5 py-3.5 text-white flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <FlaskConical className="h-5 w-5 text-[#DEB342] shrink-0" />
          <div>
            <p className="text-xs font-bold tracking-wider uppercase text-[#DEB342]">
              MODE DEMO AKTIF — DATA SIMULASI TERPISAH
            </p>
            <p className="text-xs text-white/90">
              Tidak ada perubahan pada halaman ini yang disimpan ke database resmi Firebase.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setLiveRunning(false);
            setDemoActive(false);
          }}
          className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#7B1124] hover:bg-[#F6F5F2] cursor-pointer shrink-0"
        >
          KELUAR MODE DEMO
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EAE7E0] rounded-lg overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: 'futsal', label: 'Simulasi Futsal 23 Tim' },
            { id: 'penilaian', label: 'Simulasi Penilaian' },
            { id: 'live', label: 'Simulasi Live Score' },
            { id: 'juara', label: 'Simulasi Pengumuman Juara' },
            { id: 'kelas', label: 'Data Contoh 23 Kelas' },
          ] as Array<{ id: DemoTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id ? 'bg-white text-[#0F2142] shadow-sm' : 'text-[#4B5563] hover:text-[#0F2142]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: FUTSAL 23-TEAM SIMULATION */}
      {tab === 'futsal' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E4E0D9] bg-white p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2142]">
                Simulasi Sistem Gugur Futsal Putri (23 Tim)
              </h3>
              <p className="text-xs text-[#6B7280]">
                {finishedDemoCount} / {demoMatches.length} laga selesai (7 Pendahuluan + 9 BYE → 16 Besar → QF → SF → Juara 3 & Final)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => simulateMatchesBatch(true)}
                disabled={finishedDemoCount >= demoMatches.length}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                Simulasikan Babak Berikutnya
              </button>
              <button
                onClick={() => simulateMatchesBatch(false)}
                disabled={finishedDemoCount >= demoMatches.length}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B1124] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-45"
              >
                <Trophy className="h-3.5 w-3.5 text-[#DEB342]" />
                Simulasikan Semua (23 Laga)
              </button>
              <button
                onClick={resetDemoBracket}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4CFC5] bg-[#F6F5F2] px-3.5 py-2 text-xs font-semibold text-[#0F2142] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
              demoBracketCheck.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-300 bg-red-50 text-red-900'
            }`}
          >
            {demoBracketCheck.valid ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            )}
            <span>
              {demoBracketCheck.valid
                ? `Validasi Integritas Bagan Simulasi: VALID (${demoBracketCheck.teamCount} tim unik, ${demoBracketCheck.matchCount} laga, tanpa duplikasi slot).`
                : demoBracketCheck.issues.join(' ')}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E4E0D9] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F5F2] border-b border-[#E4E0D9] text-[#4B5563]">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-14">No</th>
                    <th className="py-2.5 px-3 text-left">Babak</th>
                    <th className="py-2.5 px-3 text-right">Tim A</th>
                    <th className="py-2.5 px-3 text-center w-24">Skor</th>
                    <th className="py-2.5 px-3 text-left">Tim B</th>
                    <th className="py-2.5 px-3 text-left">Pemenang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E2]">
                  {demoMatches.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 px-3 text-center font-mono text-slate-500">#{m.matchNumber}</td>
                      <td className="py-2 px-3 font-semibold text-[#0F2142]">{m.roundLabel}</td>
                      <td className={`py-2 px-3 text-right ${m.winnerId === m.teamAId && m.winnerId ? 'font-bold text-[#0F2142]' : 'text-slate-600'}`}>
                        {m.teamAName}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-[#7B1124] tabular-nums">
                        {m.status === 'selesai' ? `${m.scoreA} – ${m.scoreB}` : '—'}
                        {Boolean(m.penaltyA || m.penaltyB) && (
                          <span className="block text-[10px] text-slate-500">Pen {m.penaltyA}-{m.penaltyB}</span>
                        )}
                      </td>
                      <td className={`py-2 px-3 text-left ${m.winnerId === m.teamBId && m.winnerId ? 'font-bold text-[#0F2142]' : 'text-slate-600'}`}>
                        {m.teamBName}
                      </td>
                      <td className="py-2 px-3 font-semibold text-emerald-700">{m.winnerName || 'Menunggu'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SCORING SIMULATION */}
      {tab === 'penilaian' && (
        <div className="rounded-xl border border-[#E4E0D9] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2142]">
                Simulasi Perhitungan Nilai Berbobot
              </h3>
              <p className="text-xs text-[#6B7280]">
                Menguji aturan bobot = 100% dan pencegahan nilai kosong berubah otomatis menjadi 0.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['senam', 'lbb', 'paduan-suara'] as const).map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    setSimCompId(id);
                    setSimScores({});
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    simCompId === id ? 'bg-[#7B1124] text-white' : 'bg-[#F6F5F2] text-[#0F2142]'
                  }`}
                >
                  {id === 'senam' ? 'Senam Irama' : id === 'lbb' ? 'LBB' : 'Paduan Suara'}
                </button>
              ))}
              <button
                onClick={() => {
                  const next: Record<string, string> = {};
                  demoCriteria.forEach((c, idx) => {
                    next[c.id] = String(85 + (idx % 4) * 3);
                  });
                  setSimScores(next);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#FBF4DE] text-[#0F2142] border border-[#DEB342] cursor-pointer"
              >
                Isi Nilai Acuan
              </button>
            </div>
          </div>

          <div className={`rounded-lg border px-4 py-2.5 text-xs ${demoWeightCheck.valid ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
            Status bobot cabang: <strong>{demoWeightCheck.message}</strong>
          </div>

          <div className="divide-y divide-[#ECE9E2]">
            {demoCriteria.map((c) => {
              const raw = simScores[c.id] ?? '';
              const check = validateScoreValue(raw);
              return (
                <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#0F2142]">{c.name}</p>
                    <p className="text-xs text-[#6B7280]">Bobot {c.weight}%</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {!check.valid && raw !== '' && (
                      <span className="text-[11px] font-medium text-red-600">{check.error}</span>
                    )}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      placeholder="0–100"
                      value={raw}
                      onChange={(e) => setSimScores((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      className="w-24 px-3 py-1.5 font-mono text-sm text-right border border-[#D4CFC5] rounded-lg"
                    />
                  </div>
                </div>
              );
            })}
            {simCompId === 'lbb' && (
              <div className="py-3 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#7B1124]">Simulasi Pengurangan Poin LBB</p>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={simPenalty}
                  onChange={(e) => setSimPenalty(e.target.value)}
                  className="w-24 px-3 py-1.5 font-mono text-sm text-right border border-[#D4CFC5] rounded-lg"
                />
              </div>
            )}
          </div>

          <div className="border-t border-[#ECE9E2] pt-4 text-right">
            <p className="text-xs text-[#6B7280]">Hasil Akhir Simulasi</p>
            <p className="font-mono text-3xl font-bold text-[#7B1124] tabular-nums">
              {simEval.ready ? simEval.final.toFixed(2) : 'Lengkapi seluruh kriteria'}
            </p>
          </div>
        </div>
      )}

      {/* TAB: LIVE SCORE SANDBOX */}
      {tab === 'live' && (
        <div className="rounded-2xl bg-[#091326] text-white p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between text-xs text-[#DEB342]">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Radio className="h-3.5 w-3.5" /> SIMULASI LIVE SCORE (LOKAL)
            </span>
            <span>TIDAK TERSIMPAN KE DATABASE</span>
          </div>
          <div className="grid grid-cols-3 items-center gap-4 text-center">
            <div>
              <p className="font-display text-lg sm:text-xl font-bold">Kelas XII-1 (Demo)</p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-5xl sm:text-6xl font-bold tabular-nums">
                {liveScoreA} : {liveScoreB}
              </p>
              <div className="inline-block rounded-lg bg-black/50 border border-white/15 px-5 py-1.5 font-mono text-2xl font-bold text-[#DEB342] tabular-nums">
                {formatTimerMMSS(liveSeconds)}
              </div>
            </div>
            <div>
              <p className="font-display text-lg sm:text-xl font-bold">Kelas XI-2 (Demo)</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={() => setLiveRunning((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DEB342] px-4 py-2 text-xs font-bold text-[#0F2142] cursor-pointer"
            >
              {liveRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {liveRunning ? 'PAUSE' : 'START TIMER'}
            </button>
            <button
              onClick={() => {
                setLiveScoreA((s) => s + 1);
                setLiveLog((prev) => [`GOL Simulasi XII-1 (${formatTimerMMSS(liveSeconds)})`, ...prev]);
              }}
              className="rounded-lg bg-[#7B1124] px-4 py-2 text-xs font-bold cursor-pointer"
            >
              +1 Gol XII-1
            </button>
            <button
              onClick={() => {
                setLiveScoreB((s) => s + 1);
                setLiveLog((prev) => [`GOL Simulasi XI-2 (${formatTimerMMSS(liveSeconds)})`, ...prev]);
              }}
              className="rounded-lg bg-[#1E3E75] px-4 py-2 text-xs font-bold cursor-pointer"
            >
              +1 Gol XI-2
            </button>
            <button
              onClick={() => {
                setLiveRunning(false);
                setLiveScoreA(0);
                setLiveScoreB(0);
                setLiveSeconds(15 * 60);
                setLiveLog(['Timer & skor simulasi direset.']);
              }}
              className="rounded-lg bg-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Reset Simulasi
            </button>
          </div>
          <div className="border-t border-white/15 pt-4 space-y-1 text-xs text-white/80">
            {liveLog.slice(0, 6).map((item, idx) => (
              <p key={idx}>• {item}</p>
            ))}
          </div>
        </div>
      )}

      {/* TAB: WINNER ANNOUNCEMENT PREVIEW */}
      {tab === 'juara' && (
        <div className="rounded-2xl border border-[#DEB342] bg-gradient-to-br from-[#0F2142] to-[#560B19] p-8 text-white space-y-6">
          <div className="text-center space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-[#DEB342]">
              Pratinjau Pengumuman Pemenang (Mode Demo)
            </p>
            <h3 className="font-display text-2xl font-bold">Podium Simulasi Futsal Putri</h3>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-center">
            <div className="rounded-xl border border-white/20 bg-white/10 p-5">
              <Award className="mx-auto h-7 w-7 text-slate-200 mb-2" />
              <p className="text-xs uppercase text-white/70">Juara 2</p>
              <p className="font-display text-lg font-bold mt-1">{demoJ2}</p>
            </div>
            <div className="rounded-xl border-2 border-[#DEB342] bg-[#DEB342]/15 p-5">
              <Trophy className="mx-auto h-9 w-9 text-[#DEB342] mb-2" />
              <p className="text-xs uppercase text-[#DEB342] font-bold">Juara 1</p>
              <p className="font-display text-xl font-bold mt-1">{demoJ1}</p>
            </div>
            <div className="rounded-xl border border-white/20 bg-white/10 p-5">
              <Award className="mx-auto h-7 w-7 text-amber-400 mb-2" />
              <p className="text-xs uppercase text-white/70">Juara 3</p>
              <p className="font-display text-lg font-bold mt-1">{demoJ3}</p>
            </div>
          </div>
          <p className="text-center text-xs text-white/75">
            {finishedDemoCount < demoMatches.length
              ? 'Buka tab "Simulasi Futsal 23 Tim" lalu klik "Simulasikan Semua (23 Laga)" untuk melihat podium terisi lengkap.'
              : 'Seluruh 23 pertandingan simulasi selesai! Data resmi di database tetap tidak tersentuh.'}
          </p>
        </div>
      )}

      {/* TAB: 23 CLASSES & 5 COMPETITIONS */}
      {tab === 'kelas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Kelas Contoh</p>
              <p className="font-display text-2xl font-bold text-[#0F2142] tabular-nums">{SEED_CLASSES.length}</p>
            </div>
            <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Cabang Lomba</p>
              <p className="font-display text-2xl font-bold text-[#7B1124] tabular-nums">{SEED_COMPETITIONS.length}</p>
            </div>
            <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Peserta Contoh</p>
              <p className="font-display text-2xl font-bold text-[#0F2142] tabular-nums">{SEED_PARTICIPANTS.length}</p>
            </div>
            <div className="rounded-xl border border-[#E4E0D9] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Tim Futsal Contoh</p>
              <p className="font-display text-2xl font-bold text-[#0F2142] tabular-nums">{SEED_FUTSAL_TEAMS.length}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {SEED_CLASSES.map((cls) => (
              <div key={cls.id} className="rounded-lg border border-[#E4E0D9] bg-white p-3 text-xs">
                <p className="font-display font-bold text-[#0F2142]">Kelas {cls.name}</p>
                <p className="text-[11px] text-[#6B7280] truncate">{cls.homeroomTeacher}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
