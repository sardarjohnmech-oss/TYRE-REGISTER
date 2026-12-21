import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Maximize2,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import { PrintMenuButton, PrintOrientation } from './PrintMenuButton';
import {
  InstalledDevicesBadges,
  TpmsBadge,
  WheelySafeBadge,
} from './DeviceBadges';
import {
  FleetUnit,
  NewTyreReceiptRow,
  TyrePositionKey,
  TyreRecord,
} from '../types/fleet';
import {
  buildAutoPatchFromReceipt,
  findDuplicatePunchInFleet,
  formatDepth,
  formatDisplayDate,
  formatDotCode,
  formatDualDepth,
  getActivePositions,
  getDefaultTyreSpec,
  getDotExpiryInfo,
  getPositionDisplayLabel,
  getRegisterLocationCode,
  getResolvedTyreDepths,
  getTyreSeverity,
  getUnitAlertSummary,
  getUnitNotifications,
  hasTyreRecordData,
  inferTyreMake,
  isDotExpired,
  isLowTreadDepth,
  isWarningTreadDepth,
  parseDotValue,
} from '../utils/tyreUtils';

interface TyreInspectionDashboardProps {
  units: FleetUnit[];
  inventoryRows: NewTyreReceiptRow[];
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
    patch: {
      lastInspected?: string;
      odometerKm?: number;
      odometerDate?: string;
      wheelySafeInstalled?: boolean;
      tpmsInstalled?: boolean;
    }
  ) => void;
  onAutoFillNotice?: (message: string) => void;
  onPrintUnit: (orientation: PrintOrientation) => void;
  onPrintAllUnits: (orientation: PrintOrientation) => void;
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

export const TyreInspectionDashboard: React.FC<
  TyreInspectionDashboardProps
