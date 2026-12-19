import {
  AxleConfig,
  FleetUnit,
  TyreNotification,
  TyrePositionKey,
  TyreRecord,
  TyreSeverity,
  VehicleCategory,
} from '../types/fleet';

export const CURRENT_YEAR = 2026;
export const DOT_EXPIRED_CUTOFF_YEAR = 2021; // 5+ years old in 2026 (<= 2021)

export const ALL_POSITION_KEYS: TyrePositionKey[] = [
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

export const POSITION_METADATA: Record<
  TyrePositionKey,
  {
    matrixGroup: string;
    matrixCol: string;
    schematicCode: string;
    shortAlertCode: string;
    fullLabel: string;
  }
> = {
  F_LH: {
    matrixGroup: 'FRONT AXLE',
    matrixCol: 'LH',
    schematicCode: 'L1',
    shortAlertCode: 'FL1',
    fullLabel: 'Front Axle Left (FL1 / LH)',
  },
  F_RH: {
    matrixGroup: 'FRONT AXLE',
    matrixCol: 'RH',
    schematicCode: 'R1',
    shortAlertCode: 'FR1',
    fullLabel: 'Front Axle Right (FR1 / RH)',
  },
  R1_LH_IN: {
    matrixGroup: 'REAR AXLE - 1',
    matrixCol: 'LH-IN',
    schematicCode: 'L2',
    shortAlertCode: 'R1-L2',
    fullLabel: 'Rear Axle 1 Left Inner (L2 / LH-IN)',
  },
  R1_LH_OUT: {
    matrixGroup: 'REAR AXLE - 1',
    matrixCol: 'LH-OUT',
    schematicCode: 'L1',
    shortAlertCode: 'R1-L1',
    fullLabel: 'Rear Axle 1 Left Outer (L1 / LH-OUT)',
  },
  R1_RH_IN: {
    matrixGroup: 'REAR AXLE - 1',
    matrixCol: 'RH-IN',
    schematicCode: 'R2',
    shortAlertCode: 'R1-R2',
    fullLabel: 'Rear Axle 1 Right Inner (R2 / RH-IN)',
  },
  R1_RH_OUT: {
    matrixGroup: 'REAR AXLE - 1',
    matrixCol: 'RH-OUT',
    schematicCode: 'R1',
    shortAlertCode: 'R1-R1',
    fullLabel: 'Rear Axle 1 Right Outer (R1 / RH-OUT)',
  },
  R2_LH_IN: {
    matrixGroup: 'REAR AXLE - 2',
    matrixCol: 'LH-IN',
    schematicCode: 'L2',
    shortAlertCode: 'R2-L2',
    fullLabel: 'Rear Axle 2 Left Inner (L2 / LH-IN)',
  },
  R2_LH_OUT: {
    matrixGroup: 'REAR AXLE - 2',
    matrixCol: 'LH-OUT',
    schematicCode: 'L1',
    shortAlertCode: 'R2-L1',
    fullLabel: 'Rear Axle 2 Left Outer (L1 / LH-OUT)',
  },
  R2_RH_IN: {
    matrixGroup: 'REAR AXLE - 2',
    matrixCol: 'RH-IN',
    schematicCode: 'R2',
    shortAlertCode: 'R2-R2',
    fullLabel: 'Rear Axle 2 Right Inner (R2 / RH-IN)',
  },
  R2_RH_OUT: {
    matrixGroup: 'REAR AXLE - 2',
    matrixCol: 'RH-OUT',
    schematicCode: 'R1',
    shortAlertCode: 'R2-R1',
    fullLabel: 'Rear Axle 2 Right Outer (R1 / RH-OUT)',
  },
  R3_LH_IN: {
    matrixGroup: 'REAR AXLE - 3',
    matrixCol: 'LH-IN',
    schematicCode: 'L2',
    shortAlertCode: 'R3-L2',
    fullLabel: 'Rear Axle 3 Left Inner (L2 / LH-IN)',
  },
  R3_LH_OUT: {
    matrixGroup: 'REAR AXLE - 3',
    matrixCol: 'LH-OUT',
    schematicCode: 'L1',
    shortAlertCode: 'R3-L1',
    fullLabel: 'Rear Axle 3 Left Outer (L1 / LH-OUT)',
  },
  R3_RH_IN: {
    matrixGroup: 'REAR AXLE - 3',
    matrixCol: 'RH-IN',
    schematicCode: 'R2',
    shortAlertCode: 'R3-R2',
    fullLabel: 'Rear Axle 3 Right Inner (R2 / RH-IN)',
  },
  R3_RH_OUT: {
    matrixGroup: 'REAR AXLE - 3',
    matrixCol: 'RH-OUT',
    schematicCode: 'R1',
    shortAlertCode: 'R3-R1',
    fullLabel: 'Rear Axle 3 Right Outer (R1 / RH-OUT)',
  },
  SPARE_1: {
    matrixGroup: 'SPARE TYRE',
    matrixCol: '1',
    schematicCode: 'ST-1',
    shortAlertCode: 'ST-1',
    fullLabel: 'Spare Tyre 1 (ST-1)',
  },
  SPARE_2: {
    matrixGroup: 'SPARE TYRE',
    matrixCol: '2',
    schematicCode: 'ST-2',
    shortAlertCode: 'ST-2',
    fullLabel: 'Spare Tyre 2 (ST-2)',
  },
};

export function detectAxleProfileFromDescription(
  description: string,
  unitNumber = ''
): { category: VehicleCategory; axleConfig: AxleConfig } {
  const desc = `${unitNumber} ${description}`.toUpperCase();

  if (desc.includes('TRAILER') || desc.includes('GORICA') || desc.includes('MAMMUT')) {
    return {
      category: 'Trailer',
      axleConfig: {
        profileLabel: '3-Axle Trailer (No Front Steer, 3 Dual Rears + 2 Spares)',
        hasFrontAxle: false,
        rearAxleCount: 3,
        rearAxleType: 'dual',
        spareCount: 2,
      },
    };
  }

  if (desc.includes('PRIME MOVER') || desc.includes('6X4') || desc.includes('ASTRA')) {
    return {
      category: 'Prime Mover',
      axleConfig: {
        profileLabel: '3-Axle Prime Mover (Front + 2 Dual Rears + 2 Spares)',
        hasFrontAxle: true,
        rearAxleCount: 2,
        rearAxleType: 'dual',
        spareCount: 2,
      },
    };
  }

  if (desc.includes('COASTER') || desc.includes('MINI BUS')) {
    return {
      category: 'Bus',
      axleConfig: {
        profileLabel: '2-Axle Mini Bus (Front + 1 Dual Rear + 1 Spare)',
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'dual',
        spareCount: 1,
      },
    };
  }

  if (desc.includes('BUS') || desc.includes('ASHOK LEYLAND') || desc.includes('SEATER') || desc.startsWith('VB-')) {
    return {
      category: 'Bus',
      axleConfig: {
        profileLabel: '2-Axle Heavy Bus (Front + 1 Dual Rear + 1 Spare)',
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'dual',
        spareCount: 1,
      },
    };
  }

  if (desc.includes('PICKUP') || desc.includes('HILUX') || desc.includes('D/C') || desc.startsWith('VP-')) {
    return {
      category: 'Pickup',
      axleConfig: {
        profileLabel: '2-Axle Light (Front + 1 Single Rear + 1 Spare)',
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'single',
        spareCount: 1,
      },
    };
  }

  return {
    category: 'Truck',
    axleConfig: {
      profileLabel: '3-Axle Truck (Front + 2 Dual Rears + 2 Spares)',
      hasFrontAxle: true,
      rearAxleCount: 2,
      rearAxleType: 'dual',
      spareCount: 2,
    },
  };
}

export function isPositionActive(
  config: AxleConfig,
  pos: TyrePositionKey
): boolean {
  if (pos === 'F_LH' || pos === 'F_RH') {
    return config.hasFrontAxle;
  }
  if (pos.startsWith('R1_')) {
    if (config.rearAxleCount < 1) return false;
    if (config.rearAxleType === 'single') {
      return pos === 'R1_LH_OUT' || pos === 'R1_RH_OUT';
    }
    return true;
  }
  if (pos.startsWith('R2_')) {
    if (config.rearAxleCount < 2) return false;
    if (config.rearAxleType === 'single') {
      return pos === 'R2_LH_OUT' || pos === 'R2_RH_OUT';
    }
    return true;
  }
  if (pos.startsWith('R3_')) {
    if (config.rearAxleCount < 3) return false;
    if (config.rearAxleType === 'single') {
      return pos === 'R3_LH_OUT' || pos === 'R3_RH_OUT';
    }
    return true;
  }
  if (pos === 'SPARE_1') return config.spareCount >= 1;
  if (pos === 'SPARE_2') return config.spareCount >= 2;
  return false;
}

export function getActivePositions(config: AxleConfig): TyrePositionKey[] {
  return ALL_POSITION_KEYS.filter((pos) => isPositionActive(config, pos));
}

export function isDotExpired(dotYear: number | null | undefined): boolean {
  if (dotYear === null || dotYear === undefined || Number.isNaN(dotYear)) {
    return false;
  }
  return dotYear <= DOT_EXPIRED_CUTOFF_YEAR;
}

export function getTyreSeverity(tyre?: TyreRecord): TyreSeverity {
  if (!tyre || (tyre.depthMm === null && !tyre.punchNumber)) {
    return 'unassigned';
  }
  const expired = isDotExpired(tyre.dotYear);
  const depth = tyre.depthMm;

  if (expired || (depth !== null && depth <= 3.0)) {
    return 'red';
  }
  if (depth !== null && depth > 3.0 && depth <= 4.0) {
    return 'yellow';
  }
  if (depth !== null && depth > 4.0) {
    return 'green';
  }
  return 'unassigned';
}

export function getUnitNotifications(unit: FleetUnit): TyreNotification[] {
  const notifications: TyreNotification[] = [];
  const activePositions = getActivePositions(unit.axleConfig);

  for (const pos of activePositions) {
    const tyre = unit.tyres[pos];
    if (!tyre) continue;
    const meta = POSITION_METADATA[pos];
    const depth = tyre.depthMm;
    const dotExpired = isDotExpired(tyre.dotYear);

    const code = getRegisterLocationCode(pos, unit.axleConfig);
    const axleNum = getSerialAxleNumber(pos, unit.axleConfig);
    const axleGroup = axleNum !== null ? `AXLE ${axleNum}` : meta.matrixGroup;
    const posLabel = getPositionDisplayLabel(pos, unit.axleConfig);

    if (depth !== null && depth <= 3.0) {
      notifications.push({
        id: `${pos}-depth-red`,
        position: pos,
        severity: 'red',
        badge: 'RED',
        shortCode: code,
        title: `${code}: ${formatDepth(depth)} Depth`,
        reason: `Critical Tread Depth (≤ 3.0mm) · ${axleGroup} ${meta.matrixCol}`,
      });
    }

    if (dotExpired && tyre.dotYear) {
      notifications.push({
        id: `${pos}-dot-red`,
        position: pos,
        severity: 'red',
        badge: 'RED',
        shortCode: code,
        title: `${code}-EXPIRED`,
        reason: `DOT ${tyre.dotYear} Expired (${posLabel})`,
      });
    }

    if (depth !== null && depth > 3.0 && depth <= 4.0) {
      notifications.push({
        id: `${pos}-depth-warn`,
        position: pos,
        severity: 'yellow',
        badge: 'WARN',
        shortCode: code,
        title: `${code}: ${formatDepth(depth)} Depth`,
        reason: `Tread Depth Warning (3.1–4.0mm) · ${axleGroup} ${meta.matrixCol}`,
      });
    }
  }

  // Sort RED alerts before WARN alerts
  return notifications.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'red' ? -1 : 1;
  });
}

