import type { Product, StopCause, StopFamily } from "./types";

export const PRODUCTS: Product[] = [
  {
    sku: "ENV-500",
    name: "Botella 500ml agua",
    nominalWeight: 22.0,
    toleranceLow: 21.5,
    toleranceHigh: 22.5,
    nominalThickness: 0.35,
    thicknessLow: 0.32,
    thicknessHigh: 0.38,
    standardCycleSec: 3.2,
  },
  {
    sku: "ENV-1000",
    name: "Botella 1L agua",
    nominalWeight: 32.0,
    toleranceLow: 31.0,
    toleranceHigh: 33.0,
    nominalThickness: 0.42,
    thicknessLow: 0.38,
    thicknessHigh: 0.46,
    standardCycleSec: 4.5,
  },
  {
    sku: "ENV-2500",
    name: "Botella 2.5L refresco",
    nominalWeight: 58.0,
    toleranceLow: 57.0,
    toleranceHigh: 59.0,
    nominalThickness: 0.55,
    thicknessLow: 0.5,
    thicknessHigh: 0.6,
    standardCycleSec: 6.0,
  },
  {
    sku: "ENV-350",
    name: "Botella 350ml jugo",
    nominalWeight: 18.0,
    toleranceLow: 17.5,
    toleranceHigh: 18.5,
    nominalThickness: 0.3,
    thicknessLow: 0.27,
    thicknessHigh: 0.33,
    standardCycleSec: 2.8,
  },
];

export const getProduct = (sku: string): Product => {
  const p = PRODUCTS.find((p) => p.sku === sku);
  if (!p) return PRODUCTS[0];
  return p;
};

export const STOP_CAUSES: StopCause[] = [
  { family: "cambio_producto_molde", code: "CPM-01", label: "Cambio de molde programado" },
  { family: "cambio_producto_molde", code: "CPM-02", label: "Cambio de SKU" },
  { family: "cambio_producto_molde", code: "CPM-03", label: "Ajuste inicial de molde" },

  { family: "falla_mecanica_electrica", code: "FME-01", label: "Falla de horno de precalentamiento" },
  { family: "falla_mecanica_electrica", code: "FME-02", label: "Falla de sistema de soplado" },
  { family: "falla_mecanica_electrica", code: "FME-03", label: "Falla eléctrica en tablero" },
  { family: "falla_mecanica_electrica", code: "FME-04", label: "Falla mecánica de estrella" },
  { family: "falla_mecanica_electrica", code: "FME-05", label: "Fuga en válvula neumática" },

  { family: "falta_material", code: "FMA-01", label: "Falta de preforma en línea" },
  { family: "falta_material", code: "FMA-02", label: "Falta de resina PET" },
  { family: "falta_material", code: "FMA-03", label: "Falta de empaque" },

  { family: "ajuste_proceso", code: "APR-01", label: "Ajuste de temperatura de horno" },
  { family: "ajuste_proceso", code: "APR-02", label: "Ajuste de presión de soplado" },
  { family: "ajuste_proceso", code: "APR-03", label: "Ajuste de tiempo de ciclo" },
  { family: "ajuste_proceso", code: "APR-04", label: "Ajuste de estiramiento" },

  { family: "calidad_rechazada", code: "CAL-01", label: "Rechazo por peso fuera de tolerancia" },
  { family: "calidad_rechazada", code: "CAL-02", label: "Rechazo por espesor" },
  { family: "calidad_rechazada", code: "CAL-03", label: "Rechazo por defecto visual" },

  { family: "externa", code: "EXT-01", label: "Corte de energía eléctrica" },
  { family: "externa", code: "EXT-02", label: "Falla de aire comprimido" },
  { family: "externa", code: "EXT-03", label: "Falla de agua de enfriamiento" },
];

export const STOP_FAMILY_WEIGHTS: Record<StopFamily, number> = {
  falla_mecanica_electrica: 0.35,
  ajuste_proceso: 0.22,
  falta_material: 0.15,
  cambio_producto_molde: 0.12,
  calidad_rechazada: 0.1,
  externa: 0.06,
};

export const STOP_FAMILY_LABELS: Record<StopFamily, string> = {
  cambio_producto_molde: "Cambio de producto/molde",
  falla_mecanica_electrica: "Falla mecánica/eléctrica",
  falta_material: "Falta de material",
  ajuste_proceso: "Ajuste de proceso",
  calidad_rechazada: "Calidad rechazada",
  externa: "Externa",
};

export const OPERATORS = [
  "Carlos Ramírez",
  "María López",
  "Jorge Hernández",
  "Ana Torres",
];

export const SUPERVISORS = ["Ing. Roberto Solís", "Ing. Patricia Núñez", "Ing. Miguel Vargas"];

// -----------------------------------------------------------------------------
// Real Tecnopack blow molders (from equipment file)
// -----------------------------------------------------------------------------

export interface MachineSeed {
  id: string;
  name: string;
  shortName: string;
  plcModel: string;
  hmiModel: string;
  cavities: number;
  productSku: string;
  standardCycleSec: number;
  assignedLine: string;
  connectionProtocol: string;
}

