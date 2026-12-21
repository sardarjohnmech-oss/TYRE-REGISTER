import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ChevronDown,
  ClipboardList,
  Download,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { OrderReceiptRow } from '../types/fleet';
import { normalizePunchNumber } from '../utils/reportImport';
import { formatTableDate } from '../utils/tyreUtils';
import { PrintMenuButton, PrintOrientation } from './PrintMenuButton';
import { TableScrollShell } from './TableScrollShell';

export type OrderReceiptDraft = Omit<OrderReceiptRow, 'id'>;

interface OrderReceiptReportProps {
  rows: OrderReceiptRow[];
  mountedPunchNumbers: string[];
  onAddRow: (row: OrderReceiptDraft) => void;
  onUpdateRow: (id: string, patch: Partial<OrderReceiptRow>) => void;
  onDeleteRow: (id: string) => void;
  onImportRows: (
    rows: OrderReceiptDraft[],
    mode: 'append' | 'replace',
    skippedDuplicates: number
  ) => void;
  onPrint: (orientation: PrintOrientation) => void;
  canManageActions?: boolean;
}

type EditableOrderField = keyof OrderReceiptDraft;

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  sept: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function parseOrderDate(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const raw = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const dmyAlpha = raw.match(/^(\d{1,2})[-\s/]([A-Za-z]+)[-\s/](\d{2,4})$/);
  if (dmyAlpha) {
    const day = dmyAlpha[1].padStart(2, '0');
    const mon = MONTH_MAP[dmyAlpha[2].toLowerCase()];
    const yr = dmyAlpha[3].length === 2 ? `20${dmyAlpha[3]}` : dmyAlpha[3];
    if (mon) return `${yr}-${mon}-${day}`;
  }

  const dmyNumeric = raw.match(/^(\d{1,2})[-\s/](\d{1,2})[-\s/](\d{2,4})$/);
  if (dmyNumeric) {
    const day = dmyNumeric[1].padStart(2, '0');
    const mon = dmyNumeric[2].padStart(2, '0');
    const yr =
      dmyNumeric[3].length === 2 ? `20${dmyNumeric[3]}` : dmyNumeric[3];
    return `${yr}-${mon}-${day}`;
  }
  return raw;
}

function normKey(v: unknown): string {
  return String(v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseOrderWorkbook(buffer: ArrayBuffer): OrderReceiptDraft[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const sheet = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });
  if (matrix.length === 0) return [];

  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const rowText = (matrix[i] ?? []).map(normKey).join(' ');
    if (
      rowText.includes('punch') &&
      (rowText.includes('op no') ||
        rowText.includes('purchase') ||
        rowText.includes('lpo') ||
        rowText.includes('fleet'))
    ) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) headerIdx = 0;

  const headers = (matrix[headerIdx] ?? []).map(normKey);
  const findCol = (matchers: string[]) =>
    headers.findIndex((h) => matchers.some((m) => h.includes(m)));

  const colPunch = findCol(['punch']);
  const colSize = findCol(['size']);
  const colDate = findCol(['purchase date', 'date']);
  const colBranch = findCol(['lpo', 'branch', 'location']);
  const colOpNo = findCol(['op no', 'order no', 'po no']);
  const colOpFleet = findCol(['op fleet', 'fleet']);
  const colMake = findCol(['make', 'manufacturer', 'brand']);
  const colPattern = findCol(['pattern']);
  const colDot = findCol(['dot']);

  const parsed: OrderReceiptDraft[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const punch = colPunch >= 0 ? normalizePunchNumber(String(row[colPunch] ?? '')) : '';
    const opNo = colOpNo >= 0 ? String(row[colOpNo] ?? '').trim() : '';
    const size = colSize >= 0 ? String(row[colSize] ?? '').trim().toUpperCase() : '';
    if (!punch && !opNo && !size) continue;

    parsed.push({
      tyrePunchNo: punch,
      tyreSize: size,
      purchaseDate: colDate >= 0 ? parseOrderDate(row[colDate]) : '',
      lpoBranchLocation:
        colBranch >= 0 ? String(row[colBranch] ?? '').trim().toUpperCase() : '',
      opNo,
      opFleet:
        colOpFleet >= 0 ? String(row[colOpFleet] ?? '').trim().toUpperCase() : '',
      make: colMake >= 0 ? String(row[colMake] ?? '').trim().toUpperCase() : '',
      pattern:
        colPattern >= 0 ? String(row[colPattern] ?? '').trim().toUpperCase() : '',
      dotCode: colDot >= 0 ? String(row[colDot] ?? '').trim().toUpperCase() : '',
    });
  }
  return parsed;
}

