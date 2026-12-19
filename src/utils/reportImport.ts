import * as XLSX from 'xlsx';
import {
  MountingActionType,
  MountingLogRow,
  NewTyreReceiptRow,
} from '../types/fleet';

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

export type InventoryDraft = Omit<NewTyreReceiptRow, 'id' | 'srNo'>;
export type MountingDraft = Omit<MountingLogRow, 'id' | 'srNo'>;

export interface WorkbookImportResult {
  inventoryRows: InventoryDraft[];
  mountingRows: MountingDraft[];
  inventorySheetName?: string;
  mountingSheetName?: string;
  ignoredSheets: string[];
}

export interface DedupeResult<T> {
  uniqueRows: T[];
  skippedDuplicates: string[];
}

export function normalizePunchNumber(val: string | undefined | null): string {
  return String(val ?? '')
    .trim()
    .toUpperCase();
}

export function dedupeInventoryByPunch(
  incoming: InventoryDraft[],
  existingPunchSet: Set<string>
): DedupeResult<InventoryDraft> {
  const seen = new Set<string>(existingPunchSet);
  const uniqueRows: InventoryDraft[] = [];
  const skippedDuplicates: string[] = [];

  for (const row of incoming) {
    const key = normalizePunchNumber(row.stsPunchNo);
    if (key) {
      if (seen.has(key)) {
        skippedDuplicates.push(key);
        continue;
      }
      seen.add(key);
    }
    uniqueRows.push({
      ...row,
      stsPunchNo: key,
    });
  }

  return { uniqueRows, skippedDuplicates };
}

function normHeader(val: unknown): string {
  return String(val ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cellStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).trim();
}

