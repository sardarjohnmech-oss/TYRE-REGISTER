import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(message);
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error;
      }
    } catch {
      // Keep raw error message
    }
    return { hasError: true, message };
  }

  render() {
    if (this.state.hasError) {
      const isQuota = this.state.message.toLowerCase().includes('quota exceeded');
      return (
        <div className="min-h-screen bg-[#F6F8EB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#e7ecc4] rounded-3xl p-6 shadow-[0_14px_34px_-12px_rgba(72,84,12,0.2)] text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-3 text-red-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 mb-1.5">
              {isQuota ? 'Daily Free Quota Reached' : 'Cloud Sync Error'}
            </h2>
            <p className="text-sm text-slate-600 mb-4 break-words">
              {isQuota
                ? 'The free Spark tier daily limit was reached. Quota resets tomorrow at midnight Pacific time.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E7F53D] border border-[#cfe022] text-sm font-bold text-slate-950 hover:brightness-95 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
