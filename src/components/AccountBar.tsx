import React from 'react';
import { LogIn, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';

interface AccountBarProps {
  user: User | null;
  saving?: boolean;
  onSignOut: () => void;
  onSignIn: () => void;
}

export const AccountBar: React.FC<AccountBarProps> = ({
  user,
  saving = false,
  onSignOut,
  onSignIn,
}) => {
  if (!user) {
    return (
      <div className="no-print mb-3 flex items-center justify-between gap-3 px-4 py-2 rounded-2xl bg-white border border-[#e7ecc4] shadow-[0_6px_16px_-8px_rgba(72,84,12,0.16)]">
        <span className="text-xs font-semibold text-slate-600">
          Offline mode — changes are stored only on this device.
        </span>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E7F53D] border border-[#cfe022] text-xs font-bold text-slate-950 hover:brightness-95 transition cursor-pointer shrink-0"
        >
          <LogIn className="w-3.5 h-3.5" />
          Sign in with Gmail
        </button>
      </div>
    );
  }

  const initial = (user.displayName || user.email || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white border border-[#e7ecc4] shadow-[0_6px_16px_-8px_rgba(72,84,12,0.16)]">
      <div className="flex items-center gap-2.5 min-w-0">
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Account'}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full border border-[#dce4a8] shrink-0 object-cover"
          />
        ) : (
          <div className="w-7 h-7 rounded-full bg-[#E7F53D] border border-[#cfe022] text-slate-950 text-xs font-black flex items-center justify-center shrink-0">
            {initial}
          </div>
        )}
        <div className="min-w-0 flex items-center gap-2">
          <span className="text-xs font-bold text-slate-900 truncate">
            {user.email || user.displayName}
          </span>
          {saving && (
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">
              Saving…
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onSignOut}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 transition cursor-pointer shrink-0"
      >
        <LogOut className="w-3.5 h-3.5" />
        Sign out
      </button>
    </div>
  );
};
