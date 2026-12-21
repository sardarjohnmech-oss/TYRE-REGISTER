import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Download,
  Eye,
  Filter,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { PrintMenuButton, PrintOrientation } from './PrintMenuButton';
import { TableScrollShell } from './TableScrollShell';
import {
  InstalledDevicesBadges,
  TpmsBadge,
  WheelySafeBadge,
} from './DeviceBadges';
import {
  AlertFilter,
  FleetUnit,
  NewTyreReceiptRow,
  TyrePositionKey,
  TyreRecord,
  VehicleCategory,
} from '../types/fleet';
import {
  ALL_POSITION_KEYS,
  buildAutoPatchFromReceipt,
  exportFleetToCSV,
  findDuplicatePunchInFleet,
  formatDotCode,
  formatDualDepth,
  formatTableDate,
  getActivePositions,
  getDefaultTyreSpec,
  getDotExpiryInfo,
  getPositionDisplayLabel,
  getRegisterLocationCode,
  getTyreSeverity,
  getUnitAlertSummary,
  hasTyreRecordData,
  inferMountedDate,
  inferMountingKms,
  inferTyreMake,
  inferTyrePattern,
  isDotExpired,
  isLowTreadDepth,
  isWarningTreadDepth,
  parseDotValue,
  parseDualDepthInput,
} from '../utils/tyreUtils';

interface TyreRegisterMatrixProps {
  units: FleetUnit[];
  inventoryRows: NewTyreReceiptRow[];
  alertFilter: AlertFilter;
  onChangeAlertFilter: (filter: AlertFilter) => void;
  onSelectUnit: (unitId: string) => void;
  onUpdateTyre: (
    unitId: string,
    position: TyrePositionKey,
    patch: Partial<TyreRecord>
  ) => void;
  onClearTyreEntries: (
    targets: Array<{ unitId: string; position: TyrePositionKey }>
  ) => void;
  onDeleteUnits: (unitIds: string[]) => void;
  onUpdateUnitRemark: (unitId: string, remark: string) => void;
  onUpdateUnitDevices: (
    unitId: string,
    patch: { wheelySafeInstalled?: boolean; tpmsInstalled?: boolean }
  ) => void;
  onAutoFillNotice?: (message: string) => void;
  onOpenAddUnit: () => void;
  onOpenImportFleet: () => void;
  onEditUnit: (unit: FleetUnit) => void;
  onPrintMatrix: (orientation: PrintOrientation) => void;
  onPrintSingleUnit: (unitId: string) => void;
  canManageActions?: boolean;
}

type EditableTyreField =
  | 'punchNumber'
  | 'serialNumber'
  | 'tyreSize'
  | 'make'
  | 'pattern'
  | 'dotYear'
  | 'mountedDate'
  | 'mountingKms'
  | 'depth'
  | 'pressurePsi'
  | 'lastInspectedDate'
  | 'mileageKm'
  | 'conditionRemark';

type EditingCell =
  | {
      unitId: string;
      position: TyrePositionKey;
      field: EditableTyreField;
    }
  | {
      unitId: string;
      field: 'remark';
    }
  | null;

const VEHICLE_CATEGORIES: Array<'All' | VehicleCategory> = [
  'All',
  'Pickup',
  'Truck',
  'Prime Mover',
  'Trailer',
  'Bus',
];