export function getUnitAlertSummary(unit: FleetUnit): {
  redCount: number;
  yellowCount: number;
  overallStatus: 'red' | 'yellow' | 'good';
} {
  const notifications = getUnitNotifications(unit);
  const redCount = notifications.filter((n) => n.severity === 'red').length;
  const yellowCount = notifications.filter((n) => n.severity === 'yellow').length;
  const overallStatus =
    redCount > 0 ? 'red' : yellowCount > 0 ? 'yellow' : 'good';
  return { redCount, yellowCount, overallStatus };
}

export function getSerialAxleNumber(
  pos: TyrePositionKey,
  axleConfig?: AxleConfig
): number | null {
  const hasFront = axleConfig ? axleConfig.hasFrontAxle : true;
  if (pos === 'F_LH' || pos === 'F_RH') return 1;
  if (pos.startsWith('R1_')) return hasFront ? 2 : 1;
  if (pos.startsWith('R2_')) return hasFront ? 3 : 2;
  if (pos.startsWith('R3_')) return hasFront ? 4 : 3;
  return null;
}

export function getRegisterLocationCode(
  pos: TyrePositionKey,
  axleConfig?: AxleConfig
): string {
  if (pos === 'SPARE_1') return 'SP1';
  if (pos === 'SPARE_2') return 'SP2';

  const axleNum = getSerialAxleNumber(pos, axleConfig) ?? 1;
  if (pos === 'F_LH') return `${axleNum}-L1`;
  if (pos === 'F_RH') return `${axleNum}-R1`;
  if (pos.endsWith('_LH_OUT')) return `${axleNum}-L1`;
  if (pos.endsWith('_LH_IN')) return `${axleNum}-L2`;
  if (pos.endsWith('_RH_IN')) return `${axleNum}-R2`;
  if (pos.endsWith('_RH_OUT')) return `${axleNum}-R1`;
  return POSITION_METADATA[pos].shortAlertCode;
}

