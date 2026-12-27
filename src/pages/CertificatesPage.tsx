import { useMemo, useState } from 'react';
import { Award, CheckSquare, Download, FileBadge, Printer, Square, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { resolveSpecialAwards, type SpecialAwardSummary } from '../utils/championship';
import {
  exportBulkCertificatesPDF,
  exportCertificatePDF,
  type CertificatePayload,
  type CertificateTemplateType,
} from '../utils/exportUtils';

const TEMPLATES: Array<{
  id: CertificateTemplateType;
  label: string;
  desc: string;
  accent: string;
  border: string;
}> = [
  { id: 'Juara 1', label: 'Juara 1', desc: 'Piagam emas peraih Juara 1 cabang', accent: 'text-[#8A640E]', border: 'border-[#C8961E]' },
  { id: 'Juara 2', label: 'Juara 2', desc: 'Piagam perak peraih Juara 2 cabang', accent: 'text-slate-600', border: 'border-slate-400' },
  { id: 'Juara 3', label: 'Juara 3', desc: 'Piagam perunggu peraih Juara 3 cabang', accent: 'text-amber-800', border: 'border-amber-700' },
  { id: 'Juara Umum 1', label: 'Juara Umum 1', desc: 'Piagam emas Juara Umum 1 HUT ke-40', accent: 'text-[#8A640E]', border: 'border-[#C8961E]' },
  { id: 'Juara Umum 2', label: 'Juara Umum 2', desc: 'Piagam perak Juara Umum 2 HUT ke-40', accent: 'text-slate-600', border: 'border-slate-400' },
  { id: 'Juara Umum 3', label: 'Juara Umum 3', desc: 'Piagam perunggu Juara Umum 3 HUT ke-40', accent: 'text-amber-800', border: 'border-amber-700' },
  { id: 'Kelas Terbaik Bidang Seni', label: 'Terbaik Seni', desc: 'Senam Irama, Paduan Suara & Cerdas Cermat', accent: 'text-[#7B1124]', border: 'border-[#7B1124]' },
  { id: 'Kelas Terbaik Bidang Olahraga', label: 'Terbaik Olahraga', desc: 'Baris Berbaris (LBB) & Futsal Putri', accent: 'text-[#0F2142]', border: 'border-[#0F2142]' },
  { id: 'Kelas Paling Sportif', label: 'Paling Sportif', desc: 'Penilaian resmi 5 aspek sportivitas', accent: 'text-emerald-700', border: 'border-emerald-600' },
  { id: 'Kelas Terfavorit', label: 'Terfavorit', desc: 'Pemenang voting publik kelas terfavorit', accent: 'text-amber-700', border: 'border-amber-600' },
  { id: 'Peserta', label: 'Peserta', desc: 'Sertifikat keikutsertaan peserta / tim', accent: 'text-emerald-700', border: 'border-emerald-600' },
  { id: 'Juri', label: 'Juri', desc: 'Sertifikat penghargaan dewan juri', accent: 'text-[#0F2142]', border: 'border-[#0F2142]' },
  { id: 'Panitia', label: 'Panitia', desc: 'Sertifikat pengabdian panitia HUT ke-40', accent: 'text-[#7B1124]', border: 'border-[#7B1124]' },
];

const SPECIAL_TEMPLATE_KEY: Partial<Record<CertificateTemplateType, SpecialAwardSummary['key']>> = {
  'Juara Umum 1': 'general1',
  'Juara Umum 2': 'general2',
  'Juara Umum 3': 'general3',
  'Kelas Terbaik Bidang Seni': 'bestArt',
  'Kelas Terbaik Bidang Olahraga': 'bestSport',
  'Kelas Paling Sportif': 'mostSporty',
  'Kelas Terfavorit': 'favorite',
};

const TEMPLATE_CODE: Record<CertificateTemplateType, string> = {
  'Juara 1': 'J1',
  'Juara 2': 'J2',
  'Juara 3': 'J3',
  'Juara Umum 1': 'JU1',
  'Juara Umum 2': 'JU2',
  'Juara Umum 3': 'JU3',
  'Kelas Terbaik Bidang Seni': 'KSN',
  'Kelas Terbaik Bidang Olahraga': 'KOR',
  'Kelas Paling Sportif': 'KSP',
  'Kelas Terfavorit': 'KFV',
  Peserta: 'PS',
  Juri: 'JR',
  Panitia: 'PN',
};

interface RecipientOption {
  id: string;
  name: string;
  competitionName: string;
  awardLabel: string;
  certNo: string;
}

export default function CertificatesPage() {
  const {
    settings,
    classes,
    competitions,
    participants,
    teams,
    judgePublicProfiles,
    winners,
    sportsmanshipResults,
    voteTallies,
    votingConfig,
    schoolLogoSrc,
    hutLogoSrc,
    showToast,
  } = useApp();

  const eventYear = settings.eventYear || '2027';
  const [template, setTemplate] = useState<CertificateTemplateType>('Juara 1');
  const [recipientName, setRecipientName] = useState('');
  const [competitionName, setCompetitionName] = useState(
    competitions[0]?.name || 'Senam Irama Sat Nangun Kerti Loka Bali'
  );
  const [awardLabel, setAwardLabel] = useState('Juara 1');
  const [certificateNo, setCertificateNo] = useState(
    `001/PAN-HUT/SMANTEK/VIII/${eventYear}`
  );
  const [bulkSelected, setBulkSelected] = useState<Record<string, boolean>>({});
  const [exporting, setExporting] = useState(false);

  const compMap = useMemo(() => {
    const m: Record<string, string> = {};
    competitions.forEach((c) => {
      m[c.id] = c.name;
    });
    return m;
  }, [competitions]);

  const specialAwards = useMemo(
    () =>
      resolveSpecialAwards({
        settings,
        classes,
        winners,
        sportsmanshipResults,
        voteTallies,
        votingLocked: Boolean(votingConfig.isLocked),
      }),
    [settings, classes, winners, sportsmanshipResults, voteTallies, votingConfig.isLocked]
  );

  // Build recipient candidates dynamically from live database for active template
  const candidates: RecipientOption[] = useMemo(() => {
    const prefix = TEMPLATE_CODE[template] || 'SR';

    if (SPECIAL_TEMPLATE_KEY[template]) {
      const awardKey = SPECIAL_TEMPLATE_KEY[template]!;
      const award = specialAwards.find((a) => a.key === awardKey);
      if (award && award.winnerName && award.winnerName !== '-') {
        return [
          {
            id: `sp-${award.key}`,
            name: `Kelas ${award.winnerName}`,
            competitionName: award.subtitle,
            awardLabel: award.title,
            certNo: `001/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
          },
        ];
      }
      return [];
    }

    if (template === 'Juara 1' || template === 'Juara 2' || template === 'Juara 3') {
      const list: RecipientOption[] = [];
      winners.forEach((w, idx) => {
        const val =
          template === 'Juara 1' ? w.juara1 : template === 'Juara 2' ? w.juara2 : w.juara3;
        if (val && val !== '-') {
          list.push({
            id: `${w.id}-${prefix}`,
            name: val,
            competitionName: w.competitionName,
            awardLabel: template,
            certNo: `${String(idx + 1).padStart(3, '0')}/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
          });
        }
      });
      return list;
    }

    if (template === 'Peserta') {
      const partList = participants.map((p, idx) => ({
        id: `p-${p.id}`,
        name: `${p.name} (${p.className})`,
        competitionName: compMap[p.competitionId] || p.competitionId,
        awardLabel: 'Peserta',
        certNo: `${String(idx + 1).padStart(3, '0')}/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
      }));
      const teamList = teams.map((t, idx) => ({
        id: `t-${t.id}`,
        name: `${t.name} (${t.className})`,
        competitionName: compMap['futsal-putri'] || 'Futsal Putri',
        awardLabel: 'Peserta',
        certNo: `${String(partList.length + idx + 1).padStart(3, '0')}/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
      }));
      return [...partList, ...teamList];
    }

    if (template === 'Juri') {
      return judgePublicProfiles.map((j, idx) => ({
        id: `j-${j.id}`,
        name: j.name,
        competitionName: compMap[j.competitionId] || j.competitionId,
        awardLabel: `Dewan Juri (${j.institution})`,
        certNo: `${String(idx + 1).padStart(3, '0')}/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
      }));
    }

    // Panitia defaults drawn from official leadership names
    const committeeSeed: RecipientOption[] = [];
    if (settings.chairmanName) {
      committeeSeed.push({
        id: 'pan-ketua',
        name: settings.chairmanName,
        competitionName: `HUT SMA Negeri 1 Tejakula ke-40 Tahun ${eventYear}`,
        awardLabel: 'Ketua Panitia',
        certNo: `001/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
      });
    }
    if (settings.secretaryName) {
      committeeSeed.push({
        id: 'pan-sek',
        name: settings.secretaryName,
        competitionName: `HUT SMA Negeri 1 Tejakula ke-40 Tahun ${eventYear}`,
        awardLabel: 'Sekretaris Panitia',
        certNo: `002/${prefix}/PAN-HUT/SMANTEK/VIII/${eventYear}`,
      });
    }
    return committeeSeed;
  }, [template, specialAwards, winners, participants, teams, judgePublicProfiles, compMap, eventYear, settings.chairmanName, settings.secretaryName]);

  const activeTemplateMeta = TEMPLATES.find((t) => t.id === template) || TEMPLATES[0];

  const handleSelectTemplate = (t: CertificateTemplateType) => {
    setTemplate(t);
    setAwardLabel(
      t === 'Juri' ? 'Dewan Juri' : t === 'Panitia' ? 'Panitia Pelaksana' : t
    );
    setBulkSelected({});
    const code = TEMPLATE_CODE[t] || 'SR';
    setCertificateNo(`001/${code}/PAN-HUT/SMANTEK/VIII/${eventYear}`);
    if (t === 'Panitia') {
      setCompetitionName(`HUT SMA Negeri 1 Tejakula ke-40 Tahun ${eventYear}`);
    } else if (SPECIAL_TEMPLATE_KEY[t]) {
      const award = specialAwards.find((a) => a.key === SPECIAL_TEMPLATE_KEY[t]);
      if (award) {
        setCompetitionName(award.subtitle);
        if (award.winnerName && award.winnerName !== '-') {
          setRecipientName(`Kelas ${award.winnerName}`);
        }
      }
    }
  };

  const applyCandidate = (c: RecipientOption) => {
    setRecipientName(c.name);
    setCompetitionName(c.competitionName);
    setAwardLabel(c.awardLabel);
    setCertificateNo(c.certNo);
  };

  const handleDownloadSingle = async () => {
    if (!recipientName.trim()) {
      showToast('Masukkan atau pilih nama penerima terlebih dahulu.', 'error');
      return;
    }
    setExporting(true);
    try {
      await exportCertificatePDF(settings, {
        winnerName: recipientName.trim(),
        awardLabel: awardLabel.trim() || template,
        competitionName: competitionName.trim(),
        certificateNo: certificateNo.trim(),
        template,
      });
      showToast('Sertifikat PDF berhasil diunduh.');
    } catch (err) {
      console.error(err);
      showToast('Gagal membuat PDF sertifikat.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const selectedBulkItems = candidates.filter((c) => bulkSelected[c.id]);

  const handleDownloadBulk = async () => {
    const targets = selectedBulkItems.length > 0 ? selectedBulkItems : candidates;
    if (targets.length === 0) {
      showToast('Belum ada daftar penerima untuk dicetak massal.', 'error');
      return;
    }
    setExporting(true);
    try {
      const payloads: CertificatePayload[] = targets.map((c) => ({
        winnerName: c.name,
        awardLabel: c.awardLabel,
        competitionName: c.competitionName,
        certificateNo: c.certNo,
        template,
      }));
      await exportBulkCertificatesPDF(
        settings,
        payloads,
        `Sertifikat-Massal-${template.replace(/\s+/g, '-')}-${eventYear}.pdf`
      );
      showToast(`${payloads.length} sertifikat berhasil digabung menjadi 1 PDF.`);
    } catch (err) {
      console.error(err);
      showToast('Gagal membuat PDF massal.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const allSelected = candidates.length > 0 && candidates.every((c) => bulkSelected[c.id]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E4E0D9] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            <FileBadge className="h-4 w-4 text-[#C8961E]" />
            Studio Sertifikat & Piagam Digital
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-[#0F2142]">
            Pembuatan Piagam Resmi & Cetak Massal
          </h2>
          <p className="text-xs text-slate-600">
            13 template otomatis (termasuk Juara Umum 1–3 & Penghargaan Khusus V5) dilengkapi dua logo, penomoran surat, tanda tangan Kepala Sekolah & Ketua Panitia, serta cap sekolah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Halaman
          </button>
          <button
            onClick={handleDownloadBulk}
            disabled={exporting || candidates.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2142] px-4 py-2 text-xs font-semibold text-white hover:bg-[#193363] cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {selectedBulkItems.length > 0
              ? `Unduh ${selectedBulkItems.length} Sertifikat (PDF)`
              : `Buat Massal PDF (${candidates.length})`}
          </button>
        </div>
      </div>

      {/* 6 Template Selector */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 no-print">
        {TEMPLATES.map((t) => {
          const active = template === t.id;
          return (
            <button
              key={t.id}
              onClick={() => handleSelectTemplate(t.id)}
              className={`rounded-xl border-2 p-3 text-left transition cursor-pointer ${
                active
                  ? `${t.border} bg-white shadow-sm`
                  : 'border-[#E4E0D9] bg-white hover:bg-slate-50'
              }`}
            >
              <Award className={`h-5 w-5 ${t.accent}`} />
              <p className="mt-2 font-display text-sm font-bold text-[#0F2142]">{t.label}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{t.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Editor + Live Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form & Quick Picker */}
        <div className="space-y-4 lg:col-span-5 no-print">
          <div className="rounded-2xl border border-[#E4E0D9] bg-white p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#0F2142]">
              Detail Sertifikat ({template})
            </h3>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Nama Penerima / Tim</span>
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Contoh: Tim X-1 atau Nama Lengkap"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Predikat / Penghargaan</span>
              <input
                value={awardLabel}
                onChange={(e) => setAwardLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Cabang Lomba / Kegiatan</span>
              <input
                value={competitionName}
                onChange={(e) => setCompetitionName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#0F2142]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Nomor Sertifikat Otomatis</span>
              <input
                value={certificateNo}
                onChange={(e) => setCertificateNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-[#0F2142]"
              />
            </label>
            <button
              onClick={handleDownloadSingle}
              disabled={exporting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#620D1D] cursor-pointer disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Menyiapkan PDF...' : 'Unduh PDF Sertifikat Ini'}
            </button>
          </div>

          {/* Recipient Picker */}
          <div className="rounded-2xl border border-[#E4E0D9] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F2142]">
                <Users className="h-4 w-4 text-[#C8961E]" />
                Pilih dari Database ({candidates.length})
              </div>
              {candidates.length > 0 && (
                <button
                  onClick={() => {
                    if (allSelected) {
                      setBulkSelected({});
                    } else {
                      const next: Record<string, boolean> = {};
                      candidates.forEach((c) => {
                        next[c.id] = true;
                      });
                      setBulkSelected(next);
                    }
                  }}
                  className="text-[11px] font-semibold text-[#7B1124] hover:underline cursor-pointer"
                >
                  {allSelected ? 'Batal Semua' : 'Pilih Semua'}
                </button>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {candidates.map((c) => {
                const checked = Boolean(bulkSelected[c.id]);
                return (
                  <div
                    key={c.id}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setBulkSelected((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
                      }
                      className="text-[#0F2142] cursor-pointer shrink-0"
                      aria-label={`Pilih ${c.name}`}
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-[#7B1124]" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-300" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCandidate(c)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate font-bold text-[#0F2142]">{c.name}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {c.awardLabel} · {c.competitionName}
                      </p>
                    </button>
                  </div>
                );
              })}
              {candidates.length === 0 && (
                <p className="p-6 text-center text-xs text-slate-500">
                  Belum ada data otomatis untuk kategori {template}. Anda tetap dapat mengisi nama penerima secara manual di atas.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Visual Live Preview Card */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[#E4E0D9] bg-white p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-500 no-print">
              <span>Pratinjau Sertifikat (Landscape A4)</span>
              <span className={`font-semibold ${activeTemplateMeta.accent}`}>{template}</span>
            </div>

            <div className={`relative aspect-[297/210] w-full overflow-hidden rounded-lg border-4 ${activeTemplateMeta.border} bg-[#FDFCF9] p-5 sm:p-8 flex flex-col justify-between shadow-inner`}>
              {/* Inner thin frame */}
              <div className="pointer-events-none absolute inset-2 border border-[#7B1124]/40 rounded-xs" />

              {/* Top Header */}
              <div className="relative flex items-start justify-between gap-3">
                <img
                  src={schoolLogoSrc}
                  alt="Logo Sekolah"
                  className="h-10 w-10 sm:h-14 sm:w-14 object-contain bg-white rounded-md p-0.5 border border-slate-200"
                />
                <div className="flex-1 text-center">
                  <p className="text-[8px] sm:text-[10px] font-bold uppercase tracking-wider text-[#0F2142]">
                    Pemerintah Provinsi Bali · Disdikpora
                  </p>
                  <p className="font-display text-xs sm:text-base font-bold uppercase text-[#7B1124]">
                    {settings.schoolName || 'SMA NEGERI 1 TEJAKULA'}
                  </p>
                  <p className="font-mono text-[8px] sm:text-[10px] text-slate-500">
                    Nomor: {certificateNo}
                  </p>
                </div>
                <img
                  src={hutLogoSrc}
                  alt="Logo HUT ke-40"
                  className="h-10 w-10 sm:h-14 sm:w-14 object-contain bg-white rounded-md p-0.5 border border-slate-200"
                />
              </div>

              {/* Body */}
              <div className="relative my-2 text-center space-y-1 sm:space-y-2">
                <h3 className={`font-display text-lg sm:text-3xl font-bold tracking-wide ${activeTemplateMeta.accent}`}>
                  {template === 'Juara 1' ||
                  template === 'Juara 2' ||
                  template === 'Juara 3' ||
                  template.startsWith('Juara Umum') ||
                  template.startsWith('Kelas ')
                    ? 'PIAGAM PENGHARGAAN'
                    : 'SERTIFIKAT PENGHARGAAN'}
                </h3>
                <p className="text-[9px] sm:text-xs text-slate-600">Diberikan dengan bangga kepada:</p>
                <p className="mx-auto max-w-[85%] border-b border-[#C8961E] pb-1 font-display text-sm sm:text-2xl font-bold uppercase text-[#0F2142] truncate">
                  {recipientName || 'NAMA PENERIMA / TIM'}
                </p>
                <p className="text-[9px] sm:text-xs text-slate-600 pt-1">
                  {template === 'Juri'
                    ? 'Atas dedikasi dan kontribusi sebagai'
                    : template === 'Panitia'
                    ? 'Atas pengabdian dan kerja keras sebagai'
                    : template === 'Peserta'
                    ? 'Atas partisipasi aktif sebagai'
                    : 'Atas prestasi gemilang sebagai'}
                </p>
                <p className="font-display text-xs sm:text-lg font-bold uppercase text-[#7B1124]">
                  {awardLabel || template}
                </p>
                <p className="text-[9px] sm:text-xs font-semibold text-[#0F2142]">
                  {competitionName}
                </p>
                <p className="text-[8px] sm:text-[10px] text-slate-500">
                  {settings.eventTitle || `HUT SMA Negeri 1 Tejakula ke-40 Tahun ${eventYear}`} · {settings.eventDate || `Agustus ${eventYear}`}
                </p>
              </div>

              {/* Dual Signatures & Stamp */}
              <div className="relative grid grid-cols-2 gap-4 pt-2 text-center text-[8px] sm:text-[10px] text-slate-700">
                <div className="flex flex-col items-center">
                  <p>Mengetahui,</p>
                  <p className="font-semibold">Kepala {settings.schoolName || 'SMAN 1 Tejakula'}</p>
                  <div className="relative my-1 flex h-8 sm:h-12 w-32 items-center justify-center">
                    {settings.schoolStampDataUrl && (
                      <img
                        src={settings.schoolStampDataUrl}
                        alt="Cap Sekolah"
                        className="absolute left-2 h-8 w-8 sm:h-11 sm:w-11 object-contain opacity-80"
                      />
                    )}
                    {settings.principalSignatureDataUrl && (
                      <img
                        src={settings.principalSignatureDataUrl}
                        alt="TTD Kepala Sekolah"
                        className="relative h-7 sm:h-10 object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold text-[#0F2142]">
                    {settings.principalName || 'Drs. Nyoman Sudiarta, M.Pd.'}
                  </p>
                </div>
                <div className="flex flex-col items-center">
                  <p>Tejakula, {eventYear}</p>
                  <p className="font-semibold">Ketua Panitia HUT ke-40</p>
                  <div className="my-1 flex h-8 sm:h-12 w-32 items-center justify-center">
                    {settings.chairmanSignatureDataUrl && (
                      <img
                        src={settings.chairmanSignatureDataUrl}
                        alt="TTD Ketua Panitia"
                        className="h-7 sm:h-10 object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold text-[#0F2142]">
                    {settings.chairmanName || 'I Ketut Darma Putra, S.Pd., M.Pd.'}
                  </p>
                </div>
              </div>
            </div>

            {(!settings.principalSignatureDataUrl ||
              !settings.chairmanSignatureDataUrl ||
              !settings.schoolStampDataUrl) && (
              <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 no-print">
                Tip: Anda dapat mengunggah tanda tangan Kepala Sekolah, tanda tangan Ketua Panitia, dan cap resmi sekolah di menu <strong>Pengaturan Aplikasi</strong> agar otomatis tampil pada setiap sertifikat PDF.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
