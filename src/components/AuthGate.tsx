import React, { useState } from 'react';
import { Cloud, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { HeaderBanner } from './HeaderBanner';
import { signInWithGoogle } from '../firebase';

interface AuthGateProps {
  onContinueOffline: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onContinueOffline }) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Sign-in popup was closed. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'Your browser blocked the sign-in popup. Please allow popups for this page and try again.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : '';
        setErrorMsg(
          `This domain${host ? ` (${host})` : ''} is not yet authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8EB] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-2xl mb-6">
        <HeaderBanner />
      </div>

      <div className="w-full max-w-md bg-white border border-[#e7ecc4] rounded-[28px] p-7 sm:p-8 shadow-[0_18px_40px_-14px_rgba(72,84,12,0.22)]">
        <div className="w-12 h-12 rounded-2xl bg-[#E7F53D] border border-[#cfe022] flex items-center justify-center mb-4 shadow-xs">
          <Cloud className="w-6 h-6 text-slate-950" />
        </div>

        <h2 className="text-2xl font-black text-slate-950 tracking-tight mb-1.5">
          Sign in with your Gmail
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Each Gmail account gets its own private live cloud workspace on the
          free database tier, automatically synced across all your devices.
        </p>

        {errorMsg && (
          <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className="w-full flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-full bg-[#E7F53D] border border-[#cfe022] text-sm font-extrabold text-slate-950 shadow-[0_10px_22px_-8px_rgba(132,158,12,0.55)] hover:brightness-95 active:scale-[0.99] transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {signingIn ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Opening Google Sign-In...
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              Continue with Google (Gmail)
            </>
          )}
        </button>

        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Free tier · Private per account</span>
          </div>
          <button
            type="button"
            onClick={onContinueOffline}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
          >
            Use offline only
          </button>
        </div>
      </div>
    </div>
  );
};
