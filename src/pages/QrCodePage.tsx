import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Download, ExternalLink, Printer, QrCode } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { exportQrPostersPDF } from '../utils/exportUtils';

interface QrEntry {
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

export default function QrCodePage() {
  const { settings, showToast } = useApp();
  const [dataUrls, setDataUrls] = useState<Record<string, string>>({});
  const [printing, setPrinting] = useState(false);

  const baseUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://example.com';
    return `${window.location.origin}${window.location.pathname}`;
  }, []);

  const entries: QrEntry[] = useMemo(
    () => [
      {
        id: 'dashboard-publik',
        title: 'Dashboard Publik',
        subtitle: 'Portal informasi resmi HUT ke-40 SMAN 1 Tejakula',
        url: `${baseUrl}?mode=publik&page=beranda`,
      },
      {
        id: 'senam',
        title: 'Senam Irama',
        subtitle: 'Nilai & peringkat Senam Irama Sat Nangun Kerti Loka Bali',
        url: `${baseUrl}?mode=publik&page=hasil-penilaian-publik&branch=senam`,
      },
      {
        id: 'lbb',
        title: 'Baris Berbaris (LBB)',
        subtitle: 'Nilai & peringkat Lomba Baris Berbaris (LBB)',
        url: `${baseUrl}?mode=publik&page=hasil-penilaian-publik&branch=lbb`,
      },
      {
        id: 'paduan-suara',
        title: 'Paduan Suara',
        subtitle: 'Nilai & peringkat Lomba Paduan Suara',
        url: `${baseUrl}?mode=publik&page=hasil-penilaian-publik&branch=paduan-suara`,
      },
      {
        id: 'cerdas-cermat',
        title: 'Cerdas Cermat',
        subtitle: 'Skor & peringkat Lomba Cerdas Cermat',
        url: `${baseUrl}?mode=publik&page=peringkat-publik&branch=cerdas-cermat`,
      },
      {
        id: 'futsal-putri',
        title: 'Live Score Futsal Putri',
        subtitle: 'Papan skor langsung & bagan sistem gugur 23 tim',
        url: `${baseUrl}?mode=publik&page=live-score-publik`,
      },
      {
        id: 'rekap-hasil',
        title: 'Rekapitulasi Hasil & Klasemen',
        subtitle: 'Daftar pemenang resmi & klasemen prestasi antarkelas',
        url: `${baseUrl}?mode=publik&page=rekap-juara-publik`,
      },
    ],
    [baseUrl]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const next: Record<string, string> = {};
      for (const e of entries) {
        try {
          next[e.id] = await QRCode.toDataURL(e.url, {
            width: 512,
            margin: 2,
            color: { dark: '#0F2142', light: '#FFFFFF' },
          });
        } catch (err) {
          console.error('QR generation failed for', e.id, err);
        }
      }
      if (mounted) setDataUrls(next);
    })();
    return () => {
      mounted = false;
    };
  }, [entries]);

  const handleDownloadPng = (entry: QrEntry) => {
    const src = dataUrls[entry.id];
    if (!src) return;
    const a = document.createElement('a');
    a.href = src;
    a.download = `QR-${entry.id}-HUT40-SMANTEK.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`QR Code ${entry.title} diunduh (PNG).`);
  };

  const handlePrintPoster = async (entry: QrEntry) => {
    const src = dataUrls[entry.id];
    if (!src) return;
    setPrinting(true);
    try {
      await exportQrPostersPDF(
        settings,
        [{ title: entry.title, subtitle: entry.subtitle, url: entry.url, qrDataUrl: src }],
        `Poster-QR-${entry.id}.pdf`
      );
      showToast(`Poster QR ${entry.title} siap dicetak.`);
    } finally {
      setPrinting(false);
    }
  };

  const handlePrintAll = async () => {
    const posters = entries
      .filter((e) => Boolean(dataUrls[e.id]))
      .map((e) => ({
        title: e.title,
        subtitle: e.subtitle,
        url: e.url,
        qrDataUrl: dataUrls[e.id],
      }));
    if (posters.length === 0) return;
    setPrinting(true);
    try {
      await exportQrPostersPDF(settings, posters, 'Semua-Poster-QR-HUT40-SMANTEK-2027.pdf');
      showToast(`Seluruh ${posters.length} poster QR berhasil dibuat dalam satu PDF.`);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
            Akses Cepat Penonton & Siswa
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0F2142]">
            Sistem QR Code Otomatis
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Setiap kode QR mengarah langsung ke halaman publik resmi. Unduh PNG atau cetak sebagai poster A4 siap tempel di lokasi lomba.
          </p>
        </div>
        <button
          onClick={handlePrintAll}
          disabled={printing || Object.keys(dataUrls).length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#620D1D] disabled:opacity-50 cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          Cetak Semua Poster QR (PDF)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((e) => (
          <div
            key={e.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="space-y-3 text-center">
              <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2">
                {dataUrls[e.id] ? (
                  <img src={dataUrls[e.id]} alt={`QR Code ${e.title}`} className="h-full w-full object-contain" />
                ) : (
                  <QrCode className="h-10 w-10 text-slate-300 animate-pulse" />
                )}
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#0F2142]">{e.title}</h2>
                <p className="mt-1 text-xs text-slate-600">{e.subtitle}</p>
              </div>
              <a
                href={e.url}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7B1124] hover:underline break-all"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                Buka Tautan
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleDownloadPng(e)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-[#0F2142] hover:bg-slate-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                onClick={() => handlePrintPoster(e)}
                disabled={printing}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2142] py-2 text-xs font-semibold text-white hover:bg-[#193363] disabled:opacity-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Poster PDF
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
