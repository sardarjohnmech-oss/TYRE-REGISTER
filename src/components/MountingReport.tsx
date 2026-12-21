import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  Download,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MountingActionType, MountingLogRow } from '../types/fleet';
import { InventoryDraft, MountingDraft } from '../utils/reportImport';
import { formatTableDate, isLowTreadString } from '../utils/tyreUtils';
import { ImportMode, ImportReportModal } from './ImportReportModal';
import { PrintMenuButton, PrintOrientation } from './PrintMenuButton';
import { TableScrollShell } from './TableScrollShell';

interface MountingReportProps {
  rows: MountingLogRow[];
  fleetUnitNumbers: string[];
  existingInventoryPunchNumbers: string[];
  existingInventoryCount: number;
  onAddRow: (row: MountingDraft) => void;
  onUpdateRow: (id: string, patch: Partial<MountingLogRow>) => void;
  onDeleteRow: (id: string) => void;
  onSyncAllToRegister: () => void;
  onImportBoth: (
    inventoryRows: InventoryDraft[],
    mountingRows: MountingDraft[],
    mode: ImportMode
  ) => void;
  onPrint: (orientation: PrintOrientation) => void;
  canManageActions?: boolean;
}

type EditableMountingField = keyof Omit<MountingLogRow, 'id' | 'srNo'>;

const REASON_OPTIONS = ['SCRAP', 'NEW', 'ROTATION', 'PUNCTURE', 'REPAIR'];

function getReasonCellClass(reason: string): string {
  const up = reason.trim().toUpperCase();
  if (up === 'SCRAP') return 'bg-red-100/90 text-red-700 font-bold';
  if (up === 'NEW') return 'bg-emerald-100/75 text-emerald-800 font-bold';
  if (up === 'ROTATION') return 'bg-amber-100/90 text-amber-800 font-bold';
  if (up === 'PUNCTURE' || up === 'REPAIR')
    return 'bg-amber-50 text-amber-700 font-semibold';
  return 'bg-white text-slate-700 font-medium';
}

