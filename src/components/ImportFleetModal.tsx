import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { AxleConfig, FleetUnit, VehicleCategory } from '../types/fleet';
import { detectAxleProfileFromDescription } from '../utils/tyreUtils';

export type FleetImportMode = 'append' | 'merge' | 'replace';

interface ImportFleetModalProps {
  existingUnitNumbers: string[];
  onClose: () => void;
  onImport: (units: FleetUnit[], mode: FleetImportMode) => void;
}

interface ParsedFleetRow {
  tempId: string;
  unitNumber: string;
  description: string;
  category: VehicleCategory;
  odometerKm: number;
  remark: string;
  hasFrontAxle: boolean;
  rearAxleCount: 1 | 2 | 3;
  rearAxleType: 'single' | 'dual';
  spareCount: 0 | 1 | 2;
  wheelySafeInstalled: boolean;
  tpmsInstalled: boolean;
  isExisting: boolean;
}

const VALID_CATEGORIES: VehicleCategory[] = [
  'Pickup',
  'Truck',
  'Prime Mover',
  'Trailer',
  'Bus',
];

function buildProfileLabel(
  category: VehicleCategory,
  hasFrontAxle: boolean,
  rearAxleCount: 1 | 2 | 3,
  rearAxleType: 'single' | 'dual',
  spareCount: 0 | 1 | 2
): string {
  const totalAxles = (hasFrontAxle ? 1 : 0) + rearAxleCount;
  const frontPart = hasFrontAxle ? 'Front + ' : 'No Front Steer, ';
  const rearPart = `${rearAxleCount} ${
    rearAxleType === 'dual' ? 'Dual' : 'Single'
  } Rear${rearAxleCount > 1 ? 's' : ''}`;
  const sparePart = `${spareCount} Spare${spareCount === 1 ? '' : 's'}`;
  return `${totalAxles}-Axle ${category} (${frontPart}${rearPart} + ${sparePart})`;
}

function getTotalPositions(row: Pick<ParsedFleetRow, 'hasFrontAxle' | 'rearAxleCount' | 'rearAxleType' | 'spareCount'>): number {
  return (
    (row.hasFrontAxle ? 2 : 0) +
    row.rearAxleCount * (row.rearAxleType === 'dual' ? 4 : 2) +
    row.spareCount
  );
}

function parseBooleanFlag(raw: unknown): boolean {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  return s === 'yes' || s === 'y' || s === 'true' || s === '1' || s === 'installed';
}

function parseCategory(
  raw: unknown,
  fallback: VehicleCategory
): VehicleCategory {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!s) return fallback;
  const direct = VALID_CATEGORIES.find((c) => c.toLowerCase() === s);
  if (direct) return direct;
  if (s.includes('trailer')) return 'Trailer';
  if (s.includes('prime') || s.includes('mover') || s.includes('tractor'))
    return 'Prime Mover';
  if (s.includes('bus') || s.includes('coaster')) return 'Bus';
  if (s.includes('pickup') || s.includes('light') || s.includes('van'))
    return 'Pickup';
  if (s.includes('truck') || s.includes('tanker') || s.includes('tipper'))
    return 'Truck';
  return fallback;
}

function parseNumberSafe(raw: unknown): number {
  const cleaned = String(raw ?? '')
    .replace(/,/g, '')
    .replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : Math.max(0, Math.round(num));
}

