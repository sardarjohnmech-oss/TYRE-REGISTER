import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X, XCircle } from 'lucide-react';
import {
  FleetUnit,
  NewTyreReceiptRow,
  TyrePositionKey,
  TyreRecord,
} from '../types/fleet';
import {
  buildAutoPatchFromReceipt,
  findDuplicatePunchInFleet,
  getDefaultTyreSpec,
  formatDotCode,
  getDotExpiryInfo,
  getPositionDisplayLabel,
  getResolvedTyreDepths,
  getTyreSeverity,
  parseDotValue,
} from '../utils/tyreUtils';

interface TyreInspectModalProps {
  unit: FleetUnit;
  allUnits: FleetUnit[];
  position: TyrePositionKey;
  inventoryRows: NewTyreReceiptRow[];
  onClose: () => void;
  onSave: (position: TyrePositionKey, record: TyreRecord) => void;
}

const CONDITION_PRESETS = [
  'Good',
  'No Damage Noticed',
  'Even Wear',
  'Shoulder Wear',
  'Uneven Wear',
  'Sidewall Cut',
  'Retreaded',
  'DOT Expired',
  'Critical Tread',
];

export const TyreInspectModal: React.FC<TyreInspectModalProps> = ({
  unit,
  allUnits,
  position,
  inventoryRows,
  onClose,
  onSave,
}) => {
  const existing = unit.tyres[position];
  const hasInspectedDate = Boolean(existing?.lastInspectedDate);
  const defaultSpec = getDefaultTyreSpec(unit.category);

  const [punchNumber, setPunchNumber] = useState(existing?.punchNumber ?? '');
  const [tyreSize, setTyreSize] = useState(
    existing?.tyreSize ?? (hasInspectedDate ? defaultSpec.tyreSize : '')
  );
  const [matchedMeta, setMatchedMeta] = useState<{
    serialNumber?: string;
    make?: string;
    pattern?: string;
    mountedDate?: string;
    label?: string;
  }>({
    serialNumber: existing?.serialNumber,
    make: existing?.make,
    pattern: existing?.pattern,
    mountedDate: existing?.mountedDate,
  });
  const resolvedDepths = getResolvedTyreDepths(existing);
  const [depthOuterStr, setDepthOuterStr] = useState(
    resolvedDepths.outer !== null && resolvedDepths.outer !== undefined
      ? String(resolvedDepths.outer)
      : ''
  );
  const [depthInnerStr, setDepthInnerStr] = useState(
    resolvedDepths.inner !== null && resolvedDepths.inner !== undefined
      ? String(resolvedDepths.inner)
      : ''
  );
  const [pressureStr, setPressureStr] = useState(
    existing?.pressurePsi !== null && existing?.pressurePsi !== undefined
      ? String(existing.pressurePsi)
      : hasInspectedDate
        ? String(defaultSpec.pressurePsi)
        : ''
  );
  const [dotYearStr, setDotYearStr] = useState(
    existing?.dotYear !== null && existing?.dotYear !== undefined
      ? String(existing.dotYear)
      : ''
  );
  const [condition, setCondition] = useState(existing?.condition ?? 'Good');
  const [remark, setRemark] = useState(existing?.remark ?? '');

  const handlePunchChange = (nextVal: string) => {
    setPunchNumber(nextVal);
    const matched = buildAutoPatchFromReceipt(nextVal, inventoryRows);
    if (matched) {
      const p = matched.patch;
      if (p.tyreSize) setTyreSize(p.tyreSize);
      if (p.dotYear !== undefined && p.dotYear !== null) {
        setDotYearStr(String(p.dotYear));
      }
      if (p.depthOuterMm !== undefined && p.depthOuterMm !== null) {
        setDepthOuterStr(String(p.depthOuterMm));
      }
      if (p.depthInnerMm !== undefined && p.depthInnerMm !== null) {
        setDepthInnerStr(String(p.depthInnerMm));
      }
      const parts = [
        p.make,
        p.tyreSize,
        p.pattern,
        p.dotYear ? `DOT ${p.dotYear}` : '',
      ].filter(Boolean);
      setMatchedMeta({
        serialNumber: p.serialNumber ?? matchedMeta.serialNumber,
        make: p.make ?? matchedMeta.make,
        pattern: p.pattern ?? matchedMeta.pattern,
        mountedDate: p.mountedDate ?? matchedMeta.mountedDate,
        label: `Matched Receipt "A"${parts.length > 0 ? `: ${parts.join(' · ')}` : ''}`,
      });
    } else {
      setMatchedMeta((prev) => ({ ...prev, label: undefined }));
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const clampDepth = (raw: string): number | null => {
    if (raw.trim() === '') return null;
    const num = parseFloat(raw);
    if (Number.isNaN(num)) return null;
    return Math.max(0, Math.min(30, Math.round(num * 10) / 10));
  };
  const parsedOuterValue = clampDepth(depthOuterStr);
  const parsedInnerValue = clampDepth(depthInnerStr);
  const validDepths = [parsedOuterValue, parsedInnerValue].filter(
    (v): v is number => v !== null
  );
  const parsedDepthValue =
    validDepths.length > 0 ? Math.min(...validDepths) : null;

  const parsedPressure =
    pressureStr.trim() === '' ? null : parseInt(pressureStr, 10);
  const parsedDot = dotYearStr.trim() === '' ? null : parseDotValue(dotYearStr);

  const previewRecord: TyreRecord = {
    punchNumber: punchNumber.trim().toUpperCase(),
    serialNumber: matchedMeta.serialNumber ?? existing?.serialNumber ?? '',
    make: matchedMeta.make ?? existing?.make,
    pattern: matchedMeta.pattern ?? existing?.pattern,
    tyreSize: tyreSize.trim().toUpperCase(),
    depthMm: parsedDepthValue,
    depthOuterMm: parsedOuterValue,
    depthInnerMm: parsedInnerValue,
    pressurePsi:
      parsedPressure !== null && !Number.isNaN(parsedPressure)
        ? Math.max(0, Math.min(200, parsedPressure))
        : null,
    dotYear:
      parsedDot !== null && !Number.isNaN(parsedDot) ? parsedDot : null,
    condition: condition.trim() || 'Good',
    remark: remark.trim(),
    mountedDate: matchedMeta.mountedDate ?? existing?.mountedDate,
    mountingKms: existing?.mountingKms,
    lastInspectedDate:
      parsedDepthValue !== null || parsedPressure !== null
        ? (existing?.lastInspectedDate ?? unit.lastInspected)
        : existing?.lastInspectedDate,
    mileageKm:
      parsedDepthValue !== null || parsedPressure !== null
        ? (existing?.mileageKm ?? unit.odometerKm)
        : existing?.mileageKm,
  };

  const duplicateMatch = findDuplicatePunchInFleet(
    allUnits,
    punchNumber,
    unit.id,
    position
  );
  const severity = getTyreSeverity(previewRecord);
  const dotInfo = getDotExpiryInfo(previewRecord.dotYear);
  const dotExpired = Boolean(dotInfo?.isExpired);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateMatch) return;
    onSave(position, previewRecord);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspect-modal-title"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="inspect-modal-title"
              className="text-base font-bold text-slate-900"
            >
              Tyre Inspection Entry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes sync immediately to schematic, alerts, and register matrix.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto matrix-scroll flex-1 min-h-0">
          {/* Read-only Unit & Position */}
          <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                Unit Number
              </div>
              <div className="font-mono font-bold text-sm text-slate-900 mt-0.5">
                {unit.unitNumber}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                Tyre Position
              </div>
              <div className="font-semibold text-sm text-slate-900 mt-0.5">
                {getPositionDisplayLabel(position, unit.axleConfig)}
              </div>
            </div>
          </div>

          {/* Punch Number + Tyre Size */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="punch-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tyre Punch Number
              </label>
              <input
                id="punch-input"
                type="text"
                value={punchNumber}
                onChange={(e) => handlePunchChange(e.target.value)}
                placeholder="e.g. STS262114"
                className={`w-full px-3 py-2 text-sm font-mono uppercase border rounded-lg focus:outline-none focus:ring-2 ${
                  duplicateMatch
                    ? 'bg-red-100 border-red-500 text-red-900 font-bold focus:ring-red-300'
                    : 'bg-white border-slate-300 text-slate-900 focus:border-[#b5c60f] focus:ring-[#E7F53D]/60'
                }`}
              />
              {duplicateMatch && (
                <p className="text-[11px] font-semibold text-red-600 mt-1">
                  Already registered on {duplicateMatch.unitNumber} (
                  {duplicateMatch.locationCode}). Each punch number must be
                  unique.
                </p>
              )}
              {!duplicateMatch && matchedMeta.label && (
                <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                  {matchedMeta.label}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="size-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tyre Size / Spec
              </label>
              <input
                id="size-input"
                type="text"
                value={tyreSize}
                onChange={(e) => setTyreSize(e.target.value)}
                placeholder="e.g. 315/80R22.5"
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
              />
            </div>
          </div>

          {/* Tread Depth + Pressure */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="depth-outer-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tread Depth — Outer | Inner (mm)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="depth-outer-input"
                  type="number"
                  step="0.1"
                  min="0"
                  max="30"
                  value={depthOuterStr}
                  onChange={(e) => setDepthOuterStr(e.target.value)}
                  placeholder="Outer"
                  aria-label="Outer tread depth (mm)"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
                />
                <input
                  id="depth-inner-input"
                  type="number"
                  step="0.1"
                  min="0"
                  max="30"
                  value={depthInnerStr}
                  onChange={(e) => setDepthInnerStr(e.target.value)}
                  placeholder="Inner"
                  aria-label="Inner tread depth (mm)"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="pressure-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Pressure (psi)
              </label>
              <input
                id="pressure-input"
                type="number"
                min="0"
                max="200"
                value={pressureStr}
                onChange={(e) => setPressureStr(e.target.value)}
                placeholder="e.g. 120"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
              />
            </div>
          </div>

          {/* DOT Year + Condition */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="dot-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                DOT Code (WWYY) or Year
              </label>
              <input
                id="dot-input"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={dotYearStr}
                onChange={(e) =>
                  setDotYearStr(e.target.value.replace(/\D/g, ''))
                }
                placeholder="e.g. 3426 or 2024"
                className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${
                  dotExpired
                    ? 'bg-red-50 border-red-400 text-red-700 font-bold focus:ring-2 focus:ring-red-200'
                    : 'bg-white border-slate-300 text-slate-900 focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60'
                }`}
              />
              <p
                className={`text-[11px] mt-1 font-medium ${
                  dotExpired ? 'text-red-600' : 'text-slate-500'
                }`}
              >
                {dotInfo
                  ? dotInfo.tooltip
                  : 'Enter 4-digit WWYY (e.g. 3426 = W34/2026) or YYYY.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="condition-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Condition / Status Note
              </label>
              <select
                id="condition-select"
                value={
                  CONDITION_PRESETS.includes(condition) ? condition : 'Custom'
                }
                onChange={(e) => {
                  if (e.target.value !== 'Custom') {
                    setCondition(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
              >
                {CONDITION_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Remark */}
          <div>
            <label
              htmlFor="tyre-remark"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Inspection Remark
            </label>
            <textarea
              id="tyre-remark"
              rows={2}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="Workshop observation, rotation plan, or replacement note..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60 resize-none"
            />
          </div>

          {/* Live Threshold Evaluation Preview */}
          <div
            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
              severity === 'red'
                ? 'bg-red-50 border-red-200 text-red-700'
                : severity === 'yellow'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : severity === 'green'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {severity === 'red' ? (
              <XCircle className="w-4 h-4 shrink-0" />
            ) : severity === 'yellow' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {severity === 'red'
                ? dotExpired &&
                  previewRecord.depthMm !== null &&
                  previewRecord.depthMm <= 3.0
                  ? 'Critical Status (Red): Tread Depth ≤ 3.0mm and DOT Expired'
                  : dotExpired
                    ? `Critical Status (Red): ${dotInfo ? `DOT ${dotInfo.code}` : `DOT ${formatDotCode(previewRecord.dotYear)}`} Expired`
                    : 'Critical Status (Red): Tread Depth ≤ 3.0mm'
                : severity === 'yellow'
                  ? 'Warning Status (Yellow): Tread Depth between 3.1mm and 4.0mm'
                  : severity === 'green'
                    ? 'Safe Status (Green): Tread Depth > 4.0mm & DOT Valid'
                    : 'Enter tread depth to compute safety threshold'}
            </span>
          </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(duplicateMatch)}
              className="px-4 py-2 text-xs font-bold text-slate-950 bg-[#E7F53D] border border-[#cfe022] rounded-lg hover:bg-[#d8e829] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Save Inspection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
