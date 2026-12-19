import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { FleetUnit, TyrePositionKey } from '../types/fleet';
import {
  formatDepth,
  formatDisplayDate,
  formatDualDepth,
  formatTableDate,
  getActivePositions,
  getDefaultTyreSpec,
  getRegisterLocationCode,
  getTyreSeverity,
  getUnitAlertSummary,
  getUnitNotifications,
  inferMountedDate,
  inferMountingKms,
  inferTyreMake,
  inferTyrePattern,
  isDotExpired,
} from '../utils/tyreUtils';

interface PrintViewsProps {
  mode: 'matrix' | 'unit';
  units: FleetUnit[];
  selectedUnit: FleetUnit;
}

export const PrintViews: React.FC<PrintViewsProps> = ({
  mode,
  units,
  selectedUnit,
}) => {
  if (mode === 'unit') {
    const { axleConfig } = selectedUnit;
    const activePositions = getActivePositions(axleConfig);
    const defaultSpec = getDefaultTyreSpec(selectedUnit.category);
    const notifications = getUnitNotifications(selectedUnit);
    const { redCount, yellowCount } = getUnitAlertSummary(selectedUnit);

    const allRearAxles: Array<{
      key: string;
      serialNum: number;
      lhOut: TyrePositionKey;
      lhIn: TyrePositionKey;
      rhIn: TyrePositionKey;
      rhOut: TyrePositionKey;
    }> = [
      {
        key: 'R1',
        serialNum: axleConfig.hasFrontAxle ? 2 : 1,
        lhOut: 'R1_LH_OUT',
        lhIn: 'R1_LH_IN',
        rhIn: 'R1_RH_IN',
        rhOut: 'R1_RH_OUT',
      },
      {
        key: 'R2',
        serialNum: axleConfig.hasFrontAxle ? 3 : 2,
        lhOut: 'R2_LH_OUT',
        lhIn: 'R2_LH_IN',
        rhIn: 'R2_RH_IN',
        rhOut: 'R2_RH_OUT',
      },
      {
        key: 'R3',
        serialNum: axleConfig.hasFrontAxle ? 4 : 3,
        lhOut: 'R3_LH_OUT',
        lhIn: 'R3_LH_IN',
        rhIn: 'R3_RH_IN',
        rhOut: 'R3_RH_OUT',
      },
    ];
    const rearAxles = allRearAxles.slice(0, axleConfig.rearAxleCount);

    const renderPrintTyre = (pos: TyrePositionKey, label: string) => {
      const tyre = selectedUnit.tyres[pos];
      const severity = getTyreSeverity(tyre);
      const expired = isDotExpired(tyre?.dotYear);

      const palette =
        severity === 'red'
          ? {
              dotClass: 'bg-red-600',
              edge: '#4A1518',
              mid: '#7A252A',
              crown: '#9E373D',
              groove: '#29090B',
            }
          : severity === 'yellow'
            ? {
                dotClass: 'bg-amber-500',
                edge: '#4E3C14',
                mid: '#7D6328',
                crown: '#A4853A',
                groove: '#2E2208',
              }
            : severity === 'green'
              ? {
                  dotClass: 'bg-emerald-600',
                  edge: '#163325',
                  mid: '#28553F',
                  crown: '#3B7458',
                  groove: '#0C1E15',
                }
              : {
                  dotClass: 'bg-slate-300',
                  edge: '#27303F',
                  mid: '#475569',
                  crown: '#64748B',
                  groove: '#161D28',
                };

      const gradId = `print-tread-${pos}-${severity}`;

      return (
        <div
          key={pos}
          className="relative flex flex-col items-center justify-center"
        >
          <span
            aria-hidden="true"
            className={`w-5 h-1.5 rounded-full mb-1 ${palette.dotClass}`}
          />

          <div className="relative w-[38px] h-[74px] flex items-center justify-center">
            <svg
              viewBox="0 0 64 120"
              className="w-full h-full"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={palette.edge} />
                  <stop offset="22%" stopColor={palette.mid} />
                  <stop offset="50%" stopColor={palette.crown} />
                  <stop offset="78%" stopColor={palette.mid} />
                  <stop offset="100%" stopColor={palette.edge} />
                </linearGradient>
                <linearGradient
                  id={`${gradId}-v`}
                  x1="0%"
                  y1="0%"
                  x2="0%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#000000" stopOpacity="0.45" />
                  <stop offset="15%" stopColor="#000000" stopOpacity="0" />
                  <stop offset="85%" stopColor="#000000" stopOpacity="0" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.48" />
                </linearGradient>
              </defs>

              <rect
                x="4"
                y="2"
                width="56"
                height="116"
                rx="17"
                fill={`url(#${gradId})`}
              />
              <line x1="18" y1="5" x2="18" y2="115" stroke={palette.groove} strokeWidth="2.4" />
              <line x1="28" y1="4" x2="28" y2="116" stroke={palette.groove} strokeWidth="2.2" />
              <line x1="36" y1="4" x2="36" y2="116" stroke={palette.groove} strokeWidth="2.2" />
              <line x1="46" y1="5" x2="46" y2="115" stroke={palette.groove} strokeWidth="2.4" />
              {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110].map((y) => (
                <g
                  key={y}
                  stroke={palette.groove}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                >
                  <path d={`M6 ${y} L17 ${y - 3}`} />
                  <path d={`M19 ${y - 2} L27 ${y + 2}`} />
                  <path d={`M29 ${y + 2} L35 ${y + 2}`} />
                  <path d={`M37 ${y + 2} L45 ${y - 2}`} />
                  <path d={`M47 ${y - 3} L58 ${y}`} />
                </g>
              ))}
              <rect
                x="4"
                y="2"
                width="56"
                height="116"
                rx="17"
                fill={`url(#${gradId}-v)`}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="font-extrabold text-[11px] tracking-tight text-white leading-none"
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
              >
                {label}
              </span>
              <span className="font-mono tabular-nums text-[7.5px] font-bold text-white leading-none mt-1 px-1 py-px rounded bg-black/50">
                {formatDepth(tyre?.depthMm)}
              </span>
              {expired && (
                <span className="mt-0.5 px-1 py-px bg-red-600 text-white rounded text-[6.5px] font-extrabold tracking-wider uppercase leading-none">
                  EXP
                </span>
              )}
            </div>
          </div>
        </div>
      );
    };

    const renderPrintSpare = (pos: TyrePositionKey, label: string) => {
      const tyre = selectedUnit.tyres[pos];
      const severity = getTyreSeverity(tyre);
      const expired = isDotExpired(tyre?.dotYear);

      const dotClass =
        severity === 'red'
          ? 'bg-red-600'
          : severity === 'yellow'
            ? 'bg-amber-500'
            : severity === 'green'
              ? 'bg-emerald-600'
              : 'bg-slate-300';

      const rubberTint =
        severity === 'red'
          ? '#541B1E'
          : severity === 'yellow'
            ? '#5A461C'
            : severity === 'green'
              ? '#1B3B2B'
              : '#334155';

      return (
        <div
          key={pos}
          className="relative flex flex-col items-center justify-center"
        >
          <span
            aria-hidden="true"
            className={`w-5 h-1.5 rounded-full mb-1 ${dotClass}`}
          />
          <div className="relative w-12 h-12 flex items-center justify-center">
            <svg viewBox="0 0 80 80" className="w-full h-full" aria-hidden="true">
              <circle cx="40" cy="40" r="37" fill={rubberTint} />
              <circle
                cx="40"
                cy="40"
                r="35.5"
                fill="none"
                stroke="#09090B"
                strokeOpacity="0.45"
                strokeWidth="3"
                strokeDasharray="5 3"
              />
              <circle
                cx="40"
                cy="40"
                r="26"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.22"
                strokeWidth="1.5"
              />
              <circle cx="40" cy="40" r="22" fill="#0F172A" fillOpacity="0.55" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="font-extrabold text-[10px] text-white leading-none"
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
              >
                {label}
              </span>
              <span className="font-mono tabular-nums text-[7.5px] font-bold text-white mt-0.5 leading-none px-1 py-px rounded bg-black/45">
                {formatDepth(tyre?.depthMm)}
              </span>
              {expired && (
                <span className="mt-0.5 px-1 bg-red-600 text-white rounded text-[6.5px] font-extrabold leading-tight">
                  EXP
                </span>
              )}
            </div>
          </div>
        </div>
      );
    };

    return (
      <div className="hidden print:block bg-[#F6F8EB] text-slate-900 p-4 rounded-2xl">
        {/* Top Unit Header Banner matching App Design */}
        <div className="bg-white rounded-2xl border border-slate-200 px-5 py-3 mb-3 flex items-center justify-between gap-4 print-avoid-break">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full bg-[#E7F53D] border border-[#cfe022] text-[10px] font-black tracking-wider uppercase text-slate-950 font-display">
                TYRE REGISTER
              </span>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 font-mono">
                {selectedUnit.unitNumber}
              </h1>
              <span className="text-[11px] font-semibold text-slate-500">
                {axleConfig.profileLabel}
              </span>
            </div>
            <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide mt-0.5">
              {selectedUnit.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-600 text-[11px] font-semibold">
              <span className="w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                {redCount}
              </span>
              <span>Red Alerts</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-semibold">
              <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                {yellowCount}
              </span>
              <span>Yellow Alerts</span>
            </div>
            <span className="text-[10px] font-medium text-slate-400 pl-2">
              Printed {new Date().toLocaleDateString('en-GB')}
            </span>
          </div>
        </div>

        {/* Original Two-Column App Design View */}
        <div className="grid grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Axle Schematic + Metadata & Notifications */}
          <div className="col-span-5 space-y-3">
            {/* Interactive-Style Axle Schematic Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 print-avoid-break">
              <div className="flex flex-col items-center space-y-4">
                {axleConfig.hasFrontAxle && (
                  <div className="w-full flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-[#E7F53D] text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-2">
                      1
                    </span>
                    <div className="flex-1 flex items-center justify-between gap-1">
                      {renderPrintTyre('F_LH', 'L1')}
                      <div className="flex-1 flex flex-col items-center justify-center -mt-3">
                        <span className="text-[10px] font-extrabold tracking-wider text-slate-500 uppercase mb-1">
                          AXLE 1 · FR
                        </span>
                        <div className="h-[4px] w-full bg-slate-500 rounded-full" />
                      </div>
                      {renderPrintTyre('F_RH', 'R1')}
                    </div>
                  </div>
                )}

                {rearAxles.map((axle) => (
                  <div
                    key={axle.key}
                    className="w-full flex items-center gap-2"
                  >
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-[#E7F53D] text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-2">
                      {axle.serialNum}
                    </span>
                    <div className="flex-1 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        {renderPrintTyre(axle.lhOut, 'L1')}
                        {axleConfig.rearAxleType === 'dual' &&
                          renderPrintTyre(axle.lhIn, 'L2')}
                      </div>
                      <div className="flex-1 flex items-center pt-2">
                        <div className="h-[4px] flex-1 bg-slate-500" />
                        <div className="w-8 h-8 rounded-full bg-slate-500 flex items-center justify-center font-extrabold text-xs text-white shrink-0">
                          {axle.serialNum}
                        </div>
                        <div className="h-[4px] flex-1 bg-slate-500" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {axleConfig.rearAxleType === 'dual' &&
                          renderPrintTyre(axle.rhIn, 'R2')}
                        {renderPrintTyre(axle.rhOut, 'R1')}
                      </div>
                    </div>
                  </div>
                ))}

                {axleConfig.spareCount > 0 && (
                  <div className="w-full pt-1">
                    <div className="text-center text-[9px] font-bold tracking-wider text-slate-500 uppercase mb-2">
                      SPARE TYRES
                    </div>
                    <div className="flex items-center justify-center gap-7">
                      {renderPrintSpare('SPARE_1', 'ST-1')}
                      {axleConfig.spareCount >= 2 &&
                        renderPrintSpare('SPARE_2', 'ST-2')}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Active Tyre Notifications Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 print-avoid-break">
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-5 pr-3 border-r border-slate-200">
                  <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase block">
                    LAST INSPECTED
                  </span>
                  <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                    {formatDisplayDate(selectedUnit.lastInspected)}
                  </div>

                  <div className="border-t border-slate-200 my-2.5" />

                  <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                    LAST ODOMETER LOG
                  </div>
                  <div className="mt-1 space-y-0.5 text-[10px] text-slate-700">
                    <div>
                      <span className="font-semibold">Date:</span>{' '}
                      <span className="tabular-nums">
                        {formatDisplayDate(selectedUnit.odometerDate)}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-600 tabular-nums">
                      Last Insp kms:{' '}
                      <span className="font-bold text-slate-900">
                        {selectedUnit.odometerKm.toLocaleString()} km
                      </span>
                    </div>
                  </div>
                </div>

                <div className="col-span-7 flex flex-col">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[9px] font-bold tracking-wider text-slate-500 uppercase">
                      ACTIVE TYRE NOTIFICATIONS
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-500 tabular-nums">
                      ({notifications.length})
                    </span>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-3 px-2 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mb-0.5" />
                      <p className="text-[10px] font-semibold text-emerald-900">
                        All Tyres Safe
                      </p>
                      <p className="text-[9px] text-emerald-700">
                        No tread depth or DOT alerts.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {notifications.map((item) => {
                        const isRed = item.severity === 'red';
                        return (
                          <div
                            key={item.id}
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border ${
                              isRed
                                ? 'bg-red-50 border-red-200'
                                : 'bg-amber-50 border-amber-200'
                            }`}
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded text-[8px] font-bold tracking-wide shrink-0 ${
                                isRed
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                            >
                              {item.badge}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold text-slate-900 leading-tight">
                                {item.title}
                              </div>
                              <div className="text-[8.5px] text-slate-600 leading-tight">
                                {item.reason}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {selectedUnit.remark && (
              <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-[10px] text-slate-600 print-avoid-break">
                <span className="font-bold text-slate-800 uppercase mr-1.5">
                  Unit Remark:
                </span>
                {selectedUnit.remark}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Tyre Inspection Flow Cards (Exact App Design) */}
          <div className="col-span-7 space-y-2.5">
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-2 flex items-center justify-between print-avoid-break">
              <div>
                <div className="text-[11px] font-extrabold tracking-wide text-slate-900 uppercase">
                  Tyre Inspection Flow ({activePositions.length} of{' '}
                  {activePositions.length})
                </div>
                <div className="mt-1 flex items-center gap-1" aria-hidden="true">
                  <span className="h-1 w-4 rounded-full bg-red-500" />
                  <span className="h-1 w-4 rounded-full bg-amber-400" />
                  <span className="h-1 w-4 rounded-full bg-emerald-500" />
                  <span className="h-1 w-4 rounded-full bg-[#b5c60f]" />
                </div>
              </div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                All Positions
              </span>
            </div>

            <div className="space-y-2.5">
              {activePositions.map((pos) => {
                const tyre = selectedUnit.tyres[pos];
                const severity = getTyreSeverity(tyre);
                const expired = isDotExpired(tyre?.dotYear);
                const posCode = getRegisterLocationCode(pos, axleConfig);
                const displayMake =
                  tyre?.make || inferTyreMake(tyre?.punchNumber);
                const displaySize = tyre?.tyreSize || defaultSpec.tyreSize;
                const displayPsi = tyre?.pressurePsi ?? defaultSpec.pressurePsi;
                const displayDate =
                  tyre?.lastInspectedDate || selectedUnit.lastInspected;
                const displayMileage =
                  tyre?.mileageKm ?? selectedUnit.odometerKm;

                const rightBarClass =
                  severity === 'red'
                    ? 'bg-red-600'
                    : severity === 'yellow'
                      ? 'bg-amber-500'
                      : severity === 'green'
                        ? 'bg-emerald-600'
                        : 'bg-slate-300';

                const circleBorderClass =
                  severity === 'red'
                    ? 'border-red-600'
                    : severity === 'yellow'
                      ? 'border-amber-500'
                      : severity === 'green'
                        ? 'border-emerald-600'
                        : 'border-slate-300';

                const statusPillClass =
                  severity === 'red'
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : severity === 'yellow'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : severity === 'green'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200';

                const statusText =
                  severity === 'red'
                    ? 'CRITICAL'
                    : severity === 'yellow'
                      ? 'WARNING'
                      : severity === 'green'
                        ? 'SAFE'
                        : 'EMPTY';

                return (
                  <div
                    key={pos}
                    className="relative flex items-center pl-0.5 print-avoid-break"
                  >
                    {/* Overlapping Bold Status-Ringed Location Circle */}
                    <div
                      className={`relative z-10 w-[56px] h-[56px] -mr-[28px] rounded-full bg-white border-[5px] ${circleBorderClass} flex items-center justify-center shrink-0`}
                    >
                      <span
                        className={`font-extrabold text-slate-950 tracking-tight leading-none font-mono ${
                          posCode.length >= 4 ? 'text-[11px]' : 'text-xs'
                        }`}
                      >
                        {posCode}
                      </span>
                    </div>

                    {/* Rounded White Card Body + Thick Right-Edge Status Bar */}
                    <div className="flex-1 min-w-0 bg-white rounded-[22px] border border-slate-200 overflow-hidden flex items-stretch">
                      <div className="flex-1 min-w-0 pl-10 pr-4 py-2.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-slate-950 leading-tight">
                              {displayMake}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] font-extrabold text-slate-900">
                                {displaySize}
                              </span>
                              <span
                                className={`px-1.5 py-px rounded text-[8px] font-bold tracking-wider uppercase ${statusPillClass}`}
                              >
                                {statusText}
                              </span>
                              {expired && (
                                <span className="px-1.5 py-px bg-red-600 text-white rounded text-[8px] font-bold tracking-wider uppercase">
                                  EXPIRED
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-[10px] font-mono text-slate-700 text-right shrink-0">
                            <span className="font-bold text-slate-900">
                              {tyre?.punchNumber || 'No Punch #'}
                            </span>
                            <span className="text-slate-400 ml-1">
                              (DOT {tyre?.dotYear ?? '—'})
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                          <div>
                            <div className="text-[7.5px] font-bold text-slate-400 uppercase tracking-wider">
                              Tread Depth
                            </div>
                            <div
                              className={`text-[11px] font-mono font-bold tabular-nums ${
                                severity === 'red'
                                  ? 'text-red-600'
                                  : severity === 'yellow'
                                    ? 'text-amber-600'
                                    : 'text-slate-900'
                              }`}
                            >
                              {formatDepth(tyre?.depthMm)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[7.5px] font-bold text-slate-400 uppercase tracking-wider">
                              Pressure
                            </div>
                            <div className="text-[11px] font-mono font-bold text-slate-900 tabular-nums">
                              {displayPsi !== null && displayPsi !== undefined
                                ? `${displayPsi} psi`
                                : '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[7.5px] font-bold text-slate-400 uppercase tracking-wider">
                              Last Inspected
                            </div>
                            <div className="text-[10px] font-semibold text-slate-800 tabular-nums">
                              {formatDisplayDate(displayDate)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[7.5px] font-bold text-slate-400 uppercase tracking-wider">
                              Total Mileage
                            </div>
                            <div className="text-[10px] font-mono font-semibold text-slate-800 tabular-nums">
                              {displayMileage.toLocaleString()} km
                            </div>
                          </div>
                        </div>

                        <div className="pt-1 border-t border-slate-100 text-[9.5px]">
                          <span className="text-[8px] font-bold text-slate-400 uppercase mr-1.5">
                            Issues:
                          </span>
                          <span className="font-medium text-slate-700">
                            {tyre?.remark
                              ? `${tyre.condition} · ${tyre.remark}`
                              : tyre?.condition || 'No Damage Noticed'}
                          </span>
                        </div>
                      </div>

                      <div
                        aria-hidden="true"
                        className={`w-3.5 shrink-0 ${rightBarClass}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Register Print View (17-Column Vertical Layout)
  return (
    <div className="hidden print:block p-2 text-slate-900 bg-white">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-base font-bold">
          MASTER FLEET TYRE REGISTER ({units.length} UNITS)
        </h1>
        <span className="text-xs">
          Printed: {new Date().toLocaleDateString('en-GB')}
        </span>
      </div>
      <table className="w-full border-collapse text-[8px]">
        <thead>
          <tr className="bg-[#E7F53D]">
            <th className="border border-slate-600 px-1 py-1 text-center">
              Unit Number
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Description
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Location
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Punch Number
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Serial Number
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Tyre Size
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Make
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Pattern
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              DOT
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Mounting Date
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Mounting KMS
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Depth
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Air Pressure
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Last Inspection
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Reading
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Status
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Condition / Remark
            </th>
          </tr>
        </thead>
        <tbody>
          {units.map((u) => {
            const activePositions = getActivePositions(u.axleConfig);
            const defaultSpec = getDefaultTyreSpec(u.category);
            return (
              <React.Fragment key={u.id}>
                {activePositions.map((pos, idx) => {
                  const tyre = u.tyres[pos];
                  const sev = getTyreSeverity(tyre);
                  const expired = isDotExpired(tyre?.dotYear);
                  const readingKm = tyre?.mileageKm ?? u.odometerKm;
                  const mountingKm =
                    tyre?.mountingKms ?? inferMountingKms(readingKm);
                  const mountedDate =
                    tyre?.mountedDate ||
                    inferMountedDate(
                      tyre?.lastInspectedDate || u.lastInspected
                    );
                  const airPressure =
                    tyre?.pressurePsi ?? defaultSpec.pressurePsi;

                  return (
                    <tr key={`${u.id}-${pos}`}>
                      {idx === 0 && (
                        <>
                          <td
                            rowSpan={activePositions.length}
                            className="border border-slate-500 px-1 py-0.5 font-bold font-mono text-center align-middle"
                          >
                            {u.unitNumber}
                          </td>
                          <td
                            rowSpan={activePositions.length}
                            className="border border-slate-500 px-1 py-0.5 font-semibold text-center align-middle"
                          >
                            {u.description}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono font-semibold">
                        {getRegisterLocationCode(pos, u.axleConfig)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.punchNumber || '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.serialNumber || 'NIL'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.tyreSize || defaultSpec.tyreSize}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center">
                        {tyre?.make || inferTyreMake(tyre?.punchNumber)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.pattern ||
                          inferTyrePattern(tyre?.punchNumber, u.category)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.dotYear ?? '—'}
                        {expired ? ' (EXP)' : ''}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center whitespace-nowrap">
                        {formatTableDate(mountedDate)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {mountingKm !== null && mountingKm !== undefined
                          ? mountingKm.toLocaleString()
                          : '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {formatDualDepth(tyre)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {airPressure !== null && airPressure !== undefined
                          ? airPressure
                          : '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center whitespace-nowrap">
                        {formatTableDate(
                          tyre?.lastInspectedDate || u.lastInspected
                        )}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {readingKm !== null && readingKm !== undefined
                          ? readingKm.toLocaleString()
                          : '—'}
                      </td>
                      <td
                        className={`border border-slate-400 px-1 py-0.5 text-center font-bold ${
                          sev === 'red'
                            ? 'bg-red-100 text-red-800'
                            : sev === 'yellow'
                              ? 'bg-amber-100 text-amber-800'
                              : sev === 'green'
                                ? 'bg-emerald-50 text-emerald-800'
                                : ''
                        }`}
                      >
                        {sev === 'red'
                          ? 'Critical'
                          : sev === 'yellow'
                            ? 'Warning'
                            : sev === 'green'
                              ? 'Safe'
                              : '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center">
                        {tyre?.remark ||
                          (tyre?.condition && tyre.condition !== 'Good'
                            ? tyre.condition
                            : '')}
                      </td>
                    </tr>
                  );
                })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
