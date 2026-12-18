import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Maximize2,
  Pencil,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { FleetUnit, TyrePositionKey, TyreRecord } from '../types/fleet';
import {
  formatDepth,
  formatDisplayDate,
  getActivePositions,
  getDefaultTyreSpec,
  getTyreSeverity,
  getUnitAlertSummary,
  getUnitNotifications,
  isDotExpired,
  POSITION_METADATA,
} from '../utils/tyreUtils';

interface TyreInspectionDashboardProps {
  units: FleetUnit[];
  selectedUnit: FleetUnit;
  onSelectUnit: (unitId: string) => void;
  onInspectTyre: (position: TyrePositionKey) => void;
  onUpdateTyre: (
    unitId: string,
    position: TyrePositionKey,
    patch: Partial<TyreRecord>
  ) => void;
  onUpdateInspectionMeta: (
    unitId: string,
    patch: { lastInspected?: string; odometerKm?: number; odometerDate?: string }
  ) => void;
  onPrintUnit: () => void;
}

const CONDITION_OPTIONS = [
  'Good',
  'No Damage Noticed',
  'Even Wear',
  'Shoulder Wear',
  'Uneven Wear',
  'Sidewall Cut',
  'Retreaded',
  'DOT Expired',
  'Critical Tread',
  'Warning',
];

function getCardPositionCode(pos: TyrePositionKey): string {
  switch (pos) {
    case 'F_LH':
      return '1-L1';
    case 'F_RH':
      return '1-R1';
    case 'R1_LH_OUT':
      return '2-L1';
    case 'R1_LH_IN':
      return '2-L2';
    case 'R1_RH_IN':
      return '2-R2';
    case 'R1_RH_OUT':
      return '2-R1';
    case 'R2_LH_OUT':
      return '3-L1';
    case 'R2_LH_IN':
      return '3-L2';
    case 'R2_RH_IN':
      return '3-R2';
    case 'R2_RH_OUT':
      return '3-R1';
    case 'R3_LH_OUT':
      return '4-L1';
    case 'R3_LH_IN':
      return '4-L2';
    case 'R3_RH_IN':
      return '4-R2';
    case 'R3_RH_OUT':
      return '4-R1';
    case 'SPARE_1':
      return 'ST-1';
    case 'SPARE_2':
      return 'ST-2';
  }
}

export const TyreInspectionDashboard: React.FC<
  TyreInspectionDashboardProps
