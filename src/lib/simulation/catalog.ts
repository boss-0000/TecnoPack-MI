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
    thicknessLow: 0.50,
    thicknessHigh: 0.60,
    standardCycleSec: 6.0,
  },
  {
    sku: "ENV-350",
    name: "Botella 350ml jugo",
    nominalWeight: 18.0,
    toleranceLow: 17.5,
    toleranceHigh: 18.5,
    nominalThickness: 0.30,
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
  calidad_rechazada: 0.10,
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
  "Luis Martínez",
];

export const SUPERVISORS = ["Ing. Roberto Solís", "Ing. Patricia Núñez", "Ing. Miguel Vargas"];
