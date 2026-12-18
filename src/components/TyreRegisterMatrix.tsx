import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  Eye,
  Filter,
  MoreVertical,
  Plus,
  Printer,
  Search,
  Truck,
  X,
} from 'lucide-react';
import {
  AlertFilter,
  FleetUnit,
  TyrePositionKey,
  TyreRecord,
  VehicleCategory,
} from '../types/fleet';
import {
  ALL_POSITION_KEYS,
  exportFleetToCSV,
  formatDepth,
  getActivePositions,
  getTyreSeverity,
  getUnitAlertSummary,
  isDotExpired,
  isPositionActive,
  POSITION_METADATA,
} from '../utils/tyreUtils';

interface TyreRegisterMatrixProps {
  units: FleetUnit[];
  alertFilter: AlertFilter;
  onChangeAlertFilter: (filter: AlertFilter) => void;
  onSelectUnit: (unitId: string) => void;
  onUpdateTyre: (
    unitId: string,
    position: TyrePositionKey,
    patch: Partial<TyreRecord>
  ) => void;
  onUpdateUnitRemark: (unitId: string, remark: string) => void;
  onOpenAddUnit: () => void;
  onPrintMatrix: () => void;
  onPrintSingleUnit: (unitId: string) => void;
}

type EditingCell =
  | {
      unitId: string;
      position: TyrePositionKey;
      field: 'punchNumber' | 'depthMm';
    }
  | {
      unitId: string;
      field: 'remark';
    }
  | null;

