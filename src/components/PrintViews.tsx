import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  FleetUnit,
  MountingLogRow,
  NewTyreReceiptRow,
  OrderReceiptRow,
  TyrePositionKey,
} from '../types/fleet';
import {
  formatDepth,
  formatDisplayDate,
  formatDotCode,
  formatDualDepth,
  formatTableDate,
  getActivePositions,
  getDefaultTyreSpec,
  getRegisterLocationCode,
  getTyreSeverity,
  getUnitAlertSummary,
  getUnitNotifications,
  hasTyreRecordData,
  inferMountedDate,
  inferMountingKms,
  inferTyreMake,
  inferTyrePattern,
  isDotExpired,
  isLowTreadDepth,
  isLowTreadString,
  isWarningTreadDepth,
} from '../utils/tyreUtils';

import { PrintOrientation } from './PrintMenuButton';
import { InstalledDevicesBadges } from './DeviceBadges';

interface PrintViewsProps {
  mode:
    | 'matrix'
    | 'unit'
    | 'allUnits'
    | 'inventory'
    | 'mounting'
    | 'orderReceipt';
  orientation: PrintOrientation;
  units: FleetUnit[];
  selectedUnit: FleetUnit;
  inventoryRows: NewTyreReceiptRow[];
  mountingRows: MountingLogRow[];
  orderReceiptRows: OrderReceiptRow[];
}

