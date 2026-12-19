import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Gauge,
  PackagePlus,
  RotateCcw,
  TableProperties,
} from 'lucide-react';
import { AddUnitModal } from './components/AddUnitModal';
import { HeaderBanner } from './components/HeaderBanner';
import { InventoryReceiptReport } from './components/InventoryReceiptReport';
import { MountingReport } from './components/MountingReport';
import { PrintOrientation } from './components/PrintMenuButton';
import { PrintViews } from './components/PrintViews';
import { TyreInspectModal } from './components/TyreInspectModal';
import { TyreInspectionDashboard } from './components/TyreInspectionDashboard';
import { TyreRegisterMatrix } from './components/TyreRegisterMatrix';
import { INITIAL_FLEET_UNITS } from './data/initialFleet';
import {
  INITIAL_INVENTORY_RECEIPTS,
  INITIAL_MOUNTING_LOGS,
} from './data/initialReports';
import {
  AlertFilter,
  FleetUnit,
  MountingLogRow,
  NewTyreReceiptRow,
  TyrePositionKey,
  TyreRecord,
  ViewMode,
} from './types/fleet';
import { exportFleetToCSV } from './utils/tyreUtils';

const STORAGE_KEY = 'fleet_tyre_register_v1';
const INVENTORY_STORAGE_KEY = 'fleet_inventory_receipts_v1';
const MOUNTING_STORAGE_KEY = 'fleet_mounting_logs_v1';

function loadFromStorage<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as T[];
    }
  } catch {
    // Fall back to seed data if storage is unavailable or corrupted
  }
  return fallback;
}


