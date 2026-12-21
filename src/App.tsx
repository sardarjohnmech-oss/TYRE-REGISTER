import { SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeftRight,
  ClipboardList,
  Database,
  Download,
  Gauge,
  Loader2,
  PackagePlus,
  TableProperties,
  Upload,
} from 'lucide-react';
import { AccountBar } from './components/AccountBar';
import { AddUnitModal } from './components/AddUnitModal';
import { AuthGate } from './components/AuthGate';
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

import { auth, db, signOutUser } from './firebase';
import {
  ensureUserWorkspace,
  markWorkspaceSampleLoaded,
  syncCollectionDiff,
} from './services/firestoreSync';
import {
  OperationType,
  handleFirestoreError,
  isQuotaExceededError,
} from './utils/firestoreErrors';
import {
  sanitizeFleetUnitPayload,
  sanitizeInventoryPayload,
  sanitizeMountingPayload,
  sanitizeOrderReceiptPayload,
} from './utils/firestoreSanitize';

const STORAGE_KEY = 'fleet_tyre_register_v1';
const INVENTORY_STORAGE_KEY = 'fleet_inventory_receipts_v1';
const MOUNTING_STORAGE_KEY = 'fleet_mounting_logs_v1';
const ORDER_RECEIPT_STORAGE_KEY = 'fleet_order_receipts_v1';

const UNITS_LIMIT = 500;
const REPORT_LIMIT = 1000;
const SAVE_DEBOUNCE_MS = 1000;

function loadRawFromStorage<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as T[];
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function loadFromStorage<T>(key: string, fallback: T[]): T[] {
  return loadRawFromStorage<T>(key) ?? fallback;
}

function buildJsonMap<T extends { id: string }>(
  items: T[],
  sanitize: (item: T) => Record<string, unknown> & { id: string }
): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) {
    const clean = sanitize(item);
    map.set(clean.id, JSON.stringify(clean));
  }
  return map;
}

function sortUnits(list: FleetUnit[]): FleetUnit[] {
  return [...list].sort((a, b) =>
    a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true })
  );
}

function sortBySrNo<T extends { srNo: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.srNo || 0) - (b.srNo || 0));
}

