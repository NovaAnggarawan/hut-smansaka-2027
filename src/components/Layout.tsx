import React, { useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  Camera,
  ClipboardCheck,
  DatabaseBackup,
  FileBadge,
  FileSpreadsheet,
  FileText,
  Flag,
  FlaskConical,
  Globe,
  History,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  Radio,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  Tv,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ActivePage } from '../types';

interface LayoutProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  onSwitchToPublic: () => void;
  onOpenTv?: () => void;
  children: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: Array<{ id: ActivePage; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Ringkasan',
    items: [
      { id: 'dashboard', label: 'Dashboard Utama', icon: Home },
      { id: 'data-kelas', label: 'Data Kelas (23)', icon: Building2 },
      { id: 'data-peserta', label: 'Data Peserta', icon: Users },
      { id: 'data-juri', label: 'Data Juri', icon: UserCheck },
    ],
  },
  {
    label: 'Pelaksanaan Lomba',
    items: [
      { id: 'manajemen-lomba', label: 'Manajemen Perlombaan', icon: LayoutGrid },
      { id: 'jadwal', label: 'Jadwal Perlombaan', icon: Calendar },
      { id: 'penilaian', label: 'Penilaian Lomba', icon: ClipboardCheck },
      { id: 'rekap-nilai', label: 'Rekapitulasi Nilai', icon: Activity },
      { id: 'hasil-pertandingan', label: 'Hasil Pertandingan', icon: Flag },
      { id: 'live-score', label: 'Live Score Futsal', icon: Radio },
      { id: 'bagan-pertandingan', label: 'Bagan Pertandingan', icon: Trophy },
    ],
  },
  {
    label: 'Kejuaraan Umum V5',
    items: [
      { id: 'klasemen-umum', label: 'Klasemen Juara Umum', icon: Trophy },
      { id: 'penghargaan-khusus', label: 'Penghargaan & Voting', icon: Sparkles },
      { id: 'pengumuman-umum', label: 'Pengumuman Juara Umum', icon: Award },
      { id: 'laporan-akhir', label: 'Laporan Akhir HUT ke-40', icon: FileText },
    ],
  },
  {
    label: 'Publikasi & Media V3',
    items: [
      { id: 'rekap-juara', label: 'Rekap Juara & Klasemen', icon: Award },
      { id: 'pengumuman-juara', label: 'Pengumuman Pemenang', icon: Sparkles },
      { id: 'sertifikat', label: 'Sertifikat & Piagam', icon: FileBadge },
      { id: 'galeri', label: 'Galeri HUT ke-40', icon: Camera },
      { id: 'qr-code', label: 'Sistem QR Code', icon: QrCode },
      { id: 'tv-mode', label: 'TV Mode / Layar Besar', icon: Tv },
      { id: 'statistik', label: 'Statistik & Analisis', icon: BarChart3 },
      { id: 'pencarian', label: 'Pencarian Global', icon: Search },
    ],
  },
  {
    label: 'Administrasi & Sistem',
    items: [
      { id: 'pengumuman', label: 'Pengumuman', icon: Megaphone },
      { id: 'cetak-laporan', label: 'Cetak Laporan', icon: FileSpreadsheet },
      { id: 'backup', label: 'Backup & Pemulihan', icon: DatabaseBackup },
      { id: 'manajemen-pengguna', label: 'Manajemen Pengguna', icon: Shield },
      { id: 'pengaturan', label: 'Pengaturan Aplikasi', icon: Settings },
      { id: 'log-aktivitas', label: 'Log Aktivitas', icon: History },
      { id: 'demo', label: 'Mode Demo & Simulasi', icon: FlaskConical },
      { id: 'panduan', label: 'Panduan & Uji Sistem', icon: BookOpen },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  dashboard: 'Dashboard Utama Panitia',
  'data-kelas': 'Database 23 Kelas',
  'data-peserta': 'Data Peserta Terpadu',
  'data-juri': 'Dewan Juri & Akun',
  'manajemen-lomba': 'Manajemen Perlombaan',
  jadwal: 'Manajemen Jadwal Terpadu',
  penilaian: 'Penilaian Lomba Terpadu',
  senam: 'Senam Irama Sat Nangun Kerti Loka Bali',
  lbb: 'Lomba Baris Berbaris (LBB)',
  'paduan-suara': 'Lomba Paduan Suara',
  'cerdas-cermat': 'Lomba Cerdas Cermat',
  'rekap-nilai': 'Rekapitulasi Nilai & Berita Acara',
  'hasil-pertandingan': 'Hasil Pertandingan Futsal Putri',
  'live-score': 'Live Score Futsal Putri',
  'bagan-pertandingan': 'Bagan Pertandingan Futsal Putri',
  'futsal-putri': 'Turnamen Futsal Putri',
  'rekap-juara': 'Rekap Juara & Klasemen Antarkelas',
  'klasemen-umum': 'Klasemen Juara Umum HUT ke-40',
  'penghargaan-khusus': 'Penghargaan, Voting & Sportivitas',
  'pengumuman-umum': 'Pengumuman Juara Umum HUT ke-40',
  'laporan-akhir': 'Laporan Akhir HUT ke-40',
  'pengumuman-juara': 'Pengumuman Pemenang Otomatis',
  sertifikat: 'Sertifikat & Piagam Digital',
  galeri: 'Galeri Dokumentasi HUT ke-40',
  'qr-code': 'Sistem QR Code Cabang Lomba',
  'tv-mode': 'TV Mode / Layar Informasi Besar',
  statistik: 'Dashboard Statistik & Analisis',
  pencarian: 'Pencarian Global & Filter',
  backup: 'Backup & Pemulihan Data',
  pengumuman: 'Pengumuman & Jadwal',
  'cetak-laporan': 'Pusat Cetak & Ekspor Laporan',
  'manajemen-pengguna': 'Manajemen Pengguna & Hak Akses',
  pengaturan: 'Pengaturan Aplikasi',
  'log-aktivitas': 'Log Aktivitas Sistem',
  demo: 'Mode Demo & Simulasi Terpisah',
  panduan: 'Panduan Penggunaan & Uji Sistem V4',
  juri: 'Dewan Juri & Akun',
  rekapitulasi: 'Rekapitulasi & Pemenang',
  laporan: 'Cetak & Ekspor Laporan',
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  juri: 'Dewan Juri',
  operator: 'Operator Lomba',
  publik: 'Pengunjung Publik',
};

export function Layout({ activePage, onNavigate, onSwitchToPublic, onOpenTv, children }: LayoutProps) {
  const {
    user,
    profile,
    effectiveRole,
    loginWithGoogle,
    logout,
    matches,
    schoolLogoSrc,
    hutLogoSrc,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const hasLiveMatch = matches.some(
    (m) => m.status === 'berlangsung' || m.status === 'perpanjangan' || m.status === 'penalti'
  );

  const handleNav = (id: ActivePage) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F2142] text-white">
      {/* Brand header with both School Logo & HUT ke-40 Logo */}
      <div className="px-4 py-4 border-b border-white/10 flex items-center gap-2.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-white p-0.5 overflow-hidden">
            <img
              src={schoolLogoSrc}
              alt="Logo SMA Negeri 1 Tejakula"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="w-9 h-9 rounded-lg bg-white p-0.5 overflow-hidden">
            <img
              src={hutLogoSrc}
              alt="Logo HUT ke-40"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-bold text-white leading-tight truncate">
            Panel Panitia
          </p>
          <p className="text-[11px] text-[#DEB342] font-medium tracking-wide truncate">
            HUT ke-40 · 2027
          </p>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-white/70 hover:text-white cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto scroll-clean px-3 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  activePage === item.id ||
                  (item.id === 'penilaian' && ['senam', 'lbb', 'paduan-suara', 'cerdas-cermat'].includes(activePage)) ||
                  (item.id === 'bagan-pertandingan' && activePage === 'futsal-putri') ||
                  (item.id === 'data-juri' && activePage === 'juri') ||
                  (item.id === 'rekap-juara' && activePage === 'rekapitulasi') ||
                  (item.id === 'cetak-laporan' && activePage === 'laporan');

                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#7B1124] text-white'
                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#DEB342]' : 'text-white/60'}`} />
                    <span className="truncate flex-1">{item.label}</span>
                    {item.id === 'live-score' && hasLiveMatch && (
                      <span
                        className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0 animate-pulse"
                        title="Pertandingan sedang berlangsung"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account footer inside sidebar */}
      <div className="p-3.5 border-t border-white/10 bg-[#091326]/50 space-y-2">
        <button
          onClick={onSwitchToPublic}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#0F2142] bg-[#DEB342] hover:bg-[#C8961E] rounded-lg transition-colors cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5" />
          Lihat Portal Publik
        </button>

        {user ? (
          <div className="pt-1 space-y-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#7B1124] text-[#DEB342] flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">
                  {profile?.displayName || user.displayName || 'Pengguna'}
                </p>
                <p className="text-[11px] text-white/60 truncate">
                  {ROLE_LABELS[effectiveRole] || effectiveRole}
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white/85 bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun
            </button>
          </div>
        ) : (
          <button
            onClick={loginWithGoogle}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            Masuk Petugas (Google)
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F5F2] text-[#172033]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#091326]/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E4E0D9] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#0F2142] hover:bg-[#F3F1EC] cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2">
              <span className="hidden sm:inline text-sm text-[#6B7280] whitespace-nowrap">
                Dashboard Panitia
              </span>
              <span className="hidden sm:inline text-[#C9C2B6]">/</span>
              <h1 className="font-display text-sm sm:text-base font-bold text-[#0F2142] truncate">
                {PAGE_TITLES[activePage] || 'Dashboard Panitia'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenTv && (
              <button
                onClick={onOpenTv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0F2142] bg-[#FBF4DE] border border-[#DEB342] hover:bg-[#F5E7BA] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5 text-[#7B1124]" />
                <span className="hidden sm:inline">TV Mode</span>
              </button>
            )}
            <button
              onClick={onSwitchToPublic}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F2142] bg-[#F6F5F2] border border-[#E4E0D9] hover:bg-[#ECE9E2] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              Portal Publik
            </button>
            <span className="hidden md:inline text-xs text-[#6B7280] whitespace-nowrap">
              {ROLE_LABELS[effectiveRole]}
            </span>
            {user ? (
              <button
                onClick={logout}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2142] bg-[#F6F5F2] border border-[#E4E0D9] hover:bg-[#ECE9E2] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Keluar
              </button>
            ) : (
              <button
                onClick={loginWithGoogle}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#7B1124] hover:bg-[#630C1C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk
              </button>
            )}
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-[#E4E0D9] bg-white px-6 py-4 text-xs text-[#6B7280] flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>Panitia HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027</span>
          <span>Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.</span>
        </footer>
      </div>
    </div>
  );
}