function parseFleetSheet(
  matrix: unknown[][],
  existingSet: Set<string>
): ParsedFleetRow[] {
  if (matrix.length === 0) return [];

  const norm = (cell: unknown) =>
    String(cell ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ');

  // Find header row in first 12 rows
  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 12); i++) {
    const row = matrix[i] ?? [];
    const normalized = row.map(norm);
    const hasUnitHeader = normalized.some(
      (h) =>
        h.includes('unit') ||
        h.includes('fleet') ||
        h.includes('vehicle') ||
        h.includes('plate') ||
        h.includes('asset')
    );
    const hasDescHeader = normalized.some(
      (h) =>
        h.includes('desc') ||
        h.includes('model') ||
        h.includes('type') ||
        h.includes('equipment') ||
        h.includes('make') ||
        h.includes('name')
    );
    if (hasUnitHeader && (hasDescHeader || normalized.filter(Boolean).length >= 1)) {
      headerIdx = i;
      break;
    }
  }

  let startRow = 0;
  let colUnit = 0;
  let colDesc = 1;
  let colCat = -1;
  let colOdo = -1;
  let colRemark = -1;
  let colFront = -1;
  let colRearAxles = -1;
  let colRearType = -1;
  let colSpares = -1;
  let colWheely = -1;
  let colTpms = -1;

  if (headerIdx >= 0) {
    startRow = headerIdx + 1;
    const headers = (matrix[headerIdx] ?? []).map(norm);
    const findCol = (keywords: string[], exclude: string[] = []) =>
      headers.findIndex(
        (h) =>
          h &&
          keywords.some((k) => h.includes(k)) &&
          !exclude.some((ex) => h.includes(ex))
      );

    colUnit = findCol(['unit number', 'unit no', 'fleet number', 'fleet no', 'vehicle no', 'vehicle number', 'unit', 'fleet', 'plate', 'asset']);
    if (colUnit < 0) colUnit = 0;

    colDesc = findCol(['description', 'desc', 'vehicle type', 'model', 'equipment', 'vehicle name', 'name'], ['unit', 'fleet', 'number']);
    colCat = findCol(['category', 'class', 'group', 'vehicle category']);
    colOdo = findCol(['odometer', 'reading', 'mileage', 'kms', 'km']);
    colRemark = findCol(['remark', 'note', 'comment']);
    colFront = findCol(['front steer', 'front axle', 'front']);
    colRearAxles = findCol(['rear axle', 'axle count', 'axles']);
    colRearType = findCol(['rear wheel', 'wheel type', 'single dual', 'tyre type']);
    colSpares = findCol(['spare tyre', 'spare tire', 'spares', 'spare']);
    colWheely = findCol(['wheely safe', 'wheelysafe', 'wheely']);
    colTpms = findCol(['tpms']);
  }

  const seenInFile = new Set<string>();
  const results: ParsedFleetRow[] = [];

  for (let i = startRow; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    const rawUnit = String(row[colUnit] ?? '')
      .trim()
      .toUpperCase();
    if (!rawUnit || rawUnit === 'UNIT NUMBER' || rawUnit === 'TOTAL') continue;
    if (seenInFile.has(rawUnit)) continue;
    seenInFile.add(rawUnit);

    const rawDesc =
      colDesc >= 0 ? String(row[colDesc] ?? '').trim().toUpperCase() : '';
    const description = rawDesc || rawUnit;

    const detected = detectAxleProfileFromDescription(description, rawUnit);
    const category =
      colCat >= 0 ? parseCategory(row[colCat], detected.category) : detected.category;

    let hasFrontAxle = detected.axleConfig.hasFrontAxle;
    if (colFront >= 0 && String(row[colFront] ?? '').trim() !== '') {
      hasFrontAxle = parseBooleanFlag(row[colFront]);
    }

    let rearAxleCount: 1 | 2 | 3 = detected.axleConfig.rearAxleCount;
    if (colRearAxles >= 0 && String(row[colRearAxles] ?? '').trim() !== '') {
      const n = parseInt(String(row[colRearAxles]).replace(/\D/g, ''), 10);
      if (n === 1 || n === 2 || n === 3) {
        rearAxleCount = n;
      }
    }

    let rearAxleType: 'single' | 'dual' = detected.axleConfig.rearAxleType;
    if (colRearType >= 0 && String(row[colRearType] ?? '').trim() !== '') {
      const s = String(row[colRearType]).trim().toLowerCase();
      if (s.includes('single')) rearAxleType = 'single';
      else if (s.includes('dual') || s.includes('double')) rearAxleType = 'dual';
    }

    let spareCount: 0 | 1 | 2 = detected.axleConfig.spareCount;
    if (colSpares >= 0 && String(row[colSpares] ?? '').trim() !== '') {
      const n = parseInt(String(row[colSpares]).replace(/\D/g, ''), 10);
      if (n === 0 || n === 1 || n === 2) {
        spareCount = n;
      }
    }

    results.push({
      tempId: `imp-${i}-${rawUnit}`,
      unitNumber: rawUnit,
      description,
      category,
      odometerKm: colOdo >= 0 ? parseNumberSafe(row[colOdo]) : 0,
      remark: colRemark >= 0 ? String(row[colRemark] ?? '').trim() : '',
      hasFrontAxle,
      rearAxleCount,
      rearAxleType,
      spareCount,
      wheelySafeInstalled: colWheely >= 0 ? parseBooleanFlag(row[colWheely]) : false,
      tpmsInstalled: colTpms >= 0 ? parseBooleanFlag(row[colTpms]) : false,
      isExisting: existingSet.has(rawUnit),
    });
  }

  return results;
}

