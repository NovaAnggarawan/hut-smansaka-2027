import { useState } from 'react';
import { Globe, LogIn, LogOut, RefreshCw, Shield } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ToastBar } from './components/ToastBar';
import { DashboardPage } from './pages/DashboardPage';
import { RubricCompetitionPage } from './pages/RubricCompetitionPage';
import { CerdasCermatPage } from './pages/CerdasCermatPage';
import { FutsalPage } from './pages/FutsalPage';
import { LiveScorePage } from './pages/LiveScorePage';
import { JudgesPage } from './pages/JudgesPage';
import { SchedulePage } from './pages/SchedulePage';
import { RecapPage } from './pages/RecapPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import ClassesPage from './pages/ClassesPage';
import ParticipantsHubPage from './pages/ParticipantsHubPage';
import ManagementPage from './pages/ManagementPage';
import ScoringHubPage from './pages/ScoringHubPage';
import ActivityLogPage from './pages/ActivityLogPage';
import PublicPortal from './pages/PublicPortal';
import TvModePage from './pages/TvModePage';
import WinnerAnnouncementPage from './pages/WinnerAnnouncementPage';
import CertificatesPage from './pages/CertificatesPage';
import GalleryPage from './pages/GalleryPage';
import QrCodePage from './pages/QrCodePage';
import AnalyticsPage from './pages/AnalyticsPage';
import GlobalSearchPage from './pages/GlobalSearchPage';
import BackupRestorePage from './pages/BackupRestorePage';
import DemoSandboxPage from './pages/DemoSandboxPage';
import GuideAndAuditPage from './pages/GuideAndAuditPage';
import GeneralChampionshipPage from './pages/GeneralChampionshipPage';
import SpecialAwardsPage from './pages/SpecialAwardsPage';
import GrandAnnouncementPage from './pages/GrandAnnouncementPage';
import FinalReportPage from './pages/FinalReportPage';
import type { ActivePage, AppMode } from './types';

function getInitialAppMode(): AppMode {
  if (typeof window === 'undefined') return 'publik';
  const sp = new URLSearchParams(window.location.search);
  const mode = sp.get('mode');
  if (mode === 'tv' || sp.get('tv') === '1') return 'tv';
  if (mode === 'panitia') return 'panitia';
  return 'publik';
}

