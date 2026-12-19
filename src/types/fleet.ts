export type TyrePositionKey =
  | 'F_LH'
  | 'F_RH'
  | 'R1_LH_IN'
  | 'R1_LH_OUT'
  | 'R1_RH_IN'
  | 'R1_RH_OUT'
  | 'R2_LH_IN'
  | 'R2_LH_OUT'
  | 'R2_RH_IN'
  | 'R2_RH_OUT'
  | 'R3_LH_IN'
  | 'R3_LH_OUT'
  | 'R3_RH_IN'
  | 'R3_RH_OUT'
  | 'SPARE_1'
  | 'SPARE_2';

export type VehicleCategory =
  | 'Pickup'
  | 'Trailer'
  | 'Truck'
  | 'Prime Mover'
  | 'Bus';

export type TyreSeverity = 'green' | 'yellow' | 'red' | 'unassigned';

export interface AxleConfig {
  profileLabel: string;
  hasFrontAxle: boolean;
  rearAxleCount: 1 | 2 | 3;
  rearAxleType: 'single' | 'dual';
  spareCount: 0 | 1 | 2;
}

export interface TyreRecord {
  punchNumber: string;
  serialNumber?: string;
  make?: string;
  pattern?: string;
  depthMm: number | null;
  depthOuterMm?: number | null;
  depthInnerMm?: number | null;
  dotYear: number | null;
  condition: string;
  remark: string;
  tyreSize?: string;
  pressurePsi?: number | null;
  mountedDate?: string;
  mountingKms?: number | null;
  lastInspectedDate?: string;
  mileageKm?: number | null;
}

export interface FleetUnit {
  id: string;
  unitNumber: string;
  description: string;
  category: VehicleCategory;
  axleConfig: AxleConfig;
  lastInspected: string; // YYYY-MM-DD
  odometerKm: number;
  odometerDate: string; // YYYY-MM-DD
  remark: string;
  wheelySafeInstalled?: boolean;
  tpmsInstalled?: boolean;
  tyres: Partial<Record<TyrePositionKey, TyreRecord>>;
}

export interface TyreNotification {
  id: string;
  position: TyrePositionKey;
  severity: 'red' | 'yellow';
  badge: 'RED' | 'WARN';
  shortCode: string;
  title: string;
  reason: string;
}

export interface NewTyreReceiptRow {
  id: string;
  srNo: number;
  branchPlant: string;
  receiptDate: string; // YYYY-MM-DD
  partNo: string;
  dot: string;
  stsPunchNo: string;
  manufacturer: string;
  mfgSerialNo: string;
  tyreSize: string;
  tyrePattern: string;
  unitCost: string;
  originalTreadDepth: string;
  remarks: string;
}

export type MountingActionType = 'Mounting' | 'Demounting';

export interface MountingLogRow {
  id: string;
  srNo: number;
  branchPlant: string;
  date: string; // YYYY-MM-DD
  fleetNumber: string;
  stsPunchNo: string;
  actionType: MountingActionType;
  reason: string;
  odometerKms: number | null;
  fitmentPosition: string;
  demountingTreadDepth: string;
  dot: string;
  remarks: string;
}

export interface OrderReceiptRow {
  id: string;
  tyrePunchNo: string;
  tyreSize: string;
  purchaseDate: string; // YYYY-MM-DD
  lpoBranchLocation: string;
  opNo: string;
  opFleet: string;
  make: string;
  pattern: string;
  dotCode: string;
}

export type AlertFilter = 'all' | 'red' | 'yellow' | 'good';
export type ViewMode =
  | 'matrix'
  | 'inspection'
  | 'inventory'
  | 'mounting'
  | 'orderReceipt';

