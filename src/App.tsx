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
  Database,
  Loader2,
  Upload,
} from 'lucide-react';
import { NavIcons, PuzzleNavRail } from './components/PuzzleNavRail';
import { AccountBar, LiveActivityEvent, LiveSyncState } from './components/AccountBar';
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
import { SecurityKeyModal } from './components/SecurityKeyModal';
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
  LegacyWorkspaceData,
  SHARED_WORKSPACE_ID,
  ensureSharedWorkspace,
  fetchLegacyUserData,
  fetchSharedCollectionFromServer,
  markSharedWorkspaceMigrated,
  syncSharedCollectionDiff,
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
import {
  readSecurityUnlockedFromSession,
  saveSecurityUnlockedToSession,
} from './utils/securityKey';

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
  const [refreshingCloud, setRefreshingCloud] = useState(false);
  const [syncState, setSyncState] = useState<LiveSyncState>('connecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [recentEvents, setRecentEvents] = useState<LiveActivityEvent[]>([]);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [emptyPromptDismissed, setEmptyPromptDismissed] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [legacyDataAvailable, setLegacyDataAvailable] = useState<
    LegacyWorkspaceData<
      FleetUnit,
      NewTyreReceiptRow,
      MountingLogRow,
      OrderReceiptRow
    > | null
  >(null);
  const [migratingLegacy, setMigratingLegacy] = useState(false);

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
  const [isSecurityUnlocked, setIsSecurityUnlocked] = useState<boolean>(() =>
    readSecurityUnlockedFromSession()
  );
  const [showSecurityModal, setShowSecurityModal] = useState(false);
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

  // Mark dirty ONLY on user-triggered mutations, never inside onSnapshot.
  // Monotonic versions guarantee edits made during an in-flight batch are never lost.
  const dirtyUnitsRef = useRef(false);
  const dirtyInventoryRef = useRef(false);
  const dirtyMountingRef = useRef(false);
  const dirtyOrdersRef = useRef(false);
  const mutVerRef = useRef({ units: 0, inventory: 0, mounting: 0, orders: 0 });
  const inFlightRef = useRef({
    units: false,
    inventory: false,
    mounting: false,
    orders: false,
  });
  const fromCacheRef = useRef({
    units: false,
    inventory: false,
    mounting: false,
    orders: false,
  });
  const pendingRemoteWhileDirtyRef = useRef({
    units: false,
    inventory: false,
    mounting: false,
    orders: false,
  });
  const legacyCheckedForUidRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const workspaceReadyRef = useRef<Promise<unknown> | null>(null);
  const liveInitRef = useRef({
    units: false,
    inventory: false,
    mounting: false,
    orders: false,
  });

  // Track latest state in refs for reliable flush on sign-out / visibilitychange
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

  const pushActivityEvents = useCallback((events: LiveActivityEvent[]) => {
    if (events.length === 0) return;
    setRecentEvents((prev) => [...events, ...prev].slice(0, 20));
  }, []);

  // Helper wrappers that mark local edits dirty for debounced cloud sync
  const updateUnits = useCallback((action: SetStateAction<FleetUnit[]>) => {
    dirtyUnitsRef.current = true;
    mutVerRef.current.units += 1;
    setUnits(action);
  }, []);

  const updateInventoryRows = useCallback(
    (action: SetStateAction<NewTyreReceiptRow[]>) => {
      dirtyInventoryRef.current = true;
      mutVerRef.current.inventory += 1;
      setInventoryRows(action);
    },
    []
  );

  const updateMountingRows = useCallback(
    (action: SetStateAction<MountingLogRow[]>) => {
      dirtyMountingRef.current = true;
      mutVerRef.current.mounting += 1;
      setMountingRows(action);
    },
    []
  );

  const updateOrderReceiptRows = useCallback(
    (action: SetStateAction<OrderReceiptRow[]>) => {
      dirtyOrdersRef.current = true;
      mutVerRef.current.orders += 1;
      setOrderReceiptRows(action);
    },
    []
  );

  const flushPendingCloudSaves = useCallback(
    async (uid: string) => {
      if (
        !dirtyUnitsRef.current &&
        !dirtyInventoryRef.current &&
        !dirtyMountingRef.current &&
        !dirtyOrdersRef.current
      ) {
        return;
      }

      const saveUnits = dirtyUnitsRef.current && !inFlightRef.current.units;
      const saveInv =
        dirtyInventoryRef.current && !inFlightRef.current.inventory;
      const saveMnt = dirtyMountingRef.current && !inFlightRef.current.mounting;
      const saveOrd = dirtyOrdersRef.current && !inFlightRef.current.orders;

      if (!saveUnits && !saveInv && !saveMnt && !saveOrd) {
        return;
      }

      const startVer = {
        units: mutVerRef.current.units,
        inventory: mutVerRef.current.inventory,
        mounting: mutVerRef.current.mounting,
        orders: mutVerRef.current.orders,
      };

      if (saveUnits) inFlightRef.current.units = true;
      if (saveInv) inFlightRef.current.inventory = true;
      if (saveMnt) inFlightRef.current.mounting = true;
      if (saveOrd) inFlightRef.current.orders = true;

      setCloudSaving(true);
      setSyncState('saving');

      const timeStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const savedEvents: LiveActivityEvent[] = [];

      try {
        // Ensure shared workspace + member doc exist before any create/update rule check
        if (workspaceReadyRef.current) {
          await workspaceReadyRef.current;
        } else {
          await ensureSharedWorkspace(uid);
        }

        const tasks: Promise<void>[] = [];
        const resyncKeys: Array<'units' | 'inventory' | 'mounting' | 'orders'> = [];
        if (saveUnits) {
          const snapshotItems = unitsRef.current;
          tasks.push(
            syncSharedCollectionDiff(
              uid,
              'units',
              syncedUnitsRef.current,
              snapshotItems,
              sanitizeFleetUnitPayload
            )
              .then((nextMap) => {
                syncedUnitsRef.current = nextMap;
                if (mutVerRef.current.units === startVer.units) {
                  dirtyUnitsRef.current = false;
                  if (pendingRemoteWhileDirtyRef.current.units) {
                    pendingRemoteWhileDirtyRef.current.units = false;
                    resyncKeys.push('units');
                  }
                }
                savedEvents.push({
                  id: `local-units-${Date.now()}-${Math.random()}`,
                  time: timeStr,
                  source: 'local',
                  collectionLabel: 'Register',
                  action: 'Updated',
                  itemLabel: `${snapshotItems.length} units`,
                });
              })
              .finally(() => {
                inFlightRef.current.units = false;
              })
          );
        }
        if (saveInv) {
          const snapshotItems = inventoryRef.current;
          tasks.push(
            syncSharedCollectionDiff(
              uid,
              'inventory',
              syncedInventoryRef.current,
              snapshotItems,
              sanitizeInventoryPayload
            )
              .then((nextMap) => {
                syncedInventoryRef.current = nextMap;
                if (mutVerRef.current.inventory === startVer.inventory) {
                  dirtyInventoryRef.current = false;
                  if (pendingRemoteWhileDirtyRef.current.inventory) {
                    pendingRemoteWhileDirtyRef.current.inventory = false;
                    resyncKeys.push('inventory');
                  }
                }
                savedEvents.push({
                  id: `local-inv-${Date.now()}-${Math.random()}`,
                  time: timeStr,
                  source: 'local',
                  collectionLabel: 'Receipt A',
                  action: 'Updated',
                  itemLabel: `${snapshotItems.length} rows`,
                });
              })
              .finally(() => {
                inFlightRef.current.inventory = false;
              })
          );
        }
        if (saveMnt) {
          const snapshotItems = mountingRef.current;
          tasks.push(
            syncSharedCollectionDiff(
              uid,
              'mounting',
              syncedMountingRef.current,
              snapshotItems,
              sanitizeMountingPayload
            )
              .then((nextMap) => {
                syncedMountingRef.current = nextMap;
                if (mutVerRef.current.mounting === startVer.mounting) {
                  dirtyMountingRef.current = false;
                  if (pendingRemoteWhileDirtyRef.current.mounting) {
                    pendingRemoteWhileDirtyRef.current.mounting = false;
                    resyncKeys.push('mounting');
                  }
                }
                savedEvents.push({
                  id: `local-mnt-${Date.now()}-${Math.random()}`,
                  time: timeStr,
                  source: 'local',
                  collectionLabel: 'Mount B',
                  action: 'Updated',
                  itemLabel: `${snapshotItems.length} rows`,
                });
              })
              .finally(() => {
                inFlightRef.current.mounting = false;
              })
          );
        }
        if (saveOrd) {
          const snapshotItems = ordersRef.current;
          tasks.push(
            syncSharedCollectionDiff(
              uid,
              'orders',
              syncedOrdersRef.current,
              snapshotItems,
              sanitizeOrderReceiptPayload
            )
              .then((nextMap) => {
                syncedOrdersRef.current = nextMap;
                if (mutVerRef.current.orders === startVer.orders) {
                  dirtyOrdersRef.current = false;
                  if (pendingRemoteWhileDirtyRef.current.orders) {
                    pendingRemoteWhileDirtyRef.current.orders = false;
                    resyncKeys.push('orders');
                  }
                }
                savedEvents.push({
                  id: `local-ord-${Date.now()}-${Math.random()}`,
                  time: timeStr,
                  source: 'local',
                  collectionLabel: 'Order',
                  action: 'Updated',
                  itemLabel: `${snapshotItems.length} rows`,
                });
              })
              .finally(() => {
                inFlightRef.current.orders = false;
              })
          );
        }
        await Promise.all(tasks);
        setQuotaNotice(null);
        setSyncError(null);
        setLastSyncedAt(new Date());
        if (savedEvents.length > 0) {
          pushActivityEvents(savedEvents);
        }

        // Reconcile any collection that received a remote update while our save was in flight
        if (resyncKeys.length > 0) {
          await Promise.all(
            resyncKeys.map(async (key) => {
              if (key === 'units' && !dirtyUnitsRef.current) {
                const fresh = sortUnits(
                  await fetchSharedCollectionFromServer<FleetUnit>(
                    'units',
                    UNITS_LIMIT
                  )
                );
                syncedUnitsRef.current = buildJsonMap(
                  fresh,
                  sanitizeFleetUnitPayload
                );
                setUnits(fresh);
              } else if (key === 'inventory' && !dirtyInventoryRef.current) {
                const fresh = sortBySrNo(
                  await fetchSharedCollectionFromServer<NewTyreReceiptRow>(
                    'inventory',
                    REPORT_LIMIT
                  )
                );
                syncedInventoryRef.current = buildJsonMap(
                  fresh,
                  sanitizeInventoryPayload
                );
                setInventoryRows(fresh);
              } else if (key === 'mounting' && !dirtyMountingRef.current) {
                const fresh = sortBySrNo(
                  await fetchSharedCollectionFromServer<MountingLogRow>(
                    'mounting',
                    REPORT_LIMIT
                  )
                );
                syncedMountingRef.current = buildJsonMap(
                  fresh,
                  sanitizeMountingPayload
                );
                setMountingRows(fresh);
              } else if (key === 'orders' && !dirtyOrdersRef.current) {
                const fresh = sortOrders(
                  await fetchSharedCollectionFromServer<OrderReceiptRow>(
                    'orders',
                    REPORT_LIMIT
                  )
                );
                syncedOrdersRef.current = buildJsonMap(
                  fresh,
                  sanitizeOrderReceiptPayload
                );
                setOrderReceiptRows(fresh);
              }
            })
          );
        }

        // If user edited again while the batch was in flight, schedule another flush
        if (
          dirtyUnitsRef.current ||
          dirtyInventoryRef.current ||
          dirtyMountingRef.current ||
          dirtyOrdersRef.current
        ) {
          if (saveTimerRef.current !== null) {
            window.clearTimeout(saveTimerRef.current);
          }
          saveTimerRef.current = window.setTimeout(() => {
            saveTimerRef.current = null;
            void flushPendingCloudSaves(uid);
          }, SAVE_DEBOUNCE_MS);
        } else {
          const anyCached = Object.values(fromCacheRef.current).some(Boolean);
          setSyncState(anyCached ? 'cached' : 'live');
        }
      } catch (err) {
        if (isQuotaExceededError(err)) {
          setQuotaNotice(
            'Free daily database write quota exceeded. Changes stay in memory on this tab until quota resets tomorrow at midnight Pacific time.'
          );
          setSyncState('error');
        } else {
          const msg = err instanceof Error ? err.message : String(err);
          console.error('Cloud save error:', msg);
          setSyncError(
            'Could not save latest change to cloud. Check your internet connection and tap Retry Sync.'
          );
          setSyncState('error');
        }
      } finally {
        setCloudSaving(false);
      }
    },
    [pushActivityEvents]
  );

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

  // Live Firestore subscriptions on the shared team workspace ('fleet-main')
  // so every verified user sees and edits the exact same live registered data.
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
      inFlightRef.current = {
        units: false,
        inventory: false,
        mounting: false,
        orders: false,
      };
      pendingRemoteWhileDirtyRef.current = {
        units: false,
        inventory: false,
        mounting: false,
        orders: false,
      };
      liveInitRef.current = {
        units: false,
        inventory: false,
        mounting: false,
        orders: false,
      };
      legacyCheckedForUidRef.current = null;
      workspaceReadyRef.current = null;
      setLegacyDataAvailable(null);
      if (!offlineMode) {
        setUnits([]);
        setInventoryRows([]);
        setMountingRows([]);
        setOrderReceiptRows([]);
        setSyncState('offline');
      } else {
        setSyncState('offline');
      }
      setCloudLoading(false);
      setSyncError(null);
      setRecentEvents([]);
      setEmptyPromptDismissed(false);
      return;
    }

    let cancelled = false;
    const unsubs: Array<() => void> = [];
    setCloudLoading(true);
    setSyncState('connecting');
    setSyncError(null);
    setQuotaNotice(null);
    setEmptyPromptDismissed(false);
    setRecentEvents([]);
    setLegacyDataAvailable(null);

    // Clear previous account state immediately on switch
    setUnits([]);
    setInventoryRows([]);
    setMountingRows([]);
    setOrderReceiptRows([]);
    syncedUnitsRef.current = new Map();
    syncedInventoryRef.current = new Map();
    syncedMountingRef.current = new Map();
    syncedOrdersRef.current = new Map();
    pendingRemoteWhileDirtyRef.current = {
      units: false,
      inventory: false,
      mounting: false,
      orders: false,
    };
    liveInitRef.current = {
      units: false,
      inventory: false,
      mounting: false,
      orders: false,
    };
    fromCacheRef.current = {
      units: false,
      inventory: false,
      mounting: false,
      orders: false,
    };

    const loaded = {
      units: false,
      inventory: false,
      mounting: false,
      orders: false,
    };
    const serverLoaded = {
      units: false,
      inventory: false,
      mounting: false,
      orders: false,
    };

    const updateOverallConnection = () => {
      if (cancelled) return;
      if (
        dirtyUnitsRef.current ||
        dirtyInventoryRef.current ||
        dirtyMountingRef.current ||
        dirtyOrdersRef.current ||
        inFlightRef.current.units ||
        inFlightRef.current.inventory ||
        inFlightRef.current.mounting ||
        inFlightRef.current.orders
      ) {
        return;
      }
      const anyCached = Object.values(fromCacheRef.current).some(Boolean);
      setSyncState(anyCached ? 'cached' : 'live');
    };

    const maybeCheckLegacyMigration = async () => {
      if (
        cancelled ||
        legacyCheckedForUidRef.current === activeUid ||
        !serverLoaded.units ||
        !serverLoaded.inventory ||
        !serverLoaded.mounting ||
        !serverLoaded.orders
      ) {
        return;
      }
      legacyCheckedForUidRef.current = activeUid;
      try {
        const legacy = await fetchLegacyUserData<
          FleetUnit,
          NewTyreReceiptRow,
          MountingLogRow,
          OrderReceiptRow
        >(activeUid, UNITS_LIMIT, REPORT_LIMIT);
        if (cancelled || !legacy) return;

        const sharedEmpty =
          unitsRef.current.length === 0 &&
          inventoryRef.current.length === 0 &&
          mountingRef.current.length === 0 &&
          ordersRef.current.length === 0;

        if (sharedEmpty) {
          // Zero-data-loss automatic migration into shared live workspace
          const nextUnits = sortUnits(legacy.units);
          const nextInv = sortBySrNo(legacy.inventory);
          const nextMnt = sortBySrNo(legacy.mounting);
          const nextOrd = sortOrders(legacy.orders);

          dirtyUnitsRef.current = nextUnits.length > 0;
          dirtyInventoryRef.current = nextInv.length > 0;
          dirtyMountingRef.current = nextMnt.length > 0;
          dirtyOrdersRef.current = nextOrd.length > 0;
          mutVerRef.current.units += 1;
          mutVerRef.current.inventory += 1;
          mutVerRef.current.mounting += 1;
          mutVerRef.current.orders += 1;

          unitsRef.current = nextUnits;
          inventoryRef.current = nextInv;
          mountingRef.current = nextMnt;
          ordersRef.current = nextOrd;
          setUnits(nextUnits);
          setInventoryRows(nextInv);
          setMountingRows(nextMnt);
          setOrderReceiptRows(nextOrd);
          setEmptyPromptDismissed(true);

          await flushPendingCloudSaves(activeUid);
          await markSharedWorkspaceMigrated();
          if (!cancelled) {
            setImportNotice(
              `Shared live sync enabled: migrated your registered data (${nextUnits.length} units · ${nextInv.length} receipts · ${nextMnt.length} mounts · ${nextOrd.length} orders) so all users see the exact same live data.`
            );
            window.setTimeout(() => {
              setImportNotice((curr) =>
                curr && curr.startsWith('Shared live sync enabled:') ? null : curr
              );
            }, 8000);
          }
        } else {
          // Shared workspace already has records; offer safe one-click merge for any legacy records
          const sharedUnitIds = new Set(unitsRef.current.map((u) => u.id));
          const sharedInvIds = new Set(inventoryRef.current.map((r) => r.id));
          const sharedMntIds = new Set(mountingRef.current.map((r) => r.id));
          const sharedOrdIds = new Set(ordersRef.current.map((r) => r.id));
          const hasMissing =
            legacy.units.some((u) => !sharedUnitIds.has(u.id)) ||
            legacy.inventory.some((r) => !sharedInvIds.has(r.id)) ||
            legacy.mounting.some((r) => !sharedMntIds.has(r.id)) ||
            legacy.orders.some((r) => !sharedOrdIds.has(r.id));

          const unitJsonDiff = legacy.units.some((lu) => {
            const su = unitsRef.current.find((x) => x.id === lu.id);
            if (!su) return true;
            return (
              JSON.stringify(sanitizeFleetUnitPayload(lu)) !==
              JSON.stringify(sanitizeFleetUnitPayload(su))
            );
          });

          if (hasMissing || unitJsonDiff) {
            setLegacyDataAvailable(legacy);
          }
        }
      } catch (err) {
        if (isQuotaExceededError(err)) {
          setQuotaNotice(
            'Free daily database read quota exceeded. Quota resets tomorrow at midnight Pacific time.'
          );
        }
      }
    };

    const markLoaded = (key: keyof typeof loaded, fromCache: boolean) => {
      loaded[key] = true;
      fromCacheRef.current[key] = fromCache;
      if (!fromCache) {
        serverLoaded[key] = true;
        setLastSyncedAt(new Date());
      }
      if (
        !cancelled &&
        loaded.units &&
        loaded.inventory &&
        loaded.mounting &&
        loaded.orders
      ) {
        setCloudLoading(false);
        updateOverallConnection();
        if (!fromCache) {
          void maybeCheckLegacyMigration();
        }
      }
    };

    const recordRemoteChanges = <T extends Record<string, unknown>>(
      key: keyof typeof loaded,
      collectionLabel: string,
      changes: Array<{
        type: 'added' | 'modified' | 'removed';
        doc: { id: string; data: () => unknown };
      }>,
      labelOf: (item: T, id: string) => string
    ) => {
      if (!liveInitRef.current[key]) {
        liveInitRef.current[key] = true;
        return;
      }
      if (changes.length === 0) return;
      const timeStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const events: LiveActivityEvent[] = changes.slice(0, 6).map((ch, idx) => {
        const data = ch.doc.data() as T;
        const action =
          ch.type === 'added'
            ? 'Added'
            : ch.type === 'modified'
              ? 'Updated'
              : 'Removed';
        return {
          id: `rem-${key}-${Date.now()}-${idx}`,
          time: timeStr,
          source: 'remote',
          collectionLabel,
          action,
          itemLabel: labelOf(data, ch.doc.id),
        };
      });
      pushActivityEvents(events);
      const first = events[0];
      if (first) {
        setImportNotice(
          `Live update (${first.collectionLabel}): ${first.itemLabel} ${first.action.toLowerCase()} by another user / device.`
        );
        window.setTimeout(() => {
          setImportNotice((curr) =>
            curr && curr.startsWith('Live update (') ? null : curr
          );
        }, 4500);
      }
    };

    const handleSnapshotErr = (path: string, error: unknown) => {
      if (cancelled) return;
      if (isQuotaExceededError(error)) {
        setQuotaNotice(
          'Free daily database read quota exceeded. Quota resets tomorrow at midnight Pacific time.'
        );
        setSyncState('error');
        setCloudLoading(false);
        return;
      }
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Live snapshot error:', path, msg);
      setSyncError(
        `Live sync interrupted on ${path.split('/').pop() ?? 'data'}. Tap Retry Sync to reconnect.`
      );
      setSyncState('error');
      setCloudLoading(false);
    };

    // Ensure shared workspace + member registration exist BEFORE attaching list listeners
    // so Firestore security rule `isSharedMember('fleet-main')` passes immediately.
    const initSharedListeners = async () => {
      const wsPromise = ensureSharedWorkspace(activeUid);
      workspaceReadyRef.current = wsPromise;
      try {
        await wsPromise;
      } catch (err) {
        if (!cancelled) {
          if (isQuotaExceededError(err)) {
            setQuotaNotice(
              'Free daily database quota exceeded. Quota resets tomorrow at midnight Pacific time.'
            );
          } else {
            const msg = err instanceof Error ? err.message : String(err);
            console.error('Shared workspace init error:', msg);
            setSyncError(
              'Could not join shared live workspace. Check internet connection and tap Retry Sync.'
            );
          }
          setSyncState('error');
          setCloudLoading(false);
        }
        return;
      }

      if (cancelled) return;

      const unitsPath = `workspaces/${SHARED_WORKSPACE_ID}/units`;
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'units'),
            where('workspaceId', '==', SHARED_WORKSPACE_ID),
            limit(UNITS_LIMIT)
          ),
          { includeMetadataChanges: true },
          (snap) => {
            if (cancelled) return;
            if (snap.metadata.hasPendingWrites) {
              setSyncState('saving');
              return;
            }
            if (dirtyUnitsRef.current || inFlightRef.current.units) {
              if (!snap.metadata.fromCache) {
                pendingRemoteWhileDirtyRef.current.units = true;
              }
              markLoaded('units', snap.metadata.fromCache);
              return;
            }
            const items = sortUnits(snap.docs.map((d) => d.data() as FleetUnit));
            syncedUnitsRef.current = buildJsonMap(
              items,
              sanitizeFleetUnitPayload
            );
            unitsRef.current = items;
            setUnits(items);
            if (!snap.metadata.fromCache) {
              setSyncError(null);
              recordRemoteChanges<Record<string, unknown>>(
                'units',
                'Register',
                snap.docChanges(),
                (d, id) => String(d.unitNumber || id)
              );
            }
            markLoaded('units', snap.metadata.fromCache);
            updateOverallConnection();
          },
          (err) => handleSnapshotErr(unitsPath, err)
        )
      );

      const invPath = `workspaces/${SHARED_WORKSPACE_ID}/inventory`;
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'inventory'),
            where('workspaceId', '==', SHARED_WORKSPACE_ID),
            limit(REPORT_LIMIT)
          ),
          { includeMetadataChanges: true },
          (snap) => {
            if (cancelled) return;
            if (snap.metadata.hasPendingWrites) {
              setSyncState('saving');
              return;
            }
            if (dirtyInventoryRef.current || inFlightRef.current.inventory) {
              if (!snap.metadata.fromCache) {
                pendingRemoteWhileDirtyRef.current.inventory = true;
              }
              markLoaded('inventory', snap.metadata.fromCache);
              return;
            }
            const items = sortBySrNo(
              snap.docs.map((d) => d.data() as NewTyreReceiptRow)
            );
            syncedInventoryRef.current = buildJsonMap(
              items,
              sanitizeInventoryPayload
            );
            inventoryRef.current = items;
            setInventoryRows(items);
            if (!snap.metadata.fromCache) {
              setSyncError(null);
              recordRemoteChanges<Record<string, unknown>>(
                'inventory',
                'Receipt A',
                snap.docChanges(),
                (d, id) => String(d.stsPunchNo || id)
              );
            }
            markLoaded('inventory', snap.metadata.fromCache);
            updateOverallConnection();
          },
          (err) => handleSnapshotErr(invPath, err)
        )
      );

      const mntPath = `workspaces/${SHARED_WORKSPACE_ID}/mounting`;
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'mounting'),
            where('workspaceId', '==', SHARED_WORKSPACE_ID),
            limit(REPORT_LIMIT)
          ),
          { includeMetadataChanges: true },
          (snap) => {
            if (cancelled) return;
            if (snap.metadata.hasPendingWrites) {
              setSyncState('saving');
              return;
            }
            if (dirtyMountingRef.current || inFlightRef.current.mounting) {
              if (!snap.metadata.fromCache) {
                pendingRemoteWhileDirtyRef.current.mounting = true;
              }
              markLoaded('mounting', snap.metadata.fromCache);
              return;
            }
            const items = sortBySrNo(
              snap.docs.map((d) => d.data() as MountingLogRow)
            );
            syncedMountingRef.current = buildJsonMap(
              items,
              sanitizeMountingPayload
            );
            mountingRef.current = items;
            setMountingRows(items);
            if (!snap.metadata.fromCache) {
              setSyncError(null);
              recordRemoteChanges<Record<string, unknown>>(
                'mounting',
                'Mount B',
                snap.docChanges(),
                (d, id) => String(d.fleetNumber || d.stsPunchNo || id)
              );
            }
            markLoaded('mounting', snap.metadata.fromCache);
            updateOverallConnection();
          },
          (err) => handleSnapshotErr(mntPath, err)
        )
      );

      const ordPath = `workspaces/${SHARED_WORKSPACE_ID}/orders`;
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'orders'),
            where('workspaceId', '==', SHARED_WORKSPACE_ID),
            limit(REPORT_LIMIT)
          ),
          { includeMetadataChanges: true },
          (snap) => {
            if (cancelled) return;
            if (snap.metadata.hasPendingWrites) {
              setSyncState('saving');
              return;
            }
            if (dirtyOrdersRef.current || inFlightRef.current.orders) {
              if (!snap.metadata.fromCache) {
                pendingRemoteWhileDirtyRef.current.orders = true;
              }
              markLoaded('orders', snap.metadata.fromCache);
              return;
            }
            const items = sortOrders(
              snap.docs.map((d) => d.data() as OrderReceiptRow)
            );
            syncedOrdersRef.current = buildJsonMap(
              items,
              sanitizeOrderReceiptPayload
            );
            ordersRef.current = items;
            setOrderReceiptRows(items);
            if (!snap.metadata.fromCache) {
              setSyncError(null);
              recordRemoteChanges<Record<string, unknown>>(
                'orders',
                'Order',
                snap.docChanges(),
                (d, id) => String(d.tyrePunchNo || id)
              );
            }
            markLoaded('orders', snap.metadata.fromCache);
            updateOverallConnection();
          },
          (err) => handleSnapshotErr(ordPath, err)
        )
      );
    };

    void initSharedListeners();

    // Flush pending local edits immediately if user switches app/tab or closes browser
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        void flushPendingCloudSaves(activeUid);
      }
    };
    const handlePageHide = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void flushPendingCloudSaves(activeUid);
    };
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, activeUid, offlineMode, flushPendingCloudSaves, pushActivityEvents]);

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
      mutVerRef.current.units += 1;
      mutVerRef.current.inventory += 1;
      mutVerRef.current.mounting += 1;
      mutVerRef.current.orders += 1;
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
        `Uploaded device data to shared live workspace: ${localUnits.length} units, ${localInv.length} receipts, ${localMnt.length} mounts, ${localOrd.length} orders.`
      );
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaNotice(
          'Free daily database quota exceeded. Quota resets tomorrow at midnight Pacific time.'
        );
      } else {
        setSyncError('Failed to upload device data. Check your connection and try again.');
        setSyncState('error');
      }
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleSyncNow = async () => {
    if (!activeUid) return;
    setRefreshingCloud(true);
    setSyncError(null);
    try {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      // First flush any unsaved local edits so they appear on all devices
      await flushPendingCloudSaves(activeUid);
      if (
        dirtyUnitsRef.current ||
        dirtyInventoryRef.current ||
        dirtyMountingRef.current ||
        dirtyOrdersRef.current
      ) {
        return;
      }

      // Pull fresh server snapshots for all 4 shared collections
      const [srvUnits, srvInv, srvMnt, srvOrd] = await Promise.all([
        fetchSharedCollectionFromServer<FleetUnit>('units', UNITS_LIMIT),
        fetchSharedCollectionFromServer<NewTyreReceiptRow>(
          'inventory',
          REPORT_LIMIT
        ),
        fetchSharedCollectionFromServer<MountingLogRow>(
          'mounting',
          REPORT_LIMIT
        ),
        fetchSharedCollectionFromServer<OrderReceiptRow>(
          'orders',
          REPORT_LIMIT
        ),
      ]);

      const nextUnits = sortUnits(srvUnits);
      const nextInv = sortBySrNo(srvInv);
      const nextMnt = sortBySrNo(srvMnt);
      const nextOrd = sortOrders(srvOrd);

      syncedUnitsRef.current = buildJsonMap(nextUnits, sanitizeFleetUnitPayload);
      syncedInventoryRef.current = buildJsonMap(nextInv, sanitizeInventoryPayload);
      syncedMountingRef.current = buildJsonMap(nextMnt, sanitizeMountingPayload);
      syncedOrdersRef.current = buildJsonMap(nextOrd, sanitizeOrderReceiptPayload);

      unitsRef.current = nextUnits;
      inventoryRef.current = nextInv;
      mountingRef.current = nextMnt;
      ordersRef.current = nextOrd;
      setUnits(nextUnits);
      setInventoryRows(nextInv);
      setMountingRows(nextMnt);
      setOrderReceiptRows(nextOrd);
      setLastSyncedAt(new Date());
      setSyncState('live');
      setQuotaNotice(null);
      showNotice(
        `Synced live from shared server: ${nextUnits.length} units · ${nextInv.length} receipts · ${nextMnt.length} mounts · ${nextOrd.length} orders.`
      );
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaNotice(
          'Free daily database read quota exceeded. Quota resets tomorrow at midnight Pacific time.'
        );
      } else {
        setSyncError('Could not reach cloud server. Please check your internet connection.');
      }
      setSyncState('error');
    } finally {
      setRefreshingCloud(false);
    }
  };

  const handleMergeLegacyToShared = async () => {
    if (!activeUid || !legacyDataAvailable) return;
    setMigratingLegacy(true);
    try {
      const mergeById = <T extends { id: string }>(
        current: T[],
        legacy: T[]
      ): T[] => {
        const map = new Map<string, T>();
        for (const item of current) map.set(item.id, item);
        for (const item of legacy) map.set(item.id, item);
        return Array.from(map.values());
      };

      const nextUnits = sortUnits(
        mergeById(unitsRef.current, legacyDataAvailable.units)
      );
      const nextInv = sortBySrNo(
        mergeById(inventoryRef.current, legacyDataAvailable.inventory)
      );
      const nextMnt = sortBySrNo(
        mergeById(mountingRef.current, legacyDataAvailable.mounting)
      );
      const nextOrd = sortOrders(
        mergeById(ordersRef.current, legacyDataAvailable.orders)
      );

      dirtyUnitsRef.current = true;
      dirtyInventoryRef.current = true;
      dirtyMountingRef.current = true;
      dirtyOrdersRef.current = true;
      mutVerRef.current.units += 1;
      mutVerRef.current.inventory += 1;
      mutVerRef.current.mounting += 1;
      mutVerRef.current.orders += 1;

      unitsRef.current = nextUnits;
      inventoryRef.current = nextInv;
      mountingRef.current = nextMnt;
      ordersRef.current = nextOrd;
      setUnits(nextUnits);
      setInventoryRows(nextInv);
      setMountingRows(nextMnt);
      setOrderReceiptRows(nextOrd);

      await flushPendingCloudSaves(activeUid);
      await markSharedWorkspaceMigrated();
      setLegacyDataAvailable(null);
      showNotice(
        `Synced your original registered data to all users: ${nextUnits.length} units · ${nextInv.length} receipts · ${nextMnt.length} mounts · ${nextOrd.length} orders.`
      );
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaNotice(
          'Free daily database quota exceeded. Quota resets tomorrow at midnight Pacific time.'
        );
      } else {
        setSyncError('Could not sync previous data to shared workspace. Please retry.');
        setSyncState('error');
      }
    } finally {
      setMigratingLegacy(false);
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
      mutVerRef.current.units += 1;
      mutVerRef.current.inventory += 1;
      mutVerRef.current.mounting += 1;
      mutVerRef.current.orders += 1;
      unitsRef.current = sortUnits(INITIAL_FLEET_UNITS);
      inventoryRef.current = sortBySrNo(INITIAL_INVENTORY_RECEIPTS);
      mountingRef.current = sortBySrNo(INITIAL_MOUNTING_LOGS);
      ordersRef.current = sortOrders(INITIAL_ORDER_RECEIPTS);
      setUnits(unitsRef.current);
      setInventoryRows(inventoryRef.current);
      setMountingRows(mountingRef.current);
      setOrderReceiptRows(ordersRef.current);
      await flushPendingCloudSaves(activeUid);
      setEmptyPromptDismissed(true);
      showNotice('Sample fleet data loaded into the shared live workspace.');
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
      <div className="min-h-screen bg-[#F5F3FE] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-white border border-[#DCD6FA] shadow-sm text-sm font-bold text-slate-800">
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
    <div className="min-h-screen bg-[#F5F3FE] text-slate-900">
      {/* Screen UI (hidden when printing) */}
      <div className="no-print w-full flex flex-col md:flex-row min-h-screen md:h-screen md:overflow-hidden px-3 sm:px-4 py-3 gap-4">
        {/* Left Interlocking Puzzle Navigation Rail */}
        <PuzzleNavRail
          items={[
            {
              id: 'register',
              label: 'REGISTER',
              title: 'Fleet Tyre Register Matrix',
              active: isMatrixAllActive,
              icon: NavIcons.register,
              onClick: () => {
                setViewMode('matrix');
                setPrintMode('matrix');
                setAlertFilter('all');
              },
            },
            {
              id: 'inspect',
              label: 'INSPECT',
              title: 'Tyre Inspection Schematic',
              active: viewMode === 'inspection',
              icon: NavIcons.inspect,
              onClick: () => {
                setViewMode('inspection');
                setPrintMode('unit');
              },
            },
            {
              id: 'alerts',
              label: 'ALERTS',
              title: 'Filter Critical Alerts',
              active: isAlertsActive,
              icon: NavIcons.alerts,
              onClick: () => {
                setViewMode('matrix');
                setPrintMode('matrix');
                setAlertFilter(alertFilter === 'red' ? 'all' : 'red');
              },
            },
            {
              id: 'receipt',
              label: 'RECEIPT',
              title: 'New Tyre Receipt (Inventory Input A Report)',
              active: viewMode === 'inventory',
              icon: NavIcons.receipt,
              onClick: () => {
                setViewMode('inventory');
                setPrintMode('inventory');
              },
            },
            {
              id: 'mount',
              label: 'MOUNT',
              title: 'Tyre Mounting & Demounting B Report',
              active: viewMode === 'mounting',
              icon: NavIcons.mount,
              onClick: () => {
                setViewMode('mounting');
                setPrintMode('mounting');
              },
            },
            {
              id: 'order',
              label: 'ORDER',
              title: 'New Tyre Order Receipt Table',
              active: viewMode === 'orderReceipt',
              icon: NavIcons.order,
              onClick: () => {
                setViewMode('orderReceipt');
                setPrintMode('orderReceipt');
              },
            },
            {
              id: 'export',
              label: 'EXPORT',
              title: 'Export full fleet register to CSV',
              active: false,
              icon: NavIcons.export,
              onClick: () => exportFleetToCSV(units),
            },
          ]}
        />

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 flex flex-col md:min-h-0 md:overflow-hidden">
          <HeaderBanner />
          <div className="flex-1 min-w-0 flex flex-col md:min-h-0 md:overflow-y-auto pb-1">
          <AccountBar
            user={user}
            syncState={syncState}
            lastSyncedAt={lastSyncedAt}
            syncError={syncError}
            counts={{
              units: units.length,
              inventory: inventoryRows.length,
              mounting: mountingRows.length,
              orders: orderReceiptRows.length,
            }}
            recentEvents={recentEvents}
            refreshing={refreshingCloud}
            securityUnlocked={isSecurityUnlocked}
            onRequestUnlock={() => setShowSecurityModal(true)}
            onLockSecurity={() => {
              setIsSecurityUnlocked(false);
              saveSecurityUnlockedToSession(false);
              setShowImportFleet(false);
              showNotice(
                'Controls locked — Import and Delete buttons are now hidden across all pages.'
              );
            }}
            onSyncNow={handleSyncNow}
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
            <div className="no-print mb-3 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#DCD6FA] text-xs font-semibold text-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
              Loading live shared fleet data…
            </div>
          )}
          {legacyDataAvailable && !cloudLoading && (
            <div className="no-print mb-4 rounded-2xl bg-[#F2EFFE] border border-[#C6BDF5] px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-800">
                <span className="font-extrabold text-[#38269C]">
                  Previous registered data found:{' '}
                </span>
                {legacyDataAvailable.units.length} units ·{' '}
                {legacyDataAvailable.inventory.length} receipts ·{' '}
                {legacyDataAvailable.mounting.length} mounts ·{' '}
                {legacyDataAvailable.orders.length} orders. Sync it so every
                user page shows the exact same live data.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={migratingLegacy}
                  onClick={handleMergeLegacyToShared}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full glass-purple border border-[#A394E4]/70 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {migratingLegacy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Sync to All Users
                </button>
                <button
                  type="button"
                  disabled={migratingLegacy}
                  onClick={() => setLegacyDataAvailable(null)}
                  className="px-2.5 py-1.5 rounded-full text-xs font-bold text-slate-600 hover:bg-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          {showEmptyWorkspaceSetup && (
            <div className="no-print mb-4 rounded-3xl bg-white border border-[#DCD6FA] p-5 shadow-[0_10px_24px_-12px_rgba(87,66,198,0.16)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-black text-slate-950">
                    Welcome, {user?.displayName || user?.email}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    The shared live fleet workspace is empty. Upload existing
                    data from this device, load sample records, or import your
                    fleet Excel list so all users see it live.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasSavedLocalData && (
                    <button
                      type="button"
                      disabled={seedingCloud}
                      onClick={handleUploadLocalDataToCloud}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full glass-purple border border-[#A394E4]/70 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-60"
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
              onOpenImportFleet={() => {
                if (isSecurityUnlocked) setShowImportFleet(true);
              }}
              onEditUnit={(unit) => setEditingUnit(unit)}
              onPrintMatrix={(orientation) =>
                triggerPrint('matrix', orientation)
              }
              onPrintSingleUnit={(unitId) =>
                triggerPrint('unit', printOrientation, unitId)
              }
              canManageActions={isSecurityUnlocked}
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
              canManageActions={isSecurityUnlocked}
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
              canManageActions={isSecurityUnlocked}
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
              canManageActions={isSecurityUnlocked}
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
          </div>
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
      {isSecurityUnlocked && showImportFleet && (
        <ImportFleetModal
          existingUnitNumbers={units.map((u) => u.unitNumber)}
          onClose={() => setShowImportFleet(false)}
          onImport={handleImportFleetUnits}
        />
      )}

      {/* Security Key Unlock Modal */}
      {showSecurityModal && (
        <SecurityKeyModal
          onClose={() => setShowSecurityModal(false)}
          onUnlock={() => {
            setIsSecurityUnlocked(true);
            saveSecurityUnlockedToSession(true);
            setShowSecurityModal(false);
            showNotice(
              'Security key accepted — Import and Delete controls are now visible on all pages.'
            );
          }}
        />
      )}
    </div>
  );
}
