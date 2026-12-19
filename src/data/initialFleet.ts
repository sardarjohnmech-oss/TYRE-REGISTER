import { FleetUnit, TyrePositionKey, TyreRecord } from '../types/fleet';
import {
  detectAxleProfileFromDescription,
  inferTyreMake,
  inferTyrePattern,
} from '../utils/tyreUtils';

function t(
  punchNumber: string,
  depthMm: number,
  dotYear: number,
  condition = 'Good',
  remark = '',
  serialNumber = 'NIL',
  make?: string,
  pattern?: string,
  depthOuterMm?: number,
  depthInnerMm?: number
): TyreRecord {
  const pairBump =
    Math.round(
      Math.min(30, depthMm + ((punchNumber.charCodeAt(punchNumber.length - 1) % 3) * 0.1)) *
        10
    ) / 10;
  return {
    punchNumber,
    serialNumber,
    make: make ?? inferTyreMake(punchNumber),
    pattern,
    depthMm,
    depthOuterMm: depthOuterMm ?? depthMm,
    depthInnerMm: depthInnerMm ?? pairBump,
    dotYear,
    condition,
    remark,
  };
}

function buildUnit(
  unitNumber: string,
  description: string,
  lastInspected: string,
  odometerKm: number,
  remark: string,
  tyres: Partial<Record<TyrePositionKey, TyreRecord>>
): FleetUnit {
  const { category, axleConfig } = detectAxleProfileFromDescription(
    description,
    unitNumber
  );
  const enrichedTyres: Partial<Record<TyrePositionKey, TyreRecord>> = {};
  (Object.keys(tyres) as TyrePositionKey[]).forEach((pos) => {
    const rec = tyres[pos];
    if (!rec) return;
    enrichedTyres[pos] = {
      ...rec,
      make: rec.make ?? inferTyreMake(rec.punchNumber),
      pattern: rec.pattern ?? inferTyrePattern(rec.punchNumber, category),
      serialNumber: rec.serialNumber ?? 'NIL',
      lastInspectedDate: rec.lastInspectedDate ?? lastInspected,
    };
  });
  return {
    id: unitNumber,
    unitNumber,
    description,
    category,
    axleConfig,
    lastInspected,
    odometerKm,
    odometerDate: lastInspected,
    remark,
    tyres: enrichedTyres,
  };
}

