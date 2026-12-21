import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { verifySecurityKey } from '../utils/securityKey';

interface SecurityKeyModalProps {
  onClose: () => void;
  onUnlock: () => void;
}

export const SecurityKeyModal: React.FC<SecurityKeyModalProps> = ({
  onClose,
  onUnlock,
}) => {
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [checking, setChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) {
      setErrorMsg('Please enter the security key.');
      inputRef.current?.focus();
      return;
    }
    setChecking(true);
    setErrorMsg('');
    try {
      const ok = await verifySecurityKey(keyInput);
      if (ok) {
        onUnlock();
      } else {
        setErrorMsg('Incorrect security key. Please try again.');
        setKeyInput('');
        inputRef.current?.focus();
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[100] bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white border border-[#C6BDF5] shadow-[0_24px_60px_-14px_rgba(56,38,156,0.38)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 glass-purple-head text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight leading-tight">
                Security Key Required
              </h2>
              <p className="text-[11px] text-white/85 leading-tight mt-0.5">
                Unlock Import &amp; Delete controls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security key dialog"
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Enter the security key to show <strong>Import</strong> and{' '}
            <strong>Delete</strong> action buttons across all pages.
          </p>

          <div>
            <label
              htmlFor="security-key-input"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5"
            >
              Security Key
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-[#5742C6] absolute left-3 pointer-events-none" />
              <input
                ref={inputRef}
                id="security-key-input"
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                autoComplete="off"
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter security key..."
                className="w-full pl-9 pr-10 py-2.5 text-sm font-semibold bg-[#F6F4FE] border border-[#C6BDF5] rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#5742C6] focus:ring-2 focus:ring-[#5742C6]/25"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide security key' : 'Show security key'}
                className="absolute right-2.5 p-1 text-slate-400 hover:text-[#5742C6] transition cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errorMsg && (
              <p className="mt-1.5 text-xs font-semibold text-red-600">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full glass-purple border border-[#A394E4]/70 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {checking ? 'Checking…' : 'Unlock Controls'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