> = ({
  units,
  selectedUnit,
  onSelectUnit,
  onInspectTyre,
  onUpdateTyre,
  onUpdateInspectionMeta,
  onPrintUnit,
}) => {
  const [editingMeta, setEditingMeta] = useState(false);
  const [draftDate, setDraftDate] = useState(selectedUnit.lastInspected);
  const [draftOdometer, setDraftOdometer] = useState(
    String(selectedUnit.odometerKm)
  );

  // Searchable unit switcher state
  const [unitSearch, setUnitSearch] = useState(selectedUnit.unitNumber);
  const [showUnitDropdown, setShowUnitDropdown] = useState(false);

  useEffect(() => {
    setUnitSearch(selectedUnit.unitNumber);
    setEditingCardPos(null);
    setCardDraft(null);
  }, [selectedUnit.id, selectedUnit.unitNumber]);

  // Card filter state
  const [cardFilter, setCardFilter] = useState<'all' | 'alerts'>('all');

  // Direct inline card editing state
  const [editingCardPos, setEditingCardPos] =
    useState<TyrePositionKey | null>(null);
  const [cardDraft, setCardDraft] = useState<{
    punchNumber: string;
    tyreSize: string;
    depthStr: string;
    pressureStr: string;
    dotYearStr: string;
    condition: string;
    remark: string;
    lastInspectedDate: string;
    mileageStr: string;
  } | null>(null);

  const notifications = getUnitNotifications(selectedUnit);
  const { redCount, yellowCount } = getUnitAlertSummary(selectedUnit);
  const { axleConfig } = selectedUnit;
  const activePositions = getActivePositions(axleConfig);
  const defaultSpec = getDefaultTyreSpec(selectedUnit.category);

  const filteredDropdownUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    if (!q || q === selectedUnit.unitNumber.toLowerCase()) {
      return units;
    }
    return units.filter(
      (u) =>
        u.unitNumber.toLowerCase().includes(q) ||
        u.description.toLowerCase().includes(q)
    );
  }, [units, unitSearch, selectedUnit.unitNumber]);

  const displayedPositions = useMemo(() => {
    if (cardFilter === 'all') return activePositions;
    return activePositions.filter((pos) => {
      const sev = getTyreSeverity(selectedUnit.tyres[pos]);
      return sev === 'red' || sev === 'yellow';
    });
  }, [activePositions, cardFilter, selectedUnit.tyres]);

  const handleChooseUnit = (unit: FleetUnit) => {
    onSelectUnit(unit.id);
    setUnitSearch(unit.unitNumber);
    setShowUnitDropdown(false);
    setEditingCardPos(null);
    setCardDraft(null);
  };

  const openMetaEditor = () => {
    setDraftDate(selectedUnit.lastInspected);
    setDraftOdometer(String(selectedUnit.odometerKm));
    setEditingMeta(true);
  };

  const saveMetaEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const km = parseInt(draftOdometer.replace(/,/g, ''), 10);
    onUpdateInspectionMeta(selectedUnit.id, {
      lastInspected: draftDate || selectedUnit.lastInspected,
      odometerDate: draftDate || selectedUnit.odometerDate,
      odometerKm: Number.isNaN(km) ? selectedUnit.odometerKm : Math.max(0, km),
    });
    setEditingMeta(false);
  };

  const startCardEdit = (pos: TyrePositionKey) => {
    const tyre = selectedUnit.tyres[pos];
    setEditingCardPos(pos);
    setCardDraft({
      punchNumber: tyre?.punchNumber ?? '',
      tyreSize: tyre?.tyreSize ?? defaultSpec.tyreSize,
      depthStr:
        tyre?.depthMm !== null && tyre?.depthMm !== undefined
          ? String(tyre.depthMm)
          : '',
      pressureStr:
        tyre?.pressurePsi !== null && tyre?.pressurePsi !== undefined
          ? String(tyre.pressurePsi)
          : String(defaultSpec.pressurePsi),
      dotYearStr:
        tyre?.dotYear !== null && tyre?.dotYear !== undefined
          ? String(tyre.dotYear)
          : '2024',
      condition: tyre?.condition ?? 'Good',
      remark: tyre?.remark ?? '',
      lastInspectedDate: tyre?.lastInspectedDate ?? selectedUnit.lastInspected,
      mileageStr:
        tyre?.mileageKm !== null && tyre?.mileageKm !== undefined
          ? String(tyre.mileageKm)
          : String(selectedUnit.odometerKm),
    });
  };

  const saveCardEdit = (pos: TyrePositionKey) => {
    if (!cardDraft) return;
    const parsedDepth =
      cardDraft.depthStr.trim() === '' ? null : parseFloat(cardDraft.depthStr);
    const parsedPressure =
      cardDraft.pressureStr.trim() === ''
        ? null
        : parseInt(cardDraft.pressureStr, 10);
    const parsedDot =
      cardDraft.dotYearStr.trim() === ''
        ? null
        : parseInt(cardDraft.dotYearStr, 10);
    const parsedMileage =
      cardDraft.mileageStr.trim() === ''
        ? null
        : parseInt(cardDraft.mileageStr, 10);

    onUpdateTyre(selectedUnit.id, pos, {
      punchNumber: cardDraft.punchNumber.trim().toUpperCase(),
      tyreSize: cardDraft.tyreSize.trim().toUpperCase() || defaultSpec.tyreSize,
      depthMm:
        parsedDepth !== null && !Number.isNaN(parsedDepth)
          ? Math.max(0, Math.min(30, Math.round(parsedDepth * 10) / 10))
          : null,
      pressurePsi:
        parsedPressure !== null && !Number.isNaN(parsedPressure)
          ? Math.max(0, Math.min(200, parsedPressure))
          : null,
      dotYear:
        parsedDot !== null && !Number.isNaN(parsedDot) ? parsedDot : null,
      condition: cardDraft.condition.trim() || 'Good',
      remark: cardDraft.remark.trim(),
      lastInspectedDate:
        cardDraft.lastInspectedDate || selectedUnit.lastInspected,
      mileageKm:
        parsedMileage !== null && !Number.isNaN(parsedMileage)
          ? Math.max(0, parsedMileage)
          : selectedUnit.odometerKm,
    });

    setEditingCardPos(null);
    setCardDraft(null);
  };

  const cancelCardEdit = () => {
    setEditingCardPos(null);
    setCardDraft(null);
  };

  const renderTyreButton = (pos: TyrePositionKey, label: string) => {
    const tyre = selectedUnit.tyres[pos];
    const severity = getTyreSeverity(tyre);
    const expired = isDotExpired(tyre?.dotYear);
    const isEditingThis = editingCardPos === pos;

    const palette =
      severity === 'red'
        ? {
            halo: 'bg-red-500/20 ring-1 ring-red-400/40 tyre-blink-red',
            edge: '#4A1518',
            mid: '#7A252A',
            crown: '#9E373D',
            groove: '#29090B',
          }
        : severity === 'yellow'
          ? {
              halo: 'bg-amber-400/22 ring-1 ring-amber-400/40 tyre-blink-yellow',
              edge: '#4E3C14',
              mid: '#7D6328',
              crown: '#A4853A',
              groove: '#2E2208',
            }
          : severity === 'green'
            ? {
                halo: 'bg-emerald-500/14 ring-1 ring-emerald-400/30',
                edge: '#163325',
                mid: '#28553F',
                crown: '#3B7458',
                groove: '#0C1E15',
              }
            : {
                halo: 'bg-slate-200/45 ring-1 ring-slate-300/60',
                edge: '#27303F',
                mid: '#475569',
                crown: '#64748B',
                groove: '#161D28',
              };

    const gradId = `tread-${pos}-${severity}`;

    return (
      <button
        key={pos}
        type="button"
        onClick={() => onInspectTyre(pos)}
        title={`${POSITION_METADATA[pos].fullLabel} · Punch: ${tyre?.punchNumber || 'Unassigned'} · Depth: ${formatDepth(tyre?.depthMm)} · DOT: ${tyre?.dotYear || 'N/A'}`}
        className={`group relative p-[3px] rounded-[15px] flex flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
          isEditingThis ? 'ring-4 ring-[#E7F53D]' : ''
        }`}
      >
        {/* Blinking / Glowing Outer Condition Halo */}
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-[15px] pointer-events-none ${palette.halo}`}
        />

        {/* Realistic Treaded Tyre SVG */}
        <div className="relative w-[41px] h-[80px] sm:w-[46px] sm:h-[90px] flex items-center justify-center">
          <svg
            viewBox="0 0 64 120"
            className="w-full h-full drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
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

            {/* Outer Rounded Tyre Body */}
            <rect
              x="4"
              y="2"
              width="56"
              height="116"
              rx="17"
              fill={`url(#${gradId})`}
            />

            {/* Main Longitudinal Circumferential Grooves */}
            <line
              x1="18"
              y1="5"
              x2="18"
              y2="115"
              stroke={palette.groove}
              strokeWidth="2.4"
            />
            <line
              x1="28"
              y1="4"
              x2="28"
              y2="116"
              stroke={palette.groove}
              strokeWidth="2.2"
            />
            <line
              x1="36"
              y1="4"
              x2="36"
              y2="116"
              stroke={palette.groove}
              strokeWidth="2.2"
            />
            <line
              x1="46"
              y1="5"
              x2="46"
              y2="115"
              stroke={palette.groove}
              strokeWidth="2.4"
            />

            {/* Lateral & Angled Tread Lugs */}
            {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110].map((y) => (
              <g key={y} stroke={palette.groove} strokeWidth="2.1" strokeLinecap="round">
                <path d={`M6 ${y} L17 ${y - 3}`} />
                <path d={`M19 ${y - 2} L27 ${y + 2}`} />
                <path d={`M29 ${y + 2} L35 ${y + 2}`} />
                <path d={`M37 ${y + 2} L45 ${y - 2}`} />
                <path d={`M47 ${y - 3} L58 ${y}`} />
              </g>
            ))}

            {/* Cylindrical Top/Bottom Shadow Shading */}
            <rect
              x="4"
              y="2"
              width="56"
              height="116"
              rx="17"
              fill={`url(#${gradId}-v)`}
            />
          </svg>

          {/* Crisp Centered Position Label + Depth Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span
              className="font-extrabold text-[13px] tracking-tight text-white leading-none"
              style={{
                textShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.7)',
              }}
            >
              {label}
            </span>
            <span
              className="font-mono tabular-nums text-[8.5px] font-bold text-white/95 leading-none mt-1 px-1 py-px rounded bg-black/45"
            >
              {formatDepth(tyre?.depthMm)}
            </span>
            {expired && (
              <span className="mt-0.5 px-1 py-px bg-red-600 text-white rounded text-[7.5px] font-extrabold tracking-wider uppercase leading-none shadow-xs">
                EXP
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  const renderSpareButton = (pos: TyrePositionKey, label: string) => {
    const tyre = selectedUnit.tyres[pos];
    const severity = getTyreSeverity(tyre);
    const expired = isDotExpired(tyre?.dotYear);

    const haloClass =
      severity === 'red'
        ? 'bg-red-500/20 ring-1 ring-red-400/40 tyre-blink-red'
        : severity === 'yellow'
          ? 'bg-amber-400/22 ring-1 ring-amber-400/40 tyre-blink-yellow'
          : severity === 'green'
            ? 'bg-emerald-500/14 ring-1 ring-emerald-400/30'
            : 'bg-slate-200/45 ring-1 ring-slate-300/60';

    const rubberTint =
      severity === 'red'
        ? '#541B1E'
        : severity === 'yellow'
          ? '#5A461C'
          : severity === 'green'
            ? '#1B3B2B'
            : '#334155';

    return (
      <button
        key={pos}
        type="button"
        onClick={() => onInspectTyre(pos)}
        title={`${POSITION_METADATA[pos].fullLabel} · Punch: ${tyre?.punchNumber || 'Unassigned'} · Depth: ${formatDepth(tyre?.depthMm)}`}
        className="relative p-[3px] rounded-full flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full pointer-events-none ${haloClass}`}
        />

        <div className="relative w-14 h-14 flex items-center justify-center">
          <svg
            viewBox="0 0 80 80"
            className="w-full h-full drop-shadow-[0_3px_5px_rgba(0,0,0,0.3)]"
            aria-hidden="true"
          >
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

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span
              className="font-extrabold text-xs text-white leading-none"
              style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
            >
              {label}
            </span>
            <span className="font-mono tabular-nums text-[9px] font-bold text-white/95 mt-0.5 leading-none px-1 py-px rounded bg-black/40">
              {formatDepth(tyre?.depthMm)}
            </span>
            {expired && (
              <span className="mt-0.5 px-1 bg-red-600 text-white rounded text-[7px] font-extrabold leading-tight">
                EXP
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  const allRearAxles: Array<{
    hub: string;
    lhOut: TyrePositionKey;
    lhIn: TyrePositionKey;
    rhIn: TyrePositionKey;
    rhOut: TyrePositionKey;
  }> = [
    {
      hub: 'R1',
      lhOut: 'R1_LH_OUT',
      lhIn: 'R1_LH_IN',
      rhIn: 'R1_RH_IN',
      rhOut: 'R1_RH_OUT',
    },
    {
      hub: 'R2',
      lhOut: 'R2_LH_OUT',
      lhIn: 'R2_LH_IN',
      rhIn: 'R2_RH_IN',
      rhOut: 'R2_RH_OUT',
    },
    {
      hub: 'R3',
      lhOut: 'R3_LH_OUT',
      lhIn: 'R3_LH_IN',
      rhIn: 'R3_RH_IN',
      rhOut: 'R3_RH_OUT',
    },
  ];
  const rearAxles = allRearAxles.slice(0, axleConfig.rearAxleCount);

  return (
    <div className="space-y-4">
      {/* Unit Heading & Searchable Unit Picker Row */}
      <div className="bg-white rounded-2xl border border-slate-200 px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-mono">
              {selectedUnit.unitNumber}
            </h1>
            <span className="text-xs font-semibold text-slate-500">
              {axleConfig.profileLabel}
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mt-0.5">
            {selectedUnit.description}
          </p>
        </div>

        {/* Unit Search / Dropdown Input (matches VT-684 x box in reference) */}
        <div className="relative w-full sm:w-80">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={unitSearch}
              onFocus={() => setShowUnitDropdown(true)}
              onChange={(e) => {
                setUnitSearch(e.target.value);
                setShowUnitDropdown(true);
              }}
              placeholder="Search unit number or vehicle..."
              aria-label="Search or switch fleet unit"
              className="w-full pl-9 pr-8 py-2 text-sm font-medium bg-[#FAFCEB] border border-[#dfe6b3] rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
            />
            {unitSearch && (
              <button
                type="button"
                onClick={() => {
                  setUnitSearch('');
                  setShowUnitDropdown(true);
                }}
                aria-label="Clear unit search"
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {showUnitDropdown && (
            <div className="absolute right-0 mt-1.5 w-full bg-white rounded-xl shadow-xl border border-[#e7ecc4] max-h-64 overflow-y-auto z-50 py-1">
              {filteredDropdownUnits.length === 0 ? (
                <div className="px-3.5 py-2.5 text-xs text-slate-500">
                  No matching units found.
                </div>
              ) : (
                filteredDropdownUnits.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleChooseUnit(u)}
                    className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#F7FAE0] cursor-pointer ${
                      u.id === selectedUnit.id ? 'bg-[#E7F53D]/45' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-xs text-slate-900">
                        {u.unitNumber}
                      </span>
                      <div className="text-[11px] text-slate-600 truncate">
                        {u.description}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                      {u.category}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Two-Column Fleet View Split (Matches Reference Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Alerts + Interactive Schematic + Metadata & Active Notifications */}
        <div className="lg:col-span-5 space-y-4">
          {/* Top Alert Pills & Print */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-semibold">
                <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                  {redCount}
                </span>
                <span>Red Alerts</span>
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
                <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                  {yellowCount}
                </span>
                <span>Yellow Alerts</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onPrintUnit}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold tracking-wide text-slate-800 hover:bg-slate-50 transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-600" />
              PRINT
            </button>
          </div>

          {/* Interactive Auto-Detected Axle Schematic */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
            <div className="flex flex-col items-center space-y-6">
              {axleConfig.hasFrontAxle && (
                <div className="w-full max-w-sm flex items-center justify-between gap-1">
                  <div className="flex items-center">
                    {renderTyreButton('F_LH', 'L1')}
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center -mt-4">
                    <span className="text-xs font-extrabold tracking-wider text-slate-500 mb-1.5">
                      FR
                    </span>
                    <div className="h-[5px] w-full bg-slate-500 rounded-full" />
                  </div>
                  <div className="flex items-center">
                    {renderTyreButton('F_RH', 'R1')}
                  </div>
                </div>
              )}

              {rearAxles.map((axle) => (
                <div
                  key={axle.hub}
                  className="w-full max-w-sm flex items-center justify-between gap-1"
                >
                  <div className="flex items-center gap-0.5">
                    {renderTyreButton(axle.lhOut, 'L1')}
                    {axleConfig.rearAxleType === 'dual' &&
                      renderTyreButton(axle.lhIn, 'L2')}
                  </div>
                  <div className="flex-1 flex items-center">
                    <div className="h-[5px] flex-1 bg-slate-500" />
                    <div className="w-10 h-10 rounded-full bg-slate-500 shadow-xs flex items-center justify-center font-extrabold text-xs text-white shrink-0">
                      {axle.hub}
                    </div>
                    <div className="h-[5px] flex-1 bg-slate-500" />
                  </div>
                  <div className="flex items-center gap-0.5">
                    {axleConfig.rearAxleType === 'dual' &&
                      renderTyreButton(axle.rhIn, 'R2')}
                    {renderTyreButton(axle.rhOut, 'R1')}
                  </div>
                </div>
              ))}

              {axleConfig.spareCount > 0 && (
                <div className="w-full max-w-xs pt-2">
                  <div className="text-center text-[10px] font-bold tracking-wider text-slate-500 uppercase mb-3">
                    SPARE TYRES
                  </div>
                  <div className="flex items-center justify-center gap-8">
                    {renderSpareButton('SPARE_1', 'ST-1')}
                    {axleConfig.spareCount >= 2 &&
                      renderSpareButton('SPARE_2', 'ST-2')}
                  </div>
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] italic text-slate-500 leading-relaxed px-1">
            Click directly on any of the L1, R1, L2, R2 tire visual elements to
            open the inspection form, or edit any tyre card on the right
            directly. Changes sync immediately to the matrix.
          </p>

          {/* Metadata & Active Tyre Notifications Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              {/* Left Metadata */}
              <div className="sm:col-span-5 sm:pr-4 sm:border-r sm:border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    LAST INSPECTED
                  </span>
                  {!editingMeta && (
                    <button
                      type="button"
                      onClick={openMetaEditor}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#667A00] hover:underline cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  )}
                </div>

                {!editingMeta ? (
                  <>
                    <div className="text-sm font-bold text-slate-900 mt-1 tabular-nums">
                      {formatDisplayDate(selectedUnit.lastInspected)}
                    </div>

                    <div className="border-t border-slate-200 my-3" />

                    <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      LAST ODOMETER LOG
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs text-slate-700">
                      <div>
                        <span className="font-semibold">Date:</span>{' '}
                        <span className="tabular-nums">
                          {formatDisplayDate(selectedUnit.odometerDate)}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                        Last Insp kms:{' '}
                        <span className="font-bold text-slate-900">
                          {selectedUnit.odometerKm.toLocaleString()} km
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <form onSubmit={saveMetaEditor} className="mt-2 space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Inspection Date
                      </label>
                      <input
                        type="date"
                        value={draftDate}
                        onChange={(e) => setDraftDate(e.target.value)}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Odometer (km)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={draftOdometer}
                        onChange={(e) => setDraftOdometer(e.target.value)}
                        className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-[#E7F53D] text-slate-950 border border-[#cfe022] rounded-md hover:bg-[#d8e829] cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMeta(false)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Right Active Tyre Notifications */}
              <div className="sm:col-span-7 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    ACTIVE TYRE NOTIFICATIONS
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                    ({notifications.length})
                  </span>
                </div>

                {notifications.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-5 px-3 bg-emerald-50/60 border border-emerald-200 rounded-xl">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-1" />
                    <p className="text-xs font-semibold text-emerald-900">
                      All Tyres Safe
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      No tread depth or DOT alerts.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((item) => {
                      const isRed = item.severity === 'red';
                      return (
                        <div
                          key={item.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border ${
                            isRed
                              ? 'bg-red-50/80 border-red-200'
                              : 'bg-amber-50/80 border-amber-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide shrink-0 ${
                                isRed
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                            >
                              {item.badge}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {item.title}
                              </div>
                              <div className="text-[10px] text-slate-600 truncate">
                                {item.reason}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => startCardEdit(item.position)}
                            className="text-[11px] font-bold text-slate-900 hover:text-slate-950 underline decoration-[#b5c60f] underline-offset-2 shrink-0 cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Flowchart Infographic Tyre Timeline + Direct Inline Edit */}
        <div className="lg:col-span-7 space-y-4">
          {/* Header Bar for Right Column */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-xs">
            <div className="flex items-center gap-3">
              <div>
                <div className="text-xs font-extrabold tracking-wide text-slate-900 uppercase">
                  Tyre Inspection Flow ({displayedPositions.length} of{' '}
                  {activePositions.length})
                </div>
                <div className="mt-1 flex items-center gap-1" aria-hidden="true">
                  <span className="h-1 w-5 rounded-full bg-red-500" />
                  <span className="h-1 w-5 rounded-full bg-amber-400" />
                  <span className="h-1 w-5 rounded-full bg-emerald-500" />
                  <span className="h-1 w-5 rounded-full bg-[#b5c60f]" />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F2F5DE] rounded-lg">
              <button
                type="button"
                onClick={() => setCardFilter('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  cardFilter === 'all'
                    ? 'bg-[#E7F53D] text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                All Positions
              </button>
              <button
                type="button"
                onClick={() => setCardFilter('alerts')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  cardFilter === 'alerts'
                    ? 'bg-[#E7F53D] text-red-700 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Alerts Only ({redCount + yellowCount})
              </button>
            </div>
          </div>

          {displayedPositions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-xs">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                No Alert Positions
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Switch to &ldquo;All Positions&rdquo; to view or directly edit
                any tyre on this vehicle.
              </p>
            </div>
          ) : (
            <div className="relative pl-1 sm:pl-2">
              {/* Continuous Vertical Flowchart Spine */}
              {displayedPositions.length > 1 && (
                <div
                  aria-hidden="true"
                  className="absolute top-10 bottom-10 left-[99px] sm:left-[123px] w-[2px] bg-slate-200"
                />
              )}

              <div className="space-y-3.5">
                {displayedPositions.map((pos) => {
                  const tyre = selectedUnit.tyres[pos];
                  const meta = POSITION_METADATA[pos];
                  const severity = getTyreSeverity(tyre);
                  const expired = isDotExpired(tyre?.dotYear);
                  const isEditing = editingCardPos === pos;
                  const posCode = getCardPositionCode(pos);

                  const accentTextClass =
                    severity === 'red'
                      ? 'text-red-600'
                      : severity === 'yellow'
                        ? 'text-amber-600'
                        : severity === 'green'
                          ? 'text-emerald-600'
                          : 'text-slate-400';

                  const rightBarClass =
                    severity === 'red'
                      ? 'bg-red-500'
                      : severity === 'yellow'
                        ? 'bg-amber-400'
                        : severity === 'green'
                          ? 'bg-emerald-500'
                          : 'bg-slate-300';

                  const nodeRingClass =
                    severity === 'red'
                      ? 'ring-2 ring-red-200 text-red-600'
                      : severity === 'yellow'
                        ? 'ring-2 ring-amber-200 text-amber-600'
                        : severity === 'green'
                          ? 'ring-2 ring-emerald-200 text-emerald-600'
                          : 'ring-2 ring-slate-200 text-slate-400';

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

                  const displaySize = tyre?.tyreSize || defaultSpec.tyreSize;
                  const displayPsi =
                    tyre?.pressurePsi ?? defaultSpec.pressurePsi;
                  const displayDate =
                    tyre?.lastInspectedDate || selectedUnit.lastInspected;
                  const displayMileage =
                    tyre?.mileageKm ?? selectedUnit.odometerKm;

                  return (
                    <div
                      key={pos}
                      className="relative flex items-center"
                    >
                      {/* Left Infographic Step Label (Position Code + Axle Subtext) */}
                      <div className="w-[74px] sm:w-[92px] pr-2.5 sm:pr-3 text-right shrink-0">
                        <div
                          className={`text-lg sm:text-xl font-extrabold font-mono leading-none tracking-tight ${accentTextClass}`}
                        >
                          {posCode}
                        </div>
                        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1 leading-tight">
                          {meta.matrixGroup}
                        </div>
                        <div className="text-[9px] font-semibold text-slate-400 leading-tight">
                          {meta.matrixCol}
                        </div>
                      </div>

                      {/* Center Circular Medallion Node overlapping the white card */}
                      <button
                        type="button"
                        onClick={() => onInspectTyre(pos)}
                        title={`Inspect ${posCode} (${meta.fullLabel})`}
                        className={`relative z-10 w-11 h-11 sm:w-12 sm:h-12 -mr-5 sm:-mr-6 rounded-full bg-white shadow-[0_6px_16px_-3px_rgba(15,23,42,0.16)] border border-slate-100 flex items-center justify-center shrink-0 transition-transform duration-150 hover:scale-105 cursor-pointer ${nodeRingClass}`}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="w-5 h-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="9" />
                          <circle cx="12" cy="12" r="3.2" />
                          <path d="M12 3v5.8M12 15.2V21M3 12h5.8M15.2 12H21" strokeLinecap="round" />
                        </svg>
                      </button>

                      {/* Right Flowchart Card Body + Signature Right-Edge Status Bar */}
                      <div className="flex-1 min-w-0 bg-white rounded-xl border border-slate-200/90 shadow-[0_6px_18px_-6px_rgba(72,84,12,0.14)] overflow-hidden flex items-stretch">
                        <div className="flex-1 min-w-0 pl-8 sm:pl-9 pr-3.5 sm:pr-4 py-3.5">
                          {!isEditing ? (
                            <div className="flex flex-col gap-2.5">
                              {/* Top Content Row */}
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                {/* Specs: Size, Punch #, DOT, Depth, Pressure */}
                                <div className="flex-1 min-w-0 space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-extrabold text-slate-900">
                                      {displaySize}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase ${statusPillClass}`}
                                    >
                                      {statusText}
                                    </span>
                                    {expired && (
                                      <span className="px-1.5 py-0.5 bg-red-600 text-white rounded text-[9px] font-bold tracking-wider uppercase">
                                        EXPIRED
                                      </span>
                                    )}
                                  </div>

                                  <div className="text-xs font-mono text-slate-700 flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-slate-900">
                                      {tyre?.punchNumber || 'No Punch #'}
                                    </span>
                                    <span className="text-slate-400">
                                      (DOT {tyre?.dotYear ?? '—'})
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-0.5">
                                    <div>
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Tread Depth
                                      </div>
                                      <div
                                        className={`text-xs sm:text-sm font-mono font-bold tabular-nums ${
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
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Pressure
                                      </div>
                                      <div className="text-xs sm:text-sm font-mono font-bold text-slate-900 tabular-nums">
                                        {displayPsi !== null &&
                                        displayPsi !== undefined
                                          ? `${displayPsi} psi`
                                          : '—'}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Last Inspected
                                      </div>
                                      <div className="text-xs font-semibold text-slate-800 tabular-nums">
                                        {formatDisplayDate(displayDate)}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Total Mileage
                                      </div>
                                      <div className="text-xs font-mono font-semibold text-slate-800 tabular-nums">
                                        {displayMileage.toLocaleString()} km
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex sm:flex-col items-center justify-end gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startCardEdit(pos)}
                                    title={`Direct edit ${posCode}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-900 bg-[#F4F8CF] border border-[#dce87a] hover:bg-[#E7F53D] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onInspectTyre(pos)}
                                    title={`Open full inspection form for ${posCode}`}
                                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Maximize2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Bottom Issue / Remark Strip */}
                              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div>
                                  <span className="text-[10px] font-bold text-slate-400 uppercase mr-2">
                                    Issues:
                                  </span>
                                  <span className="font-medium text-slate-700">
                                    {tyre?.remark
                                      ? `${tyre.condition} · ${tyre.remark}`
                                      : tyre?.condition || 'No Damage Noticed'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ) : (
                            /* DIRECT INLINE EDIT & UPDATE FORM INSIDE FLOWCHART CARD */
                            cardDraft && (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  saveCardEdit(pos);
                                }}
                                className="space-y-3"
                              >
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-extrabold text-sm text-slate-900">
                                      {posCode}
                                    </span>
                                    <span className="text-xs font-medium text-slate-500">
                                      {meta.fullLabel}
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-bold text-[#667A00] bg-[#E7F53D]/40 px-2 py-0.5 rounded">
                                    Direct Edit Mode
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Punch Number
                                    </label>
                                    <input
                                      type="text"
                                      value={cardDraft.punchNumber}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          punchNumber: e.target.value,
                                        })
                                      }
                                      placeholder="MCH-8841"
                                      className="w-full px-2.5 py-1.5 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Tyre Size
                                    </label>
                                    <input
                                      type="text"
                                      value={cardDraft.tyreSize}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          tyreSize: e.target.value,
                                        })
                                      }
                                      placeholder="315/80R22.5"
                                      className="w-full px-2.5 py-1.5 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Tread Depth (mm)
                                    </label>
                                    <input
                                      type="number"
                                      step="0.1"
                                      min="0"
                                      max="30"
                                      value={cardDraft.depthStr}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          depthStr: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Pressure (psi)
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      max="200"
                                      value={cardDraft.pressureStr}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          pressureStr: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      DOT Year
                                    </label>
                                    <input
                                      type="number"
                                      min="2015"
                                      max="2030"
                                      value={cardDraft.dotYearStr}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          dotYearStr: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Condition
                                    </label>
                                    <select
                                      value={
                                        CONDITION_OPTIONS.includes(
                                          cardDraft.condition
                                        )
                                          ? cardDraft.condition
                                          : 'Good'
                                      }
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          condition: e.target.value,
                                        })
                                      }
                                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    >
                                      {CONDITION_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Last Inspected
                                    </label>
                                    <input
                                      type="date"
                                      value={cardDraft.lastInspectedDate}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          lastInspectedDate: e.target.value,
                                        })
                                      }
                                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Mileage (km)
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      value={cardDraft.mileageStr}
                                      onChange={(e) =>
                                        setCardDraft({
                                          ...cardDraft,
                                          mileageStr: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                                  <input
                                    type="text"
                                    value={cardDraft.remark}
                                    onChange={(e) =>
                                      setCardDraft({
                                        ...cardDraft,
                                        remark: e.target.value,
                                      })
                                    }
                                    placeholder="Workshop issue or remark..."
                                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
                                  />

                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={cancelCardEdit}
                                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="submit"
                                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-bold text-slate-950 bg-[#E7F53D] border border-[#cfe022] hover:bg-[#d8e829] rounded-lg cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      Update Tyre
                                    </button>
                                  </div>
                                </div>
                              </form>
                            )
                          )}
                        </div>

                        {/* Signature Right-Edge Status Bar */}
                        <div
                          aria-hidden="true"
                          className={`w-2 sm:w-2.5 shrink-0 ${rightBarClass}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