export default function App() {
  const [units, setUnits] = useState<FleetUnit[]>(() =>
    loadFromStorage(STORAGE_KEY, INITIAL_FLEET_UNITS)
  );
  const [inventoryRows, setInventoryRows] = useState<NewTyreReceiptRow[]>(() =>
    loadFromStorage(INVENTORY_STORAGE_KEY, INITIAL_INVENTORY_RECEIPTS)
  );
  const [mountingRows, setMountingRows] = useState<MountingLogRow[]>(() =>
    loadFromStorage(MOUNTING_STORAGE_KEY, INITIAL_MOUNTING_LOGS)
  );
  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('VT-699');
  const [inspectingPosition, setInspectingPosition] =
    useState<TyrePositionKey | null>(null);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [printMode, setPrintMode] = useState<
    'matrix' | 'unit' | 'inventory' | 'mounting'
  >('matrix');
  const [printOrientation, setPrintOrientation] =
    useState<PrintOrientation>('landscape');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(units));
    } catch {
      // Ignore storage quota errors
    }
  }, [units]);

  useEffect(() => {
    try {
      localStorage.setItem(
        INVENTORY_STORAGE_KEY,
        JSON.stringify(inventoryRows)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [inventoryRows]);

  useEffect(() => {
    try {
      localStorage.setItem(MOUNTING_STORAGE_KEY, JSON.stringify(mountingRows));
    } catch {
      // Ignore storage quota errors
    }
  }, [mountingRows]);

  const selectedUnit = useMemo(() => {
    return (
      units.find((u) => u.id === selectedUnitId) ??
      units[0] ??
      INITIAL_FLEET_UNITS[0]
    );
  }, [units, selectedUnitId]);

  const handleSelectUnitForInspection = (unitId: string) => {
    setSelectedUnitId(unitId);
    setViewMode('inspection');
    setPrintMode('unit');
  };

  const handleUpdateTyre = (
    unitId: string,
    position: TyrePositionKey,
    patch: Partial<TyreRecord>
  ) => {
    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== unitId) return unit;
        const current: TyreRecord = unit.tyres[position] ?? {
          punchNumber: '',
          depthMm: null,
          dotYear: 2024,
          condition: 'Good',
          remark: '',
        };
        return {
          ...unit,
          tyres: {
            ...unit.tyres,
            [position]: { ...current, ...patch },
          },
        };
      })
    );
  };

  const handleSaveTyreFromModal = (
    position: TyrePositionKey,
    record: TyreRecord
  ) => {
    handleUpdateTyre(selectedUnit.id, position, record);
    setInspectingPosition(null);
  };

  const handleUpdateUnitRemark = (unitId: string, remark: string) => {
    setUnits((prev) =>
      prev.map((unit) => (unit.id === unitId ? { ...unit, remark } : unit))
    );
  };

  const handleUpdateInspectionMeta = (
    unitId: string,
    patch: { lastInspected?: string; odometerKm?: number; odometerDate?: string }
  ) => {
    setUnits((prev) =>
      prev.map((unit) => (unit.id === unitId ? { ...unit, ...patch } : unit))
    );
  };

  const handleAddUnit = (newUnit: FleetUnit) => {
    setUnits((prev) => [newUnit, ...prev]);
    setShowAddUnit(false);
    setSelectedUnitId(newUnit.id);
  };

  const handleAddInventoryRow = (
    draft: Omit<NewTyreReceiptRow, 'id' | 'srNo'>
  ) => {
    setInventoryRows((prev) => {
      const nextSr =
        prev.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
      return [
        ...prev,
        { ...draft, id: `inv-${Date.now()}`, srNo: nextSr },
      ];
    });
  };

  const handleUpdateInventoryRow = (
    id: string,
    patch: Partial<NewTyreReceiptRow>
  ) => {
    setInventoryRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const handleDeleteInventoryRow = (id: string) => {
    setInventoryRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddMountingRow = (
    draft: Omit<MountingLogRow, 'id' | 'srNo'>
  ) => {
    setMountingRows((prev) => {
      const nextSr =
        prev.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
      return [
        ...prev,
        { ...draft, id: `mnt-${Date.now()}`, srNo: nextSr },
      ];
    });
  };

  const handleUpdateMountingRow = (
    id: string,
    patch: Partial<MountingLogRow>
  ) => {
    setMountingRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const handleDeleteMountingRow = (id: string) => {
    setMountingRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleResetDemoData = () => {
    setUnits(INITIAL_FLEET_UNITS);
    setInventoryRows(INITIAL_INVENTORY_RECEIPTS);
    setMountingRows(INITIAL_MOUNTING_LOGS);
    setSelectedUnitId('VT-699');
    setAlertFilter('all');
  };

  const triggerPrint = (
    mode: 'matrix' | 'unit' | 'inventory' | 'mounting',
    orientation?: PrintOrientation,
    unitId?: string
  ) => {
    if (unitId) {
      setSelectedUnitId(unitId);
    }
    if (orientation) {
      setPrintOrientation(orientation);
    }
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const isMatrixAllActive = viewMode === 'matrix' && alertFilter === 'all';
  const isAlertsActive = viewMode === 'matrix' && alertFilter !== 'all';

  return (
    <div className="min-h-screen bg-[#F6F8EB] text-slate-900">
      {/* Screen UI (hidden when printing) */}
      <div className="no-print flex flex-col md:flex-row min-h-screen max-w-[1540px] mx-auto px-3 sm:px-5 py-4 gap-5">
        {/* Left Vertical Icon Rail */}
        <aside
          aria-label="Primary navigation"
          className="flex md:flex-col items-center justify-between gap-4 md:w-[76px] shrink-0"
        >
          <div className="flex md:flex-col items-center gap-3.5 overflow-x-auto md:overflow-visible py-1">
            {/* Tile 1: Register Matrix */}
            <button
              type="button"
              onClick={() => {
                setViewMode('matrix');
                setPrintMode('matrix');
                setAlertFilter('all');
              }}
              className={`w-[68px] h-[68px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
                isMatrixAllActive
                  ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022] shadow-[0_10px_22px_-6px_rgba(154,173,14,0.55)]'
                  : 'bg-white text-slate-800 border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#fafce8] hover:-translate-y-0.5'
              }`}
            >
              <TableProperties className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase text-slate-900">
                REGISTER
              </span>
            </button>

            {/* Tile 2: Tyre Inspection Schematic */}
            <button
              type="button"
              onClick={() => {
                setViewMode('inspection');
                setPrintMode('unit');
              }}
              className={`w-[68px] h-[68px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
                viewMode === 'inspection'
                  ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022] shadow-[0_10px_22px_-6px_rgba(154,173,14,0.55)]'
                  : 'bg-white text-slate-800 border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#fafce8] hover:-translate-y-0.5'
              }`}
            >
              <Gauge className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase text-slate-900">
                INSPECT
              </span>
            </button>

            {/* Tile 3: Critical Alerts Filter */}
            <button
              type="button"
              onClick={() => {
                setViewMode('matrix');
                setPrintMode('matrix');
                setAlertFilter(alertFilter === 'red' ? 'all' : 'red');
              }}
              className={`w-[68px] h-[68px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
                isAlertsActive
                  ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022] shadow-[0_10px_22px_-6px_rgba(154,173,14,0.55)]'
                  : 'bg-white text-slate-800 border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#fafce8] hover:-translate-y-0.5'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase text-slate-900">
                ALERTS
              </span>
            </button>

            {/* Tile 4: New Tyre Receipt (Report A) */}
            <button
              type="button"
              onClick={() => {
                setViewMode('inventory');
                setPrintMode('inventory');
              }}
              title="New Tyre Receipt (Inventory Input A Report)"
              className={`w-[68px] h-[68px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
                viewMode === 'inventory'
                  ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022] shadow-[0_10px_22px_-6px_rgba(154,173,14,0.55)]'
                  : 'bg-white text-slate-800 border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#fafce8] hover:-translate-y-0.5'
              }`}
            >
              <PackagePlus className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase text-slate-900">
                RECEIPT
              </span>
            </button>

            {/* Tile 5: Mounting & Demounting (Report B) */}
            <button
              type="button"
              onClick={() => {
                setViewMode('mounting');
                setPrintMode('mounting');
              }}
              title="Tyre Mounting & Demounting B Report"
              className={`w-[68px] h-[68px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
                viewMode === 'mounting'
                  ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022] shadow-[0_10px_22px_-6px_rgba(154,173,14,0.55)]'
                  : 'bg-white text-slate-800 border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#fafce8] hover:-translate-y-0.5'
              }`}
            >
              <ArrowLeftRight className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase text-slate-900">
                MOUNT
              </span>
            </button>

            {/* Tile 6: Export CSV */}
            <button
              type="button"
              onClick={() => exportFleetToCSV(units)}
              title="Export full fleet register to CSV"
              className="w-[68px] h-[68px] rounded-[18px] bg-white text-slate-800 border border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#E7F53D] hover:text-slate-950 hover:-translate-y-0.5 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0"
            >
              <Download className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase">
                EXPORT
              </span>
            </button>
          </div>

          {/* Bottom Reset Sample Data Tile */}
          <button
            type="button"
            onClick={handleResetDemoData}
            title="Reset sample fleet data"
            className="w-[56px] h-[56px] rounded-[16px] bg-white text-slate-800 border border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#E7F53D] hover:text-slate-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 pb-6">
          <HeaderBanner />
          {viewMode === 'matrix' ? (
            <TyreRegisterMatrix
              units={units}
              alertFilter={alertFilter}
              onChangeAlertFilter={setAlertFilter}
              onSelectUnit={handleSelectUnitForInspection}
              onUpdateTyre={handleUpdateTyre}
              onUpdateUnitRemark={handleUpdateUnitRemark}
              onOpenAddUnit={() => setShowAddUnit(true)}
              onPrintMatrix={(orientation) =>
                triggerPrint('matrix', orientation)
              }
              onPrintSingleUnit={(unitId) =>
                triggerPrint('unit', printOrientation, unitId)
              }
            />
          ) : viewMode === 'inventory' ? (
            <InventoryReceiptReport
              rows={inventoryRows}
              onAddRow={handleAddInventoryRow}
              onUpdateRow={handleUpdateInventoryRow}
              onDeleteRow={handleDeleteInventoryRow}
              onPrint={(orientation) => triggerPrint('inventory', orientation)}
            />
          ) : viewMode === 'mounting' ? (
            <MountingReport
              rows={mountingRows}
              onAddRow={handleAddMountingRow}
              onUpdateRow={handleUpdateMountingRow}
              onDeleteRow={handleDeleteMountingRow}
              onPrint={(orientation) => triggerPrint('mounting', orientation)}
            />
          ) : (
            <TyreInspectionDashboard
              units={units}
              selectedUnit={selectedUnit}
              onSelectUnit={setSelectedUnitId}
              onInspectTyre={(pos) => setInspectingPosition(pos)}
              onUpdateTyre={handleUpdateTyre}
              onUpdateInspectionMeta={handleUpdateInspectionMeta}
              onPrintUnit={(orientation) => triggerPrint('unit', orientation)}
            />
          )}
        </main>
      </div>

      {/* Print-Only Layout */}
      <PrintViews
        mode={printMode}
        orientation={printOrientation}
        units={units}
        selectedUnit={selectedUnit}
        inventoryRows={inventoryRows}
        mountingRows={mountingRows}
      />

      {/* Inspection Form Modal */}
      {inspectingPosition && (
        <TyreInspectModal
          unit={selectedUnit}
          position={inspectingPosition}
          onClose={() => setInspectingPosition(null)}
          onSave={handleSaveTyreFromModal}
        />
      )}

      {/* Add New Unit Modal */}
      {showAddUnit && (
        <AddUnitModal
          existingUnitNumbers={units.map((u) => u.unitNumber)}
          onClose={() => setShowAddUnit(false)}
          onAddUnit={handleAddUnit}
        />
      )}
    </div>
  );
}