function exportOrderReceiptsToCsv(rows: OrderReceiptRow[]): void {
  const headers = [
    'TYRE PUNCH NO',
    'TYRE SIZE',
    'PURCHASE DATE',
    'LPO BRANCH LOCATION',
    'OP NO',
    'OP FLEET',
    'MAKE',
    'PATTERN',
    'DOT CODE',
  ];
  const esc = (v: string) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const body = rows.map((r) =>
    [
      r.tyrePunchNo,
      r.tyreSize,
      formatTableDate(r.purchaseDate),
      r.lpoBranchLocation,
      r.opNo,
      r.opFleet,
      r.make,
      r.pattern,
      r.dotCode,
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
  a.download = `new-tyre-order-receipt-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const EMPTY_DRAFT: OrderReceiptDraft = {
  tyrePunchNo: '',
  tyreSize: '',
  purchaseDate: new Date().toISOString().slice(0, 10),
  lpoBranchLocation: 'PLS00015',
  opNo: '',
  opFleet: '',
  make: 'BRIDGESTONE',
  pattern: '',
  dotCode: '',
};

export const OrderReceiptReport: React.FC<OrderReceiptReportProps> = ({
  rows,
  mountedPunchNumbers,
  onAddRow,
  onUpdateRow,
  onDeleteRow,
  onImportRows,
  onPrint,
  canManageActions = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [makeFilter, setMakeFilter] = useState('ALL');
  const [fleetFilter, setFleetFilter] = useState('ALL');
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: EditableOrderField;
  } | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDraft, setNewDraft] = useState<OrderReceiptDraft>(EMPTY_DRAFT);
  const [addError, setAddError] = useState('');
  const [editError, setEditError] = useState('');
  const [invalidPunchRowId, setInvalidPunchRowId] = useState<string | null>(
    null
  );
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [parsedImportRows, setParsedImportRows] = useState<OrderReceiptDraft[]>(
    []
  );
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const makes = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.make.trim()) s.add(r.make.trim().toUpperCase());
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [rows]);

  const fleets = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.opFleet.trim()) s.add(r.opFleet.trim().toUpperCase());
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [rows]);

  const makeSummary = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      const key = r.make.trim().toUpperCase() || 'OTHER';
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const uniqueOpCount = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.opNo.trim()) s.add(r.opNo.trim());
    });
    return s.size;
  }, [rows]);

  const uniqueFleetCount = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.opFleet.trim()) s.add(r.opFleet.trim().toUpperCase());
    });
    return s.size;
  }, [rows]);

  const mountedSet = useMemo(() => {
    const s = new Set<string>();
    mountedPunchNumbers.forEach((p) => {
      const key = normalizePunchNumber(p);
      if (key) s.add(key);
    });
    return s;
  }, [mountedPunchNumbers]);

  const mountedCount = useMemo(() => {
    return rows.filter((r) => {
      const key = normalizePunchNumber(r.tyrePunchNo);
      return Boolean(key && mountedSet.has(key));
    }).length;
  }, [rows, mountedSet]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (makeFilter !== 'ALL' && r.make.trim().toUpperCase() !== makeFilter) {
        return false;
      }
      if (
        fleetFilter !== 'ALL' &&
        r.opFleet.trim().toUpperCase() !== fleetFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.tyrePunchNo.toLowerCase().includes(q) ||
        r.tyreSize.toLowerCase().includes(q) ||
        r.purchaseDate.toLowerCase().includes(q) ||
        formatTableDate(r.purchaseDate).toLowerCase().includes(q) ||
        r.lpoBranchLocation.toLowerCase().includes(q) ||
        r.opNo.toLowerCase().includes(q) ||
        r.opFleet.toLowerCase().includes(q) ||
        r.make.toLowerCase().includes(q) ||
        r.pattern.toLowerCase().includes(q) ||
        r.dotCode.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, makeFilter, fleetFilter]);

  const startEdit = (row: OrderReceiptRow, field: EditableOrderField) => {
    setEditingCell({ id: row.id, field });
    setDraftVal(row[field] ?? '');
  };

  const commitEdit = () => {
    if (!editingCell) return;
    const { id, field } = editingCell;
    const val =
      field === 'purchaseDate' || field === 'opNo'
        ? draftVal.trim()
        : draftVal.trim().toUpperCase();

    if (field === 'tyrePunchNo' && val) {
      const normalized = normalizePunchNumber(val);
      const exists = rows.some(
        (r) => r.id !== id && normalizePunchNumber(r.tyrePunchNo) === normalized
      );
      if (exists) {
        setEditError(
          `Duplicate punch number "${normalized}" is not allowed in the Order Receipt table.`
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
    const punchKey = normalizePunchNumber(newDraft.tyrePunchNo);
    if (
      punchKey &&
      rows.some((r) => normalizePunchNumber(r.tyrePunchNo) === punchKey)
    ) {
      setAddError(
        `Punch number "${punchKey}" already exists in the Order Receipt table.`
      );
      return;
    }
    setAddError('');
    onAddRow({
      tyrePunchNo: punchKey,
      tyreSize: newDraft.tyreSize.trim().toUpperCase(),
      purchaseDate: newDraft.purchaseDate.trim(),
      lpoBranchLocation:
        newDraft.lpoBranchLocation.trim().toUpperCase() || 'PLS00015',
      opNo: newDraft.opNo.trim(),
      opFleet: newDraft.opFleet.trim().toUpperCase(),
      make: newDraft.make.trim().toUpperCase(),
      pattern: newDraft.pattern.trim().toUpperCase(),
      dotCode: newDraft.dotCode.trim().toUpperCase(),
    });
    setNewDraft({
      ...EMPTY_DRAFT,
      lpoBranchLocation: newDraft.lpoBranchLocation || 'PLS00015',
    });
    setShowAddModal(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseOrderWorkbook(buffer);
      if (parsed.length === 0) {
        setImportError(
          'No valid order receipt rows found. Check the column headers and try again.'
        );
        setParsedImportRows([]);
      } else {
        setParsedImportRows(parsed);
      }
    } catch {
      setImportError('Could not read file. Please upload a valid Excel or CSV file.');
      setParsedImportRows([]);
    }
  };

  const handleConfirmImport = () => {
    if (parsedImportRows.length === 0) return;
    const seen =
      importMode === 'append'
        ? new Set(
            rows.map((r) => normalizePunchNumber(r.tyrePunchNo)).filter(Boolean)
          )
        : new Set<string>();
    const unique: OrderReceiptDraft[] = [];
    let skipped = 0;

    for (const r of parsedImportRows) {
      const key = normalizePunchNumber(r.tyrePunchNo);
      if (key) {
        if (seen.has(key)) {
          skipped += 1;
          continue;
        }
        seen.add(key);
      }
      unique.push({ ...r, tyrePunchNo: key });
    }

    onImportRows(unique, importMode, skipped);
    setShowImportModal(false);
    setParsedImportRows([]);
    setImportFileName('');
    setImportError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const renderEditableCell = (
    row: OrderReceiptRow,
    field: EditableOrderField,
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
        className={`border-b border-b-slate-200 border-r border-slate-200 px-3 py-2 text-center cursor-text hover:bg-[#F0EEFE] transition-colors whitespace-nowrap ${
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
            className={`w-full min-w-[78px] px-1.5 py-0.5 text-center text-xs bg-white border border-[#5742C6] rounded outline-none ${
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
          <ClipboardList className="w-3.5 h-3.5 text-[#38269C]" />
          <span>New Tyre Order Receipt</span>
        </div>
        <div className="text-xs text-slate-500 font-medium hidden sm:flex items-center gap-2">
          <span>Purchase Orders &amp; LPO</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit inline</span>
        </div>
      </div>

      {/* Summary Row matching app aesthetic */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 soft-card p-5 flex items-center gap-5">
          <div className="w-20 h-20 rounded-[18px] glass-purple border border-[#A394E4]/70 flex flex-col items-center justify-center shrink-0">
            <span className="text-2xl font-black text-white drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] tabular-nums leading-none">
              {rows.length}
            </span>
            <span className="text-[9px] font-extrabold tracking-wider text-white/95 drop-shadow-[0_1px_2px_rgba(29,16,104,0.45)] uppercase mt-1">
              ORDERS
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-bold text-slate-900">
                Order Receipt Breakdown
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#2C1C80] bg-[#EAE6FC] border border-[#C6BDF5] px-2.5 py-0.5 rounded-full">
                  {uniqueOpCount} OP Nos
                </span>
                <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                  {uniqueFleetCount} Fleets
                </span>
                <span
                  title="Order rows automatically highlighted in light green when mounted in Mount / Issue B"
                  className="text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full"
                >
                  {mountedCount} Mounted
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {makeSummary.map(([make, count]) => (
                <button
                  key={make}
                  type="button"
                  onClick={() =>
                    setMakeFilter(makeFilter === make ? 'ALL' : make)
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                    makeFilter === make
                      ? 'bg-[#5742C6] text-white border-[#5742C6]'
                      : 'bg-[#F3F1FE] text-slate-700 border-[#D9D3F9] hover:bg-[#EAE6FC]'
                  }`}
                >
                  <span>{make}</span>
                  <span className="font-mono tabular-nums text-slate-950 bg-white/80 px-1.5 py-0.2 rounded-full">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 soft-card p-5 flex flex-col justify-center gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Filter by Make &amp; Fleet
            </h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <select
                  value={makeFilter}
                  onChange={(e) => setMakeFilter(e.target.value)}
                  aria-label="Filter order receipts by make"
                  className="appearance-none bg-[#EAE6FC] hover:bg-[#5742C6] hover:text-white text-slate-900 text-[10px] font-bold uppercase tracking-wide pl-3 pr-7 py-1.5 rounded-full cursor-pointer focus:outline-none border border-[#C6BDF5]"
                >
                  {makes.map((m) => (
                    <option key={m} value={m}>
                      {m === 'ALL' ? 'ALL MAKES' : m}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  value={fleetFilter}
                  onChange={(e) => setFleetFilter(e.target.value)}
                  aria-label="Filter order receipts by OP fleet"
                  className="appearance-none bg-[#EAE6FC] hover:bg-[#5742C6] hover:text-white text-slate-900 text-[10px] font-bold uppercase tracking-wide pl-3 pr-7 py-1.5 rounded-full cursor-pointer focus:outline-none border border-[#C6BDF5]"
                >
                  {fleets.map((f) => (
                    <option key={f} value={f}>
                      {f === 'ALL' ? 'ALL FLEETS' : f}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Track new tyre purchase orders by punch number, size, purchase date,
            LPO branch location, OP number, assigned fleet, make, pattern, and
            DOT code.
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
            placeholder="Search punch #, OP #, fleet, size..."
            className="w-full soft-pill pl-4 pr-10 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5742C6]"
          />
          <Search className="w-4 h-4 text-[#31208D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManageActions && (
            <button
              type="button"
              onClick={() => {
                setImportError('');
                setParsedImportRows([]);
                setImportFileName('');
                setShowImportModal(true);
              }}
              className="soft-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F4F2FE] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#38269C]" />
              Import
            </button>
          )}

          <button
            type="button"
            onClick={() => exportOrderReceiptsToCsv(filteredRows)}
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
            Add Order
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

      {/* Main Full-Screen Table matching app color system */}
      <div className="soft-card overflow-clip flex flex-col">
        <div className="px-4 py-2.5 bg-[#F8F7FF] border-b border-[#DCD6FA] flex items-center justify-between gap-2 shrink-0">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
            New Tyre Order Receipt Table
          </h3>
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Showing {filteredRows.length} of {rows.length} entries
          </span>
        </div>

        <TableScrollShell>
          <table className="w-full border-collapse text-xs text-slate-800">
            <thead className="sticky top-0 z-20">
              <tr className="glass-purple-head text-white border-b border-[#3D29A6]/60">
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[116px]">
                  Tyre Punch No
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[104px]">
                  Tyre Size
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[114px]">
                  Purchase Date
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[132px]">
                  LPO Branch Location
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[104px]">
                  OP No
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[96px]">
                  OP Fleet
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[126px]">
                  Make
                </th>
                <th className="border-r border-slate-400/60 px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[92px]">
                  Pattern
                </th>
                <th className={`${canManageActions ? 'border-r border-slate-400/60' : ''} px-3 py-3 text-center text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap min-w-[84px]`}>
                  DOT Code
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
                  <td colSpan={canManageActions ? 10 : 9} className="py-12 px-6 text-center bg-white">
                    <p className="text-sm font-semibold text-slate-700">
                      No order receipt entries match your filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const punchKey = normalizePunchNumber(row.tyrePunchNo);
                  const isMounted = Boolean(punchKey && mountedSet.has(punchKey));
                  return (
                  <tr
                    key={row.id}
                    title={
                      isMounted
                        ? `Mounted in Mount / Issue "B" (${row.tyrePunchNo})`
                        : undefined
                    }
                    className={`transition-colors ${
                      isMounted
                        ? 'bg-emerald-100/80 hover:bg-emerald-100'
                        : 'bg-white hover:bg-[#F9F8FF]'
                    }`}
                  >
                    {/* Tyre Punch No pill cell */}
                    {(() => {
                      const isEditingPunch =
                        editingCell?.id === row.id &&
                        editingCell.field === 'tyrePunchNo';
                      const normalizedDraft = normalizePunchNumber(draftVal);
                      const isLiveDup =
                        isEditingPunch &&
                        normalizedDraft !== '' &&
                        rows.some(
                          (r) =>
                            r.id !== row.id &&
                            normalizePunchNumber(r.tyrePunchNo) ===
                              normalizedDraft
                        );
                      const isInvalid =
                        !isEditingPunch && invalidPunchRowId === row.id;
                      const showRed = isLiveDup || isInvalid;
                      return (
                        <td
                          onClick={() => {
                            if (!isEditingPunch) {
                              startEdit(row, 'tyrePunchNo');
                            }
                          }}
                          title={
                            showRed
                              ? 'Duplicate punch number — click to change'
                              : isMounted
                                ? 'Mounted — click to edit inline'
                                : 'Click to edit inline'
                          }
                          className={`border-b border-b-slate-200 border-r border-slate-200 px-3 py-2 text-center cursor-text whitespace-nowrap transition-colors ${
                            showRed
                              ? 'bg-red-100 ring-2 ring-inset ring-red-400'
                              : isMounted
                                ? 'hover:bg-emerald-200/60'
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
                              className={`w-full min-w-[90px] px-1.5 py-0.5 text-center text-xs font-mono uppercase rounded outline-none border ${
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
                                  : isMounted
                                    ? 'text-emerald-950 bg-emerald-200/80 border border-emerald-300'
                                    : 'text-[#38269C] bg-[#E7E3FC] border border-[#C6BDF5]'
                              }`}
                            >
                              {row.tyrePunchNo || '—'}
                            </span>
                          )}
                        </td>
                      );
                    })()}

                    {renderEditableCell(row, 'tyreSize', row.tyreSize || '—', {
                      mono: true,
                      className: 'text-[11px] font-semibold',
                    })}
                    {renderEditableCell(
                      row,
                      'purchaseDate',
                      formatTableDate(row.purchaseDate),
                      {
                        inputType: 'date',
                        className: 'text-[11px] tabular-nums',
                      }
                    )}
                    {renderEditableCell(
                      row,
                      'lpoBranchLocation',
                      row.lpoBranchLocation || '—',
                      { mono: true, className: 'text-[11px] font-semibold' }
                    )}
                    {renderEditableCell(row, 'opNo', row.opNo || '—', {
                      mono: true,
                      className: 'text-[11px] tabular-nums',
                    })}

                    {/* OP Fleet highlight pill cell */}
                    <td
                      onClick={() => {
                        if (
                          editingCell?.id !== row.id ||
                          editingCell.field !== 'opFleet'
                        ) {
                          startEdit(row, 'opFleet');
                        }
                      }}
                      title="Click to edit inline"
                      className="border-b border-b-slate-200 border-r border-slate-200 px-3 py-2 text-center cursor-text hover:bg-[#F0EEFE] whitespace-nowrap"
                    >
                      {editingCell?.id === row.id &&
                      editingCell.field === 'opFleet' ? (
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
                          className="w-full min-w-[72px] px-1.5 py-0.5 text-center text-xs font-mono uppercase bg-white border border-[#5742C6] rounded outline-none"
                        />
                      ) : row.opFleet ? (
                        <span className="font-mono text-[11px] font-bold text-slate-900 bg-[#EAE6FC] border border-[#C6BDF5] px-2 py-0.5 rounded-md inline-block">
                          {row.opFleet}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {renderEditableCell(row, 'make', row.make || '—', {
                      className: 'text-[11px] font-semibold',
                    })}
                    {renderEditableCell(row, 'pattern', row.pattern || '—', {
                      mono: true,
                      className: 'text-[11px]',
                    })}
                    {renderEditableCell(row, 'dotCode', row.dotCode || '—', {
                      mono: true,
                      className: 'text-[11px] tabular-nums',
                    })}

                    {canManageActions && (
                      <td className="border-b border-b-slate-200 px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteRow(row.id)}
                          title={`Delete ${row.tyrePunchNo}`}
                          aria-label={`Delete order ${row.tyrePunchNo}`}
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

      {/* Add Order Receipt Modal */}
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
                  Add New Tyre Order Receipt
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Record a new tyre purchase order entry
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
                    Tyre Punch No
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.tyrePunchNo}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, tyrePunchNo: e.target.value })
                    }
                    placeholder="STS261574"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Tyre Size
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.tyreSize}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, tyreSize: e.target.value })
                    }
                    placeholder="225/70R17"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Purchase Date
                  </label>
                  <input
                    required
                    type="date"
                    value={newDraft.purchaseDate}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, purchaseDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    LPO Branch Location
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.lpoBranchLocation}
                    onChange={(e) =>
                      setNewDraft({
                        ...newDraft,
                        lpoBranchLocation: e.target.value,
                      })
                    }
                    placeholder="PLS00015"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    OP No
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.opNo}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, opNo: e.target.value })
                    }
                    placeholder="26005379"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    OP Fleet
                  </label>
                  <input
                    required
                    type="text"
                    value={newDraft.opFleet}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, opFleet: e.target.value })
                    }
                    placeholder="VP-509"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Make
                  </label>
                  <input
                    type="text"
                    value={newDraft.make}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, make: e.target.value })
                    }
                    placeholder="BRIDGESTONE"
                    className="w-full px-3 py-2 text-xs uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Pattern
                  </label>
                  <input
                    type="text"
                    value={newDraft.pattern}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, pattern: e.target.value })
                    }
                    placeholder="D697"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    DOT Code
                  </label>
                  <input
                    type="text"
                    value={newDraft.dotCode}
                    onChange={(e) =>
                      setNewDraft({ ...newDraft, dotCode: e.target.value })
                    }
                    placeholder="826"
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#5742C6]"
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
                  Save Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Excel / CSV Modal */}
      {canManageActions && showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
          onClick={() => setShowImportModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-white border border-[#DCD6FA] rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-[#F8F7FF] border-b border-[#DCD6FA] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Import Order Receipts
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload an Excel (.xlsx/.xls) or CSV file with order columns
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto matrix-scroll flex-1 min-h-0">
              <div className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#D0C8F7] bg-[#F6F4FE] rounded-2xl p-6 text-center">
                <Upload className="w-6 h-6 text-[#38269C]" />
                <p className="text-xs font-semibold text-slate-700">
                  {importFileName || 'Select an Excel or CSV file'}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-[#5742C6] file:text-white hover:file:bg-[#4A35BC] cursor-pointer"
                />
              </div>

              {importError && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {parsedImportRows.length > 0 && (
                <div className="space-y-3">
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                    Found {parsedImportRows.length} order receipt rows ready to
                    import. Duplicate punch numbers will be skipped.
                  </div>

                  <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={importMode === 'append'}
                        onChange={() => setImportMode('append')}
                      />
                      Append to existing ({rows.length})
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                      />
                      Replace existing table
                    </label>
                  </div>
                </div>
              )}

            </div>

            <div className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3 border-t border-[#DCD6FA] bg-[#F8F7FF] shrink-0">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parsedImportRows.length === 0}
                onClick={handleConfirmImport}
                className="px-4 py-2 text-xs font-bold text-white bg-[#5742C6] border border-[#422EB4] rounded-lg hover:bg-[#4A35BC] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Import Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
