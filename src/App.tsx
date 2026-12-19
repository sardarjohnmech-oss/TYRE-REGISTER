import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ClipboardList,
  Download,
  Gauge,
  PackagePlus,
  TableProperties,
} from 'lucide-react';
import { AddUnitModal } from './components/AddUnitModal';
import { FleetImportMode, ImportFleetModal } from './components/ImportFleetModal';
import { HeaderBanner } from './components/HeaderBanner';
import { ImportMode } from './components/ImportReportModal';
import { InventoryReceiptReport } from './components/InventoryReceiptReport';
import { MountingReport } from './components/MountingReport';
import {
  OrderReceiptDraft,
  OrderReceiptReport,
} from './components/OrderReceiptReport';
import { PrintOrientation } from './components/PrintMenuButton';
import { PrintViews } from './components/PrintViews';
import { TyreInspectModal } from './components/TyreInspectModal';
import { TyreInspectionDashboard } from './components/TyreInspectionDashboard';
import { TyreRegisterMatrix } from './components/TyreRegisterMatrix';
import { INITIAL_FLEET_UNITS } from './data/initialFleet';
import {
  INITIAL_INVENTORY_RECEIPTS,
  INITIAL_MOUNTING_LOGS,
  INITIAL_ORDER_RECEIPTS,
} from './data/initialReports';
import {
  AlertFilter,
  FleetUnit,
  MountingLogRow,
  NewTyreReceiptRow,
  OrderReceiptRow,
  TyrePositionKey,
  TyreRecord,
  ViewMode,
} from './types/fleet';
import {
  InventoryDraft,
  MountingDraft,
  dedupeInventoryByPunch,
  normalizePunchNumber,
} from './utils/reportImport';
import {
  applyMountingLogToFleet,
  applyMountingLogsBatchToFleet,
  exportFleetToCSV,
  findDuplicatePunchInFleet,
} from './utils/tyreUtils';

const STORAGE_KEY = 'fleet_tyre_register_v1';
const INVENTORY_STORAGE_KEY = 'fleet_inventory_receipts_v1';
const MOUNTING_STORAGE_KEY = 'fleet_mounting_logs_v1';
const ORDER_RECEIPT_STORAGE_KEY = 'fleet_order_receipts_v1';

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


