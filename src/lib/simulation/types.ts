export type MachineStatus = "produciendo" | "parada" | "cambio_molde" | "detenida";

export type StopFamily =
  | "cambio_producto_molde"
  | "falla_mecanica_electrica"
  | "falta_material"
  | "ajuste_proceso"
  | "calidad_rechazada"
  | "externa";

export interface StopCause {
  family: StopFamily;
  code: string;
  label: string;
}

export interface Product {
  sku: string;
  name: string;
  nominalWeight: number;
  toleranceLow: number;
  toleranceHigh: number;
  nominalThickness: number;
  thicknessLow: number;
  thicknessHigh: number;
  standardCycleSec: number;
}

export interface Machine {
  id: string;
  name: string;
  status: MachineStatus;
  line: string | null;
  productSku: string;
  standardCycleSec: number;
  operator: string;
  cyclesGoodShift: number;
  cyclesRejectedShift: number;
  cumulativeHours: number;
  lastStateChange: number;
  currentStopCause: StopCause | null;
  currentStopEndsAt: number | null;
  shiftStartedAt: number;
  shiftStopSecondsAccum: number;
  shiftRunningSecondsAccum: number;
  maintenanceIntervalHours: number;
  hoursSinceMaintenance: number;
}

export interface StopEvent {
  id: string;
  machineId: string;
  family: StopFamily;
  code: string;
  label: string;
  startedAt: number;
  endedAt: number | null;
  durationMin: number;
}

export interface QualityMeasurement {
  id: string;
  machineId: string;
  productSku: string;
  type: "peso" | "espesor";
  value: number;
  timestamp: number;
  inTolerance: boolean;
}

export interface ShiftInfo {
  code: "T1" | "T2" | "T3";
  startTime: number;
  endTime: number;
  supervisor: string;
}

export interface EventLog {
  id: string;
  machineId: string;
  timestamp: number;
  type: "estado" | "parada" | "calidad" | "cambio_molde";
  message: string;
}