export const INITIAL_FLEET_UNITS: FleetUnit[] = [
  buildUnit(
    'VP-519',
    'PICKUP D/C TOYOTA HILUX',
    '2026-07-24',
    118420,
    'Front alignment checked; rear tyres healthy.',
    {
      F_LH: t('MCH-4102', 6.5, 2024, 'Good'),
      F_RH: t('MCH-4108', 6.2, 2024, 'Good'),
      R1_LH_OUT: t('YOK-2190', 3.8, 2023, 'Even Wear', 'Monitor tread'),
      R1_RH_OUT: t('YOK-2194', 5.4, 2023, 'Good'),
      SPARE_1: t('YOK-2199', 7.0, 2023, 'Good'),
    }
  ),
  buildUnit(
    'VT-409',
    'FLAT BED TRAILER GORICA',
    '2026-07-22',
    64300,
    'Axle 2 RH-OUT replaced; R3 LH-IN due for rotation.',
    {
      R1_LH_IN: t('BRG-7701', 9.2, 2024, 'Good'),
      R1_LH_OUT: t('BRG-7702', 9.0, 2024, 'Good'),
      R1_RH_IN: t('BRG-7703', 8.8, 2024, 'Good'),
      R1_RH_OUT: t('BRG-7704', 8.5, 2024, 'Good'),
      R2_LH_IN: t('BRG-7705', 7.4, 2023, 'Good'),
      R2_LH_OUT: t('BRG-7706', 7.1, 2023, 'Good'),
      R2_RH_IN: t('BRG-7707', 6.8, 2023, 'Good'),
      R2_RH_OUT: t('GYR-9012', 11.5, 2025, 'New Fitment'),
      R3_LH_IN: t('BRG-7710', 2.8, 2022, 'Shoulder Wear', 'Replace at next service'),
      R3_LH_OUT: t('BRG-7711', 3.6, 2022, 'Uneven Wear'),
      R3_RH_IN: t('BRG-7712', 5.9, 2023, 'Good'),
      R3_RH_OUT: t('BRG-7713', 6.0, 2023, 'Good'),
      SPARE_1: t('BRG-7720', 8.0, 2023, 'Good'),
      SPARE_2: t('BRG-7721', 4.0, 2022, 'Spare Warning'),
    }
  ),
  buildUnit(
    'VT-684',
    'WATER TANKER DRINKING 3500 IG',
    '2026-07-21',
    92150,
    'All running axles nominal.',
    {
      F_LH: t('CON-3301', 9.5, 2025, 'Good'),
      F_RH: t('CON-3302', 9.4, 2025, 'Good'),
      R1_LH_IN: t('CON-3310', 8.0, 2024, 'Good'),
      R1_LH_OUT: t('CON-3311', 7.8, 2024, 'Good'),
      R1_RH_IN: t('CON-3312', 8.1, 2024, 'Good'),
      R1_RH_OUT: t('CON-3313', 7.9, 2024, 'Good'),
      R2_LH_IN: t('CON-3320', 7.2, 2024, 'Good'),
      R2_LH_OUT: t('CON-3321', 7.0, 2024, 'Good'),
      R2_RH_IN: t('CON-3322', 7.3, 2024, 'Good'),
      R2_RH_OUT: t('CON-3323', 7.1, 2024, 'Good'),
      SPARE_1: t('CON-3391', 8.5, 2024, 'Good'),
      SPARE_2: t('CON-3392', 8.2, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VT-698',
    '10T TRUCK-HINO WITH FASSI CRANE',
    '2026-07-19',
    143800,
    'Rear Axle 2 LH-OUT DOT expired; schedule swap.',
    {
      F_LH: t('DUN-5101', 8.2, 2024, 'Good'),
      F_RH: t('DUN-5102', 8.0, 2024, 'Good'),
      R1_LH_IN: t('DUN-5110', 6.4, 2023, 'Good'),
      R1_LH_OUT: t('DUN-5111', 6.1, 2023, 'Good'),
      R1_RH_IN: t('DUN-5112', 6.5, 2023, 'Good'),
      R1_RH_OUT: t('DUN-5113', 6.2, 2023, 'Good'),
      R2_LH_IN: t('DUN-5120', 5.8, 2023, 'Good'),
      R2_LH_OUT: t('DUN-5121', 5.2, 2021, 'DOT Expired', 'DOT 2021 expired'),
      R2_RH_IN: t('DUN-5122', 5.9, 2023, 'Good'),
      R2_RH_OUT: t('DUN-5123', 3.9, 2023, 'Warning'),
      SPARE_1: t('DUN-5190', 7.5, 2024, 'Good'),
      SPARE_2: t('DUN-5191', 7.4, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VT-699',
    'PRIME MOVER-6X4 ASTRA HD9 64.4',
    '2026-07-25',
    49876,
    'Front steer pair & spares require immediate workshop action.',
    {
      F_LH: t('MCH-8841', 3.0, 2023, 'Critical Tread', 'Replace steer LH immediately'),
      F_RH: t('MCH-8842', 3.5, 2021, 'DOT Expired', 'DOT 2021 expired & 3.5mm tread'),
      R1_LH_IN: t('BRG-6012', 9.8, 2024, 'Good'),
      R1_LH_OUT: t('BRG-6011', 9.5, 2024, 'Good'),
      R1_RH_IN: t('BRG-6013', 9.6, 2024, 'Good'),
      R1_RH_OUT: t('BRG-6014', 9.4, 2024, 'Good'),
      R2_LH_IN: t('BRG-6022', 8.9, 2024, 'Good'),
      R2_LH_OUT: t('BRG-6021', 8.7, 2024, 'Good'),
      R2_RH_IN: t('BRG-6023', 8.8, 2024, 'Good'),
      R2_RH_OUT: t('BRG-6024', 8.6, 2024, 'Good'),
      SPARE_1: t('PIR-1045', 2.6, 2022, 'Critical Spare', 'Below minimum tread'),
      SPARE_2: t('PIR-1048', 3.4, 2023, 'Warning Spare', 'Low spare tread'),
    }
  ),
  buildUnit(
    'VT-700',
    'FLAT BED TRAILER-40FT-MAMMUT',
    '2026-07-20',
    55210,
    'Trailer tyres rotated in June; good tread depth.',
    {
      R1_LH_IN: t('GYR-4201', 10.2, 2025, 'Good'),
      R1_LH_OUT: t('GYR-4202', 10.0, 2025, 'Good'),
      R1_RH_IN: t('GYR-4203', 10.1, 2025, 'Good'),
      R1_RH_OUT: t('GYR-4204', 9.9, 2025, 'Good'),
      R2_LH_IN: t('GYR-4205', 9.4, 2024, 'Good'),
      R2_LH_OUT: t('GYR-4206', 9.2, 2024, 'Good'),
      R2_RH_IN: t('GYR-4207', 9.3, 2024, 'Good'),
      R2_RH_OUT: t('GYR-4208', 9.1, 2024, 'Good'),
      R3_LH_IN: t('GYR-4209', 8.6, 2024, 'Good'),
      R3_LH_OUT: t('GYR-4210', 8.4, 2024, 'Good'),
      R3_RH_IN: t('GYR-4211', 8.5, 2024, 'Good'),
      R3_RH_OUT: t('GYR-4212', 8.3, 2024, 'Good'),
      SPARE_1: t('GYR-4290', 9.0, 2024, 'Good'),
      SPARE_2: t('GYR-4291', 8.8, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VT-842',
    'FUEL TANKER DIESEL 2500IG UD',
    '2026-07-23',
    87640,
    'Hazmat spec compliant; front pair replaced April 2026.',
    {
      F_LH: t('MCH-9101', 11.2, 2025, 'Good'),
      F_RH: t('MCH-9102', 11.0, 2025, 'Good'),
      R1_LH_IN: t('MCH-9110', 8.4, 2024, 'Good'),
      R1_LH_OUT: t('MCH-9111', 8.2, 2024, 'Good'),
      R1_RH_IN: t('MCH-9112', 8.5, 2024, 'Good'),
      R1_RH_OUT: t('MCH-9113', 8.3, 2024, 'Good'),
      R2_LH_IN: t('MCH-9120', 7.6, 2024, 'Good'),
      R2_LH_OUT: t('MCH-9121', 7.5, 2024, 'Good'),
      R2_RH_IN: t('MCH-9122', 7.8, 2024, 'Good'),
      R2_RH_OUT: t('MCH-9123', 7.7, 2024, 'Good'),
      SPARE_1: t('MCH-9190', 9.5, 2025, 'Good'),
      SPARE_2: t('MCH-9191', 9.2, 2025, 'Good'),
    }
  ),
  buildUnit(
    'VB-308',
    'BUS 66 SEATER ASHOK LEYLAND',
    '2026-07-24',
    162300,
    'Rear LH-OUT approaching minimum limit; monitor weekly.',
    {
      F_LH: t('APL-2201', 7.8, 2024, 'Good'),
      F_RH: t('APL-2202', 7.6, 2024, 'Good'),
      R1_LH_IN: t('APL-2210', 5.2, 2023, 'Good'),
      R1_LH_OUT: t('APL-2211', 3.4, 2023, 'Warning', 'Replace within 2,000 km'),
      R1_RH_IN: t('APL-2212', 5.4, 2023, 'Good'),
      R1_RH_OUT: t('APL-2213', 5.1, 2023, 'Good'),
      SPARE_1: t('APL-2290', 6.8, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VT-599',
    'PRIME MOVER 6x4 MAN',
    '2026-07-18',
    108920,
    'Drive axle R1 RH-OUT critical tread depth.',
    {
      F_LH: t('CON-7401', 8.9, 2024, 'Good'),
      F_RH: t('CON-7402', 8.7, 2024, 'Good'),
      R1_LH_IN: t('CON-7410', 6.0, 2023, 'Good'),
      R1_LH_OUT: t('CON-7411', 5.8, 2023, 'Good'),
      R1_RH_IN: t('CON-7412', 5.9, 2023, 'Good'),
      R1_RH_OUT: t('CON-7413', 2.9, 2022, 'Critical Tread', 'Uneven outer wear'),
      R2_LH_IN: t('CON-7420', 7.1, 2024, 'Good'),
      R2_LH_OUT: t('CON-7421', 6.9, 2024, 'Good'),
      R2_RH_IN: t('CON-7422', 7.0, 2024, 'Good'),
      R2_RH_OUT: t('CON-7423', 6.8, 2024, 'Good'),
      SPARE_1: t('CON-7490', 8.4, 2024, 'Good'),
      SPARE_2: t('CON-7491', 8.1, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VT-389',
    'FLAT BED TRAILER GORICA',
    '2026-07-15',
    71400,
    'All trailer tyres in good condition.',
    {
      R1_LH_IN: t('PIR-3101', 7.5, 2024, 'Good'),
      R1_LH_OUT: t('PIR-3102', 7.4, 2024, 'Good'),
      R1_RH_IN: t('PIR-3103', 7.6, 2024, 'Good'),
      R1_RH_OUT: t('PIR-3104', 7.3, 2024, 'Good'),
      R2_LH_IN: t('PIR-3105', 6.8, 2023, 'Good'),
      R2_LH_OUT: t('PIR-3106', 6.7, 2023, 'Good'),
      R2_RH_IN: t('PIR-3107', 6.9, 2023, 'Good'),
      R2_RH_OUT: t('PIR-3108', 6.6, 2023, 'Good'),
      R3_LH_IN: t('PIR-3109', 6.2, 2023, 'Good'),
      R3_LH_OUT: t('PIR-3110', 6.0, 2023, 'Good'),
      R3_RH_IN: t('PIR-3111', 6.1, 2023, 'Good'),
      R3_RH_OUT: t('PIR-3112', 5.9, 2023, 'Good'),
      SPARE_1: t('PIR-3190', 7.2, 2024, 'Good'),
      SPARE_2: t('PIR-3191', 7.0, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VT-748',
    '10T TRUCK-UD WITH PALFIN CRANE',
    '2026-07-20',
    129500,
    'Steer RH warning tread; schedule balance & rotation.',
    {
      F_LH: t('BRG-5501', 6.4, 2024, 'Good'),
      F_RH: t('BRG-5502', 3.7, 2023, 'Warning'),
      R1_LH_IN: t('BRG-5510', 7.8, 2024, 'Good'),
      R1_LH_OUT: t('BRG-5511', 7.5, 2024, 'Good'),
      R1_RH_IN: t('BRG-5512', 7.6, 2024, 'Good'),
      R1_RH_OUT: t('BRG-5513', 7.4, 2024, 'Good'),
      R2_LH_IN: t('BRG-5520', 8.0, 2024, 'Good'),
      R2_LH_OUT: t('BRG-5521', 7.9, 2024, 'Good'),
      R2_RH_IN: t('BRG-5522', 8.1, 2024, 'Good'),
      R2_RH_OUT: t('BRG-5523', 7.7, 2024, 'Good'),
      SPARE_1: t('BRG-5590', 6.5, 2023, 'Good'),
      SPARE_2: t('BRG-5591', 6.2, 2023, 'Good'),
    }
  ),
  buildUnit(
    'VB-316',
    'BUS 66 SEATER ASHOK LEYLAND',
    '2026-07-22',
    148900,
    'Full set fitted Q1 2025.',
    {
      F_LH: t('APL-8801', 10.4, 2025, 'Good'),
      F_RH: t('APL-8802', 10.3, 2025, 'Good'),
      R1_LH_IN: t('APL-8810', 9.2, 2025, 'Good'),
      R1_LH_OUT: t('APL-8811', 9.0, 2025, 'Good'),
      R1_RH_IN: t('APL-8812', 9.1, 2025, 'Good'),
      R1_RH_OUT: t('APL-8813', 8.9, 2025, 'Good'),
      SPARE_1: t('APL-8890', 9.8, 2025, 'Good'),
    }
  ),
  buildUnit(
    'VT-398',
    'PRIME MOVER MAN',
    '2026-07-17',
    134200,
    'Spare 1 expired DOT 2020; replace before long haul.',
    {
      F_LH: t('MCH-6201', 7.9, 2024, 'Good'),
      F_RH: t('MCH-6202', 7.8, 2024, 'Good'),
      R1_LH_IN: t('MCH-6210', 6.5, 2023, 'Good'),
      R1_LH_OUT: t('MCH-6211', 6.4, 2023, 'Good'),
      R1_RH_IN: t('MCH-6212', 6.6, 2023, 'Good'),
      R1_RH_OUT: t('MCH-6213', 6.3, 2023, 'Good'),
      R2_LH_IN: t('MCH-6220', 5.8, 2023, 'Good'),
      R2_LH_OUT: t('MCH-6221', 5.7, 2023, 'Good'),
      R2_RH_IN: t('MCH-6222', 5.9, 2023, 'Good'),
      R2_RH_OUT: t('MCH-6223', 5.6, 2023, 'Good'),
      SPARE_1: t('MCH-6290', 4.8, 2020, 'DOT Expired', 'DOT 2020 expired'),
      SPARE_2: t('MCH-6291', 6.9, 2024, 'Good'),
    }
  ),
  buildUnit(
    'VB-286',
    'BUS 20 STR- TOYOTA COASTER',
    '2026-07-23',
    96400,
    'Coaster passenger shuttle inspected and cleared.',
    {
      F_LH: t('YOK-1101', 7.2, 2024, 'Good'),
      F_RH: t('YOK-1102', 7.1, 2024, 'Good'),
      R1_LH_IN: t('YOK-1110', 6.4, 2024, 'Good'),
      R1_LH_OUT: t('YOK-1111', 6.3, 2024, 'Good'),
      R1_RH_IN: t('YOK-1112', 6.5, 2024, 'Good'),
      R1_RH_OUT: t('YOK-1113', 6.2, 2024, 'Good'),
      SPARE_1: t('YOK-1190', 7.5, 2024, 'Good'),
    }
  ),
];