function parseFlexibleDate(val: unknown): string {
  if (val === null || val === undefined || val === '') {
    return new Date().toISOString().slice(0, 10);
  }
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

  // Matches "20-Sep-26", "3-Sep-2026", "04 Oct 26", etc.
  const dmyAlpha = raw.match(/^(\d{1,2})[-\s/]([A-Za-z]+)[-\s/](\d{2,4})$/);
  if (dmyAlpha) {
    const day = dmyAlpha[1].padStart(2, '0');
    const mon = MONTH_MAP[dmyAlpha[2].toLowerCase()];
    let yr = dmyAlpha[3];
    if (yr.length === 2) yr = `20${yr}`;
    if (mon) return `${yr}-${mon}-${day}`;
  }

  // Matches "20/09/2026" or "20-09-26"
  const dmyNum = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmyNum) {
    const day = dmyNum[1].padStart(2, '0');
    const mon = dmyNum[2].padStart(2, '0');
    let yr = dmyNum[3];
    if (yr.length === 2) yr = `20${yr}`;
    return `${yr}-${mon}-${day}`;
  }

  const fallback = new Date(raw);
  if (!Number.isNaN(fallback.getTime())) {
    const y = fallback.getFullYear();
    const m = String(fallback.getMonth() + 1).padStart(2, '0');
    const d = String(fallback.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return raw;
}

function findHeaderRow(
  grid: unknown[][],
  keywords: string[]
): { rowIdx: number; headers: string[] } {
  const limit = Math.min(grid.length, 10);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i += 1) {
    const row = grid[i] ?? [];
    const normalized = row.map(normHeader);
    let score = 0;
    for (const kw of keywords) {
      if (normalized.some((h) => h.includes(kw))) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return {
    rowIdx: bestIdx,
    headers: (grid[bestIdx] ?? []).map(normHeader),
  };
}

function colIndex(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function detectSheetKind(
  sheetName: string,
  grid: unknown[][]
): 'inventory' | 'mounting' | 'unknown' {
  const lowerName = sheetName.toLowerCase();

  // First inspect top banner + header text inside the sheet
  const topText = grid
    .slice(0, 8)
    .flat()
    .map((c) => String(c ?? '').toLowerCase())
    .join(' ');

  let invScore = 0;
  let mntScore = 0;

  if (
    lowerName.includes('receipt') ||
    lowerName.includes('inventory') ||
    lowerName.includes('input') ||
    /report\s*["']?a["']?/.test(lowerName)
  ) {
    invScore += 5;
  }
  if (
    lowerName.includes('issue') ||
    lowerName.includes('mount') ||
    lowerName.includes('demount') ||
    /report\s*["']?b["']?/.test(lowerName)
  ) {
    mntScore += 5;
  }

  const invSignals = [
    'new tyre receipt',
    'inventory input',
    'receipt date',
    'part no',
    '3rd item',
    'manufacturer',
    'mfg serial',
    'unit cost',
    'original tread',
    'original thread',
    'tyre pattern',
  ];
  const mntSignals = [
    'mounting demounting',
    'mounting/demounting',
    'demounting',
    'fleet number',
    'fitment position',
    'odometer',
    'reason',
    'demounting tread',
    'demounting thread',
    'tyre issue',
  ];

  for (const sig of invSignals) {
    if (topText.includes(sig)) invScore += 2;
  }
  for (const sig of mntSignals) {
    if (topText.includes(sig)) mntScore += 2;
  }

  if (invScore > mntScore && invScore > 0) return 'inventory';
  if (mntScore > invScore && mntScore > 0) return 'mounting';
  return 'unknown';
}

function readGridFromPastedText(text: string): unknown[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '')
    .map((line) => {
      if (line.includes('\t')) return line.split('\t');
      return line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    });
}

function mapGridToInventoryRows(grid: unknown[][]): InventoryDraft[] {
  if (grid.length === 0) return [];
  const { rowIdx, headers } = findHeaderRow(grid, [
    'branch',
    'receipt',
    'part',
    'punch',
    'manufacturer',
    'size',
    'pattern',
    'dot',
  ]);

  const hasHeader = headers.some(
    (h) =>
      h.includes('branch') ||
      h.includes('punch') ||
      h.includes('manufacturer') ||
      h.includes('receipt')
  );

  const iBranch = hasHeader ? colIndex(headers, ['branch plant', 'branch']) : 1;
  const iDate = hasHeader ? colIndex(headers, ['receipt date', 'date']) : 2;
  const iPart = hasHeader
    ? colIndex(headers, ['part no', '3rd item', 'item number', 'part'])
    : 3;
  const iDot = hasHeader ? colIndex(headers, ['dot']) : 4;
  const iPunch = hasHeader
    ? colIndex(headers, ['sts punch', 'punch no', 'punch'])
    : 5;
  const iMfg = hasHeader
    ? colIndex(headers, ['manufacturer', 'make', 'brand'])
    : 6;
  const iSerial = hasHeader
    ? colIndex(headers, ['mfg serial', 'serial no', 'serial'])
    : 7;
  const iSize = hasHeader ? colIndex(headers, ['tyre size', 'size']) : 8;
  const iPattern = hasHeader
    ? colIndex(headers, ['tyre pattern', 'pattern'])
    : 9;
  const iCost = hasHeader ? colIndex(headers, ['unit cost', 'cost']) : 10;
  const iDepth = hasHeader
    ? colIndex(headers, ['original tread', 'original thread', 'depth'])
    : 11;
  const iRemarks = hasHeader ? colIndex(headers, ['remarks', 'remark']) : 12;

  const startRow = hasHeader ? rowIdx + 1 : 0;
  const out: InventoryDraft[] = [];

  for (let i = startRow; i < grid.length; i += 1) {
    const r = grid[i] ?? [];
    const get = (idx: number) => (idx >= 0 && idx < r.length ? r[idx] : '');

    const stsPunchNo = normalizePunchNumber(cellStr(get(iPunch)));
    const partNo = cellStr(get(iPart)).toUpperCase();
    const tyreSize = cellStr(get(iSize)).toUpperCase();
    const manufacturer = cellStr(get(iMfg)).toUpperCase();
    const dot = cellStr(get(iDot));

    // Skip empty template rows
    if (!stsPunchNo && !partNo && !tyreSize && !manufacturer && !dot) {
      continue;
    }

    out.push({
      branchPlant: cellStr(get(iBranch)).toUpperCase() || 'PLS00015',
      receiptDate: parseFlexibleDate(get(iDate)),
      partNo,
      dot,
      stsPunchNo,
      manufacturer,
      mfgSerialNo: cellStr(get(iSerial)).toUpperCase(),
      tyreSize: tyreSize || partNo,
      tyrePattern: cellStr(get(iPattern)).toUpperCase(),
      unitCost: cellStr(get(iCost)),
      originalTreadDepth: cellStr(get(iDepth)),
      remarks: cellStr(get(iRemarks)),
    });
  }

  return out;
}

function mapGridToMountingRows(grid: unknown[][]): MountingDraft[] {
  if (grid.length === 0) return [];
  const { rowIdx, headers } = findHeaderRow(grid, [
    'branch',
    'fleet',
    'punch',
    'mounting',
    'demounting',
    'reason',
    'odometer',
    'fitment',
    'position',
  ]);

  const hasHeader = headers.some(
    (h) =>
      h.includes('fleet') ||
      h.includes('mounting') ||
      h.includes('reason') ||
      h.includes('odometer') ||
      h.includes('fitment')
  );

  const iBranch = hasHeader ? colIndex(headers, ['branch plant', 'branch']) : 1;
  const iDate = hasHeader ? colIndex(headers, ['date']) : 2;
  const iFleet = hasHeader
    ? colIndex(headers, ['fleet number', 'fleet no', 'fleet', 'unit'])
    : 3;
  const iPunch = hasHeader
    ? colIndex(headers, ['sts punch', 'punch no', 'punch'])
    : 4;
  const iAction = hasHeader
    ? colIndex(headers, ['mounting demounting', 'mounting', 'action', 'type'])
    : 5;
  const iReason = hasHeader ? colIndex(headers, ['reason']) : 6;
  const iOdo = hasHeader
    ? colIndex(headers, ['odometer', 'reading', 'kms', 'km'])
    : 7;
  const iPos = hasHeader
    ? colIndex(headers, ['fitment position', 'position', 'location'])
    : 8;
  const iDepth = hasHeader
    ? colIndex(headers, [
        'demounting tread',
        'demounting thread',
        'tread',
        'thread',
        'depth',
      ])
    : 9;
  const iDot = hasHeader ? colIndex(headers, ['dot']) : 10;
  const iRemarks = hasHeader ? colIndex(headers, ['remarks', 'remark']) : 11;

  const startRow = hasHeader ? rowIdx + 1 : 0;
  const out: MountingDraft[] = [];

  for (let i = startRow; i < grid.length; i += 1) {
    const r = grid[i] ?? [];
    const get = (idx: number) => (idx >= 0 && idx < r.length ? r[idx] : '');

    const fleetNumber = cellStr(get(iFleet)).toUpperCase();
    const stsPunchNo = normalizePunchNumber(cellStr(get(iPunch)));
    const reason = cellStr(get(iReason)).toUpperCase();
    const fitmentPosition = cellStr(get(iPos)).toUpperCase();

    if (!fleetNumber && !stsPunchNo && !reason && !fitmentPosition) {
      continue;
    }

    const rawAction = cellStr(get(iAction)).toLowerCase();
    const actionType: MountingActionType =
      rawAction.includes('mount') && !rawAction.includes('demount')
        ? 'Mounting'
        : 'Demounting';

    const rawOdo = cellStr(get(iOdo)).replace(/,/g, '');
    const parsedOdo = rawOdo === '' ? null : parseInt(rawOdo, 10);

    out.push({
      branchPlant: cellStr(get(iBranch)).toUpperCase() || 'PLS00015',
      date: parseFlexibleDate(get(iDate)),
      fleetNumber,
      stsPunchNo,
      actionType,
      reason: reason || (actionType === 'Mounting' ? 'NEW' : 'SCRAP'),
      odometerKms:
        parsedOdo !== null && !Number.isNaN(parsedOdo)
          ? Math.max(0, parsedOdo)
          : null,
      fitmentPosition,
      demountingTreadDepth: cellStr(get(iDepth)),
      dot: cellStr(get(iDot)),
      remarks: cellStr(get(iRemarks)),
    });
  }

  return out;
}

export function parseWorkbookFile(
  file: File,
  fallbackTarget: 'inventory' | 'mounting'
): Promise<WorkbookImportResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = new Uint8Array(reader.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array', cellDates: true });
        if (wb.SheetNames.length === 0) {
          reject(new Error('No worksheets found in the selected file.'));
          return;
        }

        let inventoryRows: InventoryDraft[] = [];
        let mountingRows: MountingDraft[] = [];
        let inventorySheetName: string | undefined;
        let mountingSheetName: string | undefined;
        const ignoredSheets: string[] = [];

        for (const sheetName of wb.SheetNames) {
          const sheet = wb.Sheets[sheetName];
          const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
            header: 1,
            defval: '',
            blankrows: false,
          });
          if (grid.length === 0) continue;

          let kind = detectSheetKind(sheetName, grid);
          // For single-sheet CSV/Excel uploads without clear sheet title, use active tab as fallback
          if (kind === 'unknown' && wb.SheetNames.length === 1) {
            kind = fallbackTarget;
          }

          if (kind === 'inventory') {
            const parsed = mapGridToInventoryRows(grid);
            if (parsed.length > 0) {
              inventoryRows = [...inventoryRows, ...parsed];
              inventorySheetName = inventorySheetName
                ? `${inventorySheetName}, ${sheetName}`
                : sheetName;
            }
          } else if (kind === 'mounting') {
            const parsed = mapGridToMountingRows(grid);
            if (parsed.length > 0) {
              mountingRows = [...mountingRows, ...parsed];
              mountingSheetName = mountingSheetName
                ? `${mountingSheetName}, ${sheetName}`
                : sheetName;
            }
          } else {
            ignoredSheets.push(sheetName);
          }
        }

        resolve({
          inventoryRows,
          mountingRows,
          inventorySheetName,
          mountingSheetName,
          ignoredSheets,
        });
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error('Unable to read spreadsheet file.')
        );
      }
    };
    reader.onerror = () =>
      reject(new Error('Failed to read the uploaded file.'));
    reader.readAsArrayBuffer(file);
  });
}