> = ({
  units,
  inventoryRows,
  selectedUnit,
  onSelectUnit,
  onInspectTyre,
  onUpdateTyre,
  onUpdateInspectionMeta,
  onAutoFillNotice,
  onPrintUnit,
  onPrintAllUnits,
}) => {
  const [editingMeta, setEditingMeta] = useState(false);
  const [draftDate, setDraftDate] = useState(selectedUnit.lastInspected);
  const [draftOdometer, setDraftOdometer] = useState(
    String(selectedUnit.odometerKm)
  );
  const [draftWheelySafe, setDraftWheelySafe] = useState(
    Boolean(selectedUnit.wheelySafeInstalled)
  );
  const [draftTpms, setDraftTpms] = useState(
    Boolean(selectedUnit.tpmsInstalled)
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
    serialNumber?: string;
    make?: string;
    pattern?: string;
    mountedDate?: string;
    tyreSize: string;
    depthOuterStr: string;
    depthInnerStr: string;
    pressureStr: string;
    dotYearStr: string;
    condition: string;
    remark: string;
    lastInspectedDate: string;
    mileageStr: string;
    matchedLabel?: string;
    duplicateError?: string;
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
    setDraftWheelySafe(Boolean(selectedUnit.wheelySafeInstalled));
    setDraftTpms(Boolean(selectedUnit.tpmsInstalled));
    setEditingMeta(true);
  };

  const saveMetaEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const km = parseInt(draftOdometer.replace(/,/g, ''), 10);
    onUpdateInspectionMeta(selectedUnit.id, {
      lastInspected: draftDate || selectedUnit.lastInspected,
      odometerDate: draftDate || selectedUnit.odometerDate,
      odometerKm: Number.isNaN(km) ? selectedUnit.odometerKm : Math.max(0, km),
      wheelySafeInstalled: draftWheelySafe,
      tpmsInstalled: draftTpms,
    });
    setEditingMeta(false);
  };

  const startCardEdit = (pos: TyrePositionKey) => {
    const tyre = selectedUnit.tyres[pos];
    const hasInspectedDate = Boolean(tyre?.lastInspectedDate);
    const resolved = getResolvedTyreDepths(tyre);
    setEditingCardPos(pos);
    setCardDraft({
      punchNumber: tyre?.punchNumber ?? '',
      serialNumber: tyre?.serialNumber,
      make: tyre?.make,
      pattern: tyre?.pattern,
      mountedDate: tyre?.mountedDate,
      tyreSize:
        tyre?.tyreSize ?? (hasInspectedDate ? defaultSpec.tyreSize : ''),
      depthOuterStr:
        resolved.outer !== null && resolved.outer !== undefined
          ? String(resolved.outer)
          : '',
      depthInnerStr:
        resolved.inner !== null && resolved.inner !== undefined
          ? String(resolved.inner)
          : '',
      pressureStr:
        tyre?.pressurePsi !== null && tyre?.pressurePsi !== undefined
          ? String(tyre.pressurePsi)
          : hasInspectedDate
            ? String(defaultSpec.pressurePsi)
            : '',
      dotYearStr:
        tyre?.dotYear !== null && tyre?.dotYear !== undefined
          ? String(tyre.dotYear)
          : '',
      condition: tyre?.condition ?? 'Good',
      remark: tyre?.remark ?? '',
      lastInspectedDate: tyre?.lastInspectedDate ?? '',
      mileageStr:
        tyre?.mileageKm !== null && tyre?.mileageKm !== undefined
          ? String(tyre.mileageKm)
          : hasInspectedDate
            ? String(selectedUnit.odometerKm)
            : '',
    });
  };

  const handleCardPunchChange = (nextVal: string) => {
    if (!cardDraft || !editingCardPos) return;
    const dup = findDuplicatePunchInFleet(
      units,
      nextVal,
      selectedUnit.id,
      editingCardPos
    );
    if (dup) {
      setCardDraft({
        ...cardDraft,
        punchNumber: nextVal,
        matchedLabel: undefined,
        duplicateError: `Already registered on ${dup.unitNumber} (${dup.locationCode}).`,
      });
      return;
    }
    const matched = buildAutoPatchFromReceipt(nextVal, inventoryRows);
    if (matched) {
      const p = matched.patch;
      const summaryParts = [
        p.make,
        p.tyreSize,
        p.pattern,
        p.dotYear ? `DOT ${p.dotYear}` : '',
      ].filter(Boolean);
      setCardDraft({
        ...cardDraft,
        punchNumber: nextVal,
        serialNumber: p.serialNumber ?? cardDraft.serialNumber,
        make: p.make ?? cardDraft.make,
        pattern: p.pattern ?? cardDraft.pattern,
        mountedDate: p.mountedDate ?? cardDraft.mountedDate,
        tyreSize: p.tyreSize ?? cardDraft.tyreSize,
        dotYearStr:
          p.dotYear !== undefined && p.dotYear !== null
            ? String(p.dotYear)
            : cardDraft.dotYearStr,
        depthOuterStr:
          p.depthOuterMm !== undefined && p.depthOuterMm !== null
            ? String(p.depthOuterMm)
            : cardDraft.depthOuterStr,
        depthInnerStr:
          p.depthInnerMm !== undefined && p.depthInnerMm !== null
            ? String(p.depthInnerMm)
            : cardDraft.depthInnerStr,
        matchedLabel: `Matched Receipt "A"${
          summaryParts.length > 0 ? `: ${summaryParts.join(' · ')}` : ''
        }`,
        duplicateError: undefined,
      });
    } else {
      setCardDraft({
        ...cardDraft,
        punchNumber: nextVal,
        matchedLabel: undefined,
        duplicateError: undefined,
      });
    }
  };

  const saveCardEdit = (pos: TyrePositionKey) => {
    if (!cardDraft) return;
    const cleanPunch = cardDraft.punchNumber.trim().toUpperCase();
    const dup = findDuplicatePunchInFleet(
      units,
      cleanPunch,
      selectedUnit.id,
      pos
    );
    if (dup) {
      setCardDraft({
        ...cardDraft,
        matchedLabel: undefined,
        duplicateError: `Already registered on ${dup.unitNumber} (${dup.locationCode}).`,
      });
      return;
    }
    const clampDepth = (raw: string): number | null => {
      if (raw.trim() === '') return null;
      const num = parseFloat(raw);
      if (Number.isNaN(num)) return null;
      return Math.max(0, Math.min(30, Math.round(num * 10) / 10));
    };
    const parsedOuter = clampDepth(cardDraft.depthOuterStr);
    const parsedInner = clampDepth(cardDraft.depthInnerStr);
    const validDepths = [parsedOuter, parsedInner].filter(
      (v): v is number => v !== null
    );
    const minDepth =
      validDepths.length > 0 ? Math.min(...validDepths) : null;

    const parsedPressure =
      cardDraft.pressureStr.trim() === ''
        ? null
        : parseInt(cardDraft.pressureStr, 10);
    const parsedDot =
      cardDraft.dotYearStr.trim() === ''
        ? null
        : parseDotValue(cardDraft.dotYearStr);
    const parsedMileage =
      cardDraft.mileageStr.trim() === ''
        ? null
        : parseInt(cardDraft.mileageStr, 10);

    const matched = buildAutoPatchFromReceipt(cleanPunch, inventoryRows);
    const basePatch: Partial<TyreRecord> = matched ? matched.patch : {};

    onUpdateTyre(selectedUnit.id, pos, {
      ...basePatch,
      punchNumber: cleanPunch,
      serialNumber: cardDraft.serialNumber ?? basePatch.serialNumber,
      make: cardDraft.make ?? basePatch.make,
      pattern: cardDraft.pattern ?? basePatch.pattern,
      mountedDate: cardDraft.mountedDate ?? basePatch.mountedDate,
      tyreSize: cardDraft.tyreSize.trim().toUpperCase() || basePatch.tyreSize || '',
      depthMm: minDepth,
      depthOuterMm: parsedOuter,
      depthInnerMm: parsedInner,
      pressurePsi:
        parsedPressure !== null && !Number.isNaN(parsedPressure)
          ? Math.max(0, Math.min(200, parsedPressure))
          : null,
      dotYear:
        parsedDot !== null && !Number.isNaN(parsedDot)
          ? parsedDot
          : (basePatch.dotYear ?? null),
      condition: cardDraft.condition.trim() || 'Good',
      remark: cardDraft.remark.trim(),
      lastInspectedDate: cardDraft.lastInspectedDate || undefined,
      mileageKm:
        parsedMileage !== null && !Number.isNaN(parsedMileage)
          ? Math.max(0, parsedMileage)
          : undefined,
    });

    if (matched) {
      const summaryParts = [
        matched.patch.make,
        matched.patch.tyreSize,
        matched.patch.pattern,
        matched.patch.dotYear ? `DOT ${matched.patch.dotYear}` : '',
      ].filter(Boolean);
      onAutoFillNotice?.(
        `Auto-filled from Receipt "A" for ${cleanPunch}${
          summaryParts.length > 0 ? ` — ${summaryParts.join(' · ')}` : ''
        }.`
      );
    }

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
            blinkClass: 'tyre-blink-red',
            dotClass: 'bg-red-600 tyre-blink-red',
            edge: '#4A1518',
            mid: '#7A252A',
            crown: '#9E373D',
            groove: '#29090B',
          }
        : severity === 'yellow'
          ? {
              blinkClass: 'tyre-blink-yellow',
              dotClass: 'bg-amber-500 tyre-blink-yellow',
              edge: '#4E3C14',
              mid: '#7D6328',
              crown: '#A4853A',
              groove: '#2E2208',
            }
          : severity === 'green'
            ? {
                blinkClass: '',
                dotClass: 'bg-emerald-600',
                edge: '#163325',
                mid: '#28553F',
                crown: '#3B7458',
                groove: '#0C1E15',
              }
            : {
                blinkClass: '',
                dotClass: 'bg-slate-300',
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
        title={`${getPositionDisplayLabel(pos, axleConfig)} · Punch: ${tyre?.punchNumber || 'Unassigned'} · Depth: ${formatDepth(tyre?.depthMm)} · DOT: ${tyre?.dotYear || 'N/A'}`}
        className={`group relative flex flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded-[14px] ${
          isEditingThis ? 'ring-2 ring-[#5742C6] ring-offset-2' : ''
        }`}
      >
        {/* Clean Condition Color Indicator Above Tyre (No Background Shading Shape) */}
        <span
          aria-hidden="true"
          className={`w-5 h-1.5 rounded-full mb-1.5 ${palette.dotClass}`}
        />

        {/* Realistic Treaded Tyre SVG */}
        <div className="relative w-[41px] h-[80px] sm:w-[46px] sm:h-[90px] flex items-center justify-center">
          <svg
            viewBox="0 0 64 120"
            className={`w-full h-full drop-shadow-[0_3px_5px_rgba(0,0,0,0.3)] ${palette.blinkClass}`}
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

    const blinkClass =
      severity === 'red'
        ? 'tyre-blink-red'
        : severity === 'yellow'
          ? 'tyre-blink-yellow'
          : '';

    const dotClass =
      severity === 'red'
        ? 'bg-red-600 tyre-blink-red'
        : severity === 'yellow'
          ? 'bg-amber-500 tyre-blink-yellow'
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
      <button
        key={pos}
        type="button"
        onClick={() => onInspectTyre(pos)}
        title={`${getPositionDisplayLabel(pos, axleConfig)} · Punch: ${tyre?.punchNumber || 'Unassigned'} · Depth: ${formatDepth(tyre?.depthMm)}`}
        className="relative flex flex-col items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded-full"
      >
        {/* Clean Condition Color Indicator Above Spare Tyre */}
        <span
          aria-hidden="true"
          className={`w-5 h-1.5 rounded-full mb-1.5 ${dotClass}`}
        />

        <div className="relative w-14 h-14 flex items-center justify-center">
          <svg
            viewBox="0 0 80 80"
            className={`w-full h-full drop-shadow-[0_3px_5px_rgba(0,0,0,0.3)] ${blinkClass}`}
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
              className="w-full pl-9 pr-8 py-2 text-sm font-medium bg-[#F6F4FE] border border-[#D6CFF8] rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-[#5742C6] focus:ring-2 focus:ring-[#5742C6]/60"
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
            <div className="absolute right-0 mt-1.5 w-full bg-white rounded-xl shadow-xl border border-[#DCD6FA] max-h-64 overflow-y-auto z-50 py-1">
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
                    className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#F0EEFE] cursor-pointer ${
                      u.id === selectedUnit.id ? 'bg-[#5742C6]/15' : ''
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

            <PrintMenuButton
              onPrint={onPrintUnit}
              onPrintAll={onPrintAllUnits}
              unitLabel={selectedUnit.unitNumber}
              totalUnits={units.length}
              variant="dashboard"
              label="PRINT"
            />
          </div>

          {/* Interactive Auto-Detected Axle Schematic */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
            <InstalledDevicesBadges
              wheelySafe={selectedUnit.wheelySafeInstalled}
              tpms={selectedUnit.tpmsInstalled}
              size="lg"
              className="mb-5 justify-center"
            />
            <div className="flex flex-col items-center space-y-6">
              {axleConfig.hasFrontAxle && (
                <div className="w-full max-w-[420px] flex items-center gap-2.5">
                  <span
                    aria-label="Axle 1"
                    className="w-5 text-slate-900 text-sm font-extrabold flex items-center justify-center shrink-0 mt-3 tabular-nums"
                  >
                    1
                  </span>
                  <div className="flex-1 flex items-center justify-between gap-1">
                    <div className="flex items-center">
                      {renderTyreButton('F_LH', 'L1')}
                    </div>
                    <div className="flex-1 flex flex-col items-center justify-center -mt-4">
                      <span className="text-[11px] font-extrabold tracking-wider text-slate-500 uppercase mb-1.5">
                        AXLE 1 · FR
                      </span>
                      <div className="h-[5px] w-full bg-slate-500 rounded-full" />
                    </div>
                    <div className="flex items-center">
                      {renderTyreButton('F_RH', 'R1')}
                    </div>
                  </div>
                </div>
              )}

              {rearAxles.map((axle) => (
                <div
                  key={axle.key}
                  className="w-full max-w-[420px] flex items-center gap-2.5"
                >
                  <span
                    aria-label={`Axle ${axle.serialNum}`}
                    className="w-5 text-slate-900 text-sm font-extrabold flex items-center justify-center shrink-0 mt-3 tabular-nums"
                  >
                    {axle.serialNum}
                  </span>
                  <div className="flex-1 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      {renderTyreButton(axle.lhOut, 'L1')}
                      {axleConfig.rearAxleType === 'dual' &&
                        renderTyreButton(axle.lhIn, 'L2')}
                    </div>
                    <div className="flex-1 flex items-center pt-3">
                      <div className="h-[5px] flex-1 bg-slate-500" />
                      <div className="w-10 h-10 rounded-full bg-slate-500 shadow-xs flex items-center justify-center font-extrabold text-sm text-white shrink-0">
                        {axle.serialNum}
                      </div>
                      <div className="h-[5px] flex-1 bg-slate-500" />
                    </div>
                    <div className="flex items-center gap-2">
                      {axleConfig.rearAxleType === 'dual' &&
                        renderTyreButton(axle.rhIn, 'R2')}
                      {renderTyreButton(axle.rhOut, 'R1')}
                    </div>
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
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#38269C] hover:underline cursor-pointer"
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
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                        className="w-full px-2 py-1 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                      />
                    </div>
                    <div className="space-y-1.5 pt-0.5">
                      <span className="block text-[11px] font-semibold text-slate-700">
                        Installed Devices
                      </span>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={draftWheelySafe}
                          onChange={(e) => setDraftWheelySafe(e.target.checked)}
                          className="w-3.5 h-3.5 rounded accent-slate-900 cursor-pointer"
                        />
                        <WheelySafeBadge className="w-5 h-5" />
                        <span>Wheely Safe</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={draftTpms}
                          onChange={(e) => setDraftTpms(e.target.checked)}
                          className="w-3.5 h-3.5 rounded accent-slate-900 cursor-pointer"
                        />
                        <TpmsBadge className="w-5 h-5" />
                        <span>TPMS</span>
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-[#5742C6] text-white border border-[#422EB4] rounded-md hover:bg-[#4A35BC] cursor-pointer"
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
                            className="text-[11px] font-bold text-slate-900 hover:text-slate-950 underline decoration-[#5742C6] underline-offset-2 shrink-0 cursor-pointer"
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
                  <span className="h-1 w-5 rounded-full bg-[#5742C6]" />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EFEDFD] rounded-lg">
              <button
                type="button"
                onClick={() => setCardFilter('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  cardFilter === 'all'
                    ? 'bg-[#5742C6] text-white shadow-xs'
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
                    ? 'bg-[#5742C6] text-white shadow-xs'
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
            <div className="space-y-4">
              {displayedPositions.map((pos) => {
                const tyre = selectedUnit.tyres[pos];
                const hasData = hasTyreRecordData(tyre);
                const hasInspectedDate = Boolean(tyre?.lastInspectedDate);
                const severity = getTyreSeverity(tyre);
                const expired = hasData && isDotExpired(tyre?.dotYear);
                const isEditing = editingCardPos === pos;
                const posCode = getRegisterLocationCode(pos, axleConfig);
                const posFullLabel = getPositionDisplayLabel(pos, axleConfig);
                const displayMake =
                  tyre?.make ||
                  (hasData ? inferTyreMake(tyre?.punchNumber) : '—');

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

                const displaySize =
                  tyre?.tyreSize ||
                  (hasInspectedDate ? defaultSpec.tyreSize : '—');
                const displayPsi =
                  tyre?.pressurePsi !== undefined
                    ? tyre.pressurePsi
                    : hasInspectedDate
                      ? defaultSpec.pressurePsi
                      : null;
                const displayDate = tyre?.lastInspectedDate || '';
                const displayMileage =
                  tyre?.mileageKm !== undefined
                    ? tyre.mileageKm
                    : hasInspectedDate
                      ? selectedUnit.odometerKm
                      : null;

                return (
                  <div key={pos} className="relative flex items-center pl-1">
                    {/* Overlapping Bold Status-Ringed Location Circle */}
                    <button
                      type="button"
                      onClick={() => onInspectTyre(pos)}
                      title={`Inspect ${posCode} (${posFullLabel})`}
                      className={`relative z-10 w-[70px] h-[70px] sm:w-[76px] sm:h-[76px] -mr-[34px] sm:-mr-[36px] rounded-full bg-white border-[6px] ${circleBorderClass} shadow-[0_6px_16px_-4px_rgba(15,23,42,0.22)] flex items-center justify-center shrink-0 transition-transform duration-150 hover:scale-105 cursor-pointer`}
                    >
                      <span
                        className={`font-extrabold text-slate-950 tracking-tight leading-none font-mono ${
                          posCode.length >= 4
                            ? 'text-sm sm:text-[15px]'
                            : 'text-base sm:text-lg'
                        }`}
                      >
                        {posCode}
                      </span>
                    </button>

                    {/* Rounded White Card Body + Thick Right-Edge Status Bar */}
                    <div className="flex-1 min-w-0 bg-white rounded-[28px] border border-slate-200/90 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.16)] overflow-hidden flex items-stretch">
                      <div className="flex-1 min-w-0 pl-12 sm:pl-14 pr-4 sm:pr-5 py-4">
                        {!isEditing ? (
                          <div className="flex flex-col gap-2.5">
                            {/* Top Content Row */}
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              {/* Specs: Make, Size, Status, Punch #, DOT, 4-Column Row */}
                              <div className="flex-1 min-w-0 space-y-2">
                                <div>
                                  <div className="text-sm sm:text-[15px] font-extrabold text-slate-950 leading-tight">
                                    {displayMake}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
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
                                </div>

                                <div className="text-xs font-mono text-slate-700 flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-slate-900">
                                    {tyre?.punchNumber || 'No Punch #'}
                                  </span>
                                  <span
                                    title={
                                      getDotExpiryInfo(tyre?.dotYear)?.tooltip
                                    }
                                    className={
                                      expired
                                        ? 'text-red-600 font-bold'
                                        : 'text-slate-400'
                                    }
                                  >
                                    (DOT {formatDotCode(tyre?.dotYear)})
                                  </span>
                                </div>

                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-0.5">
                                    <div>
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Depth (Out | In)
                                      </div>
                                      <div
                                        className={`text-xs sm:text-sm font-mono font-bold tabular-nums whitespace-nowrap ${
                                          hasData && isLowTreadDepth(tyre)
                                            ? 'text-red-600'
                                            : hasData &&
                                                isWarningTreadDepth(tyre)
                                              ? 'text-amber-600'
                                              : 'text-slate-900'
                                        }`}
                                      >
                                        {formatDualDepth(tyre)}
                                        {formatDualDepth(tyre) !== '—' ? (
                                          <span className="text-[10px] font-semibold text-slate-500 ml-0.5">
                                            mm
                                          </span>
                                        ) : null}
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
                                        {displayDate
                                          ? formatDisplayDate(displayDate)
                                          : '—'}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Total Mileage
                                      </div>
                                      <div className="text-xs font-mono font-semibold text-slate-800 tabular-nums">
                                        {displayMileage !== null &&
                                        displayMileage !== undefined
                                          ? `${displayMileage.toLocaleString()} km`
                                          : '—'}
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
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-900 bg-[#E7E3FC] border border-[#C6BDF5] hover:bg-[#5742C6] hover:text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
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
                                      {posFullLabel}
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-bold text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5] px-2 py-0.5 rounded">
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
                                        handleCardPunchChange(e.target.value)
                                      }
                                      placeholder="e.g. STS262114"
                                      className={`w-full px-2.5 py-1.5 text-xs font-mono uppercase border rounded-lg focus:outline-none ${
                                        cardDraft.duplicateError
                                          ? 'bg-red-100 border-red-500 text-red-900 font-bold'
                                          : 'bg-white border-slate-300 focus:border-[#5742C6]'
                                      }`}
                                    />
                                    {cardDraft.duplicateError && (
                                      <p className="mt-1 text-[10px] font-semibold text-red-600 leading-tight">
                                        {cardDraft.duplicateError}
                                      </p>
                                    )}
                                    {!cardDraft.duplicateError &&
                                      cardDraft.matchedLabel && (
                                        <p className="mt-1 text-[10px] font-semibold text-emerald-700 leading-tight">
                                          {cardDraft.matchedLabel}
                                        </p>
                                      )}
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
                                      className="w-full px-2.5 py-1.5 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      Depth Out | In (mm)
                                    </label>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <input
                                        type="number"
                                        step="0.1"
                                        min="0"
                                        max="30"
                                        aria-label="Tread depth outer (mm)"
                                        placeholder="Out"
                                        value={cardDraft.depthOuterStr}
                                        onChange={(e) =>
                                          setCardDraft({
                                            ...cardDraft,
                                            depthOuterStr: e.target.value,
                                          })
                                        }
                                        className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6] tabular-nums"
                                      />
                                      <input
                                        type="number"
                                        step="0.1"
                                        min="0"
                                        max="30"
                                        aria-label="Tread depth inner (mm)"
                                        placeholder="In"
                                        value={cardDraft.depthInnerStr}
                                        onChange={(e) =>
                                          setCardDraft({
                                            ...cardDraft,
                                            depthInnerStr: e.target.value,
                                          })
                                        }
                                        className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6] tabular-nums"
                                      />
                                    </div>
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
                                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                      DOT (WWYY / YYYY)
                                    </label>
                                    {(() => {
                                      const draftDotInfo = getDotExpiryInfo(
                                        cardDraft.dotYearStr
                                      );
                                      return (
                                        <>
                                          <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={4}
                                            placeholder="3426 / 2024"
                                            value={cardDraft.dotYearStr}
                                            onChange={(e) =>
                                              setCardDraft({
                                                ...cardDraft,
                                                dotYearStr:
                                                  e.target.value.replace(
                                                    /\D/g,
                                                    ''
                                                  ),
                                              })
                                            }
                                            className={`w-full px-2.5 py-1.5 text-xs font-mono border rounded-lg focus:outline-none ${
                                              draftDotInfo?.isExpired
                                                ? 'bg-red-50 border-red-400 text-red-700 font-bold'
                                                : 'border-slate-300 focus:border-[#5742C6]'
                                            }`}
                                          />
                                          {draftDotInfo && (
                                            <p
                                              className={`text-[10px] mt-0.5 font-medium ${
                                                draftDotInfo.isExpired
                                                  ? 'text-red-600'
                                                  : 'text-slate-500'
                                              }`}
                                            >
                                              {draftDotInfo.expiryLabel}
                                            </p>
                                          )}
                                        </>
                                      );
                                    })()}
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
                                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-bold text-white glass-purple border border-[#A394E4]/70 rounded-lg cursor-pointer"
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

                        {/* Thick Right-Edge Status Bar */}
                        <div
                          aria-hidden="true"
                          className={`w-4 sm:w-5 shrink-0 ${rightBarClass}`}
                        />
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
};
