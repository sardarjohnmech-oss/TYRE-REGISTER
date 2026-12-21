import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Unlock,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { User } from 'firebase/auth';

export type LiveSyncState =
  | 'connecting'
  | 'live'
  | 'saving'
  | 'cached'
  | 'error'
  | 'offline';

export interface LiveActivityEvent {
  id: string;
  time: string;
  source: 'remote' | 'local';
  collectionLabel: string;
  action: 'Added' | 'Updated' | 'Removed';
  itemLabel: string;
}

interface LiveCounts {
  units: number;
  inventory: number;
  mounting: number;
  orders: number;
}

interface AccountBarProps {
  user: User | null;
  syncState: LiveSyncState;
  lastSyncedAt: Date | null;
  syncError: string | null;
  counts: LiveCounts;
  recentEvents: LiveActivityEvent[];
  refreshing?: boolean;
  securityUnlocked: boolean;
  onRequestUnlock: () => void;
  onLockSecurity: () => void;
  onSyncNow: () => void;
  onSignOut: () => void;
  onSignIn: () => void;
}

function formatSyncTime(date: Date | null): string {
  if (!date) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const AccountBar: React.FC<AccountBarProps> = ({
  user,
  syncState,
  lastSyncedAt,
  syncError,
  counts,
  recentEvents,
  refreshing = false,
  securityUnlocked,
  onRequestUnlock,
  onLockSecurity,
  onSyncNow,
  onSignOut,
  onSignIn,
}) => {
  const [activityOpen, setActivityOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activityOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setActivityOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activityOpen]);

  if (!user) {
    return (
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl soft-card">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Offline mode — changes are stored only on this device.</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={securityUnlocked ? onLockSecurity : onRequestUnlock}
            title={
              securityUnlocked
                ? 'Lock Import & Delete controls across all pages'
                : 'Enter security key to show Import & Delete controls'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer shrink-0 ${
              securityUnlocked
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-[#F2EFFE] border-[#C6BDF5] text-[#38269C] hover:bg-[#E7E3FC]'
            }`}
          >
            {securityUnlocked ? (
              <>
                <Unlock className="w-3.5 h-3.5" />
                <span>Unlocked</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>Key</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full glass-purple border border-[#A394E4]/70 text-xs font-bold text-white transition cursor-pointer shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Gmail
          </button>
        </div>
      </div>
    );
  }

  const initial = (user.displayName || user.email || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  const statusMeta = (() => {
    switch (syncState) {
      case 'live':
        return {
          label: 'Live Sync',
          dotClass: 'bg-emerald-500 animate-pulse',
          pillClass:
            'bg-emerald-50 border-emerald-200/90 text-emerald-800 hover:bg-emerald-100/80',
          icon: <Wifi className="w-3 h-3" />,
        };
      case 'saving':
        return {
          label: 'Syncing…',
          dotClass: 'bg-[#5742C6] animate-ping',
          pillClass:
            'bg-[#EEEBFD] border-[#C6BDF5] text-[#38269C] hover:bg-[#E5E1FB]',
          icon: <RefreshCw className="w-3 h-3 animate-spin" />,
        };
      case 'connecting':
        return {
          label: 'Connecting…',
          dotClass: 'bg-[#6E58E2] animate-pulse',
          pillClass:
            'bg-[#F2F0FE] border-[#D6CFF8] text-[#3E2BA9] hover:bg-[#E7E3FC]',
          icon: <RefreshCw className="w-3 h-3 animate-spin" />,
        };
      case 'cached':
        return {
          label: 'Reconnecting',
          dotClass: 'bg-amber-500 animate-pulse',
          pillClass:
            'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100/80',
          icon: <WifiOff className="w-3 h-3" />,
        };
      case 'error':
        return {
          label: 'Sync Issue',
          dotClass: 'bg-red-500',
          pillClass:
            'bg-red-50 border-red-200 text-red-800 hover:bg-red-100/80',
          icon: <AlertCircle className="w-3 h-3" />,
        };
      default:
        return {
          label: 'Offline',
          dotClass: 'bg-slate-400',
          pillClass:
            'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200',
          icon: <WifiOff className="w-3 h-3" />,
        };
    }
  })();

  return (
    <div className="no-print mb-3 relative" ref={popoverRef}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl soft-card">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Account'}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full border border-[#CEC6F6] shrink-0 object-cover"
            />
          ) : (
            <div className="w-7 h-7 rounded-full glass-purple border border-[#A394E4]/70 text-white text-xs font-black flex items-center justify-center shrink-0">
              {initial}
            </div>
          )}
          <span className="text-xs font-bold text-slate-900 truncate max-w-[200px] sm:max-w-[260px]">
            {user.email || user.displayName}
          </span>

          {/* Live Sync Monitor Pill */}
          <button
            type="button"
            onClick={() => setActivityOpen((open) => !open)}
            title="View live shared workspace monitor & recent updates"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer shrink-0 ${statusMeta.pillClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
            {statusMeta.icon}
            <span>{statusMeta.label}</span>
          </button>

          {/* Compact Live Record Summary */}
          <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
            <span>{counts.units} Units</span>
            <span className="text-slate-300">·</span>
            <span>{counts.inventory} Receipts</span>
            <span className="text-slate-300">·</span>
            <span>{counts.mounting} Mounts</span>
            <span className="text-slate-300">·</span>
            <span>{counts.orders} Orders</span>
          </span>

          {lastSyncedAt && (
            <span className="hidden sm:inline text-[11px] font-mono text-slate-500 whitespace-nowrap">
              {formatSyncTime(lastSyncedAt)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={securityUnlocked ? onLockSecurity : onRequestUnlock}
            title={
              securityUnlocked
                ? 'Click to lock & hide Import and Delete controls on all pages'
                : 'Enter security key to show Import and Delete controls on all pages'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer shrink-0 ${
              securityUnlocked
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-[#F2EFFE] border-[#C6BDF5] text-[#38269C] hover:bg-[#E7E3FC]'
            }`}
          >
            {securityUnlocked ? (
              <>
                <Unlock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Unlocked</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Unlock</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={refreshing || syncState === 'saving'}
            title="Force refresh live data from cloud server"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EEEBFD] border border-[#C6BDF5] hover:bg-[#5742C6] hover:border-[#422EB4] hover:text-white text-xs font-bold text-[#38269C] transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing || syncState === 'saving' ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">Sync Now</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Inline Sync Error Banner */}
      {syncError && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="font-semibold break-words">{syncError}</span>
          </div>
          <button
            type="button"
            onClick={onSyncNow}
            className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 cursor-pointer shrink-0"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* Collapsible Live Multi-Device Activity Monitor */}
      {activityOpen && (
        <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-50 w-full sm:w-[360px] rounded-2xl bg-white border border-[#C6BDF5] shadow-[0_18px_40px_-12px_rgba(66,46,180,0.28)] overflow-hidden">
          <div className="px-4 py-2.5 glass-purple-head text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-3.5 h-3.5" />
              <span className="text-xs font-extrabold tracking-wide uppercase">
                Live Shared Monitor
              </span>
            </div>
            <span className="text-[10px] font-mono text-white/90">
              {lastSyncedAt ? `Updated ${formatSyncTime(lastSyncedAt)}` : 'Waiting…'}
            </span>
          </div>

          <div className="px-4 py-2.5 bg-[#F6F5FE] border-b border-[#DCD6FA] grid grid-cols-4 gap-2 text-center">
            <div>
              <div className="text-xs font-extrabold text-[#38269C] tabular-nums">
                {counts.units}
              </div>
              <div className="text-[10px] font-semibold text-slate-500">
                Units
              </div>
            </div>
            <div>
              <div className="text-xs font-extrabold text-[#38269C] tabular-nums">
                {counts.inventory}
              </div>
              <div className="text-[10px] font-semibold text-slate-500">
                Receipts
              </div>
            </div>
            <div>
              <div className="text-xs font-extrabold text-[#38269C] tabular-nums">
                {counts.mounting}
              </div>
              <div className="text-[10px] font-semibold text-slate-500">
                Mounts
              </div>
            </div>
            <div>
              <div className="text-xs font-extrabold text-[#38269C] tabular-nums">
                {counts.orders}
              </div>
              <div className="text-[10px] font-semibold text-slate-500">
                Orders
              </div>
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto matrix-scroll divide-y divide-slate-100">
            {recentEvents.length === 0 ? (
              <div className="px-4 py-5 text-center text-xs text-slate-500">
                Listening live across all signed-in users and devices. Any
                update made anywhere appears here instantly with the same data.
              </div>
            ) : (
              recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#F8F7FF]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                          ev.source === 'remote'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-[#E7E3FC] text-[#38269C]'
                        }`}
                      >
                        {ev.source === 'remote' ? 'Live In' : 'Saved'}
                      </span>
                      <span className="font-bold text-slate-900 truncate">
                        {ev.collectionLabel}: {ev.itemLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {ev.action}
                      {ev.source === 'remote'
                        ? ' live from another user / device'
                        : ' to shared cloud'}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {ev.time}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