export function parseInventoryText(text: string): InventoryDraft[] {
  return mapGridToInventoryRows(readGridFromPastedText(text));
}

export function parseMountingText(text: string): MountingDraft[] {
  return mapGridToMountingRows(readGridFromPastedText(text));
}

export function downloadCombinedTemplate(): void {
  const invHeaders = [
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
  const invSample = [
    1,
    'PLS00015',
    '2026-11-15',
    '295/80R22.5',
    '2426',
    'STS262601',
    'BRIDGESTONE',
    '',
    '295/80R22.5',
    'M840',
    '',
    '16 | 16',
    'Sample receipt entry',
  ];

  const mntHeaders = [
    'Sr No.',
    'Branch Plant',
    'Date',
    'Fleet Number',
    'STS Punch no',
    'Mounting/Demounting',
    'Reason',
    'Odometer (Kms)',
    'Fitment Position',
    'Demounting Tread depth',
    'DOT',
    'Remarks (If any)',
  ];
  const mntSample = [
    1,
    'PLS00015',
    '2026-09-10',
    'VP-487',
    'STS261900',
    'Demounting',
    'SCRAP',
    340250,
    'FLH',
    '2.8 | 3.0',
    '3623',
    'WORN OUT',
  ];

  const wb = XLSX.utils.book_new();
  const wsA = XLSX.utils.aoa_to_sheet([
    ['NEW TYRE RECEIPT (INVENTORY INPUT "A" REPORT)'],
    invHeaders,
    invSample,
  ]);
  const wsB = XLSX.utils.aoa_to_sheet([
    ['Tyre Mounting & Demounting "B" Report'],
    mntHeaders,
    mntSample,
  ]);
  XLSX.utils.book_append_sheet(wb, wsA, 'New Tyre Receipt Report "A"');
  XLSX.utils.book_append_sheet(wb, wsB, 'Tyre Issue Report "B"');
  XLSX.writeFile(wb, 'tyre-reports-A-and-B-template.xlsx');
}
