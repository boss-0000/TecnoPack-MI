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
  shortName: string;
  status: MachineStatus;
  line: string | null;
  productSku: string;
  standardCycleSec: number;
  cavities: number;
  plcModel: string;
  hmiModel: string;
  connectionProtocol: string;
  connectionStatus: "connected" | "disconnected";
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
  qualityBoostUntil: number;
  // Hardcoded OEE breakdown for the mid-shift demo view.
  // computeOEE reads these directly; formula math is skipped.
  oeeAvailability: number;
  oeePerformance: number;
  oeeQuality: number;
  oeeTotal: number;
}

export interface PreviousShiftKPIs {
  oee: number;
  availability: number;
  production: number;
  rejected: number;
  rejectedPct: number;
}

export interface TrendPoint {
  offsetMin: number;
  oeeByLine: Record<string, number>;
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
  type: "estado" | "parada" | "calidad" | "cambio_molde" | "correlacion";
  message: string;
}

export type AuxiliaryType = "compresor" | "chiller";
export type CaptureMode = "plc" | "hmi" | "manual";

export interface Auxiliary {
  id: string;
  name: string;
  shortName: string;
  type: AuxiliaryType;
  role: string;
  hmiModel: string | null;
  plcModel: string | null;
  plcIntegrated: boolean;
  captureMode: CaptureMode;
  servesLine: string;
  targetPressureBar?: number;
  currentPressureBar?: number;
  targetTempC?: number;
  currentTempC?: number | null;
  lastManualReading?: { value: number; timestamp: number } | null;
  temperatureC: number;
  operatingHours: number;
  status: "operativo" | "alerta" | "detenido";
  currentIncidentEndsAt: number | null;
  currentIncidentType: "pressure_drop" | "temp_spike" | null;
}

export interface CorrelationEvent {
  id: string;
  timestamp: number;
  auxiliaryId: string;
  auxiliaryName: string;
  incidentType: "pressure_drop" | "temp_spike";
  affectedMachines: string[];
  affectedLine: string;
  message: string;
  endsAt: number;
}
