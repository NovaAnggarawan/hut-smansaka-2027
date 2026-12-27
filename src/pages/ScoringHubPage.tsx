import { useState } from 'react';
import { Activity, Flag, HelpCircle, Music } from 'lucide-react';
import { RubricCompetitionPage } from './RubricCompetitionPage';
import { CerdasCermatPage } from './CerdasCermatPage';

type ScoringTab = 'senam' | 'lbb' | 'paduan-suara' | 'cerdas-cermat';

const TABS: Array<{ id: ScoringTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'senam', label: 'Senam Irama', icon: Activity },
  { id: 'lbb', label: 'Baris Berbaris (LBB)', icon: Flag },
  { id: 'paduan-suara', label: 'Paduan Suara', icon: Music },
  { id: 'cerdas-cermat', label: 'Cerdas Cermat', icon: HelpCircle },
];

export default function ScoringHubPage() {
  const [tab, setTab] = useState<ScoringTab>('senam');

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
          Input Nilai Dewan Juri
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
          Penilaian Lomba Terpadu
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pilih cabang lomba di bawah ini untuk mengelola peserta, input nilai dewan juri, pengurangan poin LBB, atau skor langsung Cerdas Cermat.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E4E0D9] pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#7B1124] text-white'
                  : 'bg-white border border-[#E4E0D9] text-[#0F2142] hover:bg-[#F6F5F2]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'cerdas-cermat' ? (
        <CerdasCermatPage />
      ) : (
        <RubricCompetitionPage key={tab} competitionId={tab} />
      )}
    </div>
  );
}