function mapOrderDraftToInventoryDraft(
  draft: OrderReceiptDraft
): InventoryDraft {
  const cleanPunch = normalizePunchNumber(draft.tyrePunchNo);
  const remarkParts: string[] = [];
  if (draft.opNo.trim()) remarkParts.push(`OP ${draft.opNo.trim()}`);
  if (draft.opFleet.trim()) remarkParts.push(`Fleet ${draft.opFleet.trim()}`);

  return {
    branchPlant: draft.lpoBranchLocation.trim().toUpperCase(),
    receiptDate: draft.purchaseDate.trim(),
    partNo: draft.tyreSize.trim().toUpperCase(),
    dot: draft.dotCode.trim().toUpperCase(),
    stsPunchNo: cleanPunch,
    manufacturer: draft.make.trim().toUpperCase(),
    mfgSerialNo: '',
    tyreSize: draft.tyreSize.trim().toUpperCase(),
    tyrePattern: draft.pattern.trim().toUpperCase(),
    unitCost: '',
    originalTreadDepth: '',
    remarks: remarkParts.join(' · '),
  };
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
  const [orderReceiptRows, setOrderReceiptRows] = useState<OrderReceiptRow[]>(
    () => loadFromStorage(ORDER_RECEIPT_STORAGE_KEY, INITIAL_ORDER_RECEIPTS)
  );
  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('VT-699');
  const [inspectingPosition, setInspectingPosition] =
    useState<TyrePositionKey | null>(null);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [showImportFleet, setShowImportFleet] = useState(false);
  const [editingUnit, setEditingUnit] = useState<FleetUnit | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<
    'matrix' | 'unit' | 'allUnits' | 'inventory' | 'mounting' | 'orderReceipt'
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

  useEffect(() => {
    try {
      localStorage.setItem(
        ORDER_RECEIPT_STORAGE_KEY,
        JSON.stringify(orderReceiptRows)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [orderReceiptRows]);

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
    setUnits((prev) => {
      if (patch.punchNumber !== undefined) {
        const cleanPunch = patch.punchNumber.trim().toUpperCase();
        if (cleanPunch) {
          const dup = findDuplicatePunchInFleet(
            prev,
            cleanPunch,
            unitId,
            position
          );
          if (dup) {
            return prev;
          }
        }
        patch = { ...patch, punchNumber: cleanPunch };
      }
      return prev.map((unit) => {
        if (unit.id !== unitId) return unit;
        const current: TyreRecord = unit.tyres[position] ?? {
          punchNumber: '',
          depthMm: null,
          dotYear: null,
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
      });
    });
  };

  const showNotice = (message: string) => {
    setImportNotice(message);
    setTimeout(() => setImportNotice(null), 6000);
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
    patch: {
      lastInspected?: string;
      odometerKm?: number;
      odometerDate?: string;
      wheelySafeInstalled?: boolean;
      tpmsInstalled?: boolean;
    }
  ) => {
    setUnits((prev) =>
      prev.map((unit) => (unit.id === unitId ? { ...unit, ...patch } : unit))
    );
  };

  const handleUpdateUnitDevices = (
    unitId: string,
    patch: { wheelySafeInstalled?: boolean; tpmsInstalled?: boolean }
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

  const handleUpdateUnit = (unitId: string, patch: Partial<FleetUnit>) => {
    setUnits((prev) =>
      prev.map((unit) => (unit.id === unitId ? { ...unit, ...patch } : unit))
    );
    showNotice(
      `Updated unit ${patch.unitNumber ?? unitId} axle configuration & details.`
    );
  };

  const handleImportFleetUnits = (
    incoming: FleetUnit[],
    mode: FleetImportMode
  ) => {
    if (incoming.length === 0) return;

    if (mode === 'replace') {
      setUnits(incoming);
      if (incoming[0]) setSelectedUnitId(incoming[0].id);
      showNotice(
        `Fleet import complete: Replaced Fleet Register with ${incoming.length} imported unit${incoming.length === 1 ? '' : 's'}.`
      );
      return;
    }

    const existingByNum = new Map<string, FleetUnit>();
    for (const u of units) {
      existingByNum.set(u.unitNumber.trim().toUpperCase(), u);
    }

    const incomingByNum = new Map<string, FleetUnit>();
    for (const inc of incoming) {
      incomingByNum.set(inc.unitNumber.trim().toUpperCase(), inc);
    }

    let added = 0;
    let updated = 0;
    let skipped = 0;

    const nextList = units.map((u) => {
      if (mode !== 'merge') return u;
      const match = incomingByNum.get(u.unitNumber.trim().toUpperCase());
      if (!match) return u;
      updated += 1;
      return {
        ...u,
        description: match.description || u.description,
        category: match.category,
        axleConfig: match.axleConfig,
        odometerKm: match.odometerKm > 0 ? match.odometerKm : u.odometerKm,
        remark:
          match.remark && match.remark !== 'Imported from fleet list.'
            ? match.remark
            : u.remark,
        wheelySafeInstalled:
          match.wheelySafeInstalled || u.wheelySafeInstalled,
        tpmsInstalled: match.tpmsInstalled || u.tpmsInstalled,
      };
    });

    const toAdd: FleetUnit[] = [];
    for (const inc of incoming) {
      const key = inc.unitNumber.trim().toUpperCase();
      if (existingByNum.has(key)) {
        if (mode === 'append') skipped += 1;
      } else {
        toAdd.push(inc);
        added += 1;
      }
    }

    setUnits(toAdd.length > 0 ? [...toAdd, ...nextList] : nextList);

    const parts: string[] = [];
    if (added > 0) parts.push(`${added} added`);
    if (updated > 0) parts.push(`${updated} updated (tyre data preserved)`);
    if (skipped > 0) parts.push(`${skipped} existing skipped`);
    showNotice(`Fleet import complete: ${parts.join(' · ')}.`);
  };

  const handleClearTyreEntries = (
    targets: Array<{ unitId: string; position: TyrePositionKey }>
  ) => {
    if (targets.length === 0) return;
    const byUnit = new Map<string, Set<TyrePositionKey>>();
    for (const t of targets) {
      const set = byUnit.get(t.unitId) ?? new Set<TyrePositionKey>();
      set.add(t.position);
      byUnit.set(t.unitId, set);
    }
    setUnits((prev) =>
      prev.map((unit) => {
        const positions = byUnit.get(unit.id);
        if (!positions) return unit;
        const nextTyres = { ...unit.tyres };
        positions.forEach((pos) => {
          nextTyres[pos] = {
            punchNumber: '',
            serialNumber: '',
            make: '',
            pattern: '',
            tyreSize: '',
            depthMm: null,
            depthOuterMm: null,
            depthInnerMm: null,
            dotYear: null,
            pressurePsi: null,
            mountedDate: '',
            mountingKms: null,
            lastInspectedDate: '',
            mileageKm: null,
            condition: 'Good',
            remark: '',
          };
        });
        return { ...unit, tyres: nextTyres };
      })
    );
    showNotice(
      targets.length === 1
        ? 'Deleted 1 tyre line entry from Fleet Register.'
        : `Deleted ${targets.length} selected tyre line entries from Fleet Register.`
    );
  };

  const handleDeleteUnits = (unitIds: string[]) => {
    if (unitIds.length === 0) return;
    const removeSet = new Set(unitIds);
    setUnits((prev) => {
      const next = prev.filter((u) => !removeSet.has(u.id));
      if (removeSet.has(selectedUnitId)) {
        setSelectedUnitId(next[0]?.id ?? '');
      }
      return next;
    });
    showNotice(
      unitIds.length === 1
        ? 'Deleted 1 vehicle unit from Fleet Register.'
        : `Deleted ${unitIds.length} vehicle units from Fleet Register.`
    );
  };

  const handleAddInventoryRow = (draft: InventoryDraft) => {
    const key = normalizePunchNumber(draft.stsPunchNo);
    if (
      key &&
      inventoryRows.some(
        (r) => normalizePunchNumber(r.stsPunchNo) === key
      )
    ) {
      return;
    }
    setInventoryRows((prev) => {
      if (
        key &&
        prev.some((r) => normalizePunchNumber(r.stsPunchNo) === key)
      ) {
        return prev;
      }
      const nextSr =
        prev.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
      return [
        ...prev,
        {
          ...draft,
          stsPunchNo: key,
          id: `inv-${Date.now()}`,
          srNo: nextSr,
        },
      ];
    });
  };

  const handleUpdateInventoryRow = (
    id: string,
    patch: Partial<NewTyreReceiptRow>
  ) => {
    setInventoryRows((prev) => {
      if (patch.stsPunchNo !== undefined) {
        const key = normalizePunchNumber(patch.stsPunchNo);
        if (
          key &&
          prev.some(
            (r) => r.id !== id && normalizePunchNumber(r.stsPunchNo) === key
          )
        ) {
          return prev;
        }
        patch = { ...patch, stsPunchNo: key };
      }
      return prev.map((r) => (r.id === id ? { ...r, ...patch } : r));
    });
  };

  const handleDeleteInventoryRow = (id: string) => {
    setInventoryRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddMountingRow = (draft: MountingDraft) => {
    setMountingRows((prev) => {
      const nextSr =
        prev.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
      return [
        ...prev,
        { ...draft, id: `mnt-${Date.now()}`, srNo: nextSr },
      ];
    });

    const syncRes = applyMountingLogToFleet(units, draft, inventoryRows);
    if (syncRes.synced) {
      setUnits(syncRes.units);
      showNotice(syncRes.message);
    } else if (draft.fleetNumber.trim()) {
      showNotice(`Saved to Mount / Issue "B". ${syncRes.message}`);
    }
  };

  const handleUpdateMountingRow = (
    id: string,
    patch: Partial<MountingLogRow>
  ) => {
    const existing = mountingRows.find((r) => r.id === id);
    const updatedRow = existing ? { ...existing, ...patch } : null;

    setMountingRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );

    if (
      updatedRow &&
      updatedRow.fleetNumber.trim() &&
      updatedRow.fitmentPosition.trim()
    ) {
      const syncRes = applyMountingLogToFleet(units, updatedRow, inventoryRows);
      if (syncRes.synced) {
        setUnits(syncRes.units);
        showNotice(syncRes.message);
      } else if (
        patch.fleetNumber !== undefined ||
        patch.fitmentPosition !== undefined ||
        patch.stsPunchNo !== undefined ||
        patch.actionType !== undefined
      ) {
        showNotice(`Updated Mount / Issue "B". ${syncRes.message}`);
      }
    }
  };

  const handleSyncAllMountingToRegister = () => {
    const result = applyMountingLogsBatchToFleet(
      units,
      mountingRows,
      inventoryRows
    );
    setUnits(result.units);
    const parts = [
      `Synced ${result.syncedCount} of ${mountingRows.length} Mount / Issue "B" rows to Fleet Register`,
    ];
    if (result.unmatchedUnits.length > 0) {
      parts.push(
        `unmatched units not in register: ${result.unmatchedUnits.join(', ')}`
      );
    } else if (result.skippedCount > 0) {
      parts.push(`${result.skippedCount} skipped`);
    }
    showNotice(`${parts.join(' · ')}.`);
  };

  const handleDeleteMountingRow = (id: string) => {
    setMountingRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddOrderReceiptRow = (draft: OrderReceiptDraft) => {
    const key = normalizePunchNumber(draft.tyrePunchNo);
    if (
      key &&
      orderReceiptRows.some(
        (r) => normalizePunchNumber(r.tyrePunchNo) === key
      )
    ) {
      return;
    }

    const stamp = Date.now();
    setOrderReceiptRows((prev) => {
      if (
        key &&
        prev.some((r) => normalizePunchNumber(r.tyrePunchNo) === key)
      ) {
        return prev;
      }
      return [...prev, { ...draft, tyrePunchNo: key, id: `ord-${stamp}` }];
    });

    const mappedInv = mapOrderDraftToInventoryDraft(draft);
    const existsInReceipt =
      Boolean(key) &&
      inventoryRows.some(
        (r) => normalizePunchNumber(r.stsPunchNo) === key
      );

    if (!existsInReceipt) {
      setInventoryRows((prev) => {
        if (
          key &&
          prev.some((r) => normalizePunchNumber(r.stsPunchNo) === key)
        ) {
          return prev;
        }
        const nextSr = prev.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
        return [
          ...prev,
          {
            ...mappedInv,
            id: `inv-${stamp}`,
            srNo: nextSr,
          },
        ];
      });
      showNotice(
        `Saved${key ? ` ${key}` : ''} to Order Receipt and automatically synced to Receipt "A".`
      );
    } else {
      showNotice(
        `Saved ${key} to Order Receipt. Already exists in Receipt "A" (duplicate skipped).`
      );
    }
  };

  const handleUpdateOrderReceiptRow = (
    id: string,
    patch: Partial<OrderReceiptRow>
  ) => {
    setOrderReceiptRows((prev) => {
      if (patch.tyrePunchNo !== undefined) {
        const key = normalizePunchNumber(patch.tyrePunchNo);
        if (
          key &&
          prev.some(
            (r) => r.id !== id && normalizePunchNumber(r.tyrePunchNo) === key
          )
        ) {
          return prev;
        }
        patch = { ...patch, tyrePunchNo: key };
      }
      return prev.map((r) => (r.id === id ? { ...r, ...patch } : r));
    });
  };

  const handleDeleteOrderReceiptRow = (id: string) => {
    setOrderReceiptRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleImportOrderReceipts = (
    incoming: OrderReceiptDraft[],
    mode: 'append' | 'replace',
    skippedDuplicates: number
  ) => {
    const stamp = Date.now();
    const mapped = incoming.map((row, idx) => ({
      ...row,
      id: `ord-${stamp}-${idx}`,
    }));
    setOrderReceiptRows((prev) =>
      mode === 'replace' ? mapped : [...prev, ...mapped]
    );

    const existingInvSet = new Set(
      inventoryRows
        .map((r) => normalizePunchNumber(r.stsPunchNo))
        .filter(Boolean)
    );
    const { uniqueRows: newForReceipt, skippedDuplicates: skippedInReceipt } =
      dedupeInventoryByPunch(
        incoming.map(mapOrderDraftToInventoryDraft),
        existingInvSet
      );

    if (newForReceipt.length > 0) {
      setInventoryRows((prev) => {
        const currentSet = new Set(
          prev.map((r) => normalizePunchNumber(r.stsPunchNo)).filter(Boolean)
        );
        const startSr = prev.reduce((max, r) => Math.max(max, r.srNo), 0);
        const toAppend: NewTyreReceiptRow[] = [];
        for (const inv of newForReceipt) {
          const punchKey = normalizePunchNumber(inv.stsPunchNo);
          if (punchKey && currentSet.has(punchKey)) continue;
          if (punchKey) currentSet.add(punchKey);
          toAppend.push({
            ...inv,
            id: `inv-ord-${stamp}-${toAppend.length}`,
            srNo: startSr + toAppend.length + 1,
          });
        }
        return toAppend.length > 0 ? [...prev, ...toAppend] : prev;
      });
    }

    const parts = [
      `Order Receipt import complete: ${mapped.length} saved${
        skippedDuplicates > 0
          ? ` (${skippedDuplicates} duplicate punch # skipped)`
          : ''
      }`,
    ];
    if (newForReceipt.length > 0) {
      parts.push(
        `${newForReceipt.length} auto-synced to Receipt "A"${
          skippedInReceipt.length > 0
            ? ` (${skippedInReceipt.length} already in Receipt "A")`
            : ''
        }`
      );
    } else if (skippedInReceipt.length > 0) {
      parts.push(
        `all ${skippedInReceipt.length} already exist in Receipt "A"`
      );
    }
    showNotice(`${parts.join(' · ')}.`);
  };

  const handleImportBothReports = (
    incomingInv: InventoryDraft[],
    incomingMnt: MountingDraft[],
    mode: ImportMode
  ) => {
    const stamp = Date.now();
    let savedInvCount = 0;
    let skippedDupCount = 0;
    let latestInventoryRows: NewTyreReceiptRow[] = inventoryRows;

    if (incomingInv.length > 0) {
      const existingSet =
        mode === 'append'
          ? new Set(
              inventoryRows
                .map((r) => normalizePunchNumber(r.stsPunchNo))
                .filter(Boolean)
            )
          : new Set<string>();
      const { uniqueRows, skippedDuplicates } = dedupeInventoryByPunch(
        incomingInv,
        existingSet
      );
      savedInvCount = uniqueRows.length;
      skippedDupCount = skippedDuplicates.length;

      const startSr =
        mode === 'replace'
          ? 0
          : inventoryRows.reduce((max, r) => Math.max(max, r.srNo), 0);
      const mappedNewInv = uniqueRows.map((row, idx) => ({
        ...row,
        id: `inv-${stamp}-${idx}`,
        srNo: startSr + idx + 1,
      }));
      latestInventoryRows =
        mode === 'replace' ? mappedNewInv : [...inventoryRows, ...mappedNewInv];

      setInventoryRows(latestInventoryRows);
    }

    let mountSyncedCount = 0;
    let mountUnmatched: string[] = [];
    if (incomingMnt.length > 0) {
      const startSr =
        mode === 'replace'
          ? 0
          : mountingRows.reduce((max, r) => Math.max(max, r.srNo), 0);
      const mappedMnt = incomingMnt.map((row, idx) => ({
        ...row,
        id: `mnt-${stamp}-${idx}`,
        srNo: startSr + idx + 1,
      }));
      setMountingRows((prev) =>
        mode === 'replace' ? mappedMnt : [...prev, ...mappedMnt]
      );

      const syncResult = applyMountingLogsBatchToFleet(
        units,
        mappedMnt,
        latestInventoryRows
      );
      if (syncResult.syncedCount > 0) {
        setUnits(syncResult.units);
      }
      mountSyncedCount = syncResult.syncedCount;
      mountUnmatched = syncResult.unmatchedUnits;
    }

    const parts: string[] = [];
    if (savedInvCount > 0) {
      parts.push(
        `${savedInvCount} saved to Receipt "A"${skippedDupCount > 0 ? ` (${skippedDupCount} duplicate punch # skipped)` : ''}`
      );
    } else if (skippedDupCount > 0) {
      parts.push(
        `${skippedDupCount} duplicate punch # skipped in Receipt "A"`
      );
    }
    if (incomingMnt.length > 0) {
      parts.push(`${incomingMnt.length} saved to Mount / Issue "B"`);
      parts.push(`${mountSyncedCount} synced to Fleet Register`);
      if (mountUnmatched.length > 0) {
        parts.push(`unmatched units: ${mountUnmatched.join(', ')}`);
      }
    }
    if (parts.length > 0) {
      setImportNotice(`Import complete: ${parts.join(' · ')}.`);
      setTimeout(() => setImportNotice(null), 8000);
    }
  };

  const triggerPrint = (
    mode:
      | 'matrix'
      | 'unit'
      | 'allUnits'
      | 'inventory'
      | 'mounting'
      | 'orderReceipt',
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
      <div className="no-print w-full flex flex-col md:flex-row min-h-screen md:h-screen md:overflow-hidden px-3 sm:px-4 py-3 gap-4">
        {/* Left Vertical Icon Rail */}
        <aside
          aria-label="Primary navigation"
          className="flex md:flex-col items-center md:justify-start gap-4 md:w-[76px] shrink-0"
        >
          <div className="w-full flex md:flex-col items-center gap-3.5 overflow-x-auto md:overflow-visible py-1">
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

            {/* Tile 6: New Tyre Order Receipt */}
            <button
              type="button"
              onClick={() => {
                setViewMode('orderReceipt');
                setPrintMode('orderReceipt');
              }}
              title="New Tyre Order Receipt Table"
              className={`w-[68px] h-[68px] rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shrink-0 border ${
                viewMode === 'orderReceipt'
                  ? 'bg-[#E7F53D] text-slate-950 border-[#cfe022] shadow-[0_10px_22px_-6px_rgba(154,173,14,0.55)]'
                  : 'bg-white text-slate-800 border-[#e7ecc4] shadow-[0_8px_20px_-6px_rgba(72,84,12,0.14)] hover:bg-[#fafce8] hover:-translate-y-0.5'
              }`}
            >
              <ClipboardList className="w-5 h-5" />
              <span className="text-[9px] font-bold tracking-wider uppercase text-slate-900">
                ORDER
              </span>
            </button>

            {/* Tile 7: Export CSV */}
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
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 flex flex-col md:min-h-0 md:overflow-y-auto pb-1">
          <HeaderBanner />
          {importNotice && (
            <div className="mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 shadow-xs">
              <span>{importNotice}</span>
              <button
                type="button"
                onClick={() => setImportNotice(null)}
                className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          {viewMode === 'matrix' ? (
            <TyreRegisterMatrix
              units={units}
              inventoryRows={inventoryRows}
              alertFilter={alertFilter}
              onChangeAlertFilter={setAlertFilter}
              onSelectUnit={handleSelectUnitForInspection}
              onUpdateTyre={handleUpdateTyre}
              onClearTyreEntries={handleClearTyreEntries}
              onDeleteUnits={handleDeleteUnits}
              onUpdateUnitRemark={handleUpdateUnitRemark}
              onUpdateUnitDevices={handleUpdateUnitDevices}
              onAutoFillNotice={showNotice}
              onOpenAddUnit={() => setShowAddUnit(true)}
              onOpenImportFleet={() => setShowImportFleet(true)}
              onEditUnit={(unit) => setEditingUnit(unit)}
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
              existingMountingCount={mountingRows.length}
              onAddRow={handleAddInventoryRow}
              onUpdateRow={handleUpdateInventoryRow}
              onDeleteRow={handleDeleteInventoryRow}
              onImportBoth={handleImportBothReports}
              onPrint={(orientation) => triggerPrint('inventory', orientation)}
            />
          ) : viewMode === 'mounting' ? (
            <MountingReport
              rows={mountingRows}
              fleetUnitNumbers={units.map((u) => u.unitNumber)}
              existingInventoryPunchNumbers={inventoryRows.map(
                (r) => r.stsPunchNo
              )}
              existingInventoryCount={inventoryRows.length}
              onAddRow={handleAddMountingRow}
              onUpdateRow={handleUpdateMountingRow}
              onDeleteRow={handleDeleteMountingRow}
              onSyncAllToRegister={handleSyncAllMountingToRegister}
              onImportBoth={handleImportBothReports}
              onPrint={(orientation) => triggerPrint('mounting', orientation)}
            />
          ) : viewMode === 'orderReceipt' ? (
            <OrderReceiptReport
              rows={orderReceiptRows}
              mountedPunchNumbers={mountingRows
                .filter((r) => r.actionType === 'Mounting')
                .map((r) => r.stsPunchNo)}
              onAddRow={handleAddOrderReceiptRow}
              onUpdateRow={handleUpdateOrderReceiptRow}
              onDeleteRow={handleDeleteOrderReceiptRow}
              onImportRows={handleImportOrderReceipts}
              onPrint={(orientation) =>
                triggerPrint('orderReceipt', orientation)
              }
            />
          ) : (
            <TyreInspectionDashboard
              units={units}
              inventoryRows={inventoryRows}
              selectedUnit={selectedUnit}
              onSelectUnit={setSelectedUnitId}
              onInspectTyre={(pos) => setInspectingPosition(pos)}
              onUpdateTyre={handleUpdateTyre}
              onUpdateInspectionMeta={handleUpdateInspectionMeta}
              onAutoFillNotice={showNotice}
              onPrintUnit={(orientation) => triggerPrint('unit', orientation)}
              onPrintAllUnits={(orientation) =>
                triggerPrint('allUnits', orientation)
              }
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
        orderReceiptRows={orderReceiptRows}
      />

      {/* Inspection Form Modal */}
      {inspectingPosition && (
        <TyreInspectModal
          unit={selectedUnit}
          allUnits={units}
          position={inspectingPosition}
          inventoryRows={inventoryRows}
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

      {/* Edit Existing Unit / Axle Configuration Modal */}
      {editingUnit && (
        <AddUnitModal
          editingUnit={editingUnit}
          existingUnitNumbers={units.map((u) => u.unitNumber)}
          onClose={() => setEditingUnit(null)}
          onAddUnit={handleAddUnit}
          onUpdateUnit={handleUpdateUnit}
        />
      )}

      {/* Import Fleet List Modal */}
      {showImportFleet && (
        <ImportFleetModal
          existingUnitNumbers={units.map((u) => u.unitNumber)}
          onClose={() => setShowImportFleet(false)}
          onImport={handleImportFleetUnits}
        />
      )}
    </div>
  );
}
