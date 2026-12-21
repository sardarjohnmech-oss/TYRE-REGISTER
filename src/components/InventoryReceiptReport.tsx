import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Download,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { NewTyreReceiptRow } from '../types/fleet';
import {
  InventoryDraft,
  MountingDraft,
  normalizePunchNumber,
} from '../utils/reportImport';
import { formatTableDate } from '../utils/tyreUtils';
import { ImportMode, ImportReportModal } from './ImportReportModal';
import { PrintMenuButton, PrintOrientation } from './PrintMenuButton';
import { TableScrollShell } from './TableScrollShell';

interface InventoryReceiptReportProps {
  rows: NewTyreReceiptRow[];
  existingMountingCount: number;
  onAddRow: (row: InventoryDraft) => void;
  onUpdateRow: (id: string, patch: Partial<NewTyreReceiptRow>) => void;
  onDeleteRow: (id: string) => void;
  onImportBoth: (
    inventoryRows: InventoryDraft[],
    mountingRows: MountingDraft[],
    mode: ImportMode
  ) => void;
  onPrint: (orientation: PrintOrientation) => void;
  canManageActions?: boolean;
}

type EditableReceiptField = keyof Omit<NewTyreReceiptRow, 'id' | 'srNo'>;

function exportReceiptsToCsv(rows: NewTyreReceiptRow[]): void {
  const headers = [
    'Sr No',
    'Branch Plant',
    'Receipt Date',
    'Part No (3rd Item Number)',
    'DOT',
    'STS Punch no',
    'Manufacturer',
    'Mfg Serial No',
    'Tyre Size',
    'Tyre Pattern',
    'Unit Cost',
    'Original Tread Depth',
    'Remarks (If any)',
  ];
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const body = rows.map((r) =>
    [
      r.srNo,
      r.branchPlant,
      formatTableDate(r.receiptDate),
      r.partNo,
      r.dot,
      r.stsPunchNo,
      r.manufacturer,
      r.mfgSerialNo,
      r.tyreSize,
      r.tyrePattern,
      r.unitCost,
      r.originalTreadDepth,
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
  a.download = `new-tyre-receipt-report-a-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const EMPTY_DRAFT: Omit<NewTyreReceiptRow, 'id' | 'srNo'> = {
  branchPlant: 'PLS00015',
  receiptDate: new Date().toISOString().slice(0, 10),
  partNo: '',
  dot: '',
  stsPunchNo: '',
  manufacturer: 'BRIDGESTONE',
  mfgSerialNo: '',
  tyreSize: '',
  tyrePattern: '',
  unitCost: '',
  originalTreadDepth: '',
  remarks: '',
};

export const InventoryReceiptReport: React.FC<InventoryReceiptReportProps> = ({
  rows,
  existingMountingCount,
  onAddRow,
  onUpdateRow,
  onDeleteRow,
  onImportBoth,
  onPrint,
  canManageActions = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [manufacturerFilter, setManufacturerFilter] = useState<string>('ALL');
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: EditableReceiptField;
  } | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [newDraft, setNewDraft] = useState(EMPTY_DRAFT);
  const [addError, setAddError] = useState('');
  const [editError, setEditError] = useState('');
  const [invalidPunchRowId, setInvalidPunchRowId] = useState<string | null>(
    null
  );

  const manufacturers = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.manufacturer.trim()) set.add(r.manufacturer.trim().toUpperCase());
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (
        manufacturerFilter !== 'ALL' &&
        r.manufacturer.trim().toUpperCase() !== manufacturerFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.srNo).includes(q) ||
        r.branchPlant.toLowerCase().includes(q) ||
        r.partNo.toLowerCase().includes(q) ||
        r.dot.toLowerCase().includes(q) ||
        r.stsPunchNo.toLowerCase().includes(q) ||
        r.manufacturer.toLowerCase().includes(q) ||
        r.tyreSize.toLowerCase().includes(q) ||
        r.tyrePattern.toLowerCase().includes(q) ||
        r.mfgSerialNo.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, manufacturerFilter]);

  const brandSummary = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      const key = r.manufacturer.trim().toUpperCase() || 'OTHER';
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const uniqueSizesCount = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.tyreSize.trim()) s.add(r.tyreSize.trim().toUpperCase());
    });
    return s.size;
  }, [rows]);

  const startEdit = (row: NewTyreReceiptRow, field: EditableReceiptField) => {
    setEditingCell({ id: row.id, field });
    setDraftVal(row[field] ?? '');
  };

  const commitEdit = () => {
    if (!editingCell) return;
    const { id, field } = editingCell;
    const val =
      field === 'stsPunchNo' ||
      field === 'manufacturer' ||
      field === 'branchPlant' ||
      field === 'tyrePattern' ||
      field === 'partNo' ||
      field === 'tyreSize' ||
      field === 'mfgSerialNo'
        ? draftVal.trim().toUpperCase()
        : draftVal.trim();

    if (field === 'stsPunchNo' && val) {
      const normalized = normalizePunchNumber(val);
      const exists = rows.some(
        (r) => r.id !== id && normalizePunchNumber(r.stsPunchNo) === normalized
      );
      if (exists) {
        setEditError(
          `Duplicate punch number "${normalized}" is not allowed in the Receipt table.`
        );
        setInvalidPunchRowId(id);
        setEditingCell(null);
        setDraftVal('');
        return;
      }
    }

    setEditError('');
    setInvalidPunchRowId((prev) => (prev === id ? null : prev));
    onUpdateRow(id, { [field]: val });
    setEditingCell(null);
    setDraftVal('');
  };

  const cancelEdit = () => {
    setEditingCell(null);
    setDraftVal('');
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const punchKey = normalizePunchNumber(newDraft.stsPunchNo);
    if (
      punchKey &&
      rows.some((r) => normalizePunchNumber(r.stsPunchNo) === punchKey)
    ) {
      setAddError(
        `Punch number "${punchKey}" already exists in the Receipt table.`
      );
      return;
    }
    setAddError('');
    onAddRow({
      ...newDraft,
      branchPlant: newDraft.branchPlant.trim().toUpperCase() || 'PLS00015',
      partNo: newDraft.partNo.trim().toUpperCase(),
      stsPunchNo: punchKey,
      manufacturer: newDraft.manufacturer.trim().toUpperCase(),
      mfgSerialNo: newDraft.mfgSerialNo.trim().toUpperCase(),
      tyreSize: newDraft.tyreSize.trim().toUpperCase(),
      tyrePattern: newDraft.tyrePattern.trim().toUpperCase(),
      dot: newDraft.dot.trim(),
      unitCost: newDraft.unitCost.trim(),
      originalTreadDepth: newDraft.originalTreadDepth.trim(),
      remarks: newDraft.remarks.trim(),
    });
    setNewDraft({
      ...EMPTY_DRAFT,
      branchPlant: newDraft.branchPlant || 'PLS00015',
    });
    setShowAddModal(false);
  };

  const renderEditableCell = (
    row: NewTyreReceiptRow,
    field: EditableReceiptField,
    display: React.ReactNode,
    opts?: { inputType?: 'text' | 'date'; mono?: boolean; className?: string }
  ) => {
    const isEditing =
      editingCell?.id === row.id && editingCell.field === field;
    const isEmpty = !row[field];
    return (
      <td
        onClick={() => {
          if (!isEditing) startEdit(row, field);
        }}
        title="Click to edit inline"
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
            className={`w-full min-w-[70px] px-1.5 py-0.5 text-center text-xs bg-white border border-[#5742C6] rounded outline-none ${
              opts?.mono ? 'font-mono' : ''
            }`}
          />
        ) : (
          <span className={isEmpty ? 'text-slate-300' : 'text-slate-800'}>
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
          <PackagePlus className="w-3.5 h-3.5 text-[#38269C]" />
          <span>New Tyre Receipt · Inventory Input &ldquo;A&rdquo; Report</span>
        </div>
        <div className="text-xs text-slate-500 font-medium hidden sm:flex items-center gap-2">
          <span>Report &ldquo;A&rdquo;</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit inline</span>
        </div>
      </div>

      {/* Top Summary Row matching app card aesthetic */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 soft-card p-5 flex items-center gap-5">
          <div className="w-20 h-20 rounded-[18px] glass-purple border border-[#A394E4]/70 flex flex-col items-center justify-center shrink-0">
            <span className="text-2xl font-black text-white drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] tabular-nums leading-none">
              {rows.length}
            </span>
            <span className="text-[9px] font-extrabold tracking-wider text-white/95 drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] uppercase mt-1">
              RECEIPTS
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-bold text-slate-900">
                Inventory Input &ldquo;A&rdquo; Breakdown
              </h2>
              <span className="text-[11px] font-semibold text-[#2C1C80] bg-[#EAE6FC] border border-[#C6BDF5] px-2.5 py-0.5 rounded-full">
                {uniqueSizesCount} Tyre Sizes
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {brandSummary.map(([brand, count]) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() =>
                    setManufacturerFilter(
                      manufacturerFilter === brand ? 'ALL' : brand
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                    manufacturerFilter === brand
                      ? 'bg-[#5742C6] text-white border-[#5742C6]'
                      : 'bg-[#F3F1FE] text-slate-700 border-[#D9D3F9] hover:bg-[#EAE6FC]'
                  }`}
                >
                  <span>{brand}</span>
                  <span className="font-mono tabular-nums text-slate-950 bg-white/80 px-1.5 py-0.2 rounded-full">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 soft-card p-5 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-sm font-bold text-slate-900">
              Filter by Manufacturer
            </h2>
            <div className="relative">
              <select
                value={manufacturerFilter}
                onChange={(e) => setManufacturerFilter(e.target.value)}
                aria-label="Filter receipts by manufacturer"
                className="appearance-none bg-[#EAE6FC] hover:bg-[#5742C6] hover:text-white text-slate-900 text-[10px] font-bold uppercase tracking-wide pl-3 pr-7 py-1.5 rounded-full cursor-pointer focus:outline-none border border-[#C6BDF5]"
              >
                {manufacturers.map((m) => (
                  <option key={m} value={m}>
                    {m === 'ALL' ? 'ALL BRANDS' : m}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Track new tyre arrivals by branch plant, DOT code, STS punch number,
            manufacturer, pattern, cost, and original tread depth.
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
            placeholder="Search punch #, size, DOT, brand..."
            className="w-full soft-pill pl-4 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5742C6]"
          />
          <Search className="w-4 h-4 text-[#31208D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            onClick={() => exportReceiptsToCsv(filteredRows)}
            className="soft-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#38269C]" />
            Export CSV
          </button>

          <PrintMenuButton onPrint={onPrint} variant="pill" />

          <button
            type="button"
            onClick={() => {
              setAddError('');
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white glass-purple border border-[#A394E4]/70 rounded-full cursor-pointer transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Receipt
          </button>
        </div>
      </div>

      {/* Duplicate Punch Inline Edit Warning */}
      {editError && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{editError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditError('');
              setInvalidPunchRowId(null);
            }}
            className="text-red-600 hover:text-red-900 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Rounded White Table matching Register App Color System */}
      <div className="soft-card overflow-clip flex flex-col">
        <div className="px-4 py-2.5 bg-[#F8F7FF] border-b border-[#DCD6FA] flex items-center justify-between gap-2 shrink-0">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
            New Tyre Receipt (Inventory Input &ldquo;A&rdquo; Report)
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
                  Sr No
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[96px]">
                  Branch Plant
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Receipt Date
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[138px]">
                  Part No (3rd Item #)
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap w-[72px]">
                  DOT
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[106px]">
                  STS Punch no
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[116px]">
                  Manufacturer
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Mfg Serial No
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[104px]">
                  Tyre Size
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[90px]">
                  Tyre Pattern
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[84px]">
                  Unit Cost
                </th>
                <th className="border-r border-slate-400/60 px-2.5 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[118px]">
                  Original Tread Depth
                </th>
                <th className={`${canManageActions ? 'border-r border-slate-400/60' : ''} px-3 py-3 text-center text-[11px] font-extrabold tracking-wide whitespace-nowrap min-w-[160px]`}>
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
                  <td colSpan={canManageActions ? 14 : 13} className="py-12 px-6 text-center bg-white">
                    <p className="text-sm font-semibold text-slate-700">
                      No receipt entries match your filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    className="bg-white hover:bg-[#F9F8FF] transition-colors"
                  >
                    <td className="border-b border-b-slate-200 border-r border-slate-200 px-2 py-2 text-center font-mono font-bold text-slate-900 tabular-nums">
                      {row.srNo}
                    </td>
                    {renderEditableCell(row, 'branchPlant', row.branchPlant || '—', {
                      mono: true,
                      className: 'text-[11px] whitespace-nowrap font-semibold',
                    })}
                    {renderEditableCell(
                      row,
                      'receiptDate',
                      formatTableDate(row.receiptDate),
                      {
                        inputType: 'date',
                        className: 'text-[11px] whitespace-nowrap',
                      }
                    )}
                    {renderEditableCell(row, 'partNo', row.partNo || '—', {
                      mono: true,
                      className: 'text-[11px] whitespace-nowrap font-semibold',
                    })}
                    {renderEditableCell(row, 'dot', row.dot || '—', {
                      mono: true,
                      className: 'text-[11px] whitespace-nowrap tabular-nums',
                    })}
                    {(() => {
                      const isEditingPunch =
                        editingCell?.id === row.id &&
                        editingCell.field === 'stsPunchNo';
                      const normalizedDraft = normalizePunchNumber(draftVal);
                      const isLiveDup =
                        isEditingPunch &&
                        normalizedDraft !== '' &&
                        rows.some(
                          (r) =>
                            r.id !== row.id &&
                            normalizePunchNumber(r.stsPunchNo) ===
                              normalizedDraft
                        );
                      const isInvalid =
                        !isEditingPunch && invalidPunchRowId === row.id;
                      const showRed = isLiveDup || isInvalid;
                      return (
                        <td
                          onClick={() => {
                            if (!isEditingPunch) {
                              startEdit(row, 'stsPunchNo');
                            }
                          }}
                          title={
                            showRed
                              ? 'Duplicate punch number — click to change'
                              : 'Click to edit inline'
                          }
                          className={`border-b border-b-slate-200 border-r border-slate-200 px-2 py-2 text-center cursor-text whitespace-nowrap transition-colors ${
                            showRed
                              ? 'bg-red-100 ring-2 ring-inset ring-red-400'
                              : 'hover:bg-[#F0EEFE]'
                          }`}
                        >
                          {isEditingPunch ? (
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
                              className={`w-full min-w-[82px] px-1.5 py-0.5 text-center text-xs font-mono rounded outline-none border ${
                                isLiveDup
                                  ? 'bg-red-100 border-red-500 text-red-900 font-bold'
                                  : 'bg-white border-[#5742C6]'
                              }`}
                            />
                          ) : (
                            <span
                              className={`font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md inline-block ${
                                isInvalid
                                  ? 'bg-red-200/80 text-red-900'
                                  : 'text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5]'
                              }`}
                            >
                              {row.stsPunchNo || '—'}
                            </span>
                          )}
                        </td>
                      );
                    })()}
                    {renderEditableCell(
                      row,
                      'manufacturer',
                      row.manufacturer || '—',
                      { className: 'text-[11px] whitespace-nowrap font-semibold' }
                    )}
                    {renderEditableCell(
                      row,
                      'mfgSerialNo',
                      row.mfgSerialNo || '—',
                      { mono: true, className: 'text-[11px] whitespace-nowrap' }
                    )}
                    {renderEditableCell(row, 'tyreSize', row.tyreSize || '—', {
                      mono: true,
                      className: 'text-[11px] whitespace-nowrap',
                    })}
                    {renderEditableCell(
                      row,
                      'tyrePattern',
                      row.tyrePattern || '—',
                      { mono: true, className: 'text-[11px] whitespace-nowrap' }
                    )}
                    {renderEditableCell(row, 'unitCost', row.unitCost || '—', {
                      mono: true,
                      className: 'text-[11px] whitespace-nowrap tabular-nums',
                    })}
                    {renderEditableCell(
                      row,
                      'originalTreadDepth',
                      row.originalTreadDepth || '—',
                      { mono: true, className: 'text-[11px] whitespace-nowrap' }
                    )}
                    {renderEditableCell(row, 'remarks', row.remarks || '—', {
                      className: 'text-[11px] text-slate-600',
                    })}
                    {canManageActions && (
                      <td className="border-b border-b-slate-200 px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteRow(row.id)}
                          title={`Delete row #${row.srNo}`}
                          aria-label={`Delete receipt ${row.srNo}`}
                          className="p-1 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableScrollShell>
      </div>

      {/* Add Receipt Modal */}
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
                  Add New Tyre Receipt
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Inventory Input &ldquo;A&rdquo; Report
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
              {addError && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{addError}</span>
                </div>
              )}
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
                    placeholder="PLS00015"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Receipt Date
                  </label>
                  <input
                    required
                    type="date"
                    value={newDraft.receiptDate}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, receiptDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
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
                    placeholder="STS262502"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Part No (3rd Item #)
                  </label>
                  <input
                    type="text"
                    value={newDraft.partNo}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, partNo: e.target.value })
                    }
                    placeholder="295/80R22.5"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Tyre Size
                  </label>
                  <input
                    type="text"
                    value={newDraft.tyreSize}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, tyreSize: e.target.value })
                    }
                    placeholder="295/80R22.5"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                    placeholder="2426"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Manufacturer
                  </label>
                  <input
                    type="text"
                    value={newDraft.manufacturer}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, manufacturer: e.target.value })
                    }
                    placeholder="BRIDGESTONE"
                    className="w-full px-3 py-2 text-xs uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Tyre Pattern
                  </label>
                  <input
                    type="text"
                    value={newDraft.tyrePattern}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, tyrePattern: e.target.value })
                    }
                    placeholder="M840"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Mfg Serial No
                  </label>
                  <input
                    type="text"
                    value={newDraft.mfgSerialNo}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, mfgSerialNo: e.target.value })
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Unit Cost
                  </label>
                  <input
                    type="text"
                    value={newDraft.unitCost}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, unitCost: e.target.value })
                    }
                    placeholder="e.g. 950"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Original Tread Depth
                  </label>
                  <input
                    type="text"
                    value={newDraft.originalTreadDepth}
                    onChange={(e) =>
                      setNewDraft({
                        ...newDraft,
                        originalTreadDepth: e.target.value,
                      })
                    }
                    placeholder="e.g. 16 | 16"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Remarks
                  </label>
                  <input
                    type="text"
                    value={newDraft.remarks}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, remarks: e.target.value })
                    }
                    placeholder="Optional notes"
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
                  Save Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Spreadsheet Modal (supports dual-sheet Report A & B workbooks) */}
      {canManageActions && showImportModal && (
        <ImportReportModal
          activeReport="inventory"
          existingInventoryPunchNumbers={rows.map((r) => r.stsPunchNo)}
          existingInventoryCount={rows.length}
          existingMountingCount={existingMountingCount}
          onImportBoth={onImportBoth}
          onClose={() => setShowImportModal(false)}
        />
      )}
    </div>
  );
};
