import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ToastBar() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-lg border shadow-md text-sm bg-white ${
            t.type === 'success'
              ? 'border-[#166534]/30 text-[#14532D]'
              : t.type === 'error'
              ? 'border-[#7B1124]/30 text-[#7B1124]'
              : 'border-[#0F2142]/20 text-[#0F2142]'
          }`}
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" />}
          {t.type === 'error' && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#7B1124]" />}
          {t.type === 'info' && <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0F2142]" />}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            onClick={() => dismissToast(t.id)}
            className="text-[#6B7280] hover:text-[#111827] cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