export function getPositionDisplayLabel(
  pos: TyrePositionKey,
  axleConfig?: AxleConfig
): string {
  const code = getRegisterLocationCode(pos, axleConfig);
  if (pos === 'SPARE_1') return `Spare Tyre 1 (${code})`;
  if (pos === 'SPARE_2') return `Spare Tyre 2 (${code})`;

  const axleNum = getSerialAxleNumber(pos, axleConfig) ?? 1;
  const isSingleRear =
    axleConfig?.rearAxleCount === 1 && axleConfig?.rearAxleType === 'single';

  let sideDesc = '';
  if (pos === 'F_LH') sideDesc = 'Front Left';
  else if (pos === 'F_RH') sideDesc = 'Front Right';
  else if (pos.endsWith('_LH_OUT')) sideDesc = isSingleRear ? 'Left' : 'Left Outer';
  else if (pos.endsWith('_LH_IN')) sideDesc = 'Left Inner';
  else if (pos.endsWith('_RH_IN')) sideDesc = 'Right Inner';
  else if (pos.endsWith('_RH_OUT')) sideDesc = isSingleRear ? 'Right' : 'Right Outer';

  return `Axle ${axleNum} ${sideDesc} (${code})`;
}

export function inferTyreMake(punchNumber?: string): string {
  const prefix = (punchNumber || '').toUpperCase().split('-')[0];
  switch (prefix) {
    case 'MCH':
      return 'Michelin';
    case 'BRG':
      return 'Bridgestone';
    case 'YOK':
      return 'Yokohama';
    case 'GYR':
      return 'Goodyear';
    case 'CON':
      return 'Continental';
    case 'DUN':
      return 'Dunlop';
    case 'PIR':
      return 'Pirelli';
    case 'APL':
      return 'Apollo';
    default:
      return '—';
  }
}

