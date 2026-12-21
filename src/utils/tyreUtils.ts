import {
  AxleConfig,
  FleetUnit,
  MountingLogRow,
  NewTyreReceiptRow,
  TyreNotification,
  TyrePositionKey,
  TyreRecord,
  TyreSeverity,
  VehicleCategory,
} from '../types/fleet';

export const CURRENT_YEAR = new Date().getFullYear();
export const DOT_EXPIRY_YEARS = 5;
export const DOT_EXPIRED_CUTOFF_YEAR = CURRENT_YEAR - DOT_EXPIRY_YEARS; // 5+ years old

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

  // Detect explicit spare override text inside description (e.g., "1 SPARE", "2 SPARES", "NO SPARE")
  const detectSpareOverride = (fallback: 0 | 1 | 2): 0 | 1 | 2 => {
    if (/\b(NO|ZERO|0)\s*SPARE/.test(desc)) return 0;
    if (/\b1\s*SPARE/.test(desc)) return 1;
    if (/\b2\s*SPARE/.test(desc)) return 2;
    return fallback;
  };

  const makeLabel = (
    cat: VehicleCategory,
    hasFront: boolean,
    rearCount: 1 | 2 | 3,
    rearType: 'single' | 'dual',
    spareCount: 0 | 1 | 2,
    tag?: string
  ) => {
    const totalAxles = (hasFront ? 1 : 0) + rearCount;
    const frontPart = hasFront ? 'Front + ' : 'No Front Steer, ';
    const rearPart = `${rearCount} ${rearType === 'dual' ? 'Dual' : 'Single'} Rear${rearCount > 1 ? 's' : ''}`;
    const sparePart = `${spareCount} Spare${spareCount === 1 ? '' : 's'}`;
    return `${totalAxles}-Axle ${tag ?? cat} (${frontPart}${rearPart} + ${sparePart})`;
  };

  // Trailers (no front steer axle)
  if (
    desc.includes('TRAILER') ||
    desc.includes('GORICA') ||
    desc.includes('MAMMUT') ||
    desc.includes('LOW BED') ||
    desc.includes('LOWBED') ||
    desc.includes('FLAT BED') ||
    desc.includes('FLATBED') ||
    desc.includes('SEMI ')
  ) {
    const rearCount: 1 | 2 | 3 =
      /\b2\s*-?\s*AXLE/.test(desc) || desc.includes('TANDEM')
        ? 2
        : /\b1\s*-?\s*AXLE/.test(desc) || desc.includes('SINGLE AXLE')
          ? 1
          : 3;
    const spareCount = detectSpareOverride(2);
    return {
      category: 'Trailer',
      axleConfig: {
        profileLabel: makeLabel('Trailer', false, rearCount, 'dual', spareCount),
        hasFrontAxle: false,
        rearAxleCount: rearCount,
        rearAxleType: 'dual',
        spareCount,
      },
    };
  }

  // Prime Movers
  if (
    desc.includes('PRIME MOVER') ||
    desc.includes('PRIMEMOVER') ||
    desc.includes('TRACTOR HEAD') ||
    desc.includes('ASTRA') ||
    desc.includes('6X4')
  ) {
    const is4x2 = desc.includes('4X2');
    const rearCount: 1 | 2 | 3 = is4x2 ? 1 : 2;
    const spareCount = detectSpareOverride(is4x2 ? 1 : 2);
    return {
      category: 'Prime Mover',
      axleConfig: {
        profileLabel: makeLabel('Prime Mover', true, rearCount, 'dual', spareCount),
        hasFrontAxle: true,
        rearAxleCount: rearCount,
        rearAxleType: 'dual',
        spareCount,
      },
    };
  }

  // 8x4 / 4-axle heavy rigid trucks
  if (desc.includes('8X4') || /\b4\s*-?\s*AXLE/.test(desc)) {
    const spareCount = detectSpareOverride(2);
    return {
      category: 'Truck',
      axleConfig: {
        profileLabel: makeLabel('Truck', true, 3, 'dual', spareCount, 'Heavy Truck'),
        hasFrontAxle: true,
        rearAxleCount: 3,
        rearAxleType: 'dual',
        spareCount,
      },
    };
  }

  // Buses & Coasters
  if (desc.includes('COASTER') || desc.includes('MINI BUS') || desc.includes('MINIBUS')) {
    const spareCount = detectSpareOverride(1);
    return {
      category: 'Bus',
      axleConfig: {
        profileLabel: makeLabel('Bus', true, 1, 'dual', spareCount, 'Mini Bus'),
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'dual',
        spareCount,
      },
    };
  }

  if (
    desc.includes('BUS') ||
    desc.includes('ASHOK LEYLAND') ||
    desc.includes('SEATER') ||
    desc.startsWith('VB-')
  ) {
    const spareCount = detectSpareOverride(1);
    return {
      category: 'Bus',
      axleConfig: {
        profileLabel: makeLabel('Bus', true, 1, 'dual', spareCount, 'Heavy Bus'),
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'dual',
        spareCount,
      },
    };
  }

  // Pickups, SUVs, light vans
  if (
    desc.includes('PICKUP') ||
    desc.includes('HILUX') ||
    desc.includes('D/C') ||
    desc.includes('S/C') ||
    desc.includes('HIACE') ||
    desc.includes('VAN') ||
    desc.includes('SUV') ||
    desc.includes('LAND CRUISER') ||
    desc.includes('PRADO') ||
    desc.startsWith('VP-')
  ) {
    const spareCount = detectSpareOverride(1);
    return {
      category: 'Pickup',
      axleConfig: {
        profileLabel: makeLabel('Pickup', true, 1, 'single', spareCount, 'Light'),
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'single',
        spareCount,
      },
    };
  }

  // 4x2 light/medium rigid trucks (Canter, Dyna, Elf, 2-axle)
  if (
    desc.includes('4X2') ||
    desc.includes('CANTER') ||
    desc.includes('DYNA') ||
    desc.includes('ISUZU NPR') ||
    desc.includes('ELF') ||
    /\b2\s*-?\s*AXLE/.test(desc)
  ) {
    const spareCount = detectSpareOverride(1);
    return {
      category: 'Truck',
      axleConfig: {
        profileLabel: makeLabel('Truck', true, 1, 'dual', spareCount),
        hasFrontAxle: true,
        rearAxleCount: 1,
        rearAxleType: 'dual',
        spareCount,
      },
    };
  }

  // Default: 3-axle truck (Water Tanker, Tipper, Cargo, 6-wheel/10-wheel)
  const spareCount = detectSpareOverride(2);
  return {
    category: 'Truck',
    axleConfig: {
      profileLabel: makeLabel('Truck', true, 2, 'dual', spareCount),
      hasFrontAxle: true,
      rearAxleCount: 2,
      rearAxleType: 'dual',
      spareCount,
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

function isCalendarYearDot(digits: string): boolean {
  // 2000–2049 treated as 4-digit calendar year; 1950–1999 treated as 4-digit year
  // (since YY >= 50 cannot represent a current/near-future 20xx WWYY tyre).
  // 1900–1949 (e.g. 1926, 1925, 1924) are modern WWYY codes (Week 19 of 2000–2049).
  return /^20[0-4]\d$/.test(digits) || /^19[5-9]\d$/.test(digits);
}

export function parseDotValue(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;
  if (isCalendarYearDot(digits)) {
    return parseInt(digits, 10);
  }
  if (digits.length === 3 || digits.length === 4) {
    const num = parseInt(digits, 10);
    const week = Math.floor(num / 100);
    if (week >= 1 && week <= 53) {
      return num;
    }
    const yy = num % 100;
    return yy >= 50 ? 1900 + yy : 2000 + yy;
  }
  return null;
}

export function formatDotCode(raw?: string | number | null): string {
  if (raw === null || raw === undefined || raw === '') return '—';
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return String(raw).trim() || '—';
  if (isCalendarYearDot(digits)) return digits;
  if (digits.length === 3) return `0${digits}`;
  return digits;
}

export interface DotExpiryInfo {
  code: string;
  week: number | null;
  year: number;
  expiryYear: number;
  isExpired: boolean;
  expiryLabel: string;
  tooltip: string;
}

export function getDotExpiryInfo(
  raw?: string | number | null,
  referenceDate: Date = new Date()
): DotExpiryInfo | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;

  const currentYear = referenceDate.getFullYear();

  // 4-digit calendar year (e.g. 2021, 2024, 2026, or vintage 1995)
  if (isCalendarYearDot(digits)) {
    const year = parseInt(digits, 10);
    const expiryYear = year + DOT_EXPIRY_YEARS;
    const isExpired = year <= currentYear - DOT_EXPIRY_YEARS;
    return {
      code: digits,
      week: null,
      year,
      expiryYear,
      isExpired,
      expiryLabel: isExpired ? `Expired (${expiryYear})` : `Exp ${expiryYear}`,
      tooltip: isExpired
        ? `DOT ${digits} (${year}) · EXPIRED (${DOT_EXPIRY_YEARS}+ years old)`
        : `DOT ${digits} (${year}) · Valid (expires after ${expiryYear})`,
    };
  }

  // Standard 4-digit WWYY (e.g. 1926 -> Week 19 of 2026, 3426 -> Week 34 of 2026) or 3-digit WYY (e.g. 726 -> Week 7 of 2026)
  if (digits.length === 3 || digits.length === 4) {
    const padded = digits.length === 3 ? `0${digits}` : digits;
    const week = parseInt(padded.slice(0, 2), 10);
    const yy = parseInt(padded.slice(2, 4), 10);
    if (Number.isNaN(week) || Number.isNaN(yy) || week < 1 || week > 53) {
      return null;
    }
    const year = yy >= 50 ? 1900 + yy : 2000 + yy;
    const mfgDate = new Date(year, 0, 1 + (week - 1) * 7);
    const expiryDate = new Date(
      year + DOT_EXPIRY_YEARS,
      mfgDate.getMonth(),
      mfgDate.getDate()
    );
    const isExpired = referenceDate.getTime() >= expiryDate.getTime();
    const mfgMonth = mfgDate.toLocaleString('en-US', { month: 'short' });
    const expiryMonth = expiryDate.toLocaleString('en-US', { month: 'short' });
    const expiryYear = expiryDate.getFullYear();
    const weekStr = String(week).padStart(2, '0');
    return {
      code: padded,
      week,
      year,
      expiryYear,
      isExpired,
      expiryLabel: isExpired
        ? `Expired ${expiryMonth} ${expiryYear}`
        : `Exp ${expiryMonth} ${expiryYear}`,
      tooltip: `DOT ${padded}: Week ${weekStr} of ${year} (${mfgMonth} ${year}) · ${
        isExpired
          ? `EXPIRED (${expiryMonth} ${expiryYear})`
          : `Expires ${expiryMonth} ${expiryYear}`
      }`,
    };
  }

  return null;
}

export function isDotExpired(raw?: string | number | null): boolean {
  return Boolean(getDotExpiryInfo(raw)?.isExpired);
}

export function isLowTreadDepth(tyre?: TyreRecord): boolean {
  if (!tyre) return false;
  const resolved = getResolvedTyreDepths(tyre);
  const candidates = [resolved.outer, resolved.inner, tyre.depthMm].filter(
    (v): v is number => v !== null && v !== undefined && !Number.isNaN(v)
  );
  if (candidates.length === 0) return false;
  return Math.min(...candidates) <= 3.0;
}

export function isWarningTreadDepth(tyre?: TyreRecord): boolean {
  if (!tyre) return false;
  const resolved = getResolvedTyreDepths(tyre);
  const candidates = [resolved.outer, resolved.inner, tyre.depthMm].filter(
    (v): v is number => v !== null && v !== undefined && !Number.isNaN(v)
  );
  if (candidates.length === 0) return false;
  const min = Math.min(...candidates);
  return min > 3.0 && min <= 4.0;
}

export function isLowTreadString(raw?: string | null): boolean {
  if (!raw || !raw.trim()) return false;
  const parsed = parseDualDepthInput(raw);
  const candidates = [
    parsed.depthOuterMm,
    parsed.depthInnerMm,
    parsed.depthMm,
  ].filter(
    (v): v is number => v !== null && v !== undefined && !Number.isNaN(v)
  );
  if (candidates.length === 0) return false;
  return Math.min(...candidates) <= 3.0;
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
      const dotInfo = getDotExpiryInfo(tyre.dotYear);
      const dotLabel = dotInfo
        ? dotInfo.week !== null
          ? `DOT ${dotInfo.code} (W${String(dotInfo.week).padStart(2, '0')}/${dotInfo.year})`
          : `DOT ${dotInfo.code}`
        : `DOT ${tyre.dotYear}`;
      notifications.push({
        id: `${pos}-dot-red`,
        position: pos,
        severity: 'red',
        badge: 'RED',
        shortCode: code,
        title: `${code}-EXPIRED`,
        reason: `${dotLabel} Expired (${posLabel})`,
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
      const hasData = hasTyreRecordData(tyre);
      if (!hasData) {
        rows.push([
          unit.unitNumber,
          unit.description,
          unit.category,
          getRegisterLocationCode(pos, unit.axleConfig),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]);
        continue;
      }

      const hasInspectedDate = Boolean(tyre?.lastInspectedDate);
      const readingKm =
        tyre?.mileageKm !== undefined
          ? tyre.mileageKm
          : hasInspectedDate
            ? unit.odometerKm
            : null;
      const mountingKm =
        tyre?.mountingKms !== undefined
          ? tyre.mountingKms
          : hasInspectedDate
            ? inferMountingKms(readingKm)
            : null;
      const mountedDate =
        tyre?.mountedDate ||
        (hasInspectedDate ? inferMountedDate(tyre?.lastInspectedDate) : '');
      const airPressure =
        tyre?.pressurePsi !== undefined
          ? tyre.pressurePsi
          : hasInspectedDate
            ? defaultSpec.pressurePsi
            : null;

      rows.push([
        unit.unitNumber,
        unit.description,
        unit.category,
        getRegisterLocationCode(pos, unit.axleConfig),
        tyre?.punchNumber || '',
        tyre?.serialNumber || '',
        tyre?.tyreSize || (hasInspectedDate ? defaultSpec.tyreSize : ''),
        tyre?.make || inferTyreMake(tyre?.punchNumber),
        tyre?.pattern || inferTyrePattern(tyre?.punchNumber, unit.category),
        tyre?.dotYear ? String(tyre.dotYear) : '',
        mountedDate ? formatTableDate(mountedDate) : '',
        mountingKm !== null && mountingKm !== undefined ? String(mountingKm) : '',
        formatDualDepth(tyre) === '—' ? '' : formatDualDepth(tyre),
        airPressure !== null && airPressure !== undefined ? String(airPressure) : '',
        tyre?.lastInspectedDate ? formatTableDate(tyre.lastInspectedDate) : '',
        readingKm !== null && readingKm !== undefined ? String(readingKm) : '',
        statusLabel === 'Empty' ? '' : statusLabel,
        conditionRemark || (hasInspectedDate ? tyre?.condition || '' : ''),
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

export function hasTyreRecordData(tyre?: TyreRecord): boolean {
  if (!tyre) return false;
  return Boolean(
    (tyre.punchNumber && tyre.punchNumber.trim() !== '') ||
      (tyre.serialNumber && tyre.serialNumber.trim() !== '') ||
      (tyre.tyreSize && tyre.tyreSize.trim() !== '') ||
      (tyre.make && tyre.make.trim() !== '') ||
      (tyre.pattern && tyre.pattern.trim() !== '') ||
      (tyre.dotYear !== null && tyre.dotYear !== undefined) ||
      (tyre.depthMm !== null && tyre.depthMm !== undefined) ||
      (tyre.depthOuterMm !== null && tyre.depthOuterMm !== undefined) ||
      (tyre.depthInnerMm !== null && tyre.depthInnerMm !== undefined) ||
      (tyre.pressurePsi !== null && tyre.pressurePsi !== undefined) ||
      (tyre.mountedDate && tyre.mountedDate.trim() !== '') ||
      (tyre.mountingKms !== null && tyre.mountingKms !== undefined) ||
      (tyre.lastInspectedDate && tyre.lastInspectedDate.trim() !== '') ||
      (tyre.mileageKm !== null && tyre.mileageKm !== undefined) ||
      (tyre.remark && tyre.remark.trim() !== '')
  );
}

export function parseDotToYear(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;
  if (isCalendarYearDot(digits)) {
    return parseInt(digits, 10);
  }
  // Standard DOT WWYY (4 digits, e.g., 1926 -> 2026, 4925 -> 2025) or WYY (3 digits, e.g., 526 -> 2026)
  if (digits.length === 3 || digits.length === 4) {
    const yy = parseInt(digits.slice(-2), 10);
    if (!Number.isNaN(yy)) {
      return yy >= 50 ? 1900 + yy : 2000 + yy;
    }
  }
  return null;
}

export function buildAutoPatchFromReceipt(
  punchNumber: string,
  inventoryRows: NewTyreReceiptRow[]
): { receipt: NewTyreReceiptRow; patch: Partial<TyreRecord> } | null {
  const cleanPunch = punchNumber.trim().toUpperCase();
  if (!cleanPunch) return null;
  const receipt = inventoryRows.find(
    (r) => r.stsPunchNo.trim().toUpperCase() === cleanPunch
  );
  if (!receipt) return null;

  const patch: Partial<TyreRecord> = {
    punchNumber: cleanPunch,
  };

  if (receipt.mfgSerialNo?.trim()) {
    patch.serialNumber = receipt.mfgSerialNo.trim().toUpperCase();
  }
  if (receipt.tyreSize?.trim() || receipt.partNo?.trim()) {
    patch.tyreSize = (receipt.tyreSize || receipt.partNo).trim().toUpperCase();
  }
  if (receipt.manufacturer?.trim()) {
    patch.make = receipt.manufacturer.trim().toUpperCase();
  }
  if (receipt.tyrePattern?.trim()) {
    patch.pattern = receipt.tyrePattern.trim().toUpperCase();
  }
  const parsedDot = parseDotValue(receipt.dot);
  if (parsedDot !== null) {
    patch.dotYear = parsedDot;
  }
  if (receipt.originalTreadDepth?.trim()) {
    const parsedDepth = parseDualDepthInput(receipt.originalTreadDepth);
    if (parsedDepth.depthMm !== null) {
      patch.depthMm = parsedDepth.depthMm;
      patch.depthOuterMm = parsedDepth.depthOuterMm;
      patch.depthInnerMm = parsedDepth.depthInnerMm;
    }
  }
  if (receipt.receiptDate?.trim()) {
    patch.mountedDate = receipt.receiptDate.trim();
  }

  return { receipt, patch };
}

export interface DuplicatePunchMatch {
  unitId: string;
  unitNumber: string;
  position: TyrePositionKey;
  locationCode: string;
  punchNumber: string;
}

export function findDuplicatePunchInFleet(
  units: FleetUnit[],
  punchNumber: string,
  excludeUnitId?: string,
  excludePosition?: TyrePositionKey
): DuplicatePunchMatch | null {
  const cleanPunch = punchNumber.trim().toUpperCase();
  if (!cleanPunch) return null;

  for (const unit of units) {
    const activePositions = getActivePositions(unit.axleConfig);
    for (const pos of activePositions) {
      if (unit.id === excludeUnitId && pos === excludePosition) continue;
      const existing = unit.tyres[pos]?.punchNumber?.trim().toUpperCase();
      if (existing && existing === cleanPunch) {
        return {
          unitId: unit.id,
          unitNumber: unit.unitNumber,
          position: pos,
          locationCode: getRegisterLocationCode(pos, unit.axleConfig),
          punchNumber: cleanPunch,
        };
      }
    }
  }
  return null;
}

export function resolveFitmentPositionKey(
  rawPosition: string,
  axleConfig: AxleConfig
): TyrePositionKey | null {
  const cleaned = rawPosition
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/_/g, '-');
  if (!cleaned) return null;

  const active = getActivePositions(axleConfig);

  // 1. Direct match against register location code (e.g., 1-L1, 2-R2, SP1, SP2)
  for (const pos of active) {
    if (getRegisterLocationCode(pos, axleConfig).toUpperCase() === cleaned) {
      return pos;
    }
  }

  const compact = cleaned.replace(/[\s-]/g, '');

  // 2. Direct match against TyrePositionKey (e.g., F_LH, R1_RH_OUT, SPARE_1)
  for (const pos of active) {
    if (pos.replace(/_/g, '') === compact) {
      return pos;
    }
  }

  // 3. Common shorthand aliases used in Mounting / Demounting "B" reports
  const tryPick = (candidates: TyrePositionKey[]): TyrePositionKey | null => {
    for (const c of candidates) {
      if (active.includes(c)) return c;
    }
    return null;
  };

  if (
    compact === 'SPARE' ||
    compact === 'SP' ||
    compact === 'SP1' ||
    compact === 'ST1' ||
    compact === 'SPARE1' ||
    compact === 'SPARETYRE1'
  ) {
    return tryPick(['SPARE_1']);
  }
  if (
    compact === 'SP2' ||
    compact === 'ST2' ||
    compact === 'SPARE2' ||
    compact === 'SPARETYRE2'
  ) {
    return tryPick(['SPARE_2', 'SPARE_1']);
  }

  // Front axle aliases
  if (
    compact === 'FLH' ||
    compact === 'FL' ||
    compact === 'FL1' ||
    compact === 'LH' ||
    compact === 'FRONTLEFT' ||
    compact === 'STEERLEFT' ||
    compact === 'STEERLH'
  ) {
    return tryPick(['F_LH', 'R1_LH_OUT']);
  }
  if (
    compact === 'FRH' ||
    compact === 'FR' ||
    compact === 'FR1' ||
    compact === 'RH' ||
    compact === 'FRONTRIGHT' ||
    compact === 'STEERRIGHT' ||
    compact === 'STEERRH'
  ) {
    return tryPick(['F_RH', 'R1_RH_OUT']);
  }

  // Rear axle 1 aliases
  if (
    compact === 'RLH' ||
    compact === 'RL' ||
    compact === 'RLO' ||
    compact === 'RLHOUT' ||
    compact === 'RLOUT' ||
    compact === 'R1LH' ||
    compact === 'R1L1' ||
    compact === 'R1LHOUT' ||
    compact === 'REARLEFT'
  ) {
    return tryPick(['R1_LH_OUT']);
  }
  if (
    compact === 'RLI' ||
    compact === 'RLHIN' ||
    compact === 'RLIN' ||
    compact === 'R1L2' ||
    compact === 'R1LHIN'
  ) {
    return tryPick(['R1_LH_IN', 'R1_LH_OUT']);
  }
  if (
    compact === 'RRH' ||
    compact === 'RR' ||
    compact === 'RRO' ||
    compact === 'RRHOUT' ||
    compact === 'RROUT' ||
    compact === 'R1RH' ||
    compact === 'R1R1' ||
    compact === 'R1RHOUT' ||
    compact === 'REARRIGHT'
  ) {
    return tryPick(['R1_RH_OUT']);
  }
  if (
    compact === 'RRI' ||
    compact === 'RRHIN' ||
    compact === 'RRIN' ||
    compact === 'R1R2' ||
    compact === 'R1RHIN'
  ) {
    return tryPick(['R1_RH_IN', 'R1_RH_OUT']);
  }

  // Rear axle 2 & 3 aliases
  if (compact === 'R2LH' || compact === 'R2L1' || compact === 'R2LHOUT') {
    return tryPick(['R2_LH_OUT']);
  }
  if (compact === 'R2L2' || compact === 'R2LHIN') {
    return tryPick(['R2_LH_IN', 'R2_LH_OUT']);
  }
  if (compact === 'R2RH' || compact === 'R2R1' || compact === 'R2RHOUT') {
    return tryPick(['R2_RH_OUT']);
  }
  if (compact === 'R2R2' || compact === 'R2RHIN') {
    return tryPick(['R2_RH_IN', 'R2_RH_OUT']);
  }
  if (compact === 'R3LH' || compact === 'R3L1' || compact === 'R3LHOUT') {
    return tryPick(['R3_LH_OUT']);
  }
  if (compact === 'R3L2' || compact === 'R3LHIN') {
    return tryPick(['R3_LH_IN', 'R3_LH_OUT']);
  }
  if (compact === 'R3RH' || compact === 'R3R1' || compact === 'R3RHOUT') {
    return tryPick(['R3_RH_OUT']);
  }
  if (compact === 'R3R2' || compact === 'R3RHIN') {
    return tryPick(['R3_RH_IN', 'R3_RH_OUT']);
  }

  // Also allow axle-number compact codes like 1L1, 2R2
  const axleMatch = compact.match(/^([1-4])([LR])([12])$/);
  if (axleMatch) {
    const targetCode = `${axleMatch[1]}-${axleMatch[2]}${axleMatch[3]}`;
    for (const pos of active) {
      if (getRegisterLocationCode(pos, axleConfig).toUpperCase() === targetCode) {
        return pos;
      }
    }
  }

  return null;
}

export interface MountingSyncResult {
  units: FleetUnit[];
  synced: boolean;
  unitNumber?: string;
  locationCode?: string;
  message: string;
}

export function applyMountingLogToFleet(
  units: FleetUnit[],
  log: Omit<MountingLogRow, 'id' | 'srNo'>,
  inventoryRows: NewTyreReceiptRow[]
): MountingSyncResult {
  const cleanFleet = log.fleetNumber.trim().toUpperCase();
  if (!cleanFleet) {
    return {
      units,
      synced: false,
      message: 'No fleet number specified to sync.',
    };
  }

  const targetUnit = units.find(
    (u) => u.unitNumber.trim().toUpperCase() === cleanFleet
  );
  if (!targetUnit) {
    return {
      units,
      synced: false,
      message: `No matching unit "${cleanFleet}" found in Fleet Register.`,
    };
  }

  const cleanPunch = log.stsPunchNo.trim().toUpperCase();
  const posKey = resolveFitmentPositionKey(
    log.fitmentPosition,
    targetUnit.axleConfig
  );

  // For demounting, if the position didn't match, try locating the tyre by punch # on the same unit
  let effectivePos: TyrePositionKey | null = posKey;
  if (!effectivePos && log.actionType === 'Demounting' && cleanPunch) {
    const active = getActivePositions(targetUnit.axleConfig);
    effectivePos =
      active.find(
        (p) =>
          targetUnit.tyres[p]?.punchNumber?.trim().toUpperCase() === cleanPunch
      ) ?? null;
  }

  if (!effectivePos) {
    return {
      units,
      synced: false,
      unitNumber: targetUnit.unitNumber,
      message: `Could not match position "${log.fitmentPosition || 'empty'}" on ${targetUnit.unitNumber}.`,
    };
  }

  const locCode = getRegisterLocationCode(effectivePos, targetUnit.axleConfig);
  const logDate = log.date.trim();
  const logOdo =
    log.odometerKms !== null &&
    log.odometerKms !== undefined &&
    !Number.isNaN(log.odometerKms) &&
    log.odometerKms >= 0
      ? log.odometerKms
      : null;
  const reasonUp = log.reason.trim().toUpperCase();
  const remarksTrim = log.remarks.trim();

  if (log.actionType === 'Mounting') {
    // Prevent registering the same punch number across different vehicles
    let rotatedFromPos: TyrePositionKey | null = null;
    if (cleanPunch) {
      const dup = findDuplicatePunchInFleet(
        units,
        cleanPunch,
        targetUnit.id,
        effectivePos
      );
      if (dup) {
        if (dup.unitId === targetUnit.id) {
          // Same-vehicle rotation: move the tyre cleanly from its previous slot
          rotatedFromPos = dup.position;
        } else {
          return {
            units,
            synced: false,
            unitNumber: targetUnit.unitNumber,
            locationCode: locCode,
            message: `Skipped ${cleanPunch} for ${targetUnit.unitNumber} (${locCode}): already registered on ${dup.unitNumber} (${dup.locationCode}).`,
          };
        }
      }
    }

    const rotatedSourceTyre = rotatedFromPos
      ? targetUnit.tyres[rotatedFromPos]
      : undefined;
    const receiptMatch = buildAutoPatchFromReceipt(cleanPunch, inventoryRows);
    const parsedDot = parseDotValue(log.dot);
    const parsedDepth = log.demountingTreadDepth.trim()
      ? parseDualDepthInput(log.demountingTreadDepth)
      : null;

    const existingAtTarget = targetUnit.tyres[effectivePos];
    const isSamePunchAtTarget =
      cleanPunch &&
      existingAtTarget?.punchNumber?.trim().toUpperCase() === cleanPunch;
    const baseRecord: TyreRecord = isSamePunchAtTarget
      ? { ...existingAtTarget }
      : rotatedSourceTyre
        ? { ...rotatedSourceTyre }
        : {
            punchNumber: cleanPunch,
            depthMm: null,
            dotYear: null,
            condition: 'Good',
            remark: '',
          };

    const nextRecord: TyreRecord = {
      ...baseRecord,
      ...(receiptMatch ? receiptMatch.patch : {}),
      punchNumber: cleanPunch,
      mountedDate:
        logDate || receiptMatch?.patch.mountedDate || baseRecord.mountedDate,
      mountingKms:
        logOdo !== null ? logOdo : baseRecord.mountingKms ?? null,
      lastInspectedDate: logDate || baseRecord.lastInspectedDate,
      mileageKm: logOdo !== null ? logOdo : baseRecord.mileageKm ?? null,
      condition:
        reasonUp && reasonUp !== 'NEW' && reasonUp !== 'ROTATION'
          ? log.reason.trim()
          : 'Good',
      remark: [reasonUp, remarksTrim].filter(Boolean).join(' — '),
    };

    if (parsedDot !== null) {
      nextRecord.dotYear = parsedDot;
    }
    if (parsedDepth && parsedDepth.depthMm !== null) {
      nextRecord.depthMm = parsedDepth.depthMm;
      nextRecord.depthOuterMm = parsedDepth.depthOuterMm;
      nextRecord.depthInnerMm = parsedDepth.depthInnerMm;
    }

    const nextUnits = units.map((u) => {
      if (u.id !== targetUnit.id) return u;
      const nextTyres = { ...u.tyres, [effectivePos]: nextRecord };
      if (rotatedFromPos) {
        nextTyres[rotatedFromPos] = {
          punchNumber: '',
          depthMm: null,
          depthOuterMm: null,
          depthInnerMm: null,
          dotYear: null,
          condition: 'Good',
          remark: `Rotated to ${locCode}${logDate ? ` on ${formatTableDate(logDate)}` : ''}`,
          lastInspectedDate: logDate || u.lastInspected,
          mileageKm: logOdo ?? u.odometerKm,
        };
      }
      const nextOdo =
        logOdo !== null && (u.odometerKm === 0 || logOdo >= u.odometerKm)
          ? logOdo
          : u.odometerKm;
      const nextOdoDate =
        logDate && logOdo !== null && nextOdo === logOdo
          ? logDate
          : u.odometerDate;
      const nextLastInspected =
        logDate && (!u.lastInspected || logDate >= u.lastInspected)
          ? logDate
          : u.lastInspected;
      return {
        ...u,
        odometerKm: nextOdo,
        odometerDate: nextOdoDate,
        lastInspected: nextLastInspected,
        tyres: nextTyres,
      };
    });

    return {
      units: nextUnits,
      synced: true,
      unitNumber: targetUnit.unitNumber,
      locationCode: locCode,
      message: rotatedFromPos
        ? `Rotated ${cleanPunch} on ${targetUnit.unitNumber} to ${locCode} in Fleet Register.`
        : `Mounted ${cleanPunch || 'tyre'} on ${targetUnit.unitNumber} (${locCode})${receiptMatch ? ' with Receipt "A" specs' : ''} in Fleet Register.`,
    };
  }

  // Demounting logic: preserve newer mounted tyres if a different active punch is already installed
  const currentSlot = targetUnit.tyres[effectivePos];
  const currentPunch = currentSlot?.punchNumber?.trim().toUpperCase() || '';
  if (cleanPunch && currentPunch && currentPunch !== cleanPunch) {
    return {
      units,
      synced: false,
      unitNumber: targetUnit.unitNumber,
      locationCode: locCode,
      message: `Skipped demount of ${cleanPunch}: ${targetUnit.unitNumber} (${locCode}) currently has ${currentPunch}.`,
    };
  }

  const demountNoteParts = [
    `Demounted${cleanPunch ? ` ${cleanPunch}` : ''}`,
    reasonUp ? `(${reasonUp})` : '',
    log.demountingTreadDepth.trim()
      ? `Depth ${log.demountingTreadDepth.trim()}`
      : '',
    logDate ? `on ${formatTableDate(logDate)}` : '',
    remarksTrim ? `— ${remarksTrim}` : '',
  ].filter(Boolean);

  const clearedRecord: TyreRecord = {
    punchNumber: '',
    serialNumber: '',
    tyreSize: '',
    make: '',
    pattern: '',
    depthMm: null,
    depthOuterMm: null,
    depthInnerMm: null,
    dotYear: null,
    pressurePsi: null,
    mountedDate: '',
    mountingKms: null,
    lastInspectedDate: logDate || currentSlot?.lastInspectedDate || '',
    mileageKm: logOdo !== null ? logOdo : currentSlot?.mileageKm ?? null,
    condition: 'Good',
    remark: demountNoteParts.join(' '),
  };

  const nextUnits = units.map((u) => {
    if (u.id !== targetUnit.id) return u;
    const nextOdo =
      logOdo !== null && (u.odometerKm === 0 || logOdo >= u.odometerKm)
        ? logOdo
        : u.odometerKm;
    const nextOdoDate =
      logDate && logOdo !== null && nextOdo === logOdo
        ? logDate
        : u.odometerDate;
    const nextLastInspected =
      logDate && (!u.lastInspected || logDate >= u.lastInspected)
        ? logDate
        : u.lastInspected;
    return {
      ...u,
      odometerKm: nextOdo,
      odometerDate: nextOdoDate,
      lastInspected: nextLastInspected,
      tyres: { ...u.tyres, [effectivePos]: clearedRecord },
    };
  });

  return {
    units: nextUnits,
    synced: true,
    unitNumber: targetUnit.unitNumber,
    locationCode: locCode,
    message: `Demounted ${cleanPunch || 'tyre'} from ${targetUnit.unitNumber} (${locCode}) and updated Fleet Register.`,
  };
}

export function applyMountingLogsBatchToFleet(
  units: FleetUnit[],
  logs: Array<Omit<MountingLogRow, 'id' | 'srNo'> & { srNo?: number }>,
  inventoryRows: NewTyreReceiptRow[]
): {
  units: FleetUnit[];
  syncedCount: number;
  skippedCount: number;
  unmatchedUnits: string[];
} {
  // Sort chronologically, processing Demounting before Mounting on the same date
  const ordered = [...logs].sort((a, b) => {
    const dateCmp = (a.date || '').localeCompare(b.date || '');
    if (dateCmp !== 0) return dateCmp;
    if (a.actionType !== b.actionType) {
      return a.actionType === 'Demounting' ? -1 : 1;
    }
    return (a.srNo ?? 0) - (b.srNo ?? 0);
  });

  let nextUnits = units;
  let syncedCount = 0;
  let skippedCount = 0;
  const unmatchedSet = new Set<string>();

  for (const log of ordered) {
    const res = applyMountingLogToFleet(nextUnits, log, inventoryRows);
    nextUnits = res.units;
    if (res.synced) {
      syncedCount += 1;
    } else {
      skippedCount += 1;
      const fleet = log.fleetNumber.trim().toUpperCase();
      if (fleet && !res.unitNumber) {
        unmatchedSet.add(fleet);
      }
    }
  }

  return {
    units: nextUnits,
    syncedCount,
    skippedCount,
    unmatchedUnits: Array.from(unmatchedSet),
  };
}