export const PrintViews: React.FC<PrintViewsProps> = ({
  mode,
  orientation,
  units,
  selectedUnit,
  inventoryRows,
  mountingRows,
  orderReceiptRows,
}) => {
  const pageStyle = (
    <style>{`@media print { @page { size: ${orientation}; margin: 7mm; } }`}</style>
  );

  if (mode === 'unit' || mode === 'allUnits') {
    const isPortrait = orientation === 'portrait';
    const targetUnits = mode === 'allUnits' ? units : [selectedUnit];

    const renderUnitReportSheet = (
      unit: FleetUnit,
      unitIndex: number,
      totalUnits: number
    ) => {
    const { axleConfig } = unit;
    const activePositions = getActivePositions(axleConfig);
    const defaultSpec = getDefaultTyreSpec(unit.category);
    const notifications = getUnitNotifications(unit);
    const { redCount, yellowCount } = getUnitAlertSummary(unit);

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
      const tyre = unit.tyres[pos];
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

      const gradId = `print-tread-${unitIndex}-${pos}-${severity}`;

      return (
        <div
          key={pos}
          className="relative flex flex-col items-center justify-center"
        >
          <span
            aria-hidden="true"
            className={`w-4 h-1 rounded-full mb-0.5 ${palette.dotClass}`}
          />

          <div
            className={`relative flex items-center justify-center ${
              isPortrait ? 'w-[30px] h-[58px]' : 'w-[34px] h-[64px]'
            }`}
          >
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
      const tyre = unit.tyres[pos];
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
            className={`w-4 h-1 rounded-full mb-0.5 ${dotClass}`}
          />
          <div
            className={`relative flex items-center justify-center ${
              isPortrait ? 'w-10 h-10' : 'w-11 h-11'
            }`}
          >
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

    const schematicCard = (
      <div className="bg-white border border-slate-200 rounded-2xl p-3 print-avoid-break">
        <InstalledDevicesBadges
          wheelySafe={unit.wheelySafeInstalled}
          tpms={unit.tpmsInstalled}
          size="sm"
          className="mb-2 justify-center"
        />
        <div className="flex flex-col items-center space-y-2.5">
          {axleConfig.hasFrontAxle && (
            <div className="w-full flex items-center gap-1.5">
              <span className="w-4 text-slate-900 text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-2 tabular-nums">
                1
              </span>
              <div className="flex-1 flex items-center justify-between gap-1">
                {renderPrintTyre('F_LH', 'L1')}
                <div className="flex-1 flex flex-col items-center justify-center -mt-3">
                  <span className="text-[9px] font-extrabold tracking-wider text-slate-500 uppercase mb-1">
                    AXLE 1 · FR
                  </span>
                  <div className="h-[4px] w-full bg-slate-500 rounded-full" />
                </div>
                {renderPrintTyre('F_RH', 'R1')}
              </div>
            </div>
          )}

          {rearAxles.map((axle) => (
            <div key={axle.key} className="w-full flex items-center gap-1.5">
              <span className="w-4 text-slate-900 text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-2 tabular-nums">
                {axle.serialNum}
              </span>
              <div className="flex-1 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {renderPrintTyre(axle.lhOut, 'L1')}
                  {axleConfig.rearAxleType === 'dual' &&
                    renderPrintTyre(axle.lhIn, 'L2')}
                </div>
                <div className="flex-1 flex items-center pt-2">
                  <div className="h-[4px] flex-1 bg-slate-500" />
                  <div className="w-7 h-7 rounded-full bg-slate-500 flex items-center justify-center font-extrabold text-[11px] text-white shrink-0">
                    {axle.serialNum}
                  </div>
                  <div className="h-[4px] flex-1 bg-slate-500" />
                </div>
                <div className="flex items-center gap-1">
                  {axleConfig.rearAxleType === 'dual' &&
                    renderPrintTyre(axle.rhIn, 'R2')}
                  {renderPrintTyre(axle.rhOut, 'R1')}
                </div>
              </div>
            </div>
          ))}

          {axleConfig.spareCount > 0 && (
            <div className="w-full pt-0.5">
              <div className="text-center text-[8.5px] font-bold tracking-wider text-slate-500 uppercase mb-1.5">
                SPARE TYRES
              </div>
              <div className="flex items-center justify-center gap-6">
                {renderPrintSpare('SPARE_1', 'ST-1')}
                {axleConfig.spareCount >= 2 &&
                  renderPrintSpare('SPARE_2', 'ST-2')}
              </div>
            </div>
          )}
        </div>
      </div>
    );

    const metaCard = (
      <div className="bg-white border border-slate-200 rounded-xl p-3 print-avoid-break h-full">
        <div className={isPortrait ? 'space-y-2.5' : 'grid grid-cols-12 gap-2.5'}>
          <div
            className={
              isPortrait
                ? 'pb-2 border-b border-slate-200 flex items-start justify-between gap-3'
                : 'col-span-5 pr-2.5 border-r border-slate-200'
            }
          >
            <div>
              <span className="text-[8.5px] font-bold tracking-wider text-slate-400 uppercase block">
                LAST INSPECTED
              </span>
              <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                {formatDisplayDate(unit.lastInspected)}
              </div>
            </div>

            {!isPortrait && <div className="border-t border-slate-200 my-2" />}

            <div>
              <div className="text-[8.5px] font-bold tracking-wider text-slate-400 uppercase">
                LAST ODOMETER LOG
              </div>
              <div className="mt-0.5 space-y-0.5 text-[9.5px] text-slate-700">
                <div>
                  <span className="font-semibold">Date:</span>{' '}
                  <span className="tabular-nums">
                    {formatDisplayDate(unit.odometerDate)}
                  </span>
                </div>
                <div className="font-mono text-[9.5px] text-slate-600 tabular-nums">
                  Last Insp kms:{' '}
                  <span className="font-bold text-slate-900">
                    {unit.odometerKm.toLocaleString()} km
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className={isPortrait ? 'flex flex-col' : 'col-span-7 flex flex-col'}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[8.5px] font-bold tracking-wider text-slate-500 uppercase">
                ACTIVE TYRE NOTIFICATIONS
              </span>
              <span className="text-[9.5px] font-mono font-bold text-slate-500 tabular-nums">
                ({notifications.length})
              </span>
            </div>

            {notifications.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-2.5 px-2 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mb-0.5" />
                <p className="text-[9.5px] font-semibold text-emerald-900">
                  All Tyres Safe
                </p>
                <p className="text-[8.5px] text-emerald-700">
                  No tread depth or DOT alerts.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {notifications.map((item) => {
                  const isRed = item.severity === 'red';
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-1.5 px-1.5 py-1 rounded-md border ${
                        isRed
                          ? 'bg-red-50 border-red-200'
                          : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      <span
                        className={`px-1 py-0.5 rounded text-[7.5px] font-bold tracking-wide shrink-0 ${
                          isRed
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[9.5px] font-bold text-slate-900 leading-tight">
                          {item.title}
                        </div>
                        <div className="text-[8px] text-slate-600 leading-tight truncate">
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
    );

    const flowSection = (
      <div className="space-y-2">
        <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-1.5 flex items-center justify-between print-avoid-break">
          <div>
            <div className="text-[10.5px] font-extrabold tracking-wide text-slate-900 uppercase">
              Tyre Inspection Flow ({activePositions.length} of{' '}
              {activePositions.length})
            </div>
            <div className="mt-0.5 flex items-center gap-1" aria-hidden="true">
              <span className="h-1 w-4 rounded-full bg-red-500" />
              <span className="h-1 w-4 rounded-full bg-amber-400" />
              <span className="h-1 w-4 rounded-full bg-emerald-500" />
              <span className="h-1 w-4 rounded-full bg-[#5742C6]" />
            </div>
          </div>
          <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">
            All Positions
          </span>
        </div>

        <div className={isPortrait ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
          {activePositions.map((pos) => {
            const tyre = unit.tyres[pos];
            const severity = getTyreSeverity(tyre);
            const expired = isDotExpired(tyre?.dotYear);
            const posCode = getRegisterLocationCode(pos, axleConfig);
            const displayMake = tyre?.make || inferTyreMake(tyre?.punchNumber);
            const displaySize = tyre?.tyreSize || defaultSpec.tyreSize;
            const displayPsi = tyre?.pressurePsi ?? defaultSpec.pressurePsi;
            const displayDate =
              tyre?.lastInspectedDate || unit.lastInspected;
            const displayMileage = tyre?.mileageKm ?? unit.odometerKm;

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
                  className={`relative z-10 rounded-full bg-white border-[4px] ${circleBorderClass} flex items-center justify-center shrink-0 ${
                    isPortrait
                      ? 'w-[44px] h-[44px] -mr-[22px]'
                      : 'w-[50px] h-[50px] -mr-[25px]'
                  }`}
                >
                  <span
                    className={`font-extrabold text-slate-950 tracking-tight leading-none font-mono ${
                      isPortrait ? 'text-[9px]' : 'text-[10px]'
                    }`}
                  >
                    {posCode}
                  </span>
                </div>

                {/* Rounded White Card Body + Thick Right-Edge Status Bar */}
                <div className="flex-1 min-w-0 bg-white rounded-[18px] border border-slate-200 overflow-hidden flex items-stretch">
                  <div
                    className={`flex-1 min-w-0 space-y-1 ${
                      isPortrait
                        ? 'pl-7 pr-2.5 py-2'
                        : 'pl-9 pr-3 py-2'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-slate-950 leading-tight truncate">
                          {displayMake}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="text-[9px] font-extrabold text-slate-900">
                            {displaySize}
                          </span>
                          <span
                            className={`px-1 py-px rounded text-[7px] font-bold tracking-wider uppercase ${statusPillClass}`}
                          >
                            {statusText}
                          </span>
                          {expired && (
                            <span className="px-1 py-px bg-red-600 text-white rounded text-[7px] font-bold tracking-wider uppercase">
                              EXP
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-[8.5px] font-mono text-slate-700 text-right shrink-0">
                        <div className="font-bold text-slate-900 leading-tight">
                          {tyre?.punchNumber || 'No Punch #'}
                        </div>
                        <div className="text-slate-400 leading-tight">
                          DOT {formatDotCode(tyre?.dotYear)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      <div>
                        <div className="text-[6.5px] font-bold text-slate-400 uppercase tracking-wider">
                          Depth
                        </div>
                        <div
                          className={`text-[9.5px] font-mono font-bold tabular-nums ${
                            tyre && isLowTreadDepth(tyre)
                              ? 'text-red-600'
                              : tyre && isWarningTreadDepth(tyre)
                                ? 'text-amber-600'
                                : 'text-slate-900'
                          }`}
                        >
                          {formatDepth(tyre?.depthMm)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[6.5px] font-bold text-slate-400 uppercase tracking-wider">
                          PSI
                        </div>
                        <div className="text-[9.5px] font-mono font-bold text-slate-900 tabular-nums">
                          {displayPsi !== null && displayPsi !== undefined
                            ? displayPsi
                            : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[6.5px] font-bold text-slate-400 uppercase tracking-wider">
                          Inspected
                        </div>
                        <div className="text-[8.5px] font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatTableDate(displayDate)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[6.5px] font-bold text-slate-400 uppercase tracking-wider">
                          Mileage
                        </div>
                        <div className="text-[8.5px] font-mono font-semibold text-slate-800 tabular-nums">
                          {displayMileage.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="pt-0.5 border-t border-slate-100 text-[8.5px] truncate">
                      <span className="text-[7px] font-bold text-slate-400 uppercase mr-1">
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
                    className={`${isPortrait ? 'w-2.5' : 'w-3'} shrink-0 ${rightBarClass}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );

    return (
      <div
        key={unit.id}
        style={
          unitIndex < totalUnits - 1
            ? { breakAfter: 'page', pageBreakAfter: 'always' }
            : undefined
        }
        className={`bg-[#F5F3FE] text-slate-900 rounded-2xl ${
          isPortrait ? 'p-3' : 'p-3.5'
        }`}
      >
        {/* Top Unit Header Banner matching App Design */}
        <div className="bg-white rounded-2xl border border-slate-200 px-4 py-2.5 mb-2.5 flex items-center justify-between gap-3 print-avoid-break">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-[#5742C6] border border-[#422EB4] text-[9px] font-black tracking-wider uppercase text-white font-display shrink-0">
                TYRE REGISTER
              </span>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 font-mono">
                {unit.unitNumber}
              </h1>
              <span className="text-[10px] font-semibold text-slate-500">
                {axleConfig.profileLabel}
              </span>
            </div>
            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wide mt-0.5">
              {unit.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-[10px] font-semibold">
              <span className="w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                {redCount}
              </span>
              <span>Red</span>
            </div>
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold">
              <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                {yellowCount}
              </span>
              <span>Yellow</span>
            </div>
            <span className="text-[9px] font-medium text-slate-400 pl-1.5 whitespace-nowrap">
              {totalUnits > 1 ? `Vehicle ${unitIndex + 1}/${totalUnits} · ` : ''}
              {isPortrait ? 'Portrait' : 'Landscape'} ·{' '}
              {new Date().toLocaleDateString('en-GB')}
            </span>
          </div>
        </div>

        {isPortrait ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-12 gap-2.5 items-stretch">
              <div className="col-span-6">{schematicCard}</div>
              <div className="col-span-6">{metaCard}</div>
            </div>
            {unit.remark && (
              <div className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-[9.5px] text-slate-600 print-avoid-break">
                <span className="font-bold text-slate-800 uppercase mr-1.5">
                  Unit Remark:
                </span>
                {unit.remark}
              </div>
            )}
            {flowSection}
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-3.5 items-start">
            <div className="col-span-5 space-y-2.5">
              {schematicCard}
              {metaCard}
              {unit.remark && (
                <div className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-[9.5px] text-slate-600 print-avoid-break">
                  <span className="font-bold text-slate-800 uppercase mr-1.5">
                    Unit Remark:
                  </span>
                  {unit.remark}
                </div>
              )}
            </div>
            <div className="col-span-7">{flowSection}</div>
          </div>
        )}
      </div>
    );
    };

    return (
      <div className="hidden print:block">
        {pageStyle}
        {targetUnits.map((u, idx) =>
          renderUnitReportSheet(u, idx, targetUnits.length)
        )}
      </div>
    );
  }

  // Report "A" Print View — New Tyre Receipt (Inventory Input "A" Report)
  if (mode === 'inventory') {
    const isPortrait = orientation === 'portrait';
    const cellPad = isPortrait ? 'px-1 py-0.5' : 'px-1.5 py-1';
    const headPad = isPortrait ? 'px-1 py-1' : 'px-1.5 py-1.5';

    return (
      <div className="hidden print:block min-h-screen bg-[#F5F3FE] p-2.5 text-slate-900">
        {pageStyle}
        <div className="flex items-center justify-between gap-3 bg-white border border-[#DCD6FA] rounded-2xl px-3.5 py-2 mb-2.5 print-avoid-break">
          <div className="flex items-center gap-2.5">
            <div className="bg-[#5742C6] text-white font-black tracking-tight text-xs px-3 py-1 rounded-full whitespace-nowrap">
              REPORT &ldquo;A&rdquo;
            </div>
            <div>
              <h1 className="text-[11px] font-extrabold text-slate-900 leading-tight uppercase tracking-wide">
                New Tyre Receipt (Inventory Input &ldquo;A&rdquo; Report)
              </h1>
              <div className="text-[8.5px] text-slate-500 font-medium leading-tight">
                {inventoryRows.length} entries ·{' '}
                {isPortrait ? 'Portrait View' : 'Landscape View'}
              </div>
            </div>
          </div>
          <span className="text-[8.5px] font-medium text-slate-500">
            Printed {new Date().toLocaleDateString('en-GB')}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCD6FA] overflow-hidden">
          <table
            className={`w-full border-collapse text-slate-800 ${
              isPortrait ? 'text-[6.2px]' : 'text-[8px]'
            }`}
          >
            <thead className="[display:table-header-group]">
              <tr className="bg-[#5742C6] text-white border-b border-slate-400/80">
                {[
                  'Sr No',
                  'Branch Plant',
                  'Receipt Date',
                  'Part No (3rd Item #)',
                  'DOT',
                  'STS Punch no',
                  'Manufacturer',
                  'Mfg Serial No',
                  'Tyre Size',
                  'Tyre Pattern',
                  'Unit Cost',
                  'Original Tread Depth',
                  'Remarks (If any)',
                ].map((label, i, arr) => (
                  <th
                    key={label}
                    className={`${i < arr.length - 1 ? 'border-r border-slate-400/50' : ''} ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inventoryRows.map((row) => (
                <tr key={row.id} className="bg-white break-inside-avoid">
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-bold`}>
                    {row.srNo}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-semibold whitespace-nowrap`}>
                    {row.branchPlant || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                    {formatTableDate(row.receiptDate)}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-semibold whitespace-nowrap`}>
                    {row.partNo || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.dot || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                    <span className="font-mono font-extrabold text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5] px-1.5 py-0.5 rounded inline-block">
                      {row.stsPunchNo || '—'}
                    </span>
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-semibold whitespace-nowrap`}>
                    {row.manufacturer || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.mfgSerialNo || ''}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.tyreSize || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.tyrePattern || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.unitCost || ''}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.originalTreadDepth || ''}
                  </td>
                  <td className={`border-b border-slate-200 ${cellPad} text-center text-slate-600`}>
                    {row.remarks || ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // New Tyre Order Receipt Print View
  if (mode === 'orderReceipt') {
    const isPortrait = orientation === 'portrait';
    const cellPad = isPortrait ? 'px-1 py-0.5' : 'px-2 py-1';
    const headPad = isPortrait ? 'px-1 py-1' : 'px-2 py-1.5';
    const mountedOrderPunchSet = new Set(
      mountingRows
        .filter((m) => m.actionType === 'Mounting')
        .map((m) => m.stsPunchNo.trim().toUpperCase())
        .filter(Boolean)
    );

    return (
      <div className="hidden print:block min-h-screen bg-[#F5F3FE] p-2.5 text-slate-900">
        {pageStyle}
        <div className="flex items-center justify-between gap-3 bg-white border border-[#DCD6FA] rounded-2xl px-3.5 py-2 mb-2.5 print-avoid-break">
          <div className="flex items-center gap-2.5">
            <div className="bg-[#5742C6] text-white font-black tracking-tight text-xs px-3 py-1 rounded-full whitespace-nowrap">
              ORDER RECEIPT
            </div>
            <div>
              <h1 className="text-[11px] font-extrabold text-slate-900 leading-tight uppercase tracking-wide">
                New Tyre Order Receipt Table
              </h1>
              <div className="text-[8.5px] text-slate-500 font-medium leading-tight">
                {orderReceiptRows.length} entries ·{' '}
                {isPortrait ? 'Portrait View' : 'Landscape View'}
              </div>
            </div>
          </div>
          <span className="text-[8.5px] font-medium text-slate-500">
            Printed {new Date().toLocaleDateString('en-GB')}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCD6FA] overflow-hidden">
          <table
            className={`w-full border-collapse text-slate-800 ${
              isPortrait ? 'text-[6.8px]' : 'text-[8.5px]'
            }`}
          >
            <thead className="[display:table-header-group]">
              <tr className="bg-[#5742C6] text-white border-b border-slate-400/80">
                {[
                  'TYRE PUNCH NO',
                  'TYRE SIZE',
                  'PURCHASE DATE',
                  'LPO BRANCH LOCATION',
                  'OP NO',
                  'OP FLEET',
                  'MAKE',
                  'PATTERN',
                  'DOT CODE',
                ].map((label, i, arr) => (
                  <th
                    key={label}
                    className={`${i < arr.length - 1 ? 'border-r border-slate-400/50' : ''} ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orderReceiptRows.map((row) => {
                const isMounted = Boolean(
                  row.tyrePunchNo.trim() &&
                    mountedOrderPunchSet.has(row.tyrePunchNo.trim().toUpperCase())
                );
                return (
                <tr
                  key={row.id}
                  className={`break-inside-avoid ${
                    isMounted ? 'bg-emerald-100/80' : 'bg-white'
                  }`}
                >
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                    <span
                      className={`font-mono font-extrabold px-1.5 py-0.5 rounded inline-block ${
                        isMounted
                          ? 'text-emerald-950 bg-emerald-200/80 border border-emerald-300'
                          : 'text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5]'
                      }`}
                    >
                      {row.tyrePunchNo || '—'}
                    </span>
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-semibold whitespace-nowrap`}>
                    {row.tyreSize || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                    {formatTableDate(row.purchaseDate)}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-semibold whitespace-nowrap`}>
                    {row.lpoBranchLocation || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.opNo || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                    {row.opFleet ? (
                      <span className="font-mono font-bold text-slate-900 bg-[#EAE6FC] border border-[#C6BDF5] px-1.5 py-0.5 rounded inline-block">
                        {row.opFleet}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-semibold whitespace-nowrap`}>
                    {row.make || '—'}
                  </td>
                  <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.pattern || '—'}
                  </td>
                  <td className={`border-b border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                    {row.dotCode || '—'}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Report "B" Print View — Tyre Mounting & Demounting "B" Report
  if (mode === 'mounting') {
    const isPortrait = orientation === 'portrait';
    const cellPad = isPortrait ? 'px-1 py-0.5' : 'px-1.5 py-1';
    const headPad = isPortrait ? 'px-1 py-1' : 'px-1.5 py-1.5';
    const scrapCount = mountingRows.filter(
      (r) => r.reason.trim().toUpperCase() === 'SCRAP'
    ).length;

    return (
      <div className="hidden print:block min-h-screen bg-[#F5F3FE] p-2.5 text-slate-900">
        {pageStyle}
        <div className="flex items-center justify-between gap-3 bg-white border border-[#DCD6FA] rounded-2xl px-3.5 py-2 mb-2.5 print-avoid-break">
          <div className="flex items-center gap-2.5">
            <div className="bg-[#5742C6] text-white font-black tracking-tight text-xs px-3 py-1 rounded-full whitespace-nowrap">
              REPORT &ldquo;B&rdquo;
            </div>
            <div>
              <h1 className="text-[11px] font-extrabold text-slate-900 leading-tight uppercase tracking-wide">
                Tyre Mounting &amp; Demounting &ldquo;B&rdquo; Report
              </h1>
              <div className="text-[8.5px] text-slate-500 font-medium leading-tight">
                {mountingRows.length} entries ·{' '}
                {isPortrait ? 'Portrait View' : 'Landscape View'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[9px] font-bold text-red-700">
              <span>{scrapCount} SCRAP</span>
            </div>
            <span className="text-[8.5px] font-medium text-slate-500">
              Printed {new Date().toLocaleDateString('en-GB')}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCD6FA] overflow-hidden">
          <table
            className={`w-full border-collapse text-slate-800 ${
              isPortrait ? 'text-[6.2px]' : 'text-[8px]'
            }`}
          >
            <thead className="[display:table-header-group]">
              <tr className="bg-[#5742C6] text-white border-b border-slate-400/80">
                {[
                  'Sr No.',
                  'Branch Plant',
                  'Date',
                  'Fleet Number',
                  'STS Punch no',
                  'Mounting / Demounting',
                  'Reason',
                  'Odometer (Kms)',
                  'Fitment Position',
                  'Demounting Tread Depth',
                  'DOT',
                  'Remarks (If any)',
                ].map((label, i, arr) => (
                  <th
                    key={label}
                    className={`${i < arr.length - 1 ? 'border-r border-slate-400/50' : ''} ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mountingRows.map((row) => {
                const reasonUp = row.reason.trim().toUpperCase();
                const reasonCls =
                  reasonUp === 'SCRAP'
                    ? 'bg-red-100/90 text-red-700 font-bold'
                    : reasonUp === 'NEW'
                      ? 'bg-emerald-100/75 text-emerald-800 font-bold'
                      : reasonUp === 'ROTATION'
                        ? 'bg-amber-100/90 text-amber-800 font-bold'
                        : 'text-slate-700';

                return (
                  <tr key={row.id} className="bg-white break-inside-avoid">
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-bold`}>
                      {row.srNo}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-semibold whitespace-nowrap`}>
                      {row.branchPlant || '—'}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                      {formatTableDate(row.date)}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}>
                      <span className="font-mono font-extrabold text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5] px-1.5 py-0.5 rounded inline-block">
                        {row.fleetNumber || '—'}
                      </span>
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-semibold whitespace-nowrap`}>
                      {row.stsPunchNo || '—'}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-bold whitespace-nowrap`}>
                      <span
                        className={
                          row.actionType === 'Mounting'
                            ? 'text-emerald-700'
                            : 'text-slate-800'
                        }
                      >
                        {row.actionType}
                      </span>
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center whitespace-nowrap ${reasonCls}`}>
                      {row.reason || '—'}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono tabular-nums whitespace-nowrap`}>
                      {row.odometerKms !== null && row.odometerKms !== undefined
                        ? row.odometerKms.toLocaleString()
                        : '—'}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono font-bold whitespace-nowrap`}>
                      {row.fitmentPosition || '—'}
                    </td>
                    <td
                      className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap ${
                        isLowTreadString(row.demountingTreadDepth)
                          ? 'text-red-600 font-extrabold'
                          : 'font-semibold'
                      }`}
                    >
                      {row.demountingTreadDepth || ''}
                    </td>
                    <td className={`border-b border-slate-200 border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}>
                      {row.dot || '—'}
                    </td>
                    <td className={`border-b border-slate-200 ${cellPad} text-center text-slate-600`}>
                      {row.remarks || ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Register Print View (Original App Table Design — Landscape / Portrait)
  const isPortrait = orientation === 'portrait';
  const fleetRedTotal = units.reduce(
    (sum, u) => sum + getUnitAlertSummary(u).redCount,
    0
  );
  const fleetYellowTotal = units.reduce(
    (sum, u) => sum + getUnitAlertSummary(u).yellowCount,
    0
  );
  const cellPad = isPortrait ? 'px-0.5 py-0.5' : 'px-1.5 py-1';
  const headPad = isPortrait ? 'px-0.5 py-1' : 'px-1.5 py-1.5';

  return (
    <div className="hidden print:block min-h-screen bg-[#F5F3FE] p-2.5 text-slate-900">
      {pageStyle}

      {/* Top Brand Capsule Header matching live app */}
      <div className="flex items-center justify-between gap-3 bg-white border border-[#DCD6FA] rounded-2xl px-3.5 py-2 mb-2.5 print-avoid-break">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="bg-[#5742C6] text-white font-black tracking-tight text-xs px-3 py-1 rounded-full whitespace-nowrap">
            TYRE REGISTER
          </div>
          <div className="min-w-0">
            <h1 className="text-[11px] font-extrabold text-slate-900 leading-tight uppercase tracking-wide">
              Master Fleet Tyre Register ({units.length} Units)
            </h1>
            <div className="text-[8.5px] text-slate-500 font-medium leading-tight">
              Depth format: Outer | Inner (mm) ·{' '}
              {isPortrait ? 'Portrait View' : 'Landscape View'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[9px] font-bold text-red-700">
            <span className="inline-flex items-center justify-center min-w-[14px] h-[14px] rounded-full bg-red-600 text-white text-[8px] px-0.5 tabular-nums">
              {fleetRedTotal}
            </span>
            <span>Red Alerts</span>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-800">
            <span className="inline-flex items-center justify-center min-w-[14px] h-[14px] rounded-full bg-amber-500 text-white text-[8px] px-0.5 tabular-nums">
              {fleetYellowTotal}
            </span>
            <span>Yellow Alerts</span>
          </div>
          <span className="text-[8.5px] font-medium text-slate-500 pl-1">
            Printed {new Date().toLocaleDateString('en-GB')}
          </span>
        </div>
      </div>

      {/* Rounded White Table Container matching live app */}
      <div className="bg-white rounded-2xl border border-[#DCD6FA] overflow-hidden">
        <table
          className={`w-full border-collapse text-slate-800 ${
            isPortrait ? 'text-[5.8px]' : 'text-[7.5px]'
          }`}
        >
          <thead className="[display:table-header-group]">
            <tr className="bg-[#5742C6] text-white border-b border-slate-400/80">
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Unit Number
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide`}
              >
                Description
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Location
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Punch Number
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Serial Number
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Tyre Size
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Make
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Pattern
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                DOT
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Mounting Date
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Mounting KMS
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Depth
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Air Pressure
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Last Inspection
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Reading
              </th>
              <th
                className={`border-r border-slate-400/50 ${headPad} text-center font-extrabold tracking-wide whitespace-nowrap`}
              >
                Status
              </th>
              <th
                className={`${headPad} text-center font-extrabold tracking-wide`}
              >
                Condition / Remark
              </th>
            </tr>
          </thead>

          {units.map((u) => {
            const activePositions = getActivePositions(u.axleConfig);
            const defaultSpec = getDefaultTyreSpec(u.category);
            const summary = getUnitAlertSummary(u);

            return (
              <tbody key={u.id} className="print-avoid-break">
                {activePositions.map((pos, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === activePositions.length - 1;
                  const tyre = u.tyres[pos];
                  const hasData = hasTyreRecordData(tyre);
                  const hasInspectedDate = Boolean(tyre?.lastInspectedDate);
                  const sev = getTyreSeverity(tyre);
                  const expired = hasData && isDotExpired(tyre?.dotYear);
                  const readingKm =
                    tyre?.mileageKm !== undefined
                      ? tyre.mileageKm
                      : hasInspectedDate
                        ? u.odometerKm
                        : null;
                  const mountingKm =
                    tyre?.mountingKms !== undefined
                      ? tyre.mountingKms
                      : hasInspectedDate
                        ? inferMountingKms(readingKm)
                        : null;
                  const mountedDate =
                    tyre?.mountedDate ||
                    (hasInspectedDate
                      ? inferMountedDate(tyre?.lastInspectedDate)
                      : '');
                  const airPressure =
                    tyre?.pressurePsi !== undefined
                      ? tyre.pressurePsi
                      : hasInspectedDate
                        ? defaultSpec.pressurePsi
                        : null;
                  const rowBottomBorder = isLast
                    ? 'border-b-2 border-b-slate-400/80'
                    : 'border-b border-b-slate-200';

                  return (
                    <tr key={`${u.id}-${pos}`} className="bg-white">
                      {isFirst && (
                        <>
                          <td
                            rowSpan={activePositions.length}
                            className={`border-r border-slate-300 border-b-2 border-b-slate-400/80 ${cellPad} text-center align-middle bg-white whitespace-nowrap`}
                          >
                            <div
                              className={`font-mono font-extrabold text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5] rounded-md inline-block ${
                                isPortrait
                                  ? 'text-[5.8px] px-1 py-0.5'
                                  : 'text-[8px] px-1.5 py-0.5'
                              }`}
                            >
                              {u.unitNumber}
                            </div>
                            <div
                              className={`mt-1 font-bold leading-tight ${
                                isPortrait ? 'text-[5px]' : 'text-[6.5px]'
                              }`}
                            >
                              {summary.redCount > 0 ? (
                                <span className="text-red-600">
                                  {summary.redCount} Critical
                                </span>
                              ) : summary.yellowCount > 0 ? (
                                <span className="text-amber-600">
                                  {summary.yellowCount} Warn
                                </span>
                              ) : (
                                <span className="text-emerald-700">
                                  Nominal
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            rowSpan={activePositions.length}
                            className={`border-r border-slate-300 border-b-2 border-b-slate-400/80 ${cellPad} text-center align-middle bg-white ${
                              isPortrait ? 'max-w-[78px]' : 'max-w-[140px]'
                            }`}
                          >
                            <div
                              className={`font-bold text-slate-900 leading-snug ${
                                isPortrait ? 'text-[5.8px]' : 'text-[7.5px]'
                              }`}
                            >
                              {u.description}
                            </div>
                            <div
                              className={`text-slate-400 mt-0.5 tabular-nums ${
                                isPortrait ? 'text-[5px]' : 'text-[6.5px]'
                              }`}
                            >
                              {u.category} · {u.odometerKm.toLocaleString()} km
                            </div>
                            {u.remark && (
                              <div
                                className={`mt-0.5 text-slate-500 italic leading-tight ${
                                  isPortrait ? 'text-[4.8px]' : 'text-[6.2px]'
                                }`}
                              >
                                {u.remark}
                              </div>
                            )}
                            <InstalledDevicesBadges
                              wheelySafe={u.wheelySafeInstalled}
                              tpms={u.tpmsInstalled}
                              size="xs"
                              className="mt-1 justify-center"
                            />
                          </td>
                        </>
                      )}

                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono font-bold text-slate-900 whitespace-nowrap`}
                      >
                        {getRegisterLocationCode(pos, u.axleConfig)}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}
                      >
                        {tyre?.punchNumber || '—'}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono text-slate-600 whitespace-nowrap`}
                      >
                        {tyre?.serialNumber || '—'}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}
                      >
                        {tyre?.tyreSize ||
                          (hasInspectedDate ? defaultSpec.tyreSize : '—')}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center whitespace-nowrap`}
                      >
                        {tyre?.make ||
                          (hasData ? inferTyreMake(tyre?.punchNumber) : '—')}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap`}
                      >
                        {tyre?.pattern ||
                          (hasData
                            ? inferTyrePattern(tyre?.punchNumber, u.category)
                            : '—')}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono whitespace-nowrap ${
                          expired ? 'bg-red-100/90 text-red-700 font-bold' : ''
                        }`}
                      >
                        <span>
                          {tyre?.dotYear ? formatDotCode(tyre.dotYear) : '—'}
                        </span>
                        {expired && (
                          <span
                            className={`ml-0.5 inline-block rounded bg-red-600 text-white font-bold leading-none ${
                              isPortrait
                                ? 'text-[4.2px] px-0.5 py-px'
                                : 'text-[5.5px] px-1 py-0.5'
                            }`}
                          >
                            EXP
                          </span>
                        )}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center whitespace-nowrap text-slate-700`}
                      >
                        {formatTableDate(mountedDate)}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono tabular-nums whitespace-nowrap`}
                      >
                        {mountingKm !== null && mountingKm !== undefined
                          ? mountingKm.toLocaleString()
                          : '—'}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono font-bold whitespace-nowrap ${
                          hasData && isLowTreadDepth(tyre)
                            ? 'text-red-600 font-extrabold'
                            : hasData && isWarningTreadDepth(tyre)
                              ? 'text-amber-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {formatDualDepth(tyre)}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono tabular-nums whitespace-nowrap`}
                      >
                        {airPressure !== null && airPressure !== undefined
                          ? airPressure
                          : '—'}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center whitespace-nowrap text-slate-700`}
                      >
                        {tyre?.lastInspectedDate
                          ? formatTableDate(tyre.lastInspectedDate)
                          : '—'}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center font-mono tabular-nums whitespace-nowrap`}
                      >
                        {readingKm !== null && readingKm !== undefined
                          ? readingKm.toLocaleString()
                          : '—'}
                      </td>
                      <td
                        className={`${rowBottomBorder} border-r border-slate-200 ${cellPad} text-center whitespace-nowrap ${
                          sev === 'red'
                            ? 'bg-red-100/90 text-red-700 font-bold'
                            : sev === 'yellow'
                              ? 'bg-amber-100/90 text-amber-800 font-bold'
                              : sev === 'green'
                                ? 'bg-emerald-100/75 text-emerald-800 font-semibold'
                                : 'bg-slate-50 text-slate-400 font-medium'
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
                      <td
                        className={`${rowBottomBorder} ${cellPad} text-center text-slate-600`}
                      >
                        {tyre?.remark ||
                          (tyre?.condition && tyre.condition !== 'Good'
                            ? tyre.condition
                            : '')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
};