export const MACHINE_SEEDS: MachineSeed[] = [
  {
    id: "SOP-SERVO-08",
    name: "Sopladora Servo 0.8L",
    shortName: "Servo 0.8L",
    plcModel: "CAM4-60T10-E",
    hmiModel: "TG765-MT",
    cavities: 4,
    productSku: "ENV-500",
    standardCycleSec: 6.5,
    assignedLine: "L01",
    connectionProtocol: "Modbus TCP",
  },
  {
    id: "SOP-JSD",
    name: "Sopladora JSD",
    shortName: "JSD",
    plcModel: "Siemens S7-200 SMART",
    hmiModel: "Siemens HMI",
    cavities: 4,
    productSku: "ENV-1000",
    standardCycleSec: 6.0,
    assignedLine: "L01",
    connectionProtocol: "Modbus TCP",
  },
  {
    id: "SOP-K6",
    name: "Sopladora K6",
    shortName: "K6",
    plcModel: "Delta DVP-50C11T",
    hmiModel: "Delta DOP-110WS",
    cavities: 6,
    productSku: "ENV-350",
    standardCycleSec: 5.5,
    assignedLine: "L02",
    connectionProtocol: "Modbus RTU",
  },
  {
    id: "SOP-YCO-2L",
    name: "Sopladora YCO 2L",
    shortName: "YCO 2L",
    plcModel: "Mitsubishi FX3U-80M",
    hmiModel: "MCGSTPC TPC7062KT",
    cavities: 6,
    productSku: "ENV-2500",
    standardCycleSec: 8.0,
    assignedLine: "L02",
    connectionProtocol: "MC Protocol",
  },
];

// -----------------------------------------------------------------------------
// Auxiliary services (from equipment file)
// -----------------------------------------------------------------------------

export interface AuxiliarySeed {
  id: string;
  name: string;
  shortName: string;
  type: "compresor" | "chiller";
  role: string;
  hmiModel: string | null;
  plcModel: string | null;
  plcIntegrated: boolean;
  captureMode: "plc" | "hmi" | "manual";
  servesLine: string;
  targetPressureBar?: number;
  targetTempC?: number;
  operatingHours: number;
  seedManualReadingC?: number;
}

export const AUXILIARY_SEEDS: AuxiliarySeed[] = [
  // Compressors
  {
    id: "COMP-GNY-75",
    name: "Compresor GNY-75",
    shortName: "GNY-75",
    type: "compresor",
    role: "Baja y alta",
    hmiModel: "MAM 6090 / MAM 6070",
    plcModel: null,
    plcIntegrated: true,
    captureMode: "hmi",
    servesLine: "L01",
    targetPressureBar: 7.5,
    operatingHours: 8420,
  },
  {
    id: "COMP-HERZ-40",
    name: "Compresor Herz 40 HP",
    shortName: "Herz 40 HP",
    type: "compresor",
    role: "Principal",
    hmiModel: null,
    plcModel: "DEC-40",
    plcIntegrated: true,
    captureMode: "plc",
    servesLine: "L01",
    targetPressureBar: 8.0,
    operatingHours: 12630,
  },
  {
    id: "COMP-DENAIR-DAH",
    name: "Compresor Denair DAH-110-30",
    shortName: "Denair DAH-110",
    type: "compresor",
    role: "Alta capacidad",
    hmiModel: "Air Master Q1",
    plcModel: null,
    plcIntegrated: true,
    captureMode: "hmi",
    servesLine: "L02",
    targetPressureBar: 8.5,
    operatingHours: 3245,
  },
  {
    id: "COMP-DENAIR-DA",
    name: "Compresor Denair DA-110",
    shortName: "Denair DA-110",
    type: "compresor",
    role: "Alta capacidad",
    hmiModel: "Air Master Q1",
    plcModel: null,
    plcIntegrated: true,
    captureMode: "hmi",
    servesLine: "L02",
    targetPressureBar: 8.5,
    operatingHours: 4780,
  },
  // Chillers
  {
    id: "CHILL-NTS-5",
    name: "Chiller NTS 5 HP",
    shortName: "NTS 5 HP",
    type: "chiller",
    role: "Enfriamiento auxiliar",
    hmiModel: null,
    plcModel: null,
    plcIntegrated: false,
    captureMode: "manual",
    servesLine: "L01",
    targetTempC: 8,
    operatingHours: 5320,
    seedManualReadingC: 9.2,
  },
  {
    id: "CHILL-IEM",
    name: "Chiller IEM1AH1 5000",
    shortName: "IEM1AH1",
    type: "chiller",
    role: "Enfriamiento auxiliar",
    hmiModel: null,
    plcModel: null,
    plcIntegrated: false,
    captureMode: "manual",
    servesLine: "L01",
    targetTempC: 7,
    operatingHours: 6110,
    seedManualReadingC: 8.5,
  },
  {
    id: "CHILL-ECEN",
    name: "Chiller ECEN BKL-10 HP",
    shortName: "ECEN BKL-10",
    type: "chiller",
    role: "Enfriamiento principal",
    hmiModel: "I.GW532A.010-P10",
    plcModel: null,
    plcIntegrated: false,
    captureMode: "hmi",
    servesLine: "L02",
    targetTempC: 8,
    operatingHours: 2980,
  },
];