const AXLE_GROUPS: {
  title: string;
  positions: { key: TyrePositionKey; label: string }[];
}[] = [
  {
    title: 'Front Axle',
    positions: [
      { key: 'F_LH', label: 'LH' },
      { key: 'F_RH', label: 'RH' },
    ],
  },
  {
    title: 'Rear Axle - 1',
    positions: [
      { key: 'R1_LH_IN', label: 'LH-IN' },
      { key: 'R1_LH_OUT', label: 'LH-OUT' },
      { key: 'R1_RH_IN', label: 'RH-IN' },
      { key: 'R1_RH_OUT', label: 'RH-OUT' },
    ],
  },
  {
    title: 'Rear Axle - 2',
    positions: [
      { key: 'R2_LH_IN', label: 'LH-IN' },
      { key: 'R2_LH_OUT', label: 'LH-OUT' },
      { key: 'R2_RH_IN', label: 'RH-IN' },
      { key: 'R2_RH_OUT', label: 'RH-OUT' },
    ],
  },
  {
    title: 'Rear Axle - 3',
    positions: [
      { key: 'R3_LH_IN', label: 'LH-IN' },
      { key: 'R3_LH_OUT', label: 'LH-OUT' },
      { key: 'R3_RH_IN', label: 'RH-IN' },
      { key: 'R3_RH_OUT', label: 'RH-OUT' },
    ],
  },
  {
    title: 'Spare Tyre',
    positions: [
      { key: 'SPARE_1', label: '1' },
      { key: 'SPARE_2', label: '2' },
    ],
  },
];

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
  alertFilter,
  onChangeAlertFilter,
  onSelectUnit,
  onUpdateTyre,
  onUpdateUnitRemark,
  onOpenAddUnit,
  onPrintMatrix,
  onPrintSingleUnit,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VehicleCategory>(
    'All'
  );
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [openActionUnitId, setOpenActionUnitId] = useState<string | null>(null);
  const [editingCell, setEditingCell] = useState<EditingCell>(null);
  const [draftValue, setDraftValue] = useState('');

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
      return ALL_POSITION_KEYS.some((pos) =>
        unit.tyres[pos]?.punchNumber?.toLowerCase().includes(q)
      );
    });
  }, [units, searchQuery, categoryFilter, alertFilter]);

  const startEditingTyre = (
    unit: FleetUnit,
    position: TyrePositionKey,
    field: 'punchNumber' | 'depthMm'
  ) => {
    const current = unit.tyres[position];
    const initial =
      field === 'punchNumber'
        ? current?.punchNumber ?? ''
        : current?.depthMm !== null && current?.depthMm !== undefined
          ? String(current.depthMm)
          : '';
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
    } else if (editingCell.field === 'punchNumber') {
      onUpdateTyre(editingCell.unitId, editingCell.position, {
        punchNumber: draftValue.trim().toUpperCase(),
      });
    } else {
      const parsed = parseFloat(draftValue);
      onUpdateTyre(editingCell.unitId, editingCell.position, {
        depthMm: Number.isNaN(parsed)
          ? null
          : Math.max(0, Math.min(30, Math.round(parsed * 10) / 10)),
      });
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
    <div className="space-y-5">
      {/* Top Context Pill (matches "DASHBOARD (eye)" pill in reference) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="soft-pill inline-flex items-center gap-2.5 px-4 py-1.5 text-[11px] font-bold tracking-wider text-slate-800 uppercase">
          <span>FLEET MATRIX</span>
          <Eye className="w-3.5 h-3.5 text-[#758A00]" />
        </div>

        <div className="text-xs text-slate-500 font-medium hidden sm:flex items-center gap-2">
          <span>Top row: Punch #</span>
          <span aria-hidden="true">·</span>
          <span>Bottom row: Depth (mm)</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit inline</span>
        </div>
      </div>

      {/* Top 3 Elevated White Summary Cards (Exact Reference Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Fleet Tyre Health Donut + Category Breakdown */}
        <div className="lg:col-span-5 soft-card p-5 flex flex-col sm:flex-row items-center gap-5">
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
                  <stop offset="0%" stopColor="#E7F53D" />
                  <stop offset="100%" stopColor="#7C9A08" />
                </linearGradient>
              </defs>
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="#F2F5DE"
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
                  className="appearance-none bg-[#F2F6D5] hover:bg-[#E7F53D] text-slate-900 text-[10px] font-bold uppercase tracking-wide pl-3 pr-7 py-1.5 rounded-full cursor-pointer focus:outline-none border border-[#dce87a]"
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
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5F7200] mb-1.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full border-2 border-[#94B000] bg-[#E7F53D] inline-block" />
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
        <div className="lg:col-span-4 soft-card p-5 flex items-center gap-5">
          <button
            type="button"
            onClick={() =>
              onChangeAlertFilter(alertFilter === 'red' ? 'all' : 'red')
            }
            title="Click to filter critical units"
            className="w-24 h-24 rounded-[20px] bg-gradient-to-br from-[#E7F53D] to-[#C6D818] border border-[#bfd115] shadow-[0_12px_24px_-8px_rgba(148,168,14,0.5)] flex flex-col items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
          >
            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-xs">
              <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                {kpiStats.totalAlerts}
              </span>
            </div>
            <span className="text-[9px] font-extrabold tracking-wider text-slate-900 uppercase mt-1.5">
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

        {/* Card 3: Fleet Units Card */}
        <div className="lg:col-span-3 soft-card p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Fleet Units</h2>
            <div className="text-right">
              <div className="text-[11px] font-semibold text-[#667A00] leading-tight">
                Number of
                <br />
                vehicles
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {units.length}
              </div>
            </div>
          </div>

          <div className="flex items-center mt-3">
            <div className="flex -space-x-2">
              {units.slice(0, 3).map((u, idx) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onSelectUnit(u.id)}
                  title={`${u.unitNumber} · ${u.description}`}
                  className={`w-10 h-10 rounded-xl border-2 border-white shadow-sm flex items-center justify-center text-[10px] font-mono font-bold cursor-pointer transition-transform hover:-translate-y-0.5 ${
                    idx === 0
                      ? 'bg-slate-900 text-white'
                      : idx === 1
                        ? 'bg-[#E7F53D] text-slate-950'
                        : 'bg-slate-700 text-white'
                  }`}
                >
                  {u.unitNumber.slice(0, 2)}
                </button>
              ))}
            </div>
            {units.length > 3 && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('All');
                  onChangeAlertFilter('all');
                }}
                title="Show all fleet units"
                className="-ml-2 w-10 h-10 rounded-xl border-2 border-white bg-[#E7F53D] text-slate-950 text-xs font-extrabold shadow-sm flex items-center justify-center cursor-pointer hover:bg-[#d7e828]"
              >
                +{units.length - 3}
              </button>
            )}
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
            className="soft-pill w-full pl-5 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E7F53D]"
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
            <Search className="w-4 h-4 text-[#758A00] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          )}
        </div>

        {/* Floating Pill Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 relative">
          <button
            type="button"
            onClick={() => exportFleetToCSV(filteredUnits)}
            className="soft-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#fafce8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#758A00]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onPrintMatrix}
            className="soft-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#fafce8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#758A00]" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddUnit}
            className="rounded-full bg-[#E7F53D] border border-[#cfe022] shadow-[0_8px_20px_-6px_rgba(148,168,14,0.45)] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold tracking-wide text-slate-950 hover:bg-[#d8e829] transition-colors uppercase whitespace-nowrap shrink-0 cursor-pointer"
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
                  ? 'text-slate-950 ring-2 ring-[#E7F53D] bg-[#fcfee9]'
                  : 'text-slate-800 hover:bg-[#fafce8]'
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-[#758A00]" />
              <span>
                Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>

            {showFilterMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#e7ecc4] p-4 z-50 space-y-3">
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
                    className="text-[11px] font-semibold text-[#667A00] hover:underline cursor-pointer"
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
                    className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAE8] border border-[#dfe6b3] rounded-lg text-slate-900"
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
                            ? 'bg-[#E7F53D] text-slate-950 border border-[#cfe022]'
                            : 'bg-[#F8FAE8] text-slate-700 hover:bg-[#eff4cb]'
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

      {/* Main White Rounded Table Card (Matching Reference Table Aesthetics) */}
      <div className="soft-card overflow-hidden">
        <div className="overflow-x-auto matrix-scroll max-h-[calc(100vh-340px)] min-h-[420px]">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-30 bg-white">
              {/* Grouped Axle Row */}
              <tr className="bg-[#F9FBE8] border-b border-[#e5edb8]">
                <th
                  colSpan={3}
                  className="sticky left-0 z-40 bg-[#F9FBE8] text-left px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-700"
                >
                  Fleet Unit
                </th>
                {AXLE_GROUPS.map((group) => (
                  <th
                    key={group.title}
                    colSpan={group.positions.length}
                    className="px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-[#5B6E00] border-l border-[#e5edb8] whitespace-nowrap"
                  >
                    {group.title}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  className="px-4 py-3 text-left text-[11px] font-semibold text-slate-600 border-l border-[#e5edb8] min-w-[200px] align-bottom"
                >
                  Remark
                </th>
                <th
                  rowSpan={2}
                  className="px-4 py-3 text-center text-[11px] font-semibold text-slate-600 border-l border-slate-100 align-bottom w-[68px]"
                >
                  Action
                </th>
              </tr>

              {/* Sub-Column Header Row */}
              <tr className="bg-white border-b border-slate-200/80">
                <th className="sticky left-0 z-40 bg-white px-5 py-2.5 text-left text-[11px] font-semibold text-slate-500 w-[108px] min-w-[108px] max-w-[108px]">
                  Unit
                </th>
                <th className="sticky left-[108px] z-40 bg-white px-2 py-2.5 text-center text-[11px] font-semibold text-slate-500 w-[56px] min-w-[56px] max-w-[56px]">
                  View
                </th>
                <th className="sticky left-[164px] z-40 bg-white px-3 py-2.5 text-left text-[11px] font-semibold text-slate-500 w-[230px] min-w-[230px] max-w-[230px] shadow-[6px_0_12px_-8px_rgba(72,84,12,0.16)]">
                  Description
                </th>
                {AXLE_GROUPS.flatMap((group) =>
                  group.positions.map((pos, idx) => (
                    <th
                      key={pos.key}
                      className={`px-2 py-2.5 text-center text-[11px] font-semibold text-slate-500 min-w-[84px] whitespace-nowrap ${
                        idx === 0 ? 'border-l border-slate-100' : ''
                      }`}
                    >
                      {pos.label}
                    </th>
                  ))
                )}
              </tr>
            </thead>

            <tbody>
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={21} className="py-16 px-6 text-center bg-white">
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
                  const summary = getUnitAlertSummary(unit);
                  const isEditingRemark =
                    editingCell?.field === 'remark' &&
                    editingCell.unitId === unit.id;

                  return (
                    <React.Fragment key={unit.id}>
                      {/* TOP SUB-ROW: TYRE PUNCH NUMBER */}
                      <tr className="group transition-colors hover:bg-[#FCFDEA]">
                        {/* Sticky Unit Link */}
                        <td
                          rowSpan={2}
                          className="sticky left-0 z-20 bg-white group-hover:bg-[#FCFDEA] border-b border-slate-100 px-5 py-3 align-middle w-[108px] min-w-[108px] max-w-[108px]"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectUnit(unit.id)}
                            className="font-mono text-xs font-bold text-slate-900 bg-[#E7F53D]/45 hover:bg-[#E7F53D] px-2 py-0.5 rounded-md transition-colors text-left cursor-pointer inline-block"
                          >
                            {unit.unitNumber}
                          </button>
                          <div className="mt-1.5">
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

                        {/* Sticky Quick Inspect Eye Icon */}
                        <td
                          rowSpan={2}
                          className="sticky left-[108px] z-20 bg-white group-hover:bg-[#FCFDEA] border-b border-slate-100 px-2 py-3 text-center align-middle w-[56px] min-w-[56px] max-w-[56px]"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectUnit(unit.id)}
                            title={`Inspect ${unit.unitNumber}`}
                            aria-label={`Inspect ${unit.unitNumber}`}
                            className="p-1.5 rounded-full text-slate-500 hover:text-slate-950 hover:bg-[#E7F53D] transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>

                        {/* Sticky Description */}
                        <td
                          rowSpan={2}
                          className="sticky left-[164px] z-20 bg-white group-hover:bg-[#FCFDEA] border-b border-slate-100 px-3 py-3 align-middle w-[230px] min-w-[230px] max-w-[230px] shadow-[6px_0_12px_-8px_rgba(72,84,12,0.12)]"
                        >
                          <div className="font-semibold text-slate-800 text-xs leading-snug">
                            {unit.description}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {unit.category} · {unit.odometerKm.toLocaleString()}{' '}
                            km
                          </div>
                        </td>

                        {/* Punch Number Cells */}
                        {ALL_POSITION_KEYS.map((pos, idx) => {
                          const active = isPositionActive(unit.axleConfig, pos);
                          const tyre = unit.tyres[pos];
                          const isEditing =
                            editingCell?.field === 'punchNumber' &&
                            editingCell.unitId === unit.id &&
                            editingCell.position === pos;
                          const isGroupBoundary =
                            idx === 0 ||
                            idx === 2 ||
                            idx === 6 ||
                            idx === 10 ||
                            idx === 14;

                          if (!active) {
                            return (
                              <td
                                key={`${unit.id}-${pos}-punch`}
                                rowSpan={2}
                                className={`border-b border-slate-100 text-slate-300 text-center align-middle select-none font-mono text-[10px] ${
                                  isGroupBoundary
                                    ? 'border-l border-l-slate-100'
                                    : ''
                                }`}
                              >
                                —
                              </td>
                            );
                          }

                          return (
                            <td
                              key={`${unit.id}-${pos}-punch`}
                              onClick={() => {
                                if (!isEditing) {
                                  startEditingTyre(unit, pos, 'punchNumber');
                                }
                              }}
                              title={`${POSITION_METADATA[pos].fullLabel} · Click to edit Punch Number`}
                              className={`border-b border-dashed border-slate-200/80 px-1.5 pt-2 pb-1 text-center align-bottom cursor-text ${
                                isGroupBoundary
                                  ? 'border-l border-l-slate-100'
                                  : ''
                              }`}
                            >
                              {isEditing ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[11px] font-mono font-semibold text-center uppercase bg-white border border-[#b5c60f] rounded-md outline-none"
                                />
                              ) : (
                                <span className="font-mono font-medium text-[11px] text-slate-700 whitespace-nowrap block truncate max-w-[80px] mx-auto">
                                  {tyre?.punchNumber || (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </span>
                              )}
                            </td>
                          );
                        })}

                        {/* REMARK Cell */}
                        <td
                          rowSpan={2}
                          onClick={() => {
                            if (!isEditingRemark) startEditingRemark(unit);
                          }}
                          title="Click to edit unit remark"
                          className="border-b border-slate-100 border-l border-l-slate-100 px-4 py-3 align-middle text-left cursor-text min-w-[200px] max-w-[240px]"
                        >
                          {isEditingRemark ? (
                            <textarea
                              autoFocus
                              rows={2}
                              value={draftValue}
                              onChange={(e) => setDraftValue(e.target.value)}
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  commitEdit();
                                }
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              className="w-full px-2 py-1 text-xs bg-white border border-[#b5c60f] rounded-lg outline-none resize-none"
                            />
                          ) : (
                            <span className="text-xs text-slate-600 leading-snug line-clamp-2">
                              {unit.remark || (
                                <span className="text-slate-300 italic">
                                  Add remark...
                                </span>
                              )}
                            </span>
                          )}
                        </td>

                        {/* Circular Action Menu Button */}
                        <td
                          rowSpan={2}
                          className="border-b border-slate-100 border-l border-l-slate-100 px-3 py-3 text-center align-middle relative"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenActionUnitId(
                                openActionUnitId === unit.id ? null : unit.id
                              )
                            }
                            aria-label={`Actions for ${unit.unitNumber}`}
                            className="w-8 h-8 rounded-full bg-white border border-[#e2e8be] shadow-[0_4px_12px_-2px_rgba(72,84,12,0.18)] inline-flex items-center justify-center text-slate-800 hover:bg-[#E7F53D] transition-colors cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {openActionUnitId === unit.id && (
                            <div className="absolute right-6 top-12 z-50 w-44 bg-white rounded-xl shadow-xl border border-[#e7ecc4] py-1.5 text-left">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenActionUnitId(null);
                                  onSelectUnit(unit.id);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F7FAE0] text-left cursor-pointer"
                              >
                                Open Axle Inspection
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenActionUnitId(null);
                                  startEditingRemark(unit);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F7FAE0] text-left cursor-pointer"
                              >
                                Edit Unit Remark
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenActionUnitId(null);
                                  onPrintSingleUnit(unit.id);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F7FAE0] text-left cursor-pointer"
                              >
                                Print Unit Report
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {/* BOTTOM SUB-ROW: TYRE DEPTH (mm) */}
                      <tr className="group transition-colors hover:bg-[#FCFDEA]">
                        {ALL_POSITION_KEYS.map((pos, idx) => {
                          const active = isPositionActive(unit.axleConfig, pos);
                          if (!active) return null;

                          const tyre = unit.tyres[pos];
                          const severity = getTyreSeverity(tyre);
                          const dotExpired = isDotExpired(tyre?.dotYear);
                          const isEditing =
                            editingCell?.field === 'depthMm' &&
                            editingCell.unitId === unit.id &&
                            editingCell.position === pos;
                          const isGroupBoundary =
                            idx === 0 ||
                            idx === 2 ||
                            idx === 6 ||
                            idx === 10 ||
                            idx === 14;

                          const depthStyle =
                            severity === 'red'
                              ? 'text-red-600 bg-red-50/80 font-bold'
                              : severity === 'yellow'
                                ? 'text-amber-700 bg-amber-50/80 font-bold'
                                : severity === 'green'
                                  ? 'text-emerald-700 bg-emerald-50/50 font-semibold'
                                  : 'text-slate-400';

                          return (
                            <td
                              key={`${unit.id}-${pos}-depth`}
                              onClick={() => {
                                if (!isEditing) {
                                  startEditingTyre(unit, pos, 'depthMm');
                                }
                              }}
                              title={`${POSITION_METADATA[pos].fullLabel} · Depth: ${formatDepth(tyre?.depthMm)} · DOT: ${tyre?.dotYear ?? 'N/A'} · Click to edit Depth (mm)`}
                              className={`border-b border-slate-100 px-1.5 pt-1 pb-2 text-center align-top cursor-text ${
                                isGroupBoundary
                                  ? 'border-l border-l-slate-100'
                                  : ''
                              }`}
                            >
                              {isEditing ? (
                                <input
                                  autoFocus
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  max="30"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onBlur={commitEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') cancelEdit();
                                  }}
                                  className="w-full px-1 py-0.5 text-[11px] font-mono font-semibold text-center bg-white text-slate-900 border border-[#b5c60f] rounded-md outline-none"
                                />
                              ) : (
                                <span
                                  className={`font-mono tabular-nums text-[11px] inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-md whitespace-nowrap ${depthStyle}`}
                                >
                                  <span>{formatDepth(tyre?.depthMm)}</span>
                                  {dotExpired && (
                                    <span className="text-[9px] font-bold bg-red-600 text-white px-1 rounded-xs leading-tight">
                                      EXP
                                    </span>
                                  )}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