function sortOrders(list: OrderReceiptRow[]): OrderReceiptRow[] {
  return [...list].sort((a, b) => {
    const dateCmp = (b.purchaseDate || '').localeCompare(a.purchaseDate || '');
    if (dateCmp !== 0) return dateCmp;
    return a.id.localeCompare(b.id);
  });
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
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [emptyPromptDismissed, setEmptyPromptDismissed] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);

  const [units, setUnits] = useState<FleetUnit[]>([]);
  const [inventoryRows, setInventoryRows] = useState<NewTyreReceiptRow[]>([]);
  const [mountingRows, setMountingRows] = useState<MountingLogRow[]>([]);
  const [orderReceiptRows, setOrderReceiptRows] = useState<OrderReceiptRow[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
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

  // Track last-synced sanitized JSON per doc ID to avoid redundant writes
  const syncedUnitsRef = useRef<Map<string, string>>(new Map());
  const syncedInventoryRef = useRef<Map<string, string>>(new Map());
  const syncedMountingRef = useRef<Map<string, string>>(new Map());
  const syncedOrdersRef = useRef<Map<string, string>>(new Map());

  // Mark dirty ONLY on user-triggered mutations, never inside onSnapshot
  const dirtyUnitsRef = useRef(false);
  const dirtyInventoryRef = useRef(false);
  const dirtyMountingRef = useRef(false);
  const dirtyOrdersRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  // Track latest state in refs for reliable flush on sign-out
  const unitsRef = useRef<FleetUnit[]>(units);
  const inventoryRef = useRef<NewTyreReceiptRow[]>(inventoryRows);
  const mountingRef = useRef<MountingLogRow[]>(mountingRows);
  const ordersRef = useRef<OrderReceiptRow[]>(orderReceiptRows);

  useEffect(() => {
    unitsRef.current = units;
  }, [units]);
  useEffect(() => {
    inventoryRef.current = inventoryRows;
  }, [inventoryRows]);
  useEffect(() => {
    mountingRef.current = mountingRows;
  }, [mountingRows]);
  useEffect(() => {
    ordersRef.current = orderReceiptRows;
  }, [orderReceiptRows]);

  // Helper wrappers that mark local edits dirty for debounced cloud sync
  const updateUnits = useCallback((action: SetStateAction<FleetUnit[]>) => {
    dirtyUnitsRef.current = true;
    setUnits(action);
  }, []);

  const updateInventoryRows = useCallback(
    (action: SetStateAction<NewTyreReceiptRow[]>) => {
      dirtyInventoryRef.current = true;
      setInventoryRows(action);
    },
    []
  );

  const updateMountingRows = useCallback(
    (action: SetStateAction<MountingLogRow[]>) => {
      dirtyMountingRef.current = true;
      setMountingRows(action);
    },
    []
  );

  const updateOrderReceiptRows = useCallback(
    (action: SetStateAction<OrderReceiptRow[]>) => {
      dirtyOrdersRef.current = true;
      setOrderReceiptRows(action);
    },
    []
  );

  const flushPendingCloudSaves = useCallback(async (uid: string) => {
    if (
      !dirtyUnitsRef.current &&
      !dirtyInventoryRef.current &&
      !dirtyMountingRef.current &&
      !dirtyOrdersRef.current
    ) {
      return;
    }

    const saveUnits = dirtyUnitsRef.current;
    const saveInv = dirtyInventoryRef.current;
    const saveMnt = dirtyMountingRef.current;
    const saveOrd = dirtyOrdersRef.current;

    dirtyUnitsRef.current = false;
    dirtyInventoryRef.current = false;
    dirtyMountingRef.current = false;
    dirtyOrdersRef.current = false;

    setCloudSaving(true);
    try {
      const tasks: Promise<void>[] = [];
      if (saveUnits) {
        tasks.push(
          syncCollectionDiff(
            uid,
            'units',
            syncedUnitsRef.current,
            unitsRef.current,
            sanitizeFleetUnitPayload
          ).then((nextMap) => {
            syncedUnitsRef.current = nextMap;
          })
        );
      }
      if (saveInv) {
        tasks.push(
          syncCollectionDiff(
            uid,
            'inventory',
            syncedInventoryRef.current,
            inventoryRef.current,
            sanitizeInventoryPayload
          ).then((nextMap) => {
            syncedInventoryRef.current = nextMap;
          })
        );
      }
      if (saveMnt) {
        tasks.push(
          syncCollectionDiff(
            uid,
            'mounting',
            syncedMountingRef.current,
            mountingRef.current,
            sanitizeMountingPayload
          ).then((nextMap) => {
            syncedMountingRef.current = nextMap;
          })
        );
      }
      if (saveOrd) {
        tasks.push(
          syncCollectionDiff(
            uid,
            'orders',
            syncedOrdersRef.current,
            ordersRef.current,
            sanitizeOrderReceiptPayload
          ).then((nextMap) => {
            syncedOrdersRef.current = nextMap;
          })
        );
      }
      await Promise.all(tasks);
      setQuotaNotice(null);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaNotice(
          'Free daily database write quota exceeded. Changes stay in memory on this tab until quota resets tomorrow at midnight Pacific time.'
        );
      } else {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setCloudSaving(false);
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setOfflineMode(false);
      }
    });
    return unsub;
  }, []);

  // Load localStorage when explicitly operating offline
  useEffect(() => {
    if (!authReady || user || !offlineMode) return;
    setUnits(loadFromStorage(STORAGE_KEY, INITIAL_FLEET_UNITS));
    setInventoryRows(
      loadFromStorage(INVENTORY_STORAGE_KEY, INITIAL_INVENTORY_RECEIPTS)
    );
    setMountingRows(loadFromStorage(MOUNTING_STORAGE_KEY, INITIAL_MOUNTING_LOGS));
    setOrderReceiptRows(
      loadFromStorage(ORDER_RECEIPT_STORAGE_KEY, INITIAL_ORDER_RECEIPTS)
    );
  }, [authReady, user, offlineMode]);

  // Persist to localStorage ONLY in offline mode
  useEffect(() => {
    if (!offlineMode || user) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(units));
    } catch {
      // Ignore storage quota errors
    }
  }, [units, offlineMode, user]);

  useEffect(() => {
    if (!offlineMode || user) return;
    try {
      localStorage.setItem(
        INVENTORY_STORAGE_KEY,
        JSON.stringify(inventoryRows)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [inventoryRows, offlineMode, user]);

  useEffect(() => {
    if (!offlineMode || user) return;
    try {
      localStorage.setItem(MOUNTING_STORAGE_KEY, JSON.stringify(mountingRows));
    } catch {
      // Ignore storage quota errors
    }
  }, [mountingRows, offlineMode, user]);

  useEffect(() => {
    if (!offlineMode || user) return;
    try {
      localStorage.setItem(
        ORDER_RECEIPT_STORAGE_KEY,
        JSON.stringify(orderReceiptRows)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [orderReceiptRows, offlineMode, user]);

  // Live Firestore subscriptions scoped strictly to signed-in user's UID
  const activeUid = user?.emailVerified ? user.uid : null;
  useEffect(() => {
    if (!authReady || !activeUid) {
      syncedUnitsRef.current = new Map();
      syncedInventoryRef.current = new Map();
      syncedMountingRef.current = new Map();
      syncedOrdersRef.current = new Map();
      dirtyUnitsRef.current = false;
      dirtyInventoryRef.current = false;
      dirtyMountingRef.current = false;
      dirtyOrdersRef.current = false;
      if (!offlineMode) {
        setUnits([]);
        setInventoryRows([]);
        setMountingRows([]);
        setOrderReceiptRows([]);
      }
      setCloudLoading(false);
      setEmptyPromptDismissed(false);
      return;
    }

    let cancelled = false;
    const unsubs: Array<() => void> = [];
    setCloudLoading(true);
    setQuotaNotice(null);
    setEmptyPromptDismissed(false);

    // Clear previous account data immediately on switch
    setUnits([]);
    setInventoryRows([]);
    setMountingRows([]);
    setOrderReceiptRows([]);
    syncedUnitsRef.current = new Map();
    syncedInventoryRef.current = new Map();
    syncedMountingRef.current = new Map();
    syncedOrdersRef.current = new Map();

    const loaded = {
      units: false,
      inventory: false,
      mounting: false,
      orders: false,
    };
    const markLoaded = (key: keyof typeof loaded) => {
      loaded[key] = true;
      if (
        !cancelled &&
        loaded.units &&
        loaded.inventory &&
        loaded.mounting &&
        loaded.orders
      ) {
        setCloudLoading(false);
      }
    };

    const handleSnapshotErr = (path: string, error: unknown) => {
      if (cancelled) return;
      if (isQuotaExceededError(error)) {
        setQuotaNotice(
          'Free daily database read quota exceeded. Quota resets tomorrow at midnight Pacific time.'
        );
        setCloudLoading(false);
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    ensureUserWorkspace(activeUid)
      .then(() => {
        if (cancelled) return;

        const unitsPath = `users/${activeUid}/units`;
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'users', activeUid, 'units'),
              where('ownerId', '==', activeUid),
              limit(UNITS_LIMIT)
            ),
            (snap) => {
              if (cancelled || dirtyUnitsRef.current) {
                markLoaded('units');
                return;
              }
              const items = sortUnits(
                snap.docs.map((d) => d.data() as FleetUnit)
              );
              syncedUnitsRef.current = buildJsonMap(
                items,
                sanitizeFleetUnitPayload
              );
              setUnits(items);
              markLoaded('units');
            },
            (err) => handleSnapshotErr(unitsPath, err)
          )
        );

        const invPath = `users/${activeUid}/inventory`;
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'users', activeUid, 'inventory'),
              where('ownerId', '==', activeUid),
              limit(REPORT_LIMIT)
            ),
            (snap) => {
              if (cancelled || dirtyInventoryRef.current) {
                markLoaded('inventory');
                return;
              }
              const items = sortBySrNo(
                snap.docs.map((d) => d.data() as NewTyreReceiptRow)
              );
              syncedInventoryRef.current = buildJsonMap(
                items,
                sanitizeInventoryPayload
              );
              setInventoryRows(items);
              markLoaded('inventory');
            },
            (err) => handleSnapshotErr(invPath, err)
          )
        );

        const mntPath = `users/${activeUid}/mounting`;
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'users', activeUid, 'mounting'),
              where('ownerId', '==', activeUid),
              limit(REPORT_LIMIT)
            ),
            (snap) => {
              if (cancelled || dirtyMountingRef.current) {
                markLoaded('mounting');
                return;
              }
              const items = sortBySrNo(
                snap.docs.map((d) => d.data() as MountingLogRow)
              );
              syncedMountingRef.current = buildJsonMap(
                items,
                sanitizeMountingPayload
              );
              setMountingRows(items);
              markLoaded('mounting');
            },
            (err) => handleSnapshotErr(mntPath, err)
          )
        );

        const ordPath = `users/${activeUid}/orders`;
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'users', activeUid, 'orders'),
              where('ownerId', '==', activeUid),
              limit(REPORT_LIMIT)
            ),
            (snap) => {
              if (cancelled || dirtyOrdersRef.current) {
                markLoaded('orders');
                return;
              }
              const items = sortOrders(
                snap.docs.map((d) => d.data() as OrderReceiptRow)
              );
              syncedOrdersRef.current = buildJsonMap(
                items,
                sanitizeOrderReceiptPayload
              );
              setOrderReceiptRows(items);
              markLoaded('orders');
            },
            (err) => handleSnapshotErr(ordPath, err)
          )
        );
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaExceededError(err)) {
          setQuotaNotice(
            'Free daily database quota exceeded. Quota resets tomorrow at midnight Pacific time.'
          );
          setCloudLoading(false);
        } else {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, activeUid, offlineMode]);

  // Debounced cloud flush whenever user edits any collection (>= 1s to conserve free tier quota)
  useEffect(() => {
    if (!activeUid) return;
    if (
      !dirtyUnitsRef.current &&
      !dirtyInventoryRef.current &&
      !dirtyMountingRef.current &&
      !dirtyOrdersRef.current
    ) {
      return;
    }
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushPendingCloudSaves(activeUid);
    }, SAVE_DEBOUNCE_MS);
  }, [
    activeUid,
    units,
    inventoryRows,
    mountingRows,
    orderReceiptRows,
    flushPendingCloudSaves,
  ]);

  const hasSavedLocalData = useMemo(() => {
    if (!activeUid) return false;
    return Boolean(
      loadRawFromStorage(STORAGE_KEY) ||
        loadRawFromStorage(INVENTORY_STORAGE_KEY) ||
        loadRawFromStorage(MOUNTING_STORAGE_KEY) ||
        loadRawFromStorage(ORDER_RECEIPT_STORAGE_KEY)
    );
  }, [activeUid]);

  const showEmptyWorkspaceSetup =
    Boolean(activeUid) &&
    !cloudLoading &&
    !emptyPromptDismissed &&
    units.length === 0 &&
    inventoryRows.length === 0 &&
    mountingRows.length === 0 &&
    orderReceiptRows.length === 0;

  const handleUploadLocalDataToCloud = async () => {
    if (!activeUid) return;
    const localUnits = loadRawFromStorage<FleetUnit>(STORAGE_KEY) ?? [];
    const localInv =
      loadRawFromStorage<NewTyreReceiptRow>(INVENTORY_STORAGE_KEY) ?? [];
    const localMnt =
      loadRawFromStorage<MountingLogRow>(MOUNTING_STORAGE_KEY) ?? [];
    const localOrd =
      loadRawFromStorage<OrderReceiptRow>(ORDER_RECEIPT_STORAGE_KEY) ?? [];
    setSeedingCloud(true);
    try {
      dirtyUnitsRef.current = localUnits.length > 0;
      dirtyInventoryRef.current = localInv.length > 0;
      dirtyMountingRef.current = localMnt.length > 0;
      dirtyOrdersRef.current = localOrd.length > 0;
      unitsRef.current = sortUnits(localUnits);
      inventoryRef.current = sortBySrNo(localInv);
      mountingRef.current = sortBySrNo(localMnt);
      ordersRef.current = sortOrders(localOrd);
      setUnits(unitsRef.current);
      setInventoryRows(inventoryRef.current);
      setMountingRows(mountingRef.current);
      setOrderReceiptRows(ordersRef.current);
      await flushPendingCloudSaves(activeUid);
      setEmptyPromptDismissed(true);
      showNotice(
        `Uploaded device data to ${user?.email ?? 'your account'}: ${localUnits.length} units, ${localInv.length} receipts, ${localMnt.length} mounts, ${localOrd.length} orders.`
      );
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleLoadSampleDataToCloud = async () => {
    if (!activeUid) return;
    setSeedingCloud(true);
    try {
      dirtyUnitsRef.current = true;
      dirtyInventoryRef.current = true;
      dirtyMountingRef.current = true;
      dirtyOrdersRef.current = true;
      unitsRef.current = sortUnits(INITIAL_FLEET_UNITS);
      inventoryRef.current = sortBySrNo(INITIAL_INVENTORY_RECEIPTS);
      mountingRef.current = sortBySrNo(INITIAL_MOUNTING_LOGS);
      ordersRef.current = sortOrders(INITIAL_ORDER_RECEIPTS);
      setUnits(unitsRef.current);
      setInventoryRows(inventoryRef.current);
      setMountingRows(mountingRef.current);
      setOrderReceiptRows(ordersRef.current);
      await flushPendingCloudSaves(activeUid);
      await markWorkspaceSampleLoaded(activeUid);
      setEmptyPromptDismissed(true);
      showNotice('Sample fleet data loaded into your Gmail cloud workspace.');
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaNotice(
          'Free daily database quota exceeded. Quota resets tomorrow at midnight Pacific time.'
        );
      } else {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleSignOut = async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (activeUid) {
      await flushPendingCloudSaves(activeUid);
    }
    setOfflineMode(false);
    setUnits([]);
    setInventoryRows([]);
    setMountingRows([]);
    setOrderReceiptRows([]);
    await signOutUser();
  };

  if (fatalError) {
    throw fatalError;
  }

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
    updateUnits((prev) => {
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
    updateUnits((prev) =>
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
    updateUnits((prev) =>
      prev.map((unit) => (unit.id === unitId ? { ...unit, ...patch } : unit))
    );
  };

  const handleUpdateUnitDevices = (
    unitId: string,
    patch: { wheelySafeInstalled?: boolean; tpmsInstalled?: boolean }
  ) => {
    updateUnits((prev) =>
      prev.map((unit) => (unit.id === unitId ? { ...unit, ...patch } : unit))
    );
  };

  const handleAddUnit = (newUnit: FleetUnit) => {
    updateUnits((prev) => [newUnit, ...prev]);
    setShowAddUnit(false);
    setSelectedUnitId(newUnit.id);
  };

  const handleUpdateUnit = (unitId: string, patch: Partial<FleetUnit>) => {
    updateUnits((prev) =>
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
      updateUnits(incoming);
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

    updateUnits(toAdd.length > 0 ? [...toAdd, ...nextList] : nextList);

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
    updateUnits((prev) =>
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
    updateUnits((prev) => {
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
    updateInventoryRows((prev) => {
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
    updateInventoryRows((prev) => {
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
    updateInventoryRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddMountingRow = (draft: MountingDraft) => {
    updateMountingRows((prev) => {
      const nextSr =
        prev.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
      return [
        ...prev,
        { ...draft, id: `mnt-${Date.now()}`, srNo: nextSr },
      ];
    });

    const syncRes = applyMountingLogToFleet(units, draft, inventoryRows);
    if (syncRes.synced) {
      updateUnits(syncRes.units);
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

    updateMountingRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );

    if (
      updatedRow &&
      updatedRow.fleetNumber.trim() &&
      updatedRow.fitmentPosition.trim()
    ) {
      const syncRes = applyMountingLogToFleet(units, updatedRow, inventoryRows);
      if (syncRes.synced) {
        updateUnits(syncRes.units);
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
    updateUnits(result.units);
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
    updateMountingRows((prev) => prev.filter((r) => r.id !== id));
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
    updateOrderReceiptRows((prev) => {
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
      updateInventoryRows((prev) => {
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
    updateOrderReceiptRows((prev) => {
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
    updateOrderReceiptRows((prev) => prev.filter((r) => r.id !== id));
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
    updateOrderReceiptRows((prev) =>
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
      updateInventoryRows((prev) => {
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

      updateInventoryRows(latestInventoryRows);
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
      updateMountingRows((prev) =>
        mode === 'replace' ? mappedMnt : [...prev, ...mappedMnt]
      );

      const syncResult = applyMountingLogsBatchToFleet(
        units,
        mappedMnt,
        latestInventoryRows
      );
      if (syncResult.syncedCount > 0) {
        updateUnits(syncResult.units);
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8EB] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-white border border-[#e7ecc4] shadow-sm text-sm font-bold text-slate-800">
          <Loader2 className="w-5 h-5 animate-spin text-slate-700" />
          Loading account…
        </div>
      </div>
    );
  }

  if (!user && !offlineMode) {
    return <AuthGate onContinueOffline={() => setOfflineMode(true)} />;
  }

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
          <AccountBar
            user={user}
            saving={cloudSaving}
            onSignOut={handleSignOut}
            onSignIn={() => setOfflineMode(false)}
          />
          {quotaNotice && (
            <div className="no-print mb-3 flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900">
              <span>{quotaNotice}</span>
              <button
                type="button"
                onClick={() => setQuotaNotice(null)}
                className="text-amber-800 hover:text-amber-950 font-bold cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          {cloudLoading && (
            <div className="no-print mb-3 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#e7ecc4] text-xs font-semibold text-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
              Loading live data for {user?.email}…
            </div>
          )}
          {showEmptyWorkspaceSetup && (
            <div className="no-print mb-4 rounded-3xl bg-white border border-[#e7ecc4] p-5 shadow-[0_10px_24px_-12px_rgba(72,84,12,0.18)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-black text-slate-950">
                    Welcome, {user?.displayName || user?.email}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Your Gmail cloud workspace is empty. Upload existing data
                    from this device, load sample records, or start fresh and
                    import your fleet Excel list.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasSavedLocalData && (
                    <button
                      type="button"
                      disabled={seedingCloud}
                      onClick={handleUploadLocalDataToCloud}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E7F53D] border border-[#cfe022] text-xs font-extrabold text-slate-950 hover:brightness-95 transition cursor-pointer disabled:opacity-60"
                    >
                      {seedingCloud ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Upload Device Data
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={seedingCloud}
                    onClick={handleLoadSampleDataToCloud}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer disabled:opacity-60"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Load Sample Fleet
                  </button>
                  <button
                    type="button"
                    disabled={seedingCloud}
                    onClick={() => setEmptyPromptDismissed(true)}
                    className="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
                  >
                    Start Empty
                  </button>
                </div>
              </div>
            </div>
          )}
          {importNotice && (
            <div className="no-print mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 shadow-xs">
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