export function inferTyrePattern(
  punchNumber?: string,
  category?: VehicleCategory
): string {
  const prefix = (punchNumber || '').toUpperCase().split('-')[0];
  if (category === 'Pickup') {
    return prefix === 'MCH' ? 'LTX-AT2' : 'AT-001';
  }
  switch (prefix) {
    case 'MCH':
      return 'XZE2+';
    case 'BRG':
      return category === 'Trailer' ? 'R168' : 'M840';
    case 'YOK':
      return 'RY023';
    case 'GYR':
      return category === 'Trailer' ? 'KMAX-T' : 'RHS-II';
    case 'CON':
      return 'HDR2+';
    case 'DUN':
      return 'SP320';
    case 'PIR':
      return 'FG88';
    case 'APL':
      return 'EnduRace';
    default:
      return '—';
  }
}

export function getResolvedTyreDepths(tyre?: TyreRecord): {
  outer: number | null;
  inner: number | null;
} {
  if (!tyre) return { outer: null, inner: null };
  const outer =
    tyre.depthOuterMm !== undefined
      ? tyre.depthOuterMm
      : tyre.depthMm ?? null;
  const inner =
    tyre.depthInnerMm !== undefined
      ? tyre.depthInnerMm
      : tyre.depthMm ?? null;
  return { outer, inner };
}

export function formatDualDepth(tyre?: TyreRecord): string {
  const { outer, inner } = getResolvedTyreDepths(tyre);
  if (outer === null && inner === null) return '—';
  const fmt = (val: number | null) => {
    if (val === null || Number.isNaN(val)) return '—';
    return val.toFixed(1).replace(/\.0$/, '');
  };
  return `${fmt(outer)} | ${fmt(inner)}`;
}

export function parseDualDepthInput(raw: string): {
  depthMm: number | null;
  depthOuterMm: number | null;
  depthInnerMm: number | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { depthMm: null, depthOuterMm: null, depthInnerMm: null };
  }
  const clamp = (n: number) =>
    Math.max(0, Math.min(30, Math.round(n * 10) / 10));

  const parts = trimmed
    .split(/[|/,]/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const a = parseFloat(parts[0]);
    const b = parseFloat(parts[1]);
    const outer = Number.isNaN(a) ? null : clamp(a);
    const inner = Number.isNaN(b) ? null : clamp(b);
    const valid = [outer, inner].filter((v): v is number => v !== null);
    const minDepth = valid.length > 0 ? Math.min(...valid) : null;
    return {
      depthMm: minDepth,
      depthOuterMm: outer,
      depthInnerMm: inner,
    };
  }

  const single = parseFloat(parts[0]);
  if (Number.isNaN(single)) {
    return { depthMm: null, depthOuterMm: null, depthInnerMm: null };
  }
  const val = clamp(single);
  return { depthMm: val, depthOuterMm: val, depthInnerMm: val };
}

