import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  InventoryDraft,
  MountingDraft,
  dedupeInventoryByPunch,
  downloadCombinedTemplate,
  normalizePunchNumber,
  parseInventoryText,
  parseMountingText,
  parseWorkbookFile,
} from '../utils/reportImport';

export type ImportMode = 'append' | 'replace';

interface ImportReportModalProps {
  activeReport: 'inventory' | 'mounting';
  existingInventoryPunchNumbers: string[];
  existingInventoryCount: number;
  existingMountingCount: number;
  onImportBoth: (
    inventoryRows: InventoryDraft[],
    mountingRows: MountingDraft[],
    mode: ImportMode
  ) => void;
  onClose: () => void;
}

const INVENTORY_PREVIEW_COLS: Array<{
  key: keyof InventoryDraft;
  label: string;
}> = [
  { key: 'branchPlant', label: 'Branch' },
  { key: 'receiptDate', label: 'Date' },
  { key: 'stsPunchNo', label: 'STS Punch' },
  { key: 'manufacturer', label: 'Manufacturer' },
  { key: 'tyreSize', label: 'Size' },
  { key: 'tyrePattern', label: 'Pattern' },
  { key: 'dot', label: 'DOT' },
];

const MOUNTING_PREVIEW_COLS: Array<{
  key: keyof MountingDraft;
  label: string;
}> = [
  { key: 'date', label: 'Date' },
  { key: 'fleetNumber', label: 'Fleet #' },
  { key: 'stsPunchNo', label: 'STS Punch' },
  { key: 'actionType', label: 'Action' },
  { key: 'reason', label: 'Reason' },
  { key: 'fitmentPosition', label: 'Position' },
  { key: 'demountingTreadDepth', label: 'Depth' },
  { key: 'dot', label: 'DOT' },
];