function AppShell() {
  const { authReady, user, effectiveRole, loginWithGoogle, logout, schoolLogoSrc, hutLogoSrc } = useApp();
  const [appMode, setAppMode] = useState<AppMode>(getInitialAppMode);
  const [lastNonTvMode, setLastNonTvMode] = useState<'publik' | 'panitia'>('publik');
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');

  const openTvMode = () => {
    if (appMode === 'publik' || appMode === 'panitia') {
      setLastNonTvMode(appMode);
    }
    setAppMode('tv');
  };

  if (appMode === 'tv') {
    return <TvModePage onExit={() => setAppMode(lastNonTvMode)} />;
  }

  if (appMode === 'publik') {
    return (
      <PublicPortal
        onOpenAdmin={() => setAppMode('panitia')}
        onOpenTv={openTvMode}
      />
    );
  }

  // Gate Dashboard Panitia behind login & committee role
  const isCommittee =
    Boolean(user) && ['super_admin', 'juri', 'operator'].includes(effectiveRole);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F5F2] p-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#7B1124] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-600">Memeriksa sesi login...</p>
        </div>
      </div>
    );
  }

  if (!isCommittee) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F5F2] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E0D9] bg-white p-8 text-center shadow-sm space-y-5">
          <div className="flex items-center justify-center gap-3">
            <img
              src={schoolLogoSrc}
              alt="Logo SMAN 1 Tejakula"
              className="h-14 w-14 rounded-xl border border-slate-200 p-1 object-contain"
            />
            <img
              src={hutLogoSrc}
              alt="Logo HUT ke-40"
              className="h-14 w-14 rounded-xl border border-slate-200 p-1 object-contain"
            />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#7B1124]">
              <Shield className="h-3.5 w-3.5" />
              Akses Dashboard Panitia
            </div>
            <h1 className="font-display text-xl font-bold text-[#0F2142]">
              HUT SMAN 1 Tejakula ke-40
            </h1>
            {user && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Sedang masuk sebagai:{' '}
                <span className="font-mono font-semibold text-[#0F2142] break-all">
                  {user.email || user.displayName}
                </span>
              </div>
            )}
            <p className="text-xs leading-relaxed text-slate-600">
              {user
                ? 'Akun Anda saat ini berstatus Pengunjung Publik. Hubungi Super Admin untuk mengaktifkan peran Panitia, Juri, atau Operator — atau ganti ke akun Google yang terdaftar.'
                : 'Masuk menggunakan akun Google terdaftar untuk mengakses pengelolaan kelas, penilaian juri, Live Score, dan laporan resmi.'}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {!user ? (
              <button
                onClick={loginWithGoogle}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#620D1D] cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                Masuk dengan Google
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  onClick={loginWithGoogle}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#7B1124] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#620D1D] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  Ganti Akun Google
                </button>
                <button
                  onClick={logout}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#7B1124]/25 bg-[#FBECEF] px-4 py-2 text-xs font-semibold text-[#7B1124] hover:bg-[#F5DCE1] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar dari Akun Ini
                </button>
              </div>
            )}
            <button
              onClick={() => setAppMode('publik')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#0F2142] hover:bg-slate-100 cursor-pointer"
            >
              <Globe className="h-4 w-4" />
              Kembali ke Portal Publik
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleNavigate = (page: ActivePage) => {
    if (page === 'tv-mode') {
      openTvMode();
      return;
    }
    setActivePage(page);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNavigate} />;
      case 'data-kelas':
        return <ClassesPage />;
      case 'data-peserta':
        return <ParticipantsHubPage onNavigate={handleNavigate} />;
      case 'data-juri':
      case 'juri':
      case 'manajemen-pengguna':
        return <JudgesPage />;
      case 'manajemen-lomba':
        return <ManagementPage />;
      case 'jadwal':
      case 'pengumuman':
        return <SchedulePage />;
      case 'penilaian':
        return <ScoringHubPage />;
      case 'senam':
        return <RubricCompetitionPage key="senam" competitionId="senam" />;
      case 'lbb':
        return <RubricCompetitionPage key="lbb" competitionId="lbb" />;
      case 'paduan-suara':
        return <RubricCompetitionPage key="paduan-suara" competitionId="paduan-suara" />;
      case 'cerdas-cermat':
        return <CerdasCermatPage />;
      case 'rekap-nilai':
      case 'rekap-juara':
      case 'rekapitulasi':
        return <RecapPage />;
      case 'klasemen-umum':
        return <GeneralChampionshipPage />;
      case 'penghargaan-khusus':
        return <SpecialAwardsPage />;
      case 'pengumuman-umum':
        return <GrandAnnouncementPage />;
      case 'laporan-akhir':
        return <FinalReportPage />;
      case 'pengumuman-juara':
        return <WinnerAnnouncementPage />;
      case 'sertifikat':
        return <CertificatesPage />;
      case 'galeri':
        return <GalleryPage />;
      case 'qr-code':
        return <QrCodePage />;
      case 'statistik':
        return <AnalyticsPage />;
      case 'pencarian':
        return <GlobalSearchPage />;
      case 'backup':
        return <BackupRestorePage />;
      case 'hasil-pertandingan':
      case 'bagan-pertandingan':
      case 'futsal-putri':
        return <FutsalPage onNavigate={handleNavigate} />;
      case 'live-score':
        return <LiveScorePage />;
      case 'cetak-laporan':
      case 'laporan':
        return <ReportsPage />;
      case 'pengaturan':
        return <SettingsPage />;
      case 'log-aktivitas':
        return <ActivityLogPage />;
      case 'demo':
        return <DemoSandboxPage />;
      case 'panduan':
        return <GuideAndAuditPage />;
      default:
        return <DashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <Layout
      activePage={activePage}
      onNavigate={handleNavigate}
      onSwitchToPublic={() => setAppMode('publik')}
      onOpenTv={openTvMode}
    >
      {renderPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
        <ToastBar />
      </AppProvider>
    </ErrorBoundary>
  );
}