export function inferMountedDate(lastInspectedIso?: string): string {
  if (!lastInspectedIso) return '';
  const parsed = new Date(`${lastInspectedIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  parsed.setMonth(parsed.getMonth() - 6);
  return parsed.toISOString().slice(0, 10);
}

export function inferMountingKms(currentKm?: number | null): number | null {
  if (currentKm === null || currentKm === undefined || Number.isNaN(currentKm)) {
    return null;
  }
  const offset = currentKm > 25000 ? 15000 : Math.floor(currentKm * 0.25);
  return Math.max(0, currentKm - offset);
}

export function formatTableDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = parsed.toLocaleDateString('en-GB', { month: 'short' });
  const year = parsed.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatDepth(depthMm: number | null | undefined): string {
  if (depthMm === null || depthMm === undefined || Number.isNaN(depthMm)) {
    return '—';
  }
  const clean = Number.isInteger(depthMm)
    ? depthMm.toString()
    : depthMm.toFixed(1).replace(/\.0$/, '');
  return `${clean}mm`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function exportFleetToCSV(units: FleetUnit[]): void {
  const headers = [
    'Unit Number',
    'Description',
    'Category',
    'Location',
    'Punch Number',
    'Serial Number',
    'Tyre Size',
    'Make',
    'Pattern',
    'DOT',
    'Mounting Date',
    'Mounting KMS',
    'Depth (Outer | Inner)',
    'Air Pressure',
    'Last Inspection',
    'Reading',
    'Status',
    'Condition / Remark',
  ];

  const escapeCsv = (val: string) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows: string[][] = [];

  for (const unit of units) {
    const activePositions = getActivePositions(unit.axleConfig);
    const defaultSpec = getDefaultTyreSpec(unit.category);
    for (const pos of activePositions) {
      const tyre = unit.tyres[pos];
      const severity = getTyreSeverity(tyre);
      const statusLabel =
        severity === 'red'
          ? 'Critical'
          : severity === 'yellow'
            ? 'Warning'
            : severity === 'green'
              ? 'Safe'
              : 'Empty';
      const conditionRemark = [
        tyre?.condition && tyre.condition !== 'Good' ? tyre.condition : '',
        tyre?.remark || '',
      ]
        .filter(Boolean)
        .join(' — ');
      const readingKm = tyre?.mileageKm ?? unit.odometerKm;
      const mountingKm = tyre?.mountingKms ?? inferMountingKms(readingKm);
      const mountedDate =
        tyre?.mountedDate ||
        inferMountedDate(tyre?.lastInspectedDate || unit.lastInspected);
      const airPressure = tyre?.pressurePsi ?? defaultSpec.pressurePsi;

      rows.push([
        unit.unitNumber,
        unit.description,
        unit.category,
        getRegisterLocationCode(pos, unit.axleConfig),
        tyre?.punchNumber || '',
        tyre?.serialNumber || 'NIL',
        tyre?.tyreSize || defaultSpec.tyreSize,
        tyre?.make || inferTyreMake(tyre?.punchNumber),
        tyre?.pattern || inferTyrePattern(tyre?.punchNumber, unit.category),
        tyre?.dotYear ? String(tyre.dotYear) : '',
        formatTableDate(mountedDate),
        mountingKm !== null && mountingKm !== undefined ? String(mountingKm) : '',
        formatDualDepth(tyre),
        airPressure !== null && airPressure !== undefined ? String(airPressure) : '',
        formatTableDate(tyre?.lastInspectedDate || unit.lastInspected),
        readingKm !== null && readingKm !== undefined ? String(readingKm) : '',
        statusLabel,
        conditionRemark || tyre?.condition || '',
      ]);
    }
  }

  const csvContent = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `fleet-tyre-register-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getDefaultTyreSpec(category: VehicleCategory): {
  tyreSize: string;
  pressurePsi: number;
} {
  switch (category) {
    case 'Pickup':
      return { tyreSize: '265/65R17', pressurePsi: 36 };
    case 'Bus':
      return { tyreSize: '295/80R22.5', pressurePsi: 110 };
    case 'Trailer':
      return { tyreSize: '385/65R22.5', pressurePsi: 120 };
    case 'Prime Mover':
    case 'Truck':
    default:
      return { tyreSize: '315/80R22.5', pressurePsi: 120 };
  }
}
