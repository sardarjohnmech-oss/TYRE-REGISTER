import React from 'react';
import { FleetUnit } from '../types/fleet';
import {
  ALL_POSITION_KEYS,
  formatDepth,
  formatDisplayDate,
  getActivePositions,
  getTyreSeverity,
  getUnitAlertSummary,
  getUnitNotifications,
  isDotExpired,
  isPositionActive,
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
            <tr className="bg-amber-300">
              <th className="border border-slate-500 px-2 py-1.5 text-left">
                Axle / Position
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Code
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Punch Number
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                Tread Depth
              </th>
              <th className="border border-slate-500 px-2 py-1.5 text-center">
                DOT Year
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
                  <td className="border border-slate-400 px-2 py-1.5 font-medium">
                    {meta.matrixGroup} · {meta.matrixCol}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                    {meta.shortAlertCode}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono font-semibold">
                    {tyre?.punchNumber || '—'}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                    {formatDepth(tyre?.depthMm)}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                    {tyre?.dotYear ?? '—'}
                    {expired ? ' (EXP)' : ''}
                  </td>
                  <td
                    className={`border border-slate-400 px-2 py-1.5 text-center font-bold uppercase ${
                      severity === 'red'
                        ? 'bg-red-100 text-red-800'
                        : severity === 'yellow'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {severity === 'red'
                      ? 'CRITICAL'
                      : severity === 'yellow'
                        ? 'WARNING'
                        : severity === 'green'
                          ? 'SAFE'
                          : 'N/A'}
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

  // Matrix Print View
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
      <table className="w-full border-collapse text-[9px]">
        <thead>
          <tr>
            <th
              rowSpan={2}
              className="border border-slate-600 bg-amber-300 px-1 py-1"
            >
              Unit
            </th>
            <th
              rowSpan={2}
              className="border border-slate-600 bg-amber-300 px-1 py-1"
            >
              Description
            </th>
            <th
              colSpan={2}
              className="border border-slate-600 bg-amber-400 px-1 py-0.5"
            >
              FRONT
            </th>
            <th
              colSpan={4}
              className="border border-slate-600 bg-amber-400 px-1 py-0.5"
            >
              REAR AXLE - 1
            </th>
            <th
              colSpan={4}
              className="border border-slate-600 bg-amber-400 px-1 py-0.5"
            >
              REAR AXLE - 2
            </th>
            <th
              colSpan={4}
              className="border border-slate-600 bg-amber-400 px-1 py-0.5"
            >
              REAR AXLE - 3
            </th>
            <th
              colSpan={2}
              className="border border-slate-600 bg-amber-400 px-1 py-0.5"
            >
              SPARE
            </th>
            <th
              rowSpan={2}
              className="border border-slate-600 bg-slate-200 px-1 py-1"
            >
              Remark
            </th>
          </tr>
          <tr className="bg-amber-200">
            {ALL_POSITION_KEYS.map((pos) => (
              <th key={pos} className="border border-slate-600 px-0.5 py-0.5">
                {POSITION_METADATA[pos].matrixCol}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {units.map((u) => (
            <React.Fragment key={u.id}>
              <tr>
                <td
                  rowSpan={2}
                  className="border border-slate-500 bg-amber-50 px-1 py-0.5 font-bold font-mono text-center"
                >
                  {u.unitNumber}
                </td>
                <td
                  rowSpan={2}
                  className="border border-slate-500 bg-amber-50 px-1 py-0.5 font-semibold"
                >
                  {u.description}
                </td>
                {ALL_POSITION_KEYS.map((pos) =>
                  isPositionActive(u.axleConfig, pos) ? (
                    <td
                      key={`${u.id}-${pos}-p`}
                      className="border-x border-t border-slate-500 px-0.5 py-0.5 text-center font-mono"
                    >
                      {u.tyres[pos]?.punchNumber || '—'}
                    </td>
                  ) : (
                    <td
                      key={`${u.id}-${pos}-p`}
                      rowSpan={2}
                      className="border border-slate-400 bg-slate-100 text-center text-slate-400"
                    >
                      N/A
                    </td>
                  )
                )}
                <td rowSpan={2} className="border border-slate-500 px-1 py-0.5">
                  {u.remark}
                </td>
              </tr>
              <tr>
                {ALL_POSITION_KEYS.map((pos) => {
                  if (!isPositionActive(u.axleConfig, pos)) return null;
                  const sev = getTyreSeverity(u.tyres[pos]);
                  return (
                    <td
                      key={`${u.id}-${pos}-d`}
                      className={`border-x border-b border-slate-500 px-0.5 py-0.5 text-center font-mono font-bold ${
                        sev === 'red'
                          ? 'bg-red-100 text-red-800'
                          : sev === 'yellow'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {formatDepth(u.tyres[pos]?.depthMm)}
                    </td>
                  );
                })}
              </tr>
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
};