export const TyreRegisterMatrix: React.FC<TyreRegisterMatrixProps> = ({
  units,
  inventoryRows,
  alertFilter,
  onChangeAlertFilter,
  onSelectUnit,
  onUpdateTyre,
  onClearTyreEntries,
  onDeleteUnits,
  onUpdateUnitRemark,
  onUpdateUnitDevices,
  onAutoFillNotice,
  onOpenAddUnit,
  onOpenImportFleet,
  onEditUnit,
  onPrintMatrix,
  onPrintSingleUnit,
  canManageActions = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VehicleCategory>(
    'All'
  );
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [openActionUnitId, setOpenActionUnitId] = useState<string | null>(null);
  const [editingCell, setEditingCell] = useState<EditingCell>(null);
  const [draftValue, setDraftValue] = useState('');
  const [duplicateError, setDuplicateError] = useState('');
  const [invalidPunchCell, setInvalidPunchCell] = useState<{
    unitId: string;
    position: TyrePositionKey;
    attempted: string;
  } | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [pendingUnitDeleteIds, setPendingUnitDeleteIds] = useState<
    string[] | null
  >(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  // Compute live KPI summary stats for the top 3 cards
  const kpiStats = useMemo(() => {
    const scopeUnits =
      categoryFilter === 'All'
        ? units
        : units.filter((u) => u.category === categoryFilter);

    let totalActiveTyres = 0;
    let safeTyres = 0;
    let redAlerts = 0;
    let yellowAlerts = 0;
    let redUnits = 0;
    let yellowUnits = 0;

    const categoryMap: Record<
      VehicleCategory,
      { safe: number; alerts: number; units: number }
    > = {
      Truck: { safe: 0, alerts: 0, units: 0 },
      'Prime Mover': { safe: 0, alerts: 0, units: 0 },
      Trailer: { safe: 0, alerts: 0, units: 0 },
      Bus: { safe: 0, alerts: 0, units: 0 },
      Pickup: { safe: 0, alerts: 0, units: 0 },
    };

    for (const u of scopeUnits) {
      categoryMap[u.category].units += 1;
      const summary = getUnitAlertSummary(u);
      redAlerts += summary.redCount;
      yellowAlerts += summary.yellowCount;
      if (summary.overallStatus === 'red') redUnits += 1;
      else if (summary.overallStatus === 'yellow') yellowUnits += 1;

      const active = getActivePositions(u.axleConfig);
      for (const pos of active) {
        totalActiveTyres += 1;
        const sev = getTyreSeverity(u.tyres[pos]);
        if (sev === 'green') {
          safeTyres += 1;
          categoryMap[u.category].safe += 1;
        } else if (sev === 'red' || sev === 'yellow') {
          categoryMap[u.category].alerts += 1;
        }
      }
    }

    const healthPct =
      totalActiveTyres > 0
        ? Math.round((safeTyres / totalActiveTyres) * 100)
        : 100;

    return {
      totalActiveTyres,
      safeTyres,
      healthPct,
      redAlerts,
      yellowAlerts,
      totalAlerts: redAlerts + yellowAlerts,
      redUnits,
      yellowUnits,
      categoryMap,
    };
  }, [units, categoryFilter]);

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return units.filter((unit) => {
      if (categoryFilter !== 'All' && unit.category !== categoryFilter) {
        return false;
      }
      if (alertFilter !== 'all') {
        const { overallStatus } = getUnitAlertSummary(unit);
        if (overallStatus !== alertFilter) return false;
      }
      if (!q) return true;
      if (
        unit.unitNumber.toLowerCase().includes(q) ||
        unit.description.toLowerCase().includes(q) ||
        unit.remark.toLowerCase().includes(q)
      ) {
        return true;
      }
      return ALL_POSITION_KEYS.some((pos) => {
        const tyre = unit.tyres[pos];
        if (!tyre) return false;
        const loc = getRegisterLocationCode(pos, unit.axleConfig).toLowerCase();
        const make = (tyre.make || inferTyreMake(tyre.punchNumber)).toLowerCase();
        const pattern = (
          tyre.pattern || inferTyrePattern(tyre.punchNumber, unit.category)
        ).toLowerCase();
        const tyreSize = (
          tyre.tyreSize || getDefaultTyreSpec(unit.category).tyreSize
        ).toLowerCase();
        return (
          loc.includes(q) ||
          tyre.punchNumber?.toLowerCase().includes(q) ||
          tyre.serialNumber?.toLowerCase().includes(q) ||
          tyreSize.includes(q) ||
          make.includes(q) ||
          pattern.includes(q) ||
          tyre.condition?.toLowerCase().includes(q) ||
          tyre.remark?.toLowerCase().includes(q)
        );
      });
    });
  }, [units, searchQuery, categoryFilter, alertFilter]);

  const makeRowKey = (unitId: string, position: TyrePositionKey) =>
    `${unitId}::${position}`;

  const allVisibleKeys = useMemo(() => {
    const keys: string[] = [];
    for (const unit of filteredUnits) {
      for (const pos of getActivePositions(unit.axleConfig)) {
        keys.push(makeRowKey(unit.id, pos));
      }
    }
    return keys;
  }, [filteredUnits]);

  const allUnitKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const unit of units) {
      for (const pos of getActivePositions(unit.axleConfig)) {
        set.add(makeRowKey(unit.id, pos));
      }
    }
    return set;
  }, [units]);

  // Prune any selected keys whose unit/position no longer exists
  useEffect(() => {
    setSelectedKeys((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((k) => {
        if (allUnitKeySet.has(k)) {
          next.add(k);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [allUnitKeySet]);

  const selectedVisibleCount = useMemo(() => {
    let count = 0;
    for (const key of allVisibleKeys) {
      if (selectedKeys.has(key)) count += 1;
    }
    return count;
  }, [allVisibleKeys, selectedKeys]);

  const allVisibleSelected =
    allVisibleKeys.length > 0 && selectedVisibleCount === allVisibleKeys.length;
  const someVisibleSelected =
    selectedVisibleCount > 0 && selectedVisibleCount < allVisibleKeys.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const affectedSelectedUnitIds = useMemo(() => {
    const ids = new Set<string>();
    selectedKeys.forEach((key) => {
      const idx = key.indexOf('::');
      if (idx > 0) ids.add(key.slice(0, idx));
    });
    return Array.from(ids);
  }, [selectedKeys]);

  const toggleSelectAll = () => {
    setPendingUnitDeleteIds(null);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const key of allVisibleKeys) next.delete(key);
      } else {
        for (const key of allVisibleKeys) next.add(key);
      }
      return next;
    });
  };

  const toggleRowKey = (key: string) => {
    setPendingUnitDeleteIds(null);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedKeys(new Set());
    setPendingUnitDeleteIds(null);
  };

  const handleDeleteSingleLine = (
    unitId: string,
    position: TyrePositionKey
  ) => {
    if (
      editingCell &&
      'position' in editingCell &&
      editingCell.unitId === unitId &&
      editingCell.position === position
    ) {
      setEditingCell(null);
    }
    if (
      invalidPunchCell?.unitId === unitId &&
      invalidPunchCell.position === position
    ) {
      setInvalidPunchCell(null);
      setDuplicateError('');
    }
    onClearTyreEntries([{ unitId, position }]);
  };

  const handleClearSelectedLines = () => {
    const targets: Array<{ unitId: string; position: TyrePositionKey }> = [];
    selectedKeys.forEach((key) => {
      const idx = key.indexOf('::');
      if (idx > 0) {
        const unitId = key.slice(0, idx);
        const position = key.slice(idx + 2) as TyrePositionKey;
        targets.push({ unitId, position });
      }
    });
    if (targets.length === 0) return;
    setEditingCell(null);
    onClearTyreEntries(targets);
    clearSelection();
  };

  const handleConfirmDeleteUnits = () => {
    if (!pendingUnitDeleteIds || pendingUnitDeleteIds.length === 0) return;
    onDeleteUnits(pendingUnitDeleteIds);
    setPendingUnitDeleteIds(null);
    setSelectedKeys(new Set());
    setEditingCell(null);
  };

  const startEditingTyre = (
    unit: FleetUnit,
    position: TyrePositionKey,
    field: EditableTyreField
  ) => {
    const current = unit.tyres[position];
    const hasData = hasTyreRecordData(current);
    const hasInspectedDate = Boolean(current?.lastInspectedDate);
    const defaultSpec = getDefaultTyreSpec(unit.category);
    const readingKm =
      current?.mileageKm !== undefined
        ? current.mileageKm
        : hasInspectedDate
          ? unit.odometerKm
          : null;
    let initial = '';
    switch (field) {
      case 'punchNumber':
        initial = current?.punchNumber ?? '';
        break;
      case 'serialNumber':
        initial = current?.serialNumber ?? '';
        break;
      case 'tyreSize':
        initial =
          current?.tyreSize ?? (hasInspectedDate ? defaultSpec.tyreSize : '');
        break;
      case 'make':
        initial =
          current?.make ?? (hasData ? inferTyreMake(current?.punchNumber) : '');
        if (initial === '—') initial = '';
        break;
      case 'pattern':
        initial =
          current?.pattern ??
          (hasData ? inferTyrePattern(current?.punchNumber, unit.category) : '');
        if (initial === '—') initial = '';
        break;
      case 'dotYear':
        initial =
          current?.dotYear !== null && current?.dotYear !== undefined
            ? String(current.dotYear)
            : '';
        break;
      case 'mountedDate':
        initial =
          current?.mountedDate ||
          (hasInspectedDate
            ? inferMountedDate(current?.lastInspectedDate)
            : '');
        break;
      case 'mountingKms': {
        const mKm =
          current?.mountingKms !== undefined
            ? current.mountingKms
            : hasInspectedDate
              ? inferMountingKms(readingKm)
              : null;
        initial = mKm !== null && mKm !== undefined ? String(mKm) : '';
        break;
      }
      case 'depth': {
        const formatted = formatDualDepth(current);
        initial = formatted === '—' ? '' : formatted;
        break;
      }
      case 'pressurePsi': {
        const psi =
          current?.pressurePsi !== undefined
            ? current.pressurePsi
            : hasInspectedDate
              ? defaultSpec.pressurePsi
              : null;
        initial = psi !== null && psi !== undefined ? String(psi) : '';
        break;
      }
      case 'lastInspectedDate':
        initial = current?.lastInspectedDate ?? '';
        break;
      case 'mileageKm':
        initial =
          readingKm !== null && readingKm !== undefined
            ? String(readingKm)
            : '';
        break;
      case 'conditionRemark':
        initial =
          current?.remark ||
          (hasInspectedDate && current?.condition && current.condition !== 'Good'
            ? current.condition
            : '');
        break;
    }
    setDraftValue(initial);
    setEditingCell({ unitId: unit.id, position, field });
  };

  const startEditingRemark = (unit: FleetUnit) => {
    setDraftValue(unit.remark ?? '');
    setEditingCell({ unitId: unit.id, field: 'remark' });
  };

  const commitEdit = () => {
    if (!editingCell) return;
    if (editingCell.field === 'remark') {
      onUpdateUnitRemark(editingCell.unitId, draftValue.trim());
      setEditingCell(null);
      return;
    }

    const { unitId, position, field } = editingCell;
    const val = draftValue.trim();

    switch (field) {
      case 'punchNumber': {
        const cleanPunch = val.toUpperCase();
        if (cleanPunch) {
          const dup = findDuplicatePunchInFleet(
            units,
            cleanPunch,
            unitId,
            position
          );
          if (dup) {
            setDuplicateError(
              `Punch number "${cleanPunch}" is already registered on ${dup.unitNumber} (${dup.locationCode}). Each tyre punch number can only be assigned to one vehicle.`
            );
            setInvalidPunchCell({ unitId, position, attempted: cleanPunch });
            setEditingCell(null);
            return;
          }
        }
        setDuplicateError('');
        setInvalidPunchCell((prev) =>
          prev && prev.unitId === unitId && prev.position === position
            ? null
            : prev
        );
        const matched = buildAutoPatchFromReceipt(cleanPunch, inventoryRows);
        if (matched) {
          onUpdateTyre(unitId, position, matched.patch);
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
        } else {
          onUpdateTyre(unitId, position, {
            punchNumber: cleanPunch,
          });
        }
        break;
      }
      case 'serialNumber':
        onUpdateTyre(unitId, position, {
          serialNumber: val.toUpperCase(),
        });
        break;
      case 'tyreSize':
        onUpdateTyre(unitId, position, {
          tyreSize: val.toUpperCase(),
        });
        break;
      case 'make':
        onUpdateTyre(unitId, position, { make: val });
        break;
      case 'pattern':
        onUpdateTyre(unitId, position, { pattern: val.toUpperCase() });
        break;
      case 'dotYear': {
        const parsedDot = parseDotValue(val);
        onUpdateTyre(unitId, position, {
          dotYear: val === '' || parsedDot === null ? null : parsedDot,
        });
        break;
      }
      case 'mountedDate':
        onUpdateTyre(unitId, position, { mountedDate: val });
        break;
      case 'mountingKms': {
        const cleaned = val.replace(/,/g, '');
        const parsed = parseInt(cleaned, 10);
        onUpdateTyre(unitId, position, {
          mountingKms:
            cleaned === '' || Number.isNaN(parsed)
              ? null
              : Math.max(0, parsed),
        });
        break;
      }
      case 'depth':
        onUpdateTyre(unitId, position, parseDualDepthInput(val));
        break;
      case 'pressurePsi': {
        const parsed = parseInt(val, 10);
        onUpdateTyre(unitId, position, {
          pressurePsi:
            val === '' || Number.isNaN(parsed)
              ? null
              : Math.max(0, Math.min(200, parsed)),
        });
        break;
      }
      case 'lastInspectedDate':
        onUpdateTyre(unitId, position, { lastInspectedDate: val });
        break;
      case 'mileageKm': {
        const cleaned = val.replace(/,/g, '');
        const parsed = parseInt(cleaned, 10);
        onUpdateTyre(unitId, position, {
          mileageKm:
            cleaned === '' || Number.isNaN(parsed)
              ? null
              : Math.max(0, parsed),
        });
        break;
      }
      case 'conditionRemark':
        onUpdateTyre(unitId, position, { remark: val });
        break;
    }
    setEditingCell(null);
  };

  const cancelEdit = () => {
    setEditingCell(null);
  };

  // Donut SVG geometry
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (kpiStats.healthPct / 100) * circumference;

  const activeFilterCount =
    (categoryFilter !== 'All' ? 1 : 0) + (alertFilter !== 'all' ? 1 : 0);

  return (
    <div className="flex flex-col gap-4 pb-2">
      {/* Top Context Pill (matches "DASHBOARD (eye)" pill in reference) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="soft-pill inline-flex items-center gap-2.5 px-4 py-1.5 text-[11px] font-bold tracking-wider text-slate-800 uppercase">
          <span>FLEET REGISTER</span>
          <Eye className="w-3.5 h-3.5 text-[#342293]" />
        </div>

        <div className="text-xs text-slate-500 font-medium hidden sm:flex items-center gap-2">
          <span>Depth format: Outer | Inner (mm)</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit inline</span>
        </div>
      </div>

      {/* Top 2 Elevated White Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Fleet Tyre Health Donut + Category Breakdown */}
        <div className="lg:col-span-7 soft-card p-5 flex flex-col sm:flex-row items-center gap-6">
          {/* Donut Chart */}
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
              <defs>
                <linearGradient
                  id="tyreHealthGrad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#5742C6" />
                  <stop offset="100%" stopColor="#362498" />
                </linearGradient>
              </defs>
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="#EFEDFD"
                strokeWidth="12"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="url(#tyreHealthGrad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-bold text-slate-900 tabular-nums">
                {kpiStats.healthPct}%
              </span>
            </div>
          </div>

          {/* Right Metrics & Filter Selector */}
          <div className="flex-1 w-full min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-slate-900 whitespace-nowrap">
                Tyres compliant
              </h2>
              <div className="relative">
                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(
                      e.target.value as 'All' | VehicleCategory
                    )
                  }
                  aria-label="Filter summary by vehicle category"
                  className="appearance-none bg-[#EAE6FC] hover:bg-[#5742C6] hover:text-white text-slate-900 text-[10px] font-bold uppercase tracking-wide pl-3 pr-7 py-1.5 rounded-full cursor-pointer focus:outline-none border border-[#C6BDF5]"
                >
                  {VEHICLE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'All' ? 'ALL FLEET' : cat.toUpperCase()}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#2C1C80] mb-1.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full border-2 border-[#3F2CAC] bg-[#5742C6] inline-block" />
                  SAFE TYRES
                </div>
                <div className="space-y-1 text-slate-500 tabular-nums">
                  <div className="flex justify-between pr-2">
                    <span>Trucks</span>
                    <span className="font-bold text-slate-900">
                      {kpiStats.categoryMap.Truck.safe +
                        kpiStats.categoryMap['Prime Mover'].safe}
                    </span>
                  </div>
                  <div className="flex justify-between pr-2">
                    <span>Trailers</span>
                    <span className="font-bold text-slate-900">
                      {kpiStats.categoryMap.Trailer.safe}
                    </span>
                  </div>
                  <div className="flex justify-between pr-2">
                    <span>Bus / Light</span>
                    <span className="font-bold text-slate-900">
                      {kpiStats.categoryMap.Bus.safe +
                        kpiStats.categoryMap.Pickup.safe}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-red-600 mb-1.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full border-2 border-red-500 inline-block" />
                  ALERTS
                </div>
                <div className="space-y-1 text-slate-500 tabular-nums">
                  <div className="flex justify-between pr-2">
                    <span>Trucks</span>
                    <span className="font-bold text-slate-900">
                      {kpiStats.categoryMap.Truck.alerts +
                        kpiStats.categoryMap['Prime Mover'].alerts}
                    </span>
                  </div>
                  <div className="flex justify-between pr-2">
                    <span>Trailers</span>
                    <span className="font-bold text-slate-900">
                      {kpiStats.categoryMap.Trailer.alerts}
                    </span>
                  </div>
                  <div className="flex justify-between pr-2">
                    <span>Bus / Light</span>
                    <span className="font-bold text-slate-900">
                      {kpiStats.categoryMap.Bus.alerts +
                        kpiStats.categoryMap.Pickup.alerts}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Gradient Square Alert Counter Card */}
        <div className="lg:col-span-5 soft-card p-5 flex items-center gap-5">
          <button
            type="button"
            onClick={() =>
              onChangeAlertFilter(alertFilter === 'red' ? 'all' : 'red')
            }
            title="Click to filter critical units"
            className="w-24 h-24 rounded-[20px] glass-purple border border-[#A394E4]/70 flex flex-col items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
          >
            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-xs">
              <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                {kpiStats.totalAlerts}
              </span>
            </div>
            <span className="text-[9px] font-extrabold tracking-wider text-white drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] uppercase mt-1.5">
              ACTIVE ALERTS
            </span>
          </button>

          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-bold text-slate-800 mb-2.5 leading-snug">
              Inspection alerts across fleet
            </h2>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeAlertFilter(alertFilter === 'red' ? 'all' : 'red')
                }
                className={`w-full flex items-center gap-2.5 text-left rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                  alertFilter === 'red' ? 'bg-red-50' : 'hover:bg-slate-50'
                }`}
              >
                <span className="text-lg font-bold text-red-600 tabular-nums w-6">
                  {kpiStats.redAlerts}
                </span>
                <span className="text-xs font-medium text-slate-600 truncate">
                  Critical (≤3mm / EXP)
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeAlertFilter(
                    alertFilter === 'yellow' ? 'all' : 'yellow'
                  )
                }
                className={`w-full flex items-center gap-2.5 text-left rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                  alertFilter === 'yellow'
                    ? 'bg-amber-50'
                    : 'hover:bg-slate-50'
                }`}
              >
                <span className="text-lg font-bold text-amber-600 tabular-nums w-6">
                  {kpiStats.yellowAlerts}
                </span>
                <span className="text-xs font-medium text-slate-600 truncate">
                  Warning (3.1–4.0mm)
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar & Floating Action Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {/* Pill Search Input */}
        <div className="relative flex-1 min-w-[240px] max-w-xs">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search unit, description, punch #..."
            className="soft-pill w-full pl-5 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5742C6]"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <Search className="w-4 h-4 text-[#342293] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          )}
        </div>

        {/* Floating Pill Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 relative">
          {canManageActions && (
            <button
              type="button"
              onClick={onOpenImportFleet}
              className="soft-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#342293]" />
              <span>Import</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => exportFleetToCSV(filteredUnits)}
            className="soft-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#342293]" />
            <span>Export CSV</span>
          </button>

          <PrintMenuButton
            onPrint={onPrintMatrix}
            variant="pill"
            label="Print"
          />

          <button
            type="button"
            onClick={onOpenAddUnit}
            className="rounded-full glass-purple border border-[#A394E4]/70 inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold tracking-wide text-white transition-all uppercase whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ADD UNIT</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFilterMenu((v) => !v)}
              className={`soft-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeFilterCount > 0
                  ? 'text-slate-950 ring-2 ring-[#5742C6] bg-[#F9F8FF]'
                  : 'text-slate-800 hover:bg-[#F4F2FE]'
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-[#342293]" />
              <span>
                Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>

            {showFilterMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#DCD6FA] p-4 z-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Filter Register
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('All');
                      onChangeAlertFilter('all');
                    }}
                    className="text-[11px] font-semibold text-[#38269C] hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(
                        e.target.value as 'All' | VehicleCategory
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-[#F2F0FE] border border-[#D6CFF8] rounded-lg text-slate-900"
                  >
                    {VEHICLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c === 'All' ? 'All Vehicle Types' : c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Safety Status
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['all', 'All'],
                        ['red', 'Critical'],
                        ['yellow', 'Warning'],
                        ['good', 'Good'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onChangeAlertFilter(val)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          alertFilter === val
                            ? 'bg-[#5742C6] text-white border border-[#422EB4]'
                            : 'bg-[#F2F0FE] text-slate-700 hover:bg-[#E8E4FC]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Duplicate Punch Number Warning */}
      {duplicateError && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{duplicateError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDuplicateError('');
              setInvalidPunchCell(null);
            }}
            className="text-red-600 hover:text-red-900 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Bulk Selection & Unit Delete Confirmation Bar */}
      {canManageActions &&
        (selectedKeys.size > 0 ||
          (pendingUnitDeleteIds && pendingUnitDeleteIds.length > 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-[#F0EEFE] border border-[#AFA4F0] text-xs shadow-xs">
          {pendingUnitDeleteIds && pendingUnitDeleteIds.length > 0 ? (
            <>
              <div className="flex items-center gap-2 font-semibold text-red-700">
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>
                  Permanently remove {pendingUnitDeleteIds.length} vehicle{' '}
                  {pendingUnitDeleteIds.length === 1 ? 'unit' : 'units'} and all
                  assigned tyre rows?
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingUnitDeleteIds(null)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteUnits}
                  className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-[#5742C6] text-white font-extrabold tabular-nums">
                  {selectedKeys.size}
                </span>
                <span className="font-semibold text-slate-800">
                  {selectedKeys.size === 1
                    ? 'tyre line selected'
                    : 'tyre lines selected'}
                  {affectedSelectedUnitIds.length > 0 && (
                    <span className="text-slate-500 font-medium">
                      {' '}
                      across {affectedSelectedUnitIds.length}{' '}
                      {affectedSelectedUnitIds.length === 1 ? 'unit' : 'units'}
                    </span>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#CEC6F6] text-slate-800 font-semibold hover:bg-[#E8E4FC] cursor-pointer"
                >
                  {allVisibleSelected ? 'Unselect All' : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={handleClearSelectedLines}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected Lines
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingUnitDeleteIds(affectedSelectedUnitIds)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Unit{affectedSelectedUnitIds.length > 1 ? 's' : ''} (
                  {affectedSelectedUnitIds.length})
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="Clear selection"
                  className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Main White Rounded Register Table (Vertical Per-Tyre Rows Matching Reference Columns) */}
      <div className="soft-card overflow-clip flex flex-col">
        <TableScrollShell>
          <table className="w-full min-w-[1740px] border-collapse text-xs">
            <thead className="sticky top-0 z-30">
              <tr className="glass-purple-head text-white border-b border-[#3D29A6]/70">
                <th className="glass-purple-head border-r border-white/20 px-2 py-3 text-center align-middle w-[44px] min-w-[44px]">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    disabled={allVisibleKeys.length === 0}
                    aria-label="Select all visible tyre rows"
                    title={
                      allVisibleSelected
                        ? 'Unselect all visible rows'
                        : 'Select all visible rows'
                    }
                    className="w-4 h-4 rounded accent-slate-900 cursor-pointer align-middle"
                  />
                </th>
                <th className="glass-purple-head border-r border-white/20 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[98px] min-w-[98px]">
                  Unit Number
                </th>
                <th className="glass-purple-head border-r border-white/20 px-3.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[220px] min-w-[220px]">
                  Description
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[76px]">
                  Location
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[106px]">
                  Punch Number
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[92px]">
                  Serial Number
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Tyre Size
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[100px]">
                  Make
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[82px]">
                  Pattern
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[70px]">
                  DOT
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Mounting Date
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[98px]">
                  Mounting KMS
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[92px]">
                  Depth
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[84px]">
                  Air Pressure
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Last Inspection
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[90px]">
                  Reading
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[84px]">
                  Status
                </th>
                <th className={`${canManageActions ? 'border-r border-slate-400/60' : ''} px-3 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[170px]`}>
                  Condition / Remark
                </th>
                {canManageActions && (
                  <th className="px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[68px] min-w-[68px]">
                    Action
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={canManageActions ? 19 : 18} className="py-16 px-6 text-center bg-white">
                    <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      No fleet units match your current filter.
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Adjust the search or filter controls above to view units.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredUnits.map((unit) => {
                  const activePositions = getActivePositions(unit.axleConfig);
                  const rowSpanCount = Math.max(1, activePositions.length);
                  const summary = getUnitAlertSummary(unit);
                  const isEditingUnitRemark =
                    editingCell?.field === 'remark' &&
                    editingCell.unitId === unit.id;

                  return (
                    <React.Fragment key={unit.id}>
                      {activePositions.map((pos, idx) => {
                        const isFirst = idx === 0;
                        const isLast = idx === activePositions.length - 1;
                        const tyre = unit.tyres[pos];
                        const hasData = hasTyreRecordData(tyre);
                        const hasInspectedDate = Boolean(tyre?.lastInspectedDate);
                        const severity = getTyreSeverity(tyre);
                        const dotExpired = hasData && isDotExpired(tyre?.dotYear);
                        const locCode = getRegisterLocationCode(
                          pos,
                          unit.axleConfig
                        );
                        const defaultSpec = getDefaultTyreSpec(unit.category);
                        const displayTyreSize =
                          tyre?.tyreSize ||
                          (hasInspectedDate ? defaultSpec.tyreSize : '—');
                        const displayMake =
                          tyre?.make ||
                          (hasData ? inferTyreMake(tyre?.punchNumber) : '—');
                        const displayPattern =
                          tyre?.pattern ||
                          (hasData
                            ? inferTyrePattern(tyre?.punchNumber, unit.category)
                            : '—');
                        const displaySerial = tyre?.serialNumber || '—';
                        const readingKm =
                          tyre?.mileageKm !== undefined
                            ? tyre.mileageKm
                            : hasInspectedDate
                              ? unit.odometerKm
                              : null;
                        const mountingKm =
                          tyre?.mountingKms !== undefined
                            ? tyre.mountingKms
                            : hasInspectedDate
                              ? inferMountingKms(readingKm)
                              : null;
                        const mountedDateIso =
                          tyre?.mountedDate ||
                          (hasInspectedDate
                            ? inferMountedDate(tyre?.lastInspectedDate)
                            : '');
                        const displayMountedDate =
                          formatTableDate(mountedDateIso);
                        const displayMountingKms =
                          mountingKm !== null && mountingKm !== undefined
                            ? mountingKm.toLocaleString()
                            : '—';
                        const airPressure =
                          tyre?.pressurePsi !== undefined
                            ? tyre.pressurePsi
                            : hasInspectedDate
                              ? defaultSpec.pressurePsi
                              : null;
                        const displayReading =
                          readingKm !== null && readingKm !== undefined
                            ? readingKm.toLocaleString()
                            : '—';
                        const displayDepth = formatDualDepth(tyre);
                        const displayDate = tyre?.lastInspectedDate
                          ? formatTableDate(tyre.lastInspectedDate)
                          : '—';
                        const displayConditionRemark =
                          tyre?.remark ||
                          (hasInspectedDate &&
                          tyre?.condition &&
                          tyre.condition !== 'Good'
                            ? tyre.condition
                            : '');

                        const rowBottomBorder = isLast
                          ? 'border-b-2 border-b-slate-400/80'
                          : 'border-b border-b-slate-200';

                        const statusCellClass =
                          severity === 'red'
                            ? 'bg-red-100/90 text-red-700 font-bold'
                            : severity === 'yellow'
                              ? 'bg-amber-100/90 text-amber-800 font-bold'
                              : severity === 'green'
                                ? 'bg-emerald-100/75 text-emerald-800 font-semibold'
                                : 'bg-slate-50 text-slate-400 font-medium';

                        const statusLabel =
                          severity === 'red'
                            ? 'Critical'
                            : severity === 'yellow'
                              ? 'Warning'
                              : severity === 'green'
                                ? 'Safe'
                                : '—';

                        const isEditingField = (field: EditableTyreField) =>
                          editingCell?.unitId === unit.id &&
                          editingCell.field === field &&
                          'position' in editingCell &&
                          editingCell.position === pos;
                        const rowKey = makeRowKey(unit.id, pos);
                        const isRowSelected = selectedKeys.has(rowKey);

                        return (
                          <tr
                            key={`${unit.id}-${pos}`}
                            className={`${
                              isRowSelected
                                ? 'bg-[#F0EEFE] hover:bg-[#E4DFFC]'
                                : 'bg-white hover:bg-[#F9F8FF]'
                            } transition-colors`}
                          >
                            {/* Row Checkbox */}
                            <td
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center align-middle w-[44px] min-w-[44px]`}
                            >
                              <input
                                type="checkbox"
                                checked={isRowSelected}
                                onChange={() => toggleRowKey(rowKey)}
                                aria-label={`Select ${unit.unitNumber} ${locCode}`}
                                className="w-4 h-4 rounded accent-slate-900 cursor-pointer align-middle"
                              />
                            </td>

                            {/* Merged Unit Number Cell */}
                            {isFirst && (
                              <td
                                rowSpan={rowSpanCount}
                                className="bg-white border-r border-slate-300 border-b-2 border-b-slate-400/80 px-2.5 py-3 text-center align-middle w-[98px] min-w-[98px]"
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectUnit(unit.id)}
                                  title={`Open ${unit.unitNumber} axle inspection`}
                                  className="font-mono text-xs font-extrabold text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5] hover:bg-[#5742C6] hover:border-[#422EB4] hover:text-white px-2 py-1 rounded-md transition-colors cursor-pointer inline-block"
                                >
                                  {unit.unitNumber}
                                </button>

                                <div className="mt-1.5 flex items-center justify-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onSelectUnit(unit.id)}
                                    title={`Inspect ${unit.unitNumber}`}
                                    aria-label={`Inspect ${unit.unitNumber}`}
                                    className="p-1 rounded-full text-slate-500 hover:text-white hover:bg-[#5742C6] transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onEditUnit(unit)}
                                    title={`Edit ${unit.unitNumber} axle configuration & details`}
                                    aria-label={`Edit ${unit.unitNumber} axle configuration`}
                                    className="p-1 rounded-full text-slate-500 hover:text-white hover:bg-[#5742C6] transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>

                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenActionUnitId(
                                          openActionUnitId === unit.id
                                            ? null
                                            : unit.id
                                        )
                                      }
                                      aria-label={`Actions for ${unit.unitNumber}`}
                                      className="p-1 rounded-full text-slate-500 hover:text-white hover:bg-[#5742C6] transition-colors cursor-pointer"
                                    >
                                      <MoreVertical className="w-3.5 h-3.5" />
                                    </button>

                                    {openActionUnitId === unit.id && (
                                      <div className="absolute left-0 top-7 z-50 w-48 bg-white rounded-xl shadow-xl border border-[#DCD6FA] py-1.5 text-left">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenActionUnitId(null);
                                            onEditUnit(unit);
                                          }}
                                          className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F0EEFE] text-left flex items-center gap-2 cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5 text-[#38269C]" />
                                          Edit Unit / Axle Config
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenActionUnitId(null);
                                            onSelectUnit(unit.id);
                                          }}
                                          className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F0EEFE] text-left cursor-pointer"
                                        >
                                          Open Axle Inspection
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenActionUnitId(null);
                                            startEditingRemark(unit);
                                          }}
                                          className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F0EEFE] text-left cursor-pointer"
                                        >
                                          Edit Unit Remark
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenActionUnitId(null);
                                            onPrintSingleUnit(unit.id);
                                          }}
                                          className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F0EEFE] text-left cursor-pointer"
                                        >
                                          Print Unit Report
                                        </button>
                                        <div className="my-1 border-t border-slate-100" />
                                        <div className="px-3.5 py-1.5 space-y-1.5">
                                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                            Installed Devices
                                          </div>
                                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(
                                                unit.wheelySafeInstalled
                                              )}
                                              onChange={(e) =>
                                                onUpdateUnitDevices(unit.id, {
                                                  wheelySafeInstalled:
                                                    e.target.checked,
                                                })
                                              }
                                              className="w-3.5 h-3.5 rounded accent-slate-900 cursor-pointer"
                                            />
                                            <WheelySafeBadge className="w-5 h-5" />
                                            <span>Wheely Safe</span>
                                          </label>
                                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(
                                                unit.tpmsInstalled
                                              )}
                                              onChange={(e) =>
                                                onUpdateUnitDevices(unit.id, {
                                                  tpmsInstalled:
                                                    e.target.checked,
                                                })
                                              }
                                              className="w-3.5 h-3.5 rounded accent-slate-900 cursor-pointer"
                                            />
                                            <TpmsBadge className="w-5 h-5" />
                                            <span>TPMS</span>
                                          </label>
                                        </div>
                                        {canManageActions && (
                                          <>
                                            <div className="my-1 border-t border-slate-100" />
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setOpenActionUnitId(null);
                                                setPendingUnitDeleteIds([unit.id]);
                                              }}
                                              className="w-full px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 text-left flex items-center gap-2 cursor-pointer"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                              Delete Unit
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-1">
                                  {summary.redCount > 0 ? (
                                    <span className="text-[10px] font-bold text-red-600 tabular-nums">
                                      {summary.redCount} Critical
                                    </span>
                                  ) : summary.yellowCount > 0 ? (
                                    <span className="text-[10px] font-bold text-amber-600 tabular-nums">
                                      {summary.yellowCount} Warn
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-emerald-700">
                                      Nominal
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}

                            {/* Merged Description Cell */}
                            {isFirst && (
                              <td
                                rowSpan={rowSpanCount}
                                className="bg-white border-r border-slate-300 border-b-2 border-b-slate-400/80 px-3.5 py-3 text-center align-middle w-[220px] min-w-[220px]"
                              >
                                <div className="font-bold text-slate-900 text-xs leading-snug">
                                  {unit.description}
                                </div>
                                <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                                  {unit.category} ·{' '}
                                  {unit.odometerKm.toLocaleString()} km
                                </div>
                                {isEditingUnitRemark ? (
                                  <textarea
                                    autoFocus
                                    rows={2}
                                    value={draftValue}
                                    onChange={(e) =>
                                      setDraftValue(e.target.value)
                                    }
                                    onBlur={commitEdit}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        commitEdit();
                                      }
                                      if (e.key === 'Escape') cancelEdit();
                                    }}
                                    className="mt-2 w-full px-2 py-1 text-[11px] text-left bg-white border border-[#5742C6] rounded-md outline-none resize-none"
                                  />
                                ) : (
                                  unit.remark && (
                                    <div
                                      onClick={() => startEditingRemark(unit)}
                                      title="Click to edit unit remark"
                                      className="mt-1.5 text-[10px] text-slate-500 italic line-clamp-2 cursor-text"
                                    >
                                      {unit.remark}
                                    </div>
                                  )
                                )}
                                <InstalledDevicesBadges
                                  wheelySafe={unit.wheelySafeInstalled}
                                  tpms={unit.tpmsInstalled}
                                  size="md"
                                  className="mt-2.5 justify-center"
                                />
                              </td>
                            )}

                            {/* Location */}
                            <td
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono font-bold text-[11px] text-slate-800 whitespace-nowrap`}
                              title={getPositionDisplayLabel(pos, unit.axleConfig)}
                            >
                              {locCode}
                            </td>

                            {/* Punch Number */}
                            {(() => {
                              const isEditingPunch =
                                isEditingField('punchNumber');
                              const isLiveDuplicate =
                                isEditingPunch &&
                                draftValue.trim() !== '' &&
                                Boolean(
                                  findDuplicatePunchInFleet(
                                    units,
                                    draftValue,
                                    unit.id,
                                    pos
                                  )
                                );
                              const isMarkedInvalid =
                                !isEditingPunch &&
                                invalidPunchCell?.unitId === unit.id &&
                                invalidPunchCell.position === pos;
                              const showRedFill =
                                isLiveDuplicate || isMarkedInvalid;

                              return (
                                <td
                                  onClick={() => {
                                    if (!isEditingPunch) {
                                      startEditingTyre(
                                        unit,
                                        pos,
                                        'punchNumber'
                                      );
                                    }
                                  }}
                                  title={
                                    isMarkedInvalid
                                      ? `Duplicate punch "${invalidPunchCell.attempted}" — click to enter a unique punch number`
                                      : isLiveDuplicate
                                        ? 'Duplicate punch number already registered on another vehicle'
                                        : 'Click to edit Punch Number'
                                  }
                                  className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono text-[11px] cursor-text whitespace-nowrap transition-colors ${
                                    showRedFill
                                      ? 'bg-red-100 text-red-800 font-bold ring-2 ring-inset ring-red-400'
                                      : 'font-medium text-slate-800'
                                  }`}
                                >
                                  {isEditingPunch ? (
                                    <input
                                      autoFocus
                                      type="text"
                                      value={draftValue}
                                      onChange={(e) =>
                                        setDraftValue(e.target.value)
                                      }
                                      onBlur={commitEdit}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitEdit();
                                        if (e.key === 'Escape') cancelEdit();
                                      }}
                                      className={`w-full px-1.5 py-0.5 text-[11px] font-mono text-center uppercase rounded outline-none border ${
                                        isLiveDuplicate
                                          ? 'bg-red-100 border-red-500 text-red-900 font-bold'
                                          : 'bg-white border-[#5742C6]'
                                      }`}
                                    />
                                  ) : (
                                    tyre?.punchNumber || (
                                      <span
                                        className={
                                          isMarkedInvalid
                                            ? 'text-red-700 font-bold'
                                            : 'text-slate-300'
                                        }
                                      >
                                        —
                                      </span>
                                    )
                                  )}
                                </td>
                              );
                            })()}

                            {/* Serial Number */}
                            <td
                              onClick={() => {
                                if (!isEditingField('serialNumber')) {
                                  startEditingTyre(unit, pos, 'serialNumber');
                                }
                              }}
                              title="Click to edit Serial Number"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono text-[11px] text-slate-600 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('serialNumber') ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1.5 py-0.5 text-[11px] font-mono text-center uppercase bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displaySerial
                              )}
                            </td>

                            {/* Tyre Size */}
                            <td
                              onClick={() => {
                                if (!isEditingField('tyreSize')) {
                                  startEditingTyre(unit, pos, 'tyreSize');
                                }
                              }}
                              title="Click to edit Tyre Size"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('tyreSize') ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1.5 py-0.5 text-[11px] font-mono text-center uppercase bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayTyreSize
                              )}
                            </td>

                            {/* Make */}
                            <td
                              onClick={() => {
                                if (!isEditingField('make')) {
                                  startEditingTyre(unit, pos, 'make');
                                }
                              }}
                              title="Click to edit Make"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center text-[11px] text-slate-800 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('make') ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1.5 py-0.5 text-[11px] text-center bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayMake
                              )}
                            </td>

                            {/* Pattern */}
                            <td
                              onClick={() => {
                                if (!isEditingField('pattern')) {
                                  startEditingTyre(unit, pos, 'pattern');
                                }
                              }}
                              title="Click to edit Pattern"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('pattern') ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1.5 py-0.5 text-[11px] font-mono text-center uppercase bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayPattern
                              )}
                            </td>

                            {/* DOT */}
                            {(() => {
                              const dotInfo = hasData
                                ? getDotExpiryInfo(tyre?.dotYear)
                                : null;
                              const isExpiredCell = Boolean(dotInfo?.isExpired);
                              return (
                                <td
                                  onClick={() => {
                                    if (!isEditingField('dotYear')) {
                                      startEditingTyre(unit, pos, 'dotYear');
                                    }
                                  }}
                                  title={
                                    dotInfo?.tooltip ??
                                    'Click to edit DOT (WWYY e.g. 3426 or YYYY e.g. 2024)'
                                  }
                                  className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono tabular-nums text-[11px] cursor-text whitespace-nowrap ${
                                    isExpiredCell
                                      ? 'bg-red-100/90 text-red-700 font-extrabold'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  {isEditingField('dotYear') ? (
                                    <input
                                      autoFocus
                                      type="text"
                                      inputMode="numeric"
                                      maxLength={4}
                                      placeholder="WWYY / YYYY"
                                      value={draftValue}
                                      onChange={(e) =>
                                        setDraftValue(
                                          e.target.value.replace(/\D/g, '')
                                        )
                                      }
                                      onBlur={commitEdit}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitEdit();
                                        if (e.key === 'Escape') cancelEdit();
                                      }}
                                      className="w-full px-1 py-0.5 text-[11px] font-mono text-center bg-white border border-[#5742C6] rounded outline-none"
                                    />
                                  ) : (
                                    <span className="inline-flex items-center justify-center gap-1">
                                      <span>
                                        {tyre?.dotYear
                                          ? formatDotCode(tyre.dotYear)
                                          : '—'}
                                      </span>
                                      {isExpiredCell && (
                                        <span className="px-1 py-px rounded bg-red-600 text-white text-[8px] font-extrabold leading-none">
                                          EXP
                                        </span>
                                      )}
                                    </span>
                                  )}
                                </td>
                              );
                            })()}

                            {/* Mounting Date */}
                            <td
                              onClick={() => {
                                if (!isEditingField('mountedDate')) {
                                  startEditingTyre(unit, pos, 'mountedDate');
                                }
                              }}
                              title="Click to edit Mounting Date"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center tabular-nums text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('mountedDate') ? (
                                <input
                                  autoFocus
                                  type="date"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[10px] bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayMountedDate
                              )}
                            </td>

                            {/* Mounting KMS */}
                            <td
                              onClick={() => {
                                if (!isEditingField('mountingKms')) {
                                  startEditingTyre(unit, pos, 'mountingKms');
                                }
                              }}
                              title="Click to edit Mounting KMS"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono tabular-nums text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('mountingKms') ? (
                                <input
                                  autoFocus
                                  type="number"
                                  min="0"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[11px] font-mono text-center bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayMountingKms
                              )}
                            </td>

                            {/* Dual Tread Depth (Outer | Inner) */}
                            {(() => {
                              const lowTread =
                                hasData && isLowTreadDepth(tyre);
                              const warnTread =
                                hasData &&
                                !lowTread &&
                                isWarningTreadDepth(tyre);
                              return (
                                <td
                                  onClick={() => {
                                    if (!isEditingField('depth')) {
                                      startEditingTyre(unit, pos, 'depth');
                                    }
                                  }}
                                  title={
                                    lowTread
                                      ? 'Low tread depth (≤ 3.0mm) — Replace soon'
                                      : warnTread
                                        ? 'Warning tread depth (3.1–4.0mm)'
                                        : 'Click to edit Depth (e.g. 10.3 | 10.2 or 8.5)'
                                  }
                                  className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono tabular-nums text-[11px] cursor-text whitespace-nowrap ${
                                    lowTread
                                      ? 'text-red-600 font-extrabold'
                                      : warnTread
                                        ? 'text-amber-700 font-bold'
                                        : 'font-semibold text-slate-800'
                                  }`}
                                >
                                  {isEditingField('depth') ? (
                                    <input
                                      autoFocus
                                      type="text"
                                      value={draftValue}
                                      placeholder="10.3 | 10.2"
                                      onChange={(e) =>
                                        setDraftValue(e.target.value)
                                      }
                                      onBlur={commitEdit}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitEdit();
                                        if (e.key === 'Escape') cancelEdit();
                                      }}
                                      className="w-full px-1.5 py-0.5 text-[11px] font-mono text-center bg-white border border-[#5742C6] rounded outline-none"
                                    />
                                  ) : (
                                    displayDepth
                                  )}
                                </td>
                              );
                            })()}

                            {/* Air Pressure */}
                            <td
                              onClick={() => {
                                if (!isEditingField('pressurePsi')) {
                                  startEditingTyre(unit, pos, 'pressurePsi');
                                }
                              }}
                              title="Click to edit Air Pressure (psi)"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono tabular-nums text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('pressurePsi') ? (
                                <input
                                  autoFocus
                                  type="number"
                                  min="0"
                                  max="200"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[11px] font-mono text-center bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : airPressure !== null &&
                                airPressure !== undefined ? (
                                airPressure
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>

                            {/* Last Inspection */}
                            <td
                              onClick={() => {
                                if (!isEditingField('lastInspectedDate')) {
                                  startEditingTyre(
                                    unit,
                                    pos,
                                    'lastInspectedDate'
                                  );
                                }
                              }}
                              title="Click to edit Last Inspection Date"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center tabular-nums text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('lastInspectedDate') ? (
                                <input
                                  autoFocus
                                  type="date"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[10px] bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayDate
                              )}
                            </td>

                            {/* Reading (Odometer KMS) */}
                            <td
                              onClick={() => {
                                if (!isEditingField('mileageKm')) {
                                  startEditingTyre(unit, pos, 'mileageKm');
                                }
                              }}
                              title="Click to edit Odometer Reading (km)"
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center font-mono tabular-nums text-[11px] text-slate-700 cursor-text whitespace-nowrap`}
                            >
                              {isEditingField('mileageKm') ? (
                                <input
                                  autoFocus
                                  type="number"
                                  min="0"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[11px] font-mono text-center bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayReading
                              )}
                            </td>

                            {/* Status Cell (Full Color-Coded Background Matching Reference) */}
                            <td
                              className={`${rowBottomBorder} border-r border-slate-200 px-2 py-2 text-center text-[11px] whitespace-nowrap ${statusCellClass}`}
                            >
                              {statusLabel}
                            </td>

                            {/* Condition / Remark */}
                            <td
                              onClick={() => {
                                if (!isEditingField('conditionRemark')) {
                                  startEditingTyre(
                                    unit,
                                    pos,
                                    'conditionRemark'
                                  );
                                }
                              }}
                              title="Click to edit Condition / Remark"
                              className={`${rowBottomBorder} ${canManageActions ? 'border-r border-slate-200' : ''} px-3 py-2 text-center text-[11px] text-slate-700 cursor-text`}
                            >
                              {isEditingField('conditionRemark') ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) =>
                                    setDraftValue(e.target.value)
                                  }
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  placeholder="Add condition or remark..."
                                  className="w-full px-2 py-0.5 text-[11px] text-center bg-white border border-[#5742C6] rounded outline-none"
                                />
                              ) : (
                                displayConditionRemark || (
                                  <span className="text-slate-300">—</span>
                                )
                              )}
                            </td>

                            {/* Per-Line Action Cell (Delete) */}
                            {canManageActions && (
                              <td
                                className={`${rowBottomBorder} px-2 py-2 text-center align-middle w-[68px] min-w-[68px]`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteSingleLine(unit.id, pos)
                                  }
                                  disabled={!hasData}
                                  title={
                                    hasData
                                      ? `Delete tyre line data for ${unit.unitNumber} ${locCode}`
                                      : 'No tyre data to delete'
                                  }
                                  aria-label={`Delete tyre line ${unit.unitNumber} ${locCode}`}
                                  className={`inline-flex items-center justify-center p-1.5 rounded-lg transition-colors ${
                                    hasData
                                      ? 'text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer'
                                      : 'text-slate-200 cursor-not-allowed'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </TableScrollShell>
      </div>
    </div>
  );
};
