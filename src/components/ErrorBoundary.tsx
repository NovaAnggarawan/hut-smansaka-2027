import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `Operasi ${parsed.operationType || ''} pada ${parsed.path || 'database'} gagal: ${parsed.error}`;
        }
      } catch {
        // plain string message
      }
      return (
        <div className="min-h-screen bg-[#F6F5F2] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E0D9] rounded-xl p-6 text-center">
            <div className="w-12 h-12 mx-auto rounded-lg bg-[#FBECEF] text-[#7B1124] flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-[#0F2142] mb-2">
              Terjadi Kendala Sistem
            </h2>
            <p className="text-sm text-[#4B5563] mb-5 break-words">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7B1124] text-white text-sm font-medium hover:bg-[#630C1C] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
