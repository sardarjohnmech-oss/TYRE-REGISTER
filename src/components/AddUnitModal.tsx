import React, { useState } from 'react';
import { Truck, X } from 'lucide-react';
import { AxleConfig, FleetUnit, VehicleCategory } from '../types/fleet';
import { detectAxleProfileFromDescription } from '../utils/tyreUtils';
import { TpmsBadge, WheelySafeBadge } from './DeviceBadges';

interface AddUnitModalProps {
  existingUnitNumbers: string[];
  editingUnit?: FleetUnit | null;
  onClose: () => void;
  onAddUnit: (unit: FleetUnit) => void;
  onUpdateUnit?: (unitId: string, patch: Partial<FleetUnit>) => void;
}

const CATEGORIES: VehicleCategory[] = [
  'Pickup',
  'Truck',
  'Prime Mover',
  'Trailer',
  'Bus',
];

export const AddUnitModal: React.FC<AddUnitModalProps> = ({
  existingUnitNumbers,
  editingUnit,
  onClose,
  onAddUnit,
  onUpdateUnit,
}) => {
  const isEditing = Boolean(editingUnit);
  const [unitNumber, setUnitNumber] = useState(editingUnit?.unitNumber ?? '');
  const [description, setDescription] = useState(
    editingUnit?.description ?? ''
  );
  const [manualOverride, setManualOverride] = useState(isEditing);

  const [category, setCategory] = useState<VehicleCategory>(
    editingUnit?.category ?? 'Truck'
  );
  const [hasFrontAxle, setHasFrontAxle] = useState(
    editingUnit?.axleConfig.hasFrontAxle ?? true
  );
  const [rearAxleCount, setRearAxleCount] = useState<1 | 2 | 3>(
    editingUnit?.axleConfig.rearAxleCount ?? 2
  );
  const [rearAxleType, setRearAxleType] = useState<'single' | 'dual'>(
    editingUnit?.axleConfig.rearAxleType ?? 'dual'
  );
  const [spareCount, setSpareCount] = useState<0 | 1 | 2>(
    editingUnit?.axleConfig.spareCount ?? 2
  );
  const [odometerKm, setOdometerKm] = useState(
    editingUnit ? String(editingUnit.odometerKm) : '0'
  );
  const [wheelySafeInstalled, setWheelySafeInstalled] = useState(
    Boolean(editingUnit?.wheelySafeInstalled)
  );
  const [tpmsInstalled, setTpmsInstalled] = useState(
    Boolean(editingUnit?.tpmsInstalled)
  );
  const [error, setError] = useState('');

  const handleDescriptionChange = (val: string) => {
    setDescription(val);
    if (!manualOverride) {
      const detected = detectAxleProfileFromDescription(val, unitNumber);
      setCategory(detected.category);
      setHasFrontAxle(detected.axleConfig.hasFrontAxle);
      setRearAxleCount(detected.axleConfig.rearAxleCount);
      setRearAxleType(detected.axleConfig.rearAxleType);
      setSpareCount(detected.axleConfig.spareCount);
    }
  };

  const handleUnitNumberChange = (val: string) => {
    setUnitNumber(val);
    setError('');
    if (!manualOverride) {
      const detected = detectAxleProfileFromDescription(description, val);
      setCategory(detected.category);
      setHasFrontAxle(detected.axleConfig.hasFrontAxle);
      setRearAxleCount(detected.axleConfig.rearAxleCount);
      setRearAxleType(detected.axleConfig.rearAxleType);
      setSpareCount(detected.axleConfig.spareCount);
    }
  };

  const buildProfileLabel = (): string => {
    const frontPart = hasFrontAxle ? 'Front + ' : 'No Front Steer, ';
    const rearLabel = `${rearAxleCount} ${rearAxleType === 'dual' ? 'Dual' : 'Single'} Rear${rearAxleCount > 1 ? 's' : ''}`;
    const spareLabel = `${spareCount} Spare${spareCount === 1 ? '' : 's'}`;
    const totalAxles = (hasFrontAxle ? 1 : 0) + rearAxleCount;
    return `${totalAxles}-Axle ${category} (${frontPart}${rearLabel} + ${spareLabel})`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUnit = unitNumber.trim().toUpperCase();
    const cleanDesc = description.trim().toUpperCase();

    if (!cleanUnit) {
      setError('Unit Number is required.');
      return;
    }
    if (!cleanDesc) {
      setError('Vehicle Description is required.');
      return;
    }
    const originalUnitNum = editingUnit?.unitNumber.trim().toUpperCase();
    if (
      cleanUnit !== originalUnitNum &&
      existingUnitNumbers.some(
        (num) => num.trim().toUpperCase() === cleanUnit
      )
    ) {
      setError(`Unit ${cleanUnit} already exists in the register.`);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const km = parseInt(odometerKm, 10);
    const cleanKm = Number.isNaN(km) ? 0 : Math.max(0, km);

    const axleConfig: AxleConfig = {
      profileLabel: buildProfileLabel(),
      hasFrontAxle,
      rearAxleCount,
      rearAxleType,
      spareCount,
    };

    if (editingUnit && onUpdateUnit) {
      onUpdateUnit(editingUnit.id, {
        unitNumber: cleanUnit,
        description: cleanDesc,
        category,
        axleConfig,
        odometerKm: cleanKm,
        wheelySafeInstalled,
        tpmsInstalled,
      });
      onClose();
      return;
    }

    const newUnit: FleetUnit = {
      id: cleanUnit,
      unitNumber: cleanUnit,
      description: cleanDesc,
      category,
      axleConfig,
      lastInspected: today,
      odometerKm: cleanKm,
      odometerDate: today,
      remark: 'New unit added to fleet register.',
      wheelySafeInstalled,
      tpmsInstalled,
      tyres: {},
    };

    onAddUnit(newUnit);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-unit-title"
      >
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Truck className="w-5 h-5 text-[#758A00]" />
            <div>
              <h2
                id="add-unit-title"
                className="text-base font-bold text-slate-900"
              >
                {isEditing ? `Edit Unit · ${editingUnit?.unitNumber}` : 'Add New Fleet Unit'}
              </h2>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? 'Update unit details, axle configuration, and installed safety devices.'
                  : 'Axle configuration auto-detects from description or can be set manually.'}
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

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto matrix-scroll flex-1 min-h-0">
          {error && (
            <div className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="new-unit-num"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Unit Number
              </label>
              <input
                id="new-unit-num"
                type="text"
                value={unitNumber}
                onChange={(e) => handleUnitNumberChange(e.target.value)}
                placeholder="e.g. VT-855"
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-unit-desc"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Description
              </label>
              <input
                id="new-unit-desc"
                type="text"
                value={description}
                onChange={(e) => handleDescriptionChange(e.target.value)}
                placeholder="e.g. FLAT BED TRAILER GORICA or PRIME MOVER 6X4"
                className="w-full px-3 py-2 text-sm uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-unit-cat"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Vehicle Category
              </label>
              <select
                id="new-unit-cat"
                value={category}
                onChange={(e) => {
                  setManualOverride(true);
                  setCategory(e.target.value as VehicleCategory);
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-unit-odo"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Initial Odometer (km)
              </label>
              <input
                id="new-unit-odo"
                type="number"
                min="0"
                value={odometerKm}
                onChange={(e) => setOdometerKm(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#b5c60f]"
              />
            </div>
          </div>

          {/* Axle Configuration Toggles */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                Axle Configuration
              </span>
              <span className="text-[11px] text-slate-500">
                {manualOverride ? 'Manual override' : 'Auto-detected'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Front Steer Axle
                </label>
                <div className="flex rounded-lg border border-slate-300 overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => {
                      setManualOverride(true);
                      setHasFrontAxle(true);
                    }}
                    className={`flex-1 py-1.5 font-semibold cursor-pointer ${
                      hasFrontAxle
                        ? 'bg-[#E7F53D] text-slate-950'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setManualOverride(true);
                      setHasFrontAxle(false);
                    }}
                    className={`flex-1 py-1.5 font-semibold cursor-pointer ${
                      !hasFrontAxle
                        ? 'bg-[#E7F53D] text-slate-950'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Rear Axles
                </label>
                <div className="flex rounded-lg border border-slate-300 overflow-hidden bg-white">
                  {([1, 2, 3] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        setManualOverride(true);
                        setRearAxleCount(cnt);
                      }}
                      className={`flex-1 py-1.5 font-semibold cursor-pointer ${
                        rearAxleCount === cnt
                          ? 'bg-[#E7F53D] text-slate-950'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Rear Wheels
                </label>
                <div className="flex rounded-lg border border-slate-300 overflow-hidden bg-white">
                  {(['single', 'dual'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setManualOverride(true);
                        setRearAxleType(t);
                      }}
                      className={`flex-1 py-1.5 font-semibold capitalize cursor-pointer ${
                        rearAxleType === t
                          ? 'bg-[#E7F53D] text-slate-950'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Spare Tyres
                </label>
                <div className="flex rounded-lg border border-slate-300 overflow-hidden bg-white">
                  {([0, 1, 2] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setManualOverride(true);
                        setSpareCount(sp);
                      }}
                      className={`flex-1 py-1.5 font-semibold cursor-pointer ${
                        spareCount === sp
                          ? 'bg-[#E7F53D] text-slate-950'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-xs font-medium text-slate-700 pt-1">
              Profile: <span className="font-semibold">{buildProfileLabel()}</span>{' '}
              <span className="text-slate-400">
                ·{' '}
                {(hasFrontAxle ? 2 : 0) +
                  rearAxleCount * (rearAxleType === 'dual' ? 4 : 2) +
                  spareCount}{' '}
                tyre positions
              </span>
            </div>
          </div>

          {/* Installed Safety Devices Checkboxes */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                Installed Safety Devices
              </span>
              <span className="text-[11px] text-slate-500">
                Select installed system(s)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label
                className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                  wheelySafeInstalled
                    ? 'bg-[#F7FAE0] border-[#b5c60f] ring-1 ring-[#b5c60f]/40 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={wheelySafeInstalled}
                  onChange={(e) => setWheelySafeInstalled(e.target.checked)}
                  className="w-4 h-4 rounded accent-slate-900 cursor-pointer shrink-0"
                />
                <WheelySafeBadge
                  className={`w-10 h-10 transition-opacity ${
                    wheelySafeInstalled ? 'opacity-100' : 'opacity-65'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 leading-tight">
                    Wheely Safe
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {wheelySafeInstalled ? 'Installed' : 'Not installed'}
                  </div>
                </div>
              </label>

              <label
                className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                  tpmsInstalled
                    ? 'bg-[#F7FAE0] border-[#b5c60f] ring-1 ring-[#b5c60f]/40 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={tpmsInstalled}
                  onChange={(e) => setTpmsInstalled(e.target.checked)}
                  className="w-4 h-4 rounded accent-slate-900 cursor-pointer shrink-0"
                />
                <TpmsBadge
                  className={`w-10 h-10 transition-opacity ${
                    tpmsInstalled ? 'opacity-100' : 'opacity-65'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 leading-tight">
                    TPMS
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {tpmsInstalled ? 'Installed' : 'Not installed'}
                  </div>
                </div>
              </label>
            </div>
          </div>
          </div>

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
              className="px-4 py-2 text-xs font-bold text-slate-950 bg-[#E7F53D] border border-[#cfe022] rounded-lg hover:bg-[#d8e829] cursor-pointer"
            >
              {isEditing ? 'Save Changes' : 'Add Unit to Register'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
