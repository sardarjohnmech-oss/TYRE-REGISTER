import React from 'react';
import { FleetUnit } from '../types/fleet';
import {
  formatDepth,
  formatDisplayDate,
  formatDualDepth,
  formatTableDate,
  getActivePositions,
  getDefaultTyreSpec,
  getRegisterLocationCode,
  getTyreSeverity,
  getUnitAlertSummary,
  getUnitNotifications,
  inferMountedDate,
  inferMountingKms,
  inferTyreMake,
  inferTyrePattern,
  isDotExpired,
  POSITION_METADATA,
} from '../utils/tyreUtils';

interface PrintViewsProps {
  mode: 'matrix' | 'unit';
  units: FleetUnit[];
  selectedUnit: FleetUnit;
}

export const PrintViews: React.FC<PrintViewsProps> = ({
  mode,
  units,
  selectedUnit,
}) => {
  if (mode === 'unit') {
    const activePositions = getActivePositions(selectedUnit.axleConfig);
    const notifications = getUnitNotifications(selectedUnit);
    const { redCount, yellowCount } = getUnitAlertSummary(selectedUnit);

    return (
      <div className="hidden print:block p-4 text-slate-900 bg-white">
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3 mb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              FLEET TYRE INSPECTION REPORT
            </h1>
            <p className="text-sm font-semibold mt-0.5">
              {selectedUnit.unitNumber} — {selectedUnit.description}
            </p>
            <p className="text-xs text-slate-600">
              {selectedUnit.axleConfig.profileLabel}
            </p>
          </div>
          <div className="text-right text-xs space-y-0.5">
            <div>
              <strong>Last Inspected:</strong>{' '}
              {formatDisplayDate(selectedUnit.lastInspected)}
            </div>
            <div>
              <strong>Odometer:</strong>{' '}
              {selectedUnit.odometerKm.toLocaleString()} km
            </div>
            <div>
              <strong>Alerts:</strong> {redCount} Critical (Red) · {yellowCount}{' '}
              Warning (Yellow)
            </div>
          </div>
        </div>

        <table className="w-full border-collapse text-xs mb-5">
          <thead>
            <tr className="bg-[#E7F53D]">
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Location
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Punch Number
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Serial
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Make / Pattern
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                DOT
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Depth
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Status
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-left">
                Condition / Remark
              </th>
            </tr>
          </thead>
          <tbody>
            {activePositions.map((pos) => {
              const meta = POSITION_METADATA[pos];
              const tyre = selectedUnit.tyres[pos];
              const severity = getTyreSeverity(tyre);
              const expired = isDotExpired(tyre?.dotYear);

              return (
                <tr key={pos}>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono font-semibold">
                    {getRegisterLocationCode(pos, selectedUnit.axleConfig)}
                    <div className="text-[9px] font-sans text-slate-500 font-normal">
                      {meta.matrixGroup}
                    </div>
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono font-semibold">
                    {tyre?.punchNumber || '—'}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                    {tyre?.serialNumber || 'NIL'}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center">
                    {tyre?.make || inferTyreMake(tyre?.punchNumber)} ·{' '}
                    {tyre?.pattern ||
                      inferTyrePattern(tyre?.punchNumber, selectedUnit.category)}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                    {tyre?.dotYear ?? '—'}
                    {expired ? ' (EXP)' : ''}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                    {formatDualDepth(tyre)} ({formatDepth(tyre?.depthMm)})
                  </td>
                  <td
                    className={`border border-slate-400 px-2 py-1.5 text-center font-bold ${
                      severity === 'red'
                        ? 'bg-red-100 text-red-800'
                        : severity === 'yellow'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {severity === 'red'
                      ? 'Critical'
                      : severity === 'yellow'
                        ? 'Warning'
                        : severity === 'green'
                          ? 'Safe'
                          : '—'}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5">
                    {[tyre?.condition, tyre?.remark].filter(Boolean).join(' — ') ||
                      '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {notifications.length > 0 && (
          <div className="mb-4">
            <h2 className="text-xs font-bold uppercase mb-1.5">
              Active Alerts Summary ({notifications.length})
            </h2>
            <ul className="list-disc pl-5 text-xs space-y-0.5">
              {notifications.map((n) => (
                <li key={n.id}>
                  <strong>[{n.badge}]</strong> {n.title} — {n.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="border-t border-slate-300 pt-2 text-xs text-slate-600 flex justify-between">
          <span>Unit Remark: {selectedUnit.remark || '—'}</span>
          <span>Printed: {new Date().toLocaleDateString('en-GB')}</span>
        </div>
      </div>
    );
  }

  // Register Print View (17-Column Vertical Layout)
  return (
    <div className="hidden print:block p-2 text-slate-900 bg-white">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-base font-bold">
          MASTER FLEET TYRE REGISTER ({units.length} UNITS)
        </h1>
        <span className="text-xs">
          Printed: {new Date().toLocaleDateString('en-GB')}
        </span>
      </div>
      <table className="w-full border-collapse text-[8px]">
        <thead>
          <tr className="bg-[#E7F53D]">
            <th className="border border-slate-600 px-1 py-1 text-center">
              Unit Number
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Description
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Location
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Punch Number
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Serial Number
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Tyre Size
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Make
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Pattern
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              DOT
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Mounting Date
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Mounting KMS
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Depth
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Air Pressure
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Last Inspection
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Reading
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Status
            </th>
            <th className="border border-slate-600 px-1 py-1 text-center">
              Condition / Remark
            </th>
          </tr>
        </thead>
        <tbody>
          {units.map((u) => {
            const activePositions = getActivePositions(u.axleConfig);
            const defaultSpec = getDefaultTyreSpec(u.category);
            return (
              <React.Fragment key={u.id}>
                {activePositions.map((pos, idx) => {
                  const tyre = u.tyres[pos];
                  const sev = getTyreSeverity(tyre);
                  const expired = isDotExpired(tyre?.dotYear);
                  const readingKm = tyre?.mileageKm ?? u.odometerKm;
                  const mountingKm =
                    tyre?.mountingKms ?? inferMountingKms(readingKm);
                  const mountedDate =
                    tyre?.mountedDate ||
                    inferMountedDate(
                      tyre?.lastInspectedDate || u.lastInspected
                    );
                  const airPressure =
                    tyre?.pressurePsi ?? defaultSpec.pressurePsi;

                  return (
                    <tr key={`${u.id}-${pos}`}>
                      {idx === 0 && (
                        <>
                          <td
                            rowSpan={activePositions.length}
                            className="border border-slate-500 px-1 py-0.5 font-bold font-mono text-center align-middle"
                          >
                            {u.unitNumber}
                          </td>
                          <td
                            rowSpan={activePositions.length}
                            className="border border-slate-500 px-1 py-0.5 font-semibold text-center align-middle"
                          >
                            {u.description}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono font-semibold">
                        {getRegisterLocationCode(pos, u.axleConfig)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.punchNumber || '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.serialNumber || 'NIL'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.tyreSize || defaultSpec.tyreSize}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center">
                        {tyre?.make || inferTyreMake(tyre?.punchNumber)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.pattern ||
                          inferTyrePattern(tyre?.punchNumber, u.category)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {tyre?.dotYear ?? '—'}
                        {expired ? ' (EXP)' : ''}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center whitespace-nowrap">
                        {formatTableDate(mountedDate)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {mountingKm !== null && mountingKm !== undefined
                          ? mountingKm.toLocaleString()
                          : '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {formatDualDepth(tyre)}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {airPressure !== null && airPressure !== undefined
                          ? airPressure
                          : '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center whitespace-nowrap">
                        {formatTableDate(
                          tyre?.lastInspectedDate || u.lastInspected
                        )}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center font-mono">
                        {readingKm !== null && readingKm !== undefined
                          ? readingKm.toLocaleString()
                          : '—'}
                      </td>
                      <td
                        className={`border border-slate-400 px-1 py-0.5 text-center font-bold ${
                          sev === 'red'
                            ? 'bg-red-100 text-red-800'
                            : sev === 'yellow'
                              ? 'bg-amber-100 text-amber-800'
                              : sev === 'green'
                                ? 'bg-emerald-50 text-emerald-800'
                                : ''
                        }`}
                      >
                        {sev === 'red'
                          ? 'Critical'
                          : sev === 'yellow'
                            ? 'Warning'
                            : sev === 'green'
                              ? 'Safe'
                              : '—'}
                      </td>
                      <td className="border border-slate-400 px-1 py-0.5 text-center">
                        {tyre?.remark ||
                          (tyre?.condition && tyre.condition !== 'Good'
                            ? tyre.condition
                            : '')}
                      </td>
                    </tr>
                  );
                })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