export const ImportReportModal: React.FC<ImportReportModalProps> = ({
  activeReport,
  existingInventoryPunchNumbers,
  existingInventoryCount,
  existingMountingCount,
  onImportBoth,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sourceTab, setSourceTab] = useState<'file' | 'paste'>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [rawInventory, setRawInventory] = useState<InventoryDraft[]>([]);
  const [rawMounting, setRawMounting] = useState<MountingDraft[]>([]);
  const [invSheetName, setInvSheetName] = useState<string | undefined>();
  const [mntSheetName, setMntSheetName] = useState<string | undefined>();
  const [previewTab, setPreviewTab] = useState<'inventory' | 'mounting'>(
    activeReport
  );
  const [importMode, setImportMode] = useState<ImportMode>('append');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Always enforce unique punch numbers ONLY on the Receipt ("A") table
  const inventoryDeduped = useMemo(() => {
    const existingSet =
      importMode === 'append'
        ? new Set(
            existingInventoryPunchNumbers
              .map(normalizePunchNumber)
              .filter(Boolean)
          )
        : new Set<string>();
    return dedupeInventoryByPunch(rawInventory, existingSet);
  }, [rawInventory, existingInventoryPunchNumbers, importMode]);

  const uniqueInvRows = inventoryDeduped.uniqueRows;
  const skippedPunchList = inventoryDeduped.skippedDuplicates;

  const hasAnyParsed = rawInventory.length > 0 || rawMounting.length > 0;
  const canConfirmImport = uniqueInvRows.length > 0 || rawMounting.length > 0;

  const handleSelectedFile = async (file: File) => {
    setError('');
    setLoading(true);
    setFileName(file.name);
    try {
      const result = await parseWorkbookFile(file, activeReport);
      setRawInventory(result.inventoryRows);
      setRawMounting(result.mountingRows);
      setInvSheetName(result.inventorySheetName);
      setMntSheetName(result.mountingSheetName);

      if (result.inventoryRows.length === 0 && result.mountingRows.length === 0) {
        setError(
          'No valid Receipt ("A") or Issue/Mounting ("B") rows were found in the file. Check the column headers or download the template.'
        );
      } else if (result.inventoryRows.length > 0 && activeReport === 'inventory') {
        setPreviewTab('inventory');
      } else if (result.mountingRows.length > 0 && activeReport === 'mounting') {
        setPreviewTab('mounting');
      } else if (result.inventoryRows.length > 0) {
        setPreviewTab('inventory');
      } else {
        setPreviewTab('mounting');
      }
    } catch (err) {
      setRawInventory([]);
      setRawMounting([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read the file. Please upload a .xlsx, .xls, or .csv file.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleParsePaste = () => {
    setError('');
    if (!pasteText.trim()) {
      setError('Paste rows copied from Excel or CSV first.');
      return;
    }
    if (activeReport === 'inventory') {
      const parsed = parseInventoryText(pasteText);
      if (parsed.length === 0) {
        setError('No valid Receipt rows detected.');
        return;
      }
      setRawInventory(parsed);
      setRawMounting([]);
      setInvSheetName('Pasted Receipt rows');
      setMntSheetName(undefined);
      setPreviewTab('inventory');
    } else {
      const parsed = parseMountingText(pasteText);
      if (parsed.length === 0) {
        setError('No valid Mounting/Issue rows detected.');
        return;
      }
      setRawMounting(parsed);
      setRawInventory([]);
      setMntSheetName('Pasted Mounting rows');
      setInvSheetName(undefined);
      setPreviewTab('mounting');
    }
    setFileName('Pasted spreadsheet rows');
  };

  const handleConfirm = () => {
    if (!canConfirmImport) return;
    onImportBoth(uniqueInvRows, rawMounting, importMode);
    onClose();
  };

  const confirmLabel =
    uniqueInvRows.length > 0 && rawMounting.length > 0
      ? `Import Both (${uniqueInvRows.length} Receipt · ${rawMounting.length} Mount)`
      : uniqueInvRows.length > 0
        ? `Import ${uniqueInvRows.length} Receipt Row${uniqueInvRows.length === 1 ? '' : 's'}`
        : rawMounting.length > 0
          ? `Import ${rawMounting.length} Mount Row${rawMounting.length === 1 ? '' : 's'}`
          : 'Import';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white border border-[#e7ecc4] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#FBFDF1] border-b border-[#e7ecc4] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#667A00]" />
              Import Excel / CSV (Report &ldquo;A&rdquo; &amp; &ldquo;B&rdquo;)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically reads both sheets —{' '}
              <strong>New Tyre Receipt &ldquo;A&rdquo;</strong> and{' '}
              <strong>Tyre Issue / Mounting &ldquo;B&rdquo;</strong> — and saves
              each to its respective table. Duplicate punch numbers are blocked
              on Receipt only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto matrix-scroll">
          {/* Source Switcher + Template Button */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F2F5DE] rounded-full">
              <button
                type="button"
                onClick={() => {
                  setSourceTab('file');
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                  sourceTab === 'file'
                    ? 'bg-[#E7F53D] text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Excel / CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceTab('paste');
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                  sourceTab === 'paste'
                    ? 'bg-[#E7F53D] text-slate-950 shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste ({activeReport === 'inventory' ? 'Receipt' : 'Mount'})
              </button>
            </div>

            <button
              type="button"
              onClick={downloadCombinedTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-[#5F7200] bg-[#F6F9DF] border border-[#dce87a] hover:bg-[#E7F53D] hover:text-slate-950 rounded-full transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Dual-Sheet Template (.xlsx)
            </button>
          </div>

          {/* File Drop Zone */}
          {sourceTab === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleSelectedFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#9EB500] bg-[#F8FCE0]'
                  : 'border-[#d7e29a] bg-[#FCFDF5] hover:border-[#b5c60f] hover:bg-[#F7FAE0]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleSelectedFile(f);
                  e.target.value = '';
                }}
              />
              <div className="w-11 h-11 rounded-2xl bg-[#E7F53D] text-slate-950 flex items-center justify-center mx-auto mb-2.5 shadow-xs">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-900">
                {loading
                  ? 'Reading all worksheets...'
                  : fileName
                    ? `Selected: ${fileName}`
                    : 'Click to browse or drag & drop your Excel workbook (.xlsx / .xls) or CSV'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Both sheets (&ldquo;New Tyre Receipt Report A&rdquo; &amp;
                &ldquo;Tyre Issue Report B&rdquo;) are detected and saved
                automatically
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`Copy rows for ${activeReport === 'inventory' ? 'New Tyre Receipt ("A")' : 'Tyre Mounting & Demounting ("B")'} directly from Excel and paste here...`}
                className="w-full px-3 py-2.5 text-xs font-mono border border-slate-300 rounded-xl bg-[#FCFDF5] focus:bg-white focus:outline-none focus:border-[#b5c60f] resize-y"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="px-4 py-1.5 text-xs font-bold text-slate-950 bg-[#F2F6D5] border border-[#dce87a] hover:bg-[#E7F53D] rounded-full cursor-pointer"
                >
                  Preview Pasted Rows
                </button>
              </div>
            </div>
          )}

          {/* Error Notice */}
          {error && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Detected Sheets & Preview */}
          {hasAnyParsed && (
            <div className="space-y-3">
              {/* Detected Tabs + Mode Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {rawInventory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewTab('inventory')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        previewTab === 'inventory'
                          ? 'bg-[#E7F53D] text-slate-950 border-[#b5c60f]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-[#F7FAE0]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        Receipt &ldquo;A&rdquo;: {uniqueInvRows.length} new
                      </span>
                      {skippedPunchList.length > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {skippedPunchList.length} dup skipped
                        </span>
                      )}
                    </button>
                  )}

                  {rawMounting.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewTab('mounting')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        previewTab === 'mounting'
                          ? 'bg-[#E7F53D] text-slate-950 border-[#b5c60f]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-[#F7FAE0]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        Mount / Issue &ldquo;B&rdquo;: {rawMounting.length} rows
                      </span>
                    </button>
                  )}
                </div>

                {/* Append vs Replace */}
                <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="import-mode"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="accent-[#8DA100]"
                    />
                    Append ({existingInventoryCount}A / {existingMountingCount}B)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="import-mode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="accent-red-600"
                    />
                    Replace matched
                  </label>
                </div>
              </div>

              {/* Duplicate Warning Banner for Receipt Table ONLY */}
              {skippedPunchList.length > 0 && (
                <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <span className="font-bold">
                      {skippedPunchList.length} duplicate punch number
                      {skippedPunchList.length === 1 ? '' : 's'} skipped in
                      Receipt &ldquo;A&rdquo;:
                    </span>{' '}
                    <span className="font-mono text-[11px]">
                      {Array.from(new Set(skippedPunchList))
                        .slice(0, 12)
                        .join(', ')}
                      {new Set(skippedPunchList).size > 12 ? '…' : ''}
                    </span>
                    <div className="text-[11px] text-amber-700 mt-0.5">
                      Mount / Issue &ldquo;B&rdquo; rows allow duplicate punch
                      numbers and are all preserved.
                    </div>
                  </div>
                </div>
              )}

              {/* Sheet Source Caption */}
              <div className="text-[11px] text-slate-500 font-medium">
                {previewTab === 'inventory'
                  ? `Source sheet: ${invSheetName || 'Receipt'} · Showing first ${Math.min(8, uniqueInvRows.length)} of ${uniqueInvRows.length} unique rows to save`
                  : `Source sheet: ${mntSheetName || 'Mount / Issue'} · Showing first ${Math.min(8, rawMounting.length)} of ${rawMounting.length} rows to save`}
              </div>

              {/* Preview Table */}
              <div className="border border-[#e7ecc4] rounded-xl overflow-auto max-h-52 matrix-scroll">
                {previewTab === 'inventory' ? (
                  uniqueInvRows.length === 0 ? (
                    <div className="p-6 text-center text-xs font-semibold text-amber-800 bg-amber-50/60">
                      All punch numbers from this sheet already exist in the
                      Receipt table — nothing new to add.
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 bg-[#E7F53D] text-slate-950">
                        <tr>
                          <th className="border-r border-slate-400/40 px-2 py-1.5 text-center font-extrabold">
                            #
                          </th>
                          {INVENTORY_PREVIEW_COLS.map((c) => (
                            <th
                              key={c.key}
                              className="border-r last:border-r-0 border-slate-400/40 px-2 py-1.5 text-center font-extrabold whitespace-nowrap"
                            >
                              {c.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {uniqueInvRows.slice(0, 8).map((row, idx) => (
                          <tr
                            key={idx}
                            className="bg-white border-t border-slate-200"
                          >
                            <td className="border-r border-slate-200 px-2 py-1 text-center font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            {INVENTORY_PREVIEW_COLS.map((c) => (
                              <td
                                key={c.key}
                                className="border-r last:border-r-0 border-slate-200 px-2 py-1 text-center whitespace-nowrap font-mono text-slate-800"
                              >
                                {row[c.key] || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : (
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[#E7F53D] text-slate-950">
                      <tr>
                        <th className="border-r border-slate-400/40 px-2 py-1.5 text-center font-extrabold">
                          #
                        </th>
                        {MOUNTING_PREVIEW_COLS.map((c) => (
                          <th
                            key={c.key}
                            className="border-r last:border-r-0 border-slate-400/40 px-2 py-1.5 text-center font-extrabold whitespace-nowrap"
                          >
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rawMounting.slice(0, 8).map((row, idx) => (
                        <tr
                          key={idx}
                          className="bg-white border-t border-slate-200"
                        >
                          <td className="border-r border-slate-200 px-2 py-1 text-center font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          {MOUNTING_PREVIEW_COLS.map((c) => (
                            <td
                              key={c.key}
                              className="border-r last:border-r-0 border-slate-200 px-2 py-1 text-center whitespace-nowrap font-mono text-slate-800"
                            >
                              {row[c.key] === null ||
                              row[c.key] === undefined ||
                              row[c.key] === ''
                                ? '—'
                                : String(row[c.key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#FBFDF1] border-t border-[#e7ecc4] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-full hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirmImport}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-slate-950 bg-[#E7F53D] border border-[#cfe022] hover:bg-[#d8e829] disabled:opacity-45 disabled:cursor-not-allowed rounded-full cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