function downloadFleetTemplate(): void {
  const rows = [
    [
      'Unit Number',
      'Description',
      'Category',
      'Odometer (km)',
      'Remark',
      'Front Axle',
      'Rear Axles',
      'Rear Wheels',
      'Spare Tyres',
      'Wheely Safe',
      'TPMS',
    ],
    ['VT-855', 'WATER TANKER 6X4', 'Truck', 12000, '', '', '', '', '', 'Yes', 'No'],
    ['TR-910', 'FLAT BED TRAILER GORICA', 'Trailer', 0, '', '', '', '', '', 'No', 'No'],
    ['VP-702', 'PICKUP D/C TOYOTA HILUX', 'Pickup', 45000, '', '', '', '', '', 'No', 'Yes'],
    ['VB-305', 'COASTER MINI BUS 30 SEATER', 'Bus', 82000, '', '', '', '', '', 'No', 'No'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Fleet List');
  XLSX.writeFile(wb, 'fleet-list-template.xlsx');
}

export const ImportFleetModal: React.FC<ImportFleetModalProps> = ({
  existingUnitNumbers,
  onClose,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedFleetRow[]>([]);
  const [mode, setMode] = useState<FleetImportMode>('append');
  const [error, setError] = useState('');

  const existingSet = useMemo(
    () => new Set(existingUnitNumbers.map((n) => n.trim().toUpperCase())),
    [existingUnitNumbers]
  );

  const existingOverlapCount = useMemo(
    () => parsedRows.filter((r) => r.isExisting).length,
    [parsedRows]
  );

  const newUnitsCount = parsedRows.length - existingOverlapCount;

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setError('');
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setError('No worksheet found in the uploaded file.');
        return;
      }
      const ws = workbook.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        defval: '',
      });
      const rows = parseFleetSheet(matrix, existingSet);
      if (rows.length === 0) {
        setError(
          'No valid fleet unit rows found. Include a Unit Number and Description column.'
        );
        setParsedRows([]);
        setFileName(file.name);
        return;
      }
      setFileName(file.name);
      setParsedRows(rows);
    } catch {
      setError('Could not read file. Please upload a valid .xlsx, .xls, or .csv file.');
      setParsedRows([]);
    }
  };

  const updateParsedRow = (
    tempId: string,
    patch: Partial<
      Pick<
        ParsedFleetRow,
        | 'category'
        | 'hasFrontAxle'
        | 'rearAxleCount'
        | 'rearAxleType'
        | 'spareCount'
        | 'wheelySafeInstalled'
        | 'tpmsInstalled'
      >
    >
  ) => {
    setParsedRows((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row))
    );
  };

  const handleConfirmImport = () => {
    if (parsedRows.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const units: FleetUnit[] = parsedRows.map((row) => {
      const axleConfig: AxleConfig = {
        profileLabel: buildProfileLabel(
          row.category,
          row.hasFrontAxle,
          row.rearAxleCount,
          row.rearAxleType,
          row.spareCount
        ),
        hasFrontAxle: row.hasFrontAxle,
        rearAxleCount: row.rearAxleCount,
        rearAxleType: row.rearAxleType,
        spareCount: row.spareCount,
      };
      return {
        id: row.unitNumber,
        unitNumber: row.unitNumber,
        description: row.description,
        category: row.category,
        axleConfig,
        lastInspected: today,
        odometerKm: row.odometerKm,
        odometerDate: today,
        remark: row.remark || 'Imported from fleet list.',
        wheelySafeInstalled: row.wheelySafeInstalled,
        tpmsInstalled: row.tpmsInstalled,
        tyres: {},
      };
    });
    onImport(units, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-fleet-title"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#758A00]" />
            <div>
              <h2
                id="import-fleet-title"
                className="text-base font-bold text-slate-900"
              >
                Import Fleet List to Register
              </h2>
              <p className="text-xs text-slate-500">
                Upload Excel or CSV with fleet units — axles & spare tyres are
                auto-detected from each description.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto matrix-scroll flex-1 min-h-0">
          {/* File Dropzone */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0] ?? null;
                void handleFileSelected(file);
              }}
              className="flex-1 flex items-center justify-center gap-3 px-4 py-5 rounded-xl border-2 border-dashed border-[#cfe022] bg-[#FAFCE8] hover:bg-[#F3F8C9] transition-colors cursor-pointer text-left"
            >
              <Upload className="w-5 h-5 text-[#667A00] shrink-0" />
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {fileName ? fileName : 'Click or drop Fleet List file (.xlsx, .xls, .csv)'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Only Unit Number & Description required — axles, single/dual,
                  and spare tyres auto-detect automatically.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={downloadFleetTemplate}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#758A00]" />
              Template
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                void handleFileSelected(file);
                e.target.value = '';
              }}
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Import Mode & Summary */}
          {parsedRows.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Detected <strong className="tabular-nums">{parsedRows.length}</strong>{' '}
                    fleet {parsedRows.length === 1 ? 'unit' : 'units'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold tabular-nums">
                    {newUnitsCount} New
                  </span>
                  {existingOverlapCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold tabular-nums">
                      {existingOverlapCount} Existing
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {(
                    [
                      ['append', 'Add New Only'],
                      ['merge', 'Update + Add New'],
                      ['replace', 'Replace All'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMode(val)}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer border transition-colors ${
                        mode === val
                          ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview Table with Editable Auto-Detected Axle Controls */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-[340px] matrix-scroll">
                  <table className="w-full min-w-[780px] border-collapse text-[11px]">
                    <thead className="sticky top-0 z-10 bg-[#E7F53D] text-slate-950 border-b border-slate-300">
                      <tr>
                        <th className="px-2.5 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Unit #
                        </th>
                        <th className="px-2.5 py-2 text-left font-extrabold border-r border-slate-300/70">
                          Description
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Category
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Front
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Rear Axles
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Rear Type
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Spares
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold border-r border-slate-300/70">
                          Tyres
                        </th>
                        <th className="px-2 py-2 text-center font-extrabold">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedRows.map((row) => (
                        <tr
                          key={row.tempId}
                          className="border-b border-slate-200 last:border-b-0 bg-white hover:bg-[#FCFDEA]"
                        >
                          <td className="px-2.5 py-2 text-center font-mono font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                            {row.unitNumber}
                          </td>
                          <td className="px-2.5 py-2 text-left text-slate-700 border-r border-slate-200 max-w-[200px] truncate">
                            {row.description}
                          </td>
                          <td className="px-1.5 py-1.5 text-center border-r border-slate-200">
                            <select
                              value={row.category}
                              onChange={(e) =>
                                updateParsedRow(row.tempId, {
                                  category: e.target.value as VehicleCategory,
                                })
                              }
                              className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-semibold"
                            >
                              {VALID_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-1.5 py-1.5 text-center border-r border-slate-200">
                            <select
                              value={row.hasFrontAxle ? 'yes' : 'no'}
                              onChange={(e) =>
                                updateParsedRow(row.tempId, {
                                  hasFrontAxle: e.target.value === 'yes',
                                })
                              }
                              className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px]"
                            >
                              <option value="yes">Yes</option>
                              <option value="no">No</option>
                            </select>
                          </td>
                          <td className="px-1.5 py-1.5 text-center border-r border-slate-200">
                            <select
                              value={row.rearAxleCount}
                              onChange={(e) =>
                                updateParsedRow(row.tempId, {
                                  rearAxleCount: parseInt(e.target.value, 10) as
                                    | 1
                                    | 2
                                    | 3,
                                })
                              }
                              className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px]"
                            >
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                              <option value={3}>3</option>
                            </select>
                          </td>
                          <td className="px-1.5 py-1.5 text-center border-r border-slate-200">
                            <select
                              value={row.rearAxleType}
                              onChange={(e) =>
                                updateParsedRow(row.tempId, {
                                  rearAxleType: e.target.value as
                                    | 'single'
                                    | 'dual',
                                })
                              }
                              className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px]"
                            >
                              <option value="dual">Dual</option>
                              <option value="single">Single</option>
                            </select>
                          </td>
                          <td className="px-1.5 py-1.5 text-center border-r border-slate-200">
                            <select
                              value={row.spareCount}
                              onChange={(e) =>
                                updateParsedRow(row.tempId, {
                                  spareCount: parseInt(e.target.value, 10) as
                                    | 0
                                    | 1
                                    | 2,
                                })
                              }
                              className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[11px]"
                            >
                              <option value={0}>0</option>
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                            </select>
                          </td>
                          <td className="px-2 py-2 text-center font-mono font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                            {getTotalPositions(row)}
                          </td>
                          <td className="px-2 py-2 text-center whitespace-nowrap">
                            {row.isExisting ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Exists
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                New
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {parsedRows.length === 0 && !error && (
            <div className="py-8 text-center text-slate-400">
              <Truck className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-medium text-slate-500">
                Upload a fleet list file to preview auto-detected axles and
                spare tyres before saving.
              </p>
            </div>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              parsedRows.length === 0 ||
              (mode === 'append' && newUnitsCount === 0)
            }
            onClick={handleConfirmImport}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-[#E7F53D] border border-[#cfe022] rounded-lg hover:bg-[#d8e829] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {mode === 'append'
              ? `Save ${newUnitsCount} New Unit${newUnitsCount === 1 ? '' : 's'}`
              : mode === 'merge'
                ? `Save ${parsedRows.length} Unit${parsedRows.length === 1 ? '' : 's'}`
                : `Replace with ${parsedRows.length} Unit${parsedRows.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
};
