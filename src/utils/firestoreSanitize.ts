import {
  AxleConfig,
  FleetUnit,
  MountingActionType,
  MountingLogRow,
  NewTyreReceiptRow,
  OrderReceiptRow,
  TyrePositionKey,
  TyreRecord,
  VehicleCategory,
} from '../types/fleet';

// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const MAX_ID_LEN = 128;

export const ALLOWED_TYRE_POSITIONS: ReadonlyArray<TyrePositionKey> = [
  'F_LH',
  'F_RH',
  'R1_LH_IN',
  'R1_LH_OUT',
  'R1_RH_IN',
  'R1_RH_OUT',
  'R2_LH_IN',
  'R2_LH_OUT',
  'R2_RH_IN',
  'R2_RH_OUT',
  'R3_LH_IN',
  'R3_LH_OUT',
  'R3_RH_IN',
  'R3_RH_OUT',
  'SPARE_1',
  'SPARE_2',
];

const ALLOWED_TYRE_POS_SET = new Set<string>(ALLOWED_TYRE_POSITIONS);
const ALLOWED_CATEGORIES: ReadonlySet<VehicleCategory> = new Set([
  'Pickup',
  'Trailer',
  'Truck',
  'Prime Mover',
  'Bus',
]);
const ALLOWED_ACTION_TYPES: ReadonlySet<MountingActionType> = new Set([
  'Mounting',
  'Demounting',
]);

function clampStr(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val : val == null ? '' : String(val);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampOptNum(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned) {
    return `${fallbackPrefix}-${Date.now()}`;
  }
  const truncated = cleaned.slice(0, MAX_ID_LEN);
  return ID_PATTERN.test(truncated) ? truncated : `${fallbackPrefix}-${Date.now()}`;
}

function sanitizeTyreRecord(raw: TyreRecord | undefined): TyreRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec: TyreRecord = {
    punchNumber: clampStr(raw.punchNumber, 64),
    serialNumber: clampStr(raw.serialNumber, 100),
    make: clampStr(raw.make, 80),
    pattern: clampStr(raw.pattern, 80),
    depthMm: clampOptNum(raw.depthMm, 0, 100),
    depthOuterMm: clampOptNum(raw.depthOuterMm, 0, 100),
    depthInnerMm: clampOptNum(raw.depthInnerMm, 0, 100),
    dotYear: clampOptNum(raw.dotYear, 0, 9999),
    condition: clampStr(raw.condition || 'Good', 64),
    remark: clampStr(raw.remark, 500),
    tyreSize: clampStr(raw.tyreSize, 64),
    pressurePsi: clampOptNum(raw.pressurePsi, 0, 300),
    mountedDate: clampStr(raw.mountedDate, 32),
    mountingKms: clampOptNum(raw.mountingKms, 0, 10000000),
    lastInspectedDate: clampStr(raw.lastInspectedDate, 32),
    mileageKm: clampOptNum(raw.mileageKm, 0, 10000000),
  };
  return rec;
}

function sanitizeAxleConfig(raw: AxleConfig): AxleConfig {
  const rearCountNum = Math.round(clampNum(raw?.rearAxleCount, 1, 3, 2));
  const rearAxleCount = (rearCountNum === 1 || rearCountNum === 2 || rearCountNum === 3
    ? rearCountNum
    : 2) as 1 | 2 | 3;
  const spareNum = Math.round(clampNum(raw?.spareCount, 0, 2, 1));
  const spareCount = (spareNum === 0 || spareNum === 1 || spareNum === 2
    ? spareNum
    : 1) as 0 | 1 | 2;
  return {
    profileLabel: clampStr(raw?.profileLabel || '6x4 Truck', 64),
    hasFrontAxle: Boolean(raw?.hasFrontAxle),
    rearAxleCount,
    rearAxleType: raw?.rearAxleType === 'single' ? 'single' : 'dual',
    spareCount,
  };
}