function exportMountingToCsv(rows: MountingLogRow[]): void {
  const headers = [
    'Sr No.',
    'Branch Plant',
    'Date',
    'Fleet Number',
    'STS Punch no',
    'Mounting / Demounting',
    'Reason',
    'Odometer (Kms)',
    'Fitment Position',
    'Demounting Tread depth',
    'DOT',
    'Remarks (If any)',
  ];
  const esc = (v: string | number | null) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const body = rows.map((r) =>
    [
      r.srNo,
      r.branchPlant,
      formatTableDate(r.date),
      r.fleetNumber,
      r.stsPunchNo,
      r.actionType,
      r.reason,
      r.odometerKms ?? '',
      r.fitmentPosition,
      r.demountingTreadDepth,
      r.dot,
      r.remarks,
    ]
      .map(esc)
      .join(',')
  );
  const blob = new Blob([[headers.map(esc).join(','), ...body].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tyre-mounting-demounting-report-b-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const EMPTY_DRAFT: Omit<MountingLogRow, 'id' | 'srNo'> = {
  branchPlant: 'PLS00015',
  date: new Date().toISOString().slice(0, 10),
  fleetNumber: '',
  stsPunchNo: '',
  actionType: 'Demounting',
  reason: 'SCRAP',
  odometerKms: null,
  fitmentPosition: '',
  demountingTreadDepth: '',
  dot: '',
  remarks: '',
};

export const MountingReport: React.FC<MountingReportProps> = ({
  rows,
  fleetUnitNumbers,
  existingInventoryPunchNumbers,
  existingInventoryCount,
  onAddRow,
  onUpdateRow,
  onDeleteRow,
  onSyncAllToRegister,
  onImportBoth,
  onPrint,
  canManageActions = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<
    'ALL' | 'Mounting' | 'Demounting' | 'SCRAP'
  >('ALL');
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: EditableMountingField;
  } | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [newDraft, setNewDraft] = useState(EMPTY_DRAFT);
  const [newOdometerStr, setNewOdometerStr] = useState('');

  const stats = useMemo(() => {
    let mounting = 0;
    let demounting = 0;
    let scrap = 0;
    rows.forEach((r) => {
      if (r.actionType === 'Mounting') mounting += 1;
      else demounting += 1;
      if (r.reason.trim().toUpperCase() === 'SCRAP') scrap += 1;
    });
    return { mounting, demounting, scrap };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (actionFilter === 'Mounting' && r.actionType !== 'Mounting')
        return false;
      if (actionFilter === 'Demounting' && r.actionType !== 'Demounting')
        return false;
      if (
        actionFilter === 'SCRAP' &&
        r.reason.trim().toUpperCase() !== 'SCRAP'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.srNo).includes(q) ||
        r.branchPlant.toLowerCase().includes(q) ||
        r.fleetNumber.toLowerCase().includes(q) ||
        r.stsPunchNo.toLowerCase().includes(q) ||
        r.actionType.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        r.fitmentPosition.toLowerCase().includes(q) ||
        r.dot.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, actionFilter]);

  const startEdit = (row: MountingLogRow, field: EditableMountingField) => {
    setEditingCell({ id: row.id, field });
    const val = row[field];
    setDraftVal(val === null || val === undefined ? '' : String(val));
  };

  const commitEdit = () => {
    if (!editingCell) return;
    const { id, field } = editingCell;
    if (field === 'odometerKms') {
      const cleaned = draftVal.replace(/,/g, '').trim();
      const parsed = cleaned === '' ? null : parseInt(cleaned, 10);
      onUpdateRow(id, {
        odometerKms:
          parsed !== null && !Number.isNaN(parsed)
            ? Math.max(0, parsed)
            : null,
      });
    } else if (field === 'actionType') {
      const val: MountingActionType =
        draftVal === 'Mounting' ? 'Mounting' : 'Demounting';
      onUpdateRow(id, { actionType: val });
    } else {
      const upperFields: EditableMountingField[] = [
        'branchPlant',
        'fleetNumber',
        'stsPunchNo',
        'reason',
        'fitmentPosition',
      ];
      onUpdateRow(id, {
        [field]: upperFields.includes(field)
          ? draftVal.trim().toUpperCase()
          : draftVal.trim(),
      });
    }
    setEditingCell(null);
    setDraftVal('');
  };

  const cancelEdit = () => {
    setEditingCell(null);
    setDraftVal('');
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOdo = newOdometerStr.replace(/,/g, '').trim();
    const parsedOdo = cleanedOdo === '' ? null : parseInt(cleanedOdo, 10);
    onAddRow({
      ...newDraft,
      branchPlant: newDraft.branchPlant.trim().toUpperCase() || 'PLS00015',
      fleetNumber: newDraft.fleetNumber.trim().toUpperCase(),
      stsPunchNo: newDraft.stsPunchNo.trim().toUpperCase(),
      reason: newDraft.reason.trim().toUpperCase(),
      odometerKms:
        parsedOdo !== null && !Number.isNaN(parsedOdo)
          ? Math.max(0, parsedOdo)
          : null,
      fitmentPosition: newDraft.fitmentPosition.trim().toUpperCase(),
      demountingTreadDepth: newDraft.demountingTreadDepth.trim(),
      dot: newDraft.dot.trim(),
      remarks: newDraft.remarks.trim(),
    });
    setNewDraft({
      ...EMPTY_DRAFT,
      branchPlant: newDraft.branchPlant || 'PLS00015',
    });
    setNewOdometerStr('');
    setShowAddModal(false);
  };

  const renderTextCell = (
    row: MountingLogRow,
    field: EditableMountingField,
    display: React.ReactNode,
    opts?: {
      inputType?: 'text' | 'date' | 'number';
      mono?: boolean;
      className?: string;
      valueClassName?: string;
      title?: string;
    }
  ) => {
    const isEditing =
      editingCell?.id === row.id && editingCell.field === field;
    const rawVal = row[field];
    const isEmpty = rawVal === null || rawVal === undefined || rawVal === '';
    return (
      <td
        onClick={() => {
          if (!isEditing) startEdit(row, field);
        }}
        title={opts?.title ?? 'Click to edit inline'}
        className={`border-b border-b-slate-200 border-r border-slate-200 px-2.5 py-2 text-center cursor-text hover:bg-[#F0EEFE] transition-colors ${
          opts?.mono ? 'font-mono' : ''
        } ${opts?.className ?? ''}`}
      >
        {isEditing ? (
          <input
            autoFocus
            type={opts?.inputType ?? 'text'}
            value={draftVal}
            onChange={(e) => setDraftVal(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitEdit();
              if (e.key === 'Escape') cancelEdit();
            }}
            className={`w-full min-w-[66px] px-1.5 py-0.5 text-center text-xs bg-white border border-[#5742C6] rounded outline-none ${
              opts?.mono ? 'font-mono' : ''
            }`}
          />
        ) : (
          <span
            className={
              isEmpty ? 'text-slate-300' : (opts?.valueClassName ?? 'text-slate-800')
            }
          >
            {display}
          </span>
        )}
      </td>
    );
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      {/* Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="soft-pill inline-flex items-center gap-2 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-900">
          <ArrowLeftRight className="w-3.5 h-3.5 text-[#38269C]" />
          <span>Tyre Mounting &amp; Demounting &ldquo;B&rdquo; Report</span>
        </div>
        <div className="text-xs text-slate-500 font-medium hidden sm:flex items-center gap-2">
          <span>Report &ldquo;B&rdquo;</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit inline</span>
        </div>
      </div>

      {/* Top Summary Cards matching app style */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 soft-card p-5 flex flex-wrap items-center gap-5">
          <div className="w-20 h-20 rounded-[18px] glass-purple border border-[#A394E4]/70 flex flex-col items-center justify-center shrink-0">
            <span className="text-2xl font-black text-white drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] tabular-nums leading-none">
              {rows.length}
            </span>
            <span className="text-[9px] font-extrabold tracking-wider text-white/95 drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] uppercase mt-1">
              TOTAL LOGS
            </span>
          </div>

          <div className="flex-1 min-w-[200px] grid grid-cols-3 gap-3 text-center">
            <button
              type="button"
              onClick={() =>
                setActionFilter(
                  actionFilter === 'Mounting' ? 'ALL' : 'Mounting'
                )
              }
              className={`rounded-xl p-2.5 border transition-colors cursor-pointer ${
                actionFilter === 'Mounting'
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-[#F3F1FE] border-[#D9D3F9] hover:bg-emerald-50/50'
              }`}
            >
              <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                {stats.mounting}
              </div>
              <div className="text-[10px] font-bold text-slate-600 uppercase">
                Mounting
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setActionFilter(
                  actionFilter === 'Demounting' ? 'ALL' : 'Demounting'
                )
              }
              className={`rounded-xl p-2.5 border transition-colors cursor-pointer ${
                actionFilter === 'Demounting'
                  ? 'bg-amber-50 border-amber-300'
                  : 'bg-[#F3F1FE] border-[#D9D3F9] hover:bg-amber-50/50'
              }`}
            >
              <div className="text-lg font-extrabold text-amber-700 tabular-nums">
                {stats.demounting}
              </div>
              <div className="text-[10px] font-bold text-slate-600 uppercase">
                Demounting
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setActionFilter(actionFilter === 'SCRAP' ? 'ALL' : 'SCRAP')
              }
              className={`rounded-xl p-2.5 border transition-colors cursor-pointer ${
                actionFilter === 'SCRAP'
                  ? 'bg-red-50 border-red-300'
                  : 'bg-[#F3F1FE] border-[#D9D3F9] hover:bg-red-50/50'
              }`}
            >
              <div className="text-lg font-extrabold text-red-600 tabular-nums">
                {stats.scrap}
              </div>
              <div className="text-[10px] font-bold text-slate-600 uppercase">
                Scrap
              </div>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 soft-card p-5 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-sm font-bold text-slate-900">Filter by View</h2>
            <div className="relative">
              <select
                value={actionFilter}
                onChange={(e) =>
                  setActionFilter(
                    e.target.value as
                      | 'ALL'
                      | 'Mounting'
                      | 'Demounting'
                      | 'SCRAP'
                  )
                }
                aria-label="Filter mounting logs"
                className="appearance-none bg-[#EAE6FC] hover:bg-[#5742C6] hover:text-white text-slate-900 text-[10px] font-bold uppercase tracking-wide pl-3 pr-7 py-1.5 rounded-full cursor-pointer focus:outline-none border border-[#C6BDF5]"
              >
                <option value="ALL">ALL EVENTS</option>
                <option value="Mounting">MOUNTING</option>
                <option value="Demounting">DEMOUNTING</option>
                <option value="SCRAP">SCRAP ONLY</option>
              </select>
              <ChevronDown className="w-3 h-3 text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Log mounting, demounting, rotation, and scrap events — matched
            units auto-sync to the Fleet Register with odometer, position, DOT,
            and Receipt &ldquo;A&rdquo; tyre specs.
          </p>
        </div>
      </div>

      {/* Search Bar & Action Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="relative flex-1 min-w-[240px] max-w-xs">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search fleet #, punch #, reason, DOT..."
            className="w-full soft-pill pl-4 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5742C6]"
          />
          <Search className="w-4 h-4 text-[#31208D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onSyncAllToRegister}
            title="Sync all matched mounting & demounting rows into the Fleet Register"
            className="soft-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#38269C]" />
            Sync to Register
          </button>

          {canManageActions && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="soft-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#38269C]" />
              Import
            </button>
          )}

          <button
            type="button"
            onClick={() => exportMountingToCsv(filteredRows)}
            className="soft-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#38269C]" />
            Export CSV
          </button>

          <PrintMenuButton onPrint={onPrint} variant="pill" />

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white glass-purple border border-[#A394E4]/70 rounded-full cursor-pointer transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </button>
        </div>
      </div>

      {/* Rounded White Table matching Register App Color System */}
      <div className="soft-card overflow-clip flex flex-col">
        <div className="px-4 py-2.5 bg-[#F8F7FF] border-b border-[#DCD6FA] flex items-center justify-between gap-2 shrink-0">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
            Tyre Mounting &amp; Demounting &ldquo;B&rdquo; Report
          </h3>
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Showing {filteredRows.length} of {rows.length} entries
          </span>
        </div>

        <TableScrollShell>
          <table className="w-full border-collapse text-xs text-slate-800">
            <thead className="sticky top-0 z-20">
              <tr className="glass-purple-head text-white border-b border-[#3D29A6]/60">
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[60px]">
                  Sr No.
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[94px]">
                  Branch Plant
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Date
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[96px]">
                  Fleet Number
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[106px]">
                  STS Punch no
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[122px]">
                  Mounting / Demounting
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[98px]">
                  Reason
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Odometer (Kms)
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[96px]">
                  Fitment Position
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[116px]">
                  Demounting Tread Depth
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[72px]">
                  DOT
                </th>
                <th className={`${canManageActions ? 'border-r border-slate-400/60' : ''} px-3 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[180px]`}>
                  Remarks (If any)
                </th>
                {canManageActions && (
                  <th className="px-2 py-3 text-center text-[11px] font-extrabold tracking-wide w-[46px]">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={canManageActions ? 13 : 12} className="py-12 px-6 text-center bg-white">
                    <p className="text-sm font-semibold text-slate-700">
                      No mounting or demounting entries match your filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const isEditingAction =
                    editingCell?.id === row.id &&
                    editingCell.field === 'actionType';
                  const isEditingReason =
                    editingCell?.id === row.id &&
                    editingCell.field === 'reason';
                  const isEditingFleet =
                    editingCell?.id === row.id &&
                    editingCell.field === 'fleetNumber';

                  return (
                    <tr
                      key={row.id}
                      className="bg-white hover:bg-[#F9F8FF] transition-colors"
                    >
                      <td className="border-b border-b-slate-200 border-r border-slate-200 px-2 py-2 text-center font-mono font-bold text-slate-900 tabular-nums">
                        {row.srNo}
                      </td>
                      {renderTextCell(
                        row,
                        'branchPlant',
                        row.branchPlant || '—',
                        {
                          mono: true,
                          className:
                            'text-[11px] whitespace-nowrap font-semibold',
                        }
                      )}
                      {renderTextCell(row, 'date', formatTableDate(row.date), {
                        inputType: 'date',
                        className: 'text-[11px] whitespace-nowrap',
                      })}
                      <td
                        onClick={() => {
                          if (!isEditingFleet) startEdit(row, 'fleetNumber');
                        }}
                        title="Click to edit inline"
                        className="border-b border-b-slate-200 border-r border-slate-200 px-2 py-2 text-center cursor-text hover:bg-[#F0EEFE] whitespace-nowrap"
                      >
                        {isEditingFleet ? (
                          <input
                            autoFocus
                            type="text"
                            value={draftVal}
                            onChange={(e) => setDraftVal(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit();
                              if (e.key === 'Escape') cancelEdit();
                            }}
                            className="w-full min-w-[68px] px-1.5 py-0.5 text-center text-xs font-mono bg-white border border-[#5742C6] rounded outline-none"
                          />
                        ) : (
                          <span className="font-mono text-[11px] font-extrabold text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5] px-2 py-0.5 rounded-md inline-block">
                            {row.fleetNumber || '—'}
                          </span>
                        )}
                      </td>
                      {renderTextCell(
                        row,
                        'stsPunchNo',
                        row.stsPunchNo || '—',
                        {
                          mono: true,
                          className:
                            'text-[11px] whitespace-nowrap font-semibold',
                        }
                      )}
                      <td
                        onClick={() => {
                          if (!isEditingAction) startEdit(row, 'actionType');
                        }}
                        title="Click to edit inline"
                        className="border-b border-b-slate-200 border-r border-slate-200 px-2 py-2 text-center cursor-pointer hover:bg-[#F0EEFE] whitespace-nowrap"
                      >
                        {isEditingAction ? (
                          <select
                            autoFocus
                            value={draftVal}
                            onChange={(e) => {
                              const next: MountingActionType =
                                e.target.value === 'Mounting'
                                  ? 'Mounting'
                                  : 'Demounting';
                              onUpdateRow(row.id, { actionType: next });
                              setEditingCell(null);
                            }}
                            onBlur={cancelEdit}
                            className="w-full px-1.5 py-0.5 text-xs bg-white border border-[#5742C6] rounded outline-none"
                          >
                            <option value="Mounting">Mounting</option>
                            <option value="Demounting">Demounting</option>
                          </select>
                        ) : (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full inline-block ${
                              row.actionType === 'Mounting'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-800 border border-slate-200'
                            }`}
                          >
                            {row.actionType}
                          </span>
                        )}
                      </td>
                      <td
                        onClick={() => {
                          if (!isEditingReason) startEdit(row, 'reason');
                        }}
                        title="Click to edit inline"
                        className={`border-b border-b-slate-200 border-r border-slate-200 px-2 py-2 text-center text-[11px] tracking-wide whitespace-nowrap cursor-text ${
                          isEditingReason
                            ? 'bg-white'
                            : getReasonCellClass(row.reason)
                        }`}
                      >
                        {isEditingReason ? (
                          <select
                            autoFocus
                            value={
                              REASON_OPTIONS.includes(draftVal.toUpperCase())
                                ? draftVal.toUpperCase()
                                : 'SCRAP'
                            }
                            onChange={(e) => {
                              onUpdateRow(row.id, { reason: e.target.value });
                              setEditingCell(null);
                            }}
                            onBlur={cancelEdit}
                            className="w-full px-1.5 py-0.5 text-xs bg-white border border-[#5742C6] rounded outline-none"
                          >
                            {REASON_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          row.reason || '—'
                        )}
                      </td>
                      {renderTextCell(
                        row,
                        'odometerKms',
                        row.odometerKms !== null &&
                          row.odometerKms !== undefined
                          ? row.odometerKms.toLocaleString()
                          : '—',
                        {
                          inputType: 'number',
                          mono: true,
                          className:
                            'text-[11px] whitespace-nowrap tabular-nums',
                        }
                      )}
                      {renderTextCell(
                        row,
                        'fitmentPosition',
                        row.fitmentPosition || '—',
                        {
                          mono: true,
                          className:
                            'text-[11px] whitespace-nowrap font-bold text-slate-900',
                        }
                      )}
                      {(() => {
                        const lowTread = isLowTreadString(
                          row.demountingTreadDepth
                        );
                        return renderTextCell(
                          row,
                          'demountingTreadDepth',
                          row.demountingTreadDepth || '—',
                          {
                            mono: true,
                            title: lowTread
                              ? 'Low tread depth (≤ 3.0mm)'
                              : 'Click to edit inline',
                            className: 'text-[11px] whitespace-nowrap font-semibold',
                            valueClassName: lowTread
                              ? 'text-red-600 font-extrabold'
                              : 'text-slate-800',
                          }
                        );
                      })()}
                      {renderTextCell(row, 'dot', row.dot || '—', {
                        mono: true,
                        className: 'text-[11px] whitespace-nowrap tabular-nums',
                      })}
                      {renderTextCell(row, 'remarks', row.remarks || '—', {
                        className: 'text-[11px] text-slate-600',
                      })}
                      {canManageActions && (
                        <td className="border-b border-b-slate-200 px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => onDeleteRow(row.id)}
                            title={`Delete row #${row.srNo}`}
                            aria-label={`Delete mounting log ${row.srNo}`}
                            className="p-1 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableScrollShell>
      </div>

      {/* Add Mounting / Demounting Entry Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90dvh] flex flex-col bg-white border border-[#DCD6FA] rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-[#F8F7FF] border-b border-[#DCD6FA] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Add Mounting / Demounting Entry
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Report &ldquo;B&rdquo; — Vehicle Tyre Change Log
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitNew}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto matrix-scroll flex-1 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Branch Plant
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.branchPlant}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, branchPlant: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Date
                  </label>
                  <input
                    required
                    type="date"
                    value={newDraft.date}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, date: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Fleet Number
                  </label>
                  <input
                    required
                    type="text"
                    list="mount-fleet-unit-options"
                    value={newDraft.fleetNumber}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, fleetNumber: e.target.value })
                    }
                    placeholder="VT-699"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                  <datalist id="mount-fleet-unit-options">
                    {fleetUnitNumbers.map((unitNo) => (
                      <option key={unitNo} value={unitNo} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    STS Punch no
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.stsPunchNo}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, stsPunchNo: e.target.value })
                    }
                    placeholder="STS261841"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Action
                  </label>
                  <select
                    value={newDraft.actionType}
                    onChange={(e) =>
                      setNewDraft({
                        ...newDraft,
                        actionType: e.target.value as MountingActionType,
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  >
                    <option value="Demounting">Demounting</option>
                    <option value="Mounting">Mounting</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Reason
                  </label>
                  <select
                    value={newDraft.reason}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, reason: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  >
                    {REASON_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Odometer (Kms)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newOdometerStr}
                    onChange={(e) => setNewOdometerStr(e.target.value)}
                    placeholder="338393"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Fitment Position
                  </label>
                  <input
                    type="text"
                    list="mount-fitment-position-options"
                    value={newDraft.fitmentPosition}
                    onChange={(e) =>
                      setNewDraft({
                        ...newDraft,
                        fitmentPosition: e.target.value,
                      })
                    }
                    placeholder="FLH / 1-L1 / SPARE"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                  <datalist id="mount-fitment-position-options">
                    {[
                      'FLH',
                      'FRH',
                      'RLH',
                      'RRH',
                      '1-L1',
                      '1-R1',
                      '2-L1',
                      '2-L2',
                      '2-R1',
                      '2-R2',
                      '3-L1',
                      '3-L2',
                      '3-R1',
                      '3-R2',
                      'SPARE',
                      'SP1',
                      'SP2',
                    ].map((code) => (
                      <option key={code} value={code} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Demounting Tread Depth
                  </label>
                  <input
                    type="text"
                    value={newDraft.demountingTreadDepth}
                    onChange={(e) =>
                      setNewDraft({
                        ...newDraft,
                        demountingTreadDepth: e.target.value,
                      })
                    }
                    placeholder="e.g. 3 | 3"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    DOT
                  </label>
                  <input
                    type="text"
                    value={newDraft.dot}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, dot: e.target.value })
                    }
                    placeholder="1826"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Remarks (If any)
                  </label>
                  <input
                    type="text"
                    value={newDraft.remarks}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, remarks: e.target.value })
                    }
                    placeholder="e.g. WARN OUT 16937861"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
              </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3 border-t border-[#DCD6FA] bg-[#F8F7FF] shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-[#5742C6] border border-[#422EB4] rounded-lg hover:bg-[#4A35BC] cursor-pointer"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Spreadsheet Modal (supports dual-sheet Report A & B workbooks) */}
      {canManageActions && showImportModal && (
        <ImportReportModal
          activeReport="mounting"
          existingInventoryPunchNumbers={existingInventoryPunchNumbers}
          existingInventoryCount={existingInventoryCount}
          existingMountingCount={rows.length}
          onImportBoth={onImportBoth}
          onClose={() => setShowImportModal(false)}
        />
      )}
    </div>
  );
};
