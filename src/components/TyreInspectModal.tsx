import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X, XCircle } from 'lucide-react';
import { FleetUnit, TyrePositionKey, TyreRecord } from '../types/fleet';
import {
  getDefaultTyreSpec,
  getPositionDisplayLabel,
  getResolvedTyreDepths,
  getTyreSeverity,
  isDotExpired,
} from '../utils/tyreUtils';

interface TyreInspectModalProps {
  unit: FleetUnit;
  position: TyrePositionKey;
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
  position,
  onClose,
  onSave,
}) => {
  const existing = unit.tyres[position];
  const defaultSpec = getDefaultTyreSpec(unit.category);

  const [punchNumber, setPunchNumber] = useState(existing?.punchNumber ?? '');
  const [tyreSize, setTyreSize] = useState(
    existing?.tyreSize ?? defaultSpec.tyreSize
  );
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
      : String(defaultSpec.pressurePsi)
  );
  const [dotYearStr, setDotYearStr] = useState(
    existing?.dotYear !== null && existing?.dotYear !== undefined
      ? String(existing.dotYear)
      : '2024'
  );
  const [condition, setCondition] = useState(existing?.condition ?? 'Good');
  const [remark, setRemark] = useState(existing?.remark ?? '');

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
  const parsedDot = dotYearStr.trim() === '' ? null : parseInt(dotYearStr, 10);

  const previewRecord: TyreRecord = {
    punchNumber: punchNumber.trim().toUpperCase(),
    serialNumber: existing?.serialNumber ?? 'NIL',
    make: existing?.make,
    pattern: existing?.pattern,
    tyreSize: tyreSize.trim().toUpperCase() || defaultSpec.tyreSize,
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
    mountedDate: existing?.mountedDate,
    mountingKms: existing?.mountingKms,
    lastInspectedDate: existing?.lastInspectedDate ?? unit.lastInspected,
    mileageKm: existing?.mileageKm ?? unit.odometerKm,
  };

  const severity = getTyreSeverity(previewRecord);
  const dotExpired = isDotExpired(previewRecord.dotYear);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(position, previewRecord);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspect-modal-title"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
                onChange={(e) => setPunchNumber(e.target.value)}
                placeholder="e.g. MCH-8841"
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
              />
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
                DOT / Manufacture Year
              </label>
              <input
                id="dot-input"
                type="number"
                min="2015"
                max="2030"
                value={dotYearStr}
                onChange={(e) => setDotYearStr(e.target.value)}
                placeholder="e.g. 2024"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#b5c60f] focus:ring-2 focus:ring-[#E7F53D]/60"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {dotExpired
                  ? `DOT ${previewRecord.dotYear} is expired (≤ 2021).`
                  : previewRecord.dotYear
                    ? `Valid DOT (expires after ${previewRecord.dotYear + 5}).`
                    : 'Enter 4-digit DOT year.'}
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
                    ? `Critical Status (Red): DOT ${previewRecord.dotYear} Expired`
                    : 'Critical Status (Red): Tread Depth ≤ 3.0mm'
                : severity === 'yellow'
                  ? 'Warning Status (Yellow): Tread Depth between 3.1mm and 4.0mm'
                  : severity === 'green'
                    ? 'Safe Status (Green): Tread Depth > 4.0mm & DOT Valid'
                    : 'Enter tread depth to compute safety threshold'}
            </span>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-slate-950 bg-[#E7F53D] border border-[#cfe022] rounded-lg hover:bg-[#d8e829] cursor-pointer"
            >
              Save Inspection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