export function sanitizeFleetUnitPayload(unit: FleetUnit) {
  const safeId = sanitizeFirestoreId(unit.id || unit.unitNumber, 'unit');
  const tyres: Partial<Record<TyrePositionKey, TyreRecord>> = {};
  if (unit.tyres && typeof unit.tyres === 'object') {
    for (const [k, v] of Object.entries(unit.tyres)) {
      if (!ALLOWED_TYRE_POS_SET.has(k)) continue;
      const cleaned = sanitizeTyreRecord(v as TyreRecord);
      if (cleaned) {
        tyres[k as TyrePositionKey] = cleaned;
      }
    }
  }
  const category: VehicleCategory = ALLOWED_CATEGORIES.has(unit.category)
    ? unit.category
    : 'Truck';

  return {
    id: safeId,
    unitNumber: clampStr(unit.unitNumber, 64) || safeId,
    description: clampStr(unit.description, 240),
    category,
    axleConfig: sanitizeAxleConfig(unit.axleConfig),
    lastInspected: clampStr(unit.lastInspected, 32),
    odometerKm: Math.round(clampNum(unit.odometerKm, 0, 10000000, 0)),
    odometerDate: clampStr(unit.odometerDate, 32),
    remark: clampStr(unit.remark, 1000),
    wheelySafeInstalled: Boolean(unit.wheelySafeInstalled),
    tpmsInstalled: Boolean(unit.tpmsInstalled),
    tyres,
  };
}

export function sanitizeInventoryPayload(row: NewTyreReceiptRow) {
  const safeId = sanitizeFirestoreId(row.id, 'inv');
  return {
    id: safeId,
    srNo: Math.round(clampNum(row.srNo, 0, 1000000, 0)),
    branchPlant: clampStr(row.branchPlant, 100),
    receiptDate: clampStr(row.receiptDate, 32),
    partNo: clampStr(row.partNo, 80),
    dot: clampStr(row.dot, 32),
    stsPunchNo: clampStr(row.stsPunchNo, 64),
    manufacturer: clampStr(row.manufacturer, 80),
    mfgSerialNo: clampStr(row.mfgSerialNo, 100),
    tyreSize: clampStr(row.tyreSize, 64),
    tyrePattern: clampStr(row.tyrePattern, 80),
    unitCost: clampStr(row.unitCost, 40),
    originalTreadDepth: clampStr(row.originalTreadDepth, 40),
    remarks: clampStr(row.remarks, 500),
  };
}

export function sanitizeMountingPayload(row: MountingLogRow) {
  const safeId = sanitizeFirestoreId(row.id, 'mnt');
  const actionType: MountingActionType = ALLOWED_ACTION_TYPES.has(row.actionType)
    ? row.actionType
    : 'Mounting';
  return {
    id: safeId,
    srNo: Math.round(clampNum(row.srNo, 0, 1000000, 0)),
    branchPlant: clampStr(row.branchPlant, 100),
    date: clampStr(row.date, 32),
    fleetNumber: clampStr(row.fleetNumber, 64),
    stsPunchNo: clampStr(row.stsPunchNo, 64),
    actionType,
    reason: clampStr(row.reason, 160),
    odometerKms: clampOptNum(row.odometerKms, 0, 10000000),
    fitmentPosition: clampStr(row.fitmentPosition, 48),
    demountingTreadDepth: clampStr(row.demountingTreadDepth, 40),
    dot: clampStr(row.dot, 32),
    remarks: clampStr(row.remarks, 500),
  };
}

export function sanitizeOrderReceiptPayload(row: OrderReceiptRow) {
  const safeId = sanitizeFirestoreId(row.id, 'ord');
  return {
    id: safeId,
    tyrePunchNo: clampStr(row.tyrePunchNo, 64),
    tyreSize: clampStr(row.tyreSize, 64),
    purchaseDate: clampStr(row.purchaseDate, 32),
    lpoBranchLocation: clampStr(row.lpoBranchLocation, 120),
    opNo: clampStr(row.opNo, 64),
    opFleet: clampStr(row.opFleet, 64),
    make: clampStr(row.make, 80),
    pattern: clampStr(row.pattern, 80),
    dotCode: clampStr(row.dotCode, 32),
  };
}
