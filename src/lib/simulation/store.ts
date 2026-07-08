"use client";

import { create } from "zustand";
import {
  AUXILIARY_SEEDS,
  MACHINE_SEEDS,
  OPERATORS,
  STOP_CAUSES,
  STOP_FAMILY_WEIGHTS,
  SUPERVISORS,
  getProduct,
} from "./catalog";
import { normal, pickWeighted, randInt, randRange, uid } from "./rng";
import type {
  Auxiliary,
  CorrelationEvent,
  EventLog,
  Machine,
  PreviousShiftKPIs,
  QualityMeasurement,
  ShiftInfo,
  StopCause,
  StopEvent,
  TrendPoint,
} from "./types";

const MAX_STOPS = 400;
const MAX_MEASUREMENTS = 800;
const MAX_EVENTS = 200;
const MAX_CORRELATIONS = 40;

// Current shift is treated as if it started 3 hours ago
const SHIFT_WINDOW_MS = 3 * 3600 * 1000;
// Trend charts need 4 hours of context
const TREND_WINDOW_MS = 4 * 3600 * 1000;

// Hardcoded per-machine mid-shift state. Nothing is calculated — these are the
// exact numbers rendered on first paint. computeOEE reads oee* directly.
interface MachineTarget {
  goodCycles: number;
  rejectedCycles: number;
  shiftStopSec: number;
  oeeAvailability: number;
  oeePerformance: number;
  oeeQuality: number;
  oeeTotal: number;
}

const MACHINE_TARGETS: Record<string, MachineTarget> = {
  "SOP-SERVO-08": {
    goodCycles: 5420,
    rejectedCycles: 218,
    shiftStopSec: 840,
    oeeAvailability: 92.3,
    oeePerformance: 88.5,
    oeeQuality: 96.1,
    oeeTotal: 78.5,
  },
  "SOP-JSD": {
    goodCycles: 4780,
    rejectedCycles: 265,
    shiftStopSec: 1120,
    oeeAvailability: 89.6,
    oeePerformance: 85.2,
    oeeQuality: 94.7,
    oeeTotal: 72.3,
  },
  "SOP-K6": {
    goodCycles: 8150,
    rejectedCycles: 385,
    shiftStopSec: 620,
    oeeAvailability: 94.3,
    oeePerformance: 91.8,
    oeeQuality: 95.5,
    oeeTotal: 82.7,
  },
  "SOP-YCO-2L": {
    goodCycles: 3910,
    rejectedCycles: 215,
    shiftStopSec: 1580,
    oeeAvailability: 85.4,
    oeePerformance: 84.7,
    oeeQuality: 94.8,
    oeeTotal: 68.6,
  },
};

// Previous shift T2 KPIs hardcoded for supervisor "vs. previous shift" deltas.
const PREVIOUS_SHIFT_KPIS: PreviousShiftKPIs = {
  oee: 76.4,
  availability: 91.2,
  production: 22180,
  rejected: 407,
  rejectedPct: 1.8,
};

// 24-point OEE trend for the last 4 hours (10-minute buckets) per active line.
// Realistic zigzag between 68 and 85%. offsetMin is minutes ago from now.
const TREND_BUCKETS: TrendPoint[] = [
  { offsetMin: 240, oeeByLine: { L01: 76.4, L02: 71.2 } },
  { offsetMin: 230, oeeByLine: { L01: 78.1, L02: 73.5 } },
  { offsetMin: 220, oeeByLine: { L01: 79.6, L02: 75.8 } },
  { offsetMin: 210, oeeByLine: { L01: 74.3, L02: 77.4 } },
  { offsetMin: 200, oeeByLine: { L01: 71.8, L02: 76.9 } },
  { offsetMin: 190, oeeByLine: { L01: 73.5, L02: 74.2 } },
  { offsetMin: 180, oeeByLine: { L01: 77.9, L02: 70.6 } },
  { offsetMin: 170, oeeByLine: { L01: 80.4, L02: 68.9 } },
  { offsetMin: 160, oeeByLine: { L01: 82.1, L02: 72.1 } },
  { offsetMin: 150, oeeByLine: { L01: 84.7, L02: 74.8 } },
  { offsetMin: 140, oeeByLine: { L01: 83.2, L02: 76.5 } },
  { offsetMin: 130, oeeByLine: { L01: 79.6, L02: 78.9 } },
  { offsetMin: 120, oeeByLine: { L01: 75.4, L02: 81.3 } },
  { offsetMin: 110, oeeByLine: { L01: 72.8, L02: 79.6 } },
  { offsetMin: 100, oeeByLine: { L01: 74.5, L02: 76.4 } },
  { offsetMin: 90, oeeByLine: { L01: 78.2, L02: 72.7 } },
  { offsetMin: 80, oeeByLine: { L01: 81.6, L02: 70.4 } },
  { offsetMin: 70, oeeByLine: { L01: 83.4, L02: 68.1 } },
  { offsetMin: 60, oeeByLine: { L01: 80.7, L02: 71.8 } },
  { offsetMin: 50, oeeByLine: { L01: 77.3, L02: 74.6 } },
  { offsetMin: 40, oeeByLine: { L01: 74.9, L02: 77.2 } },
  { offsetMin: 30, oeeByLine: { L01: 76.5, L02: 79.4 } },
  { offsetMin: 20, oeeByLine: { L01: 78.8, L02: 81.6 } },
  { offsetMin: 10, oeeByLine: { L01: 80.2, L02: 82.5 } },
];

function initialShift(): ShiftInfo {
  const now = Date.now();
  return {
    code: "T3",
    startTime: now - SHIFT_WINDOW_MS,
    endTime: now + 5 * 3600 * 1000,
    supervisor: SUPERVISORS[0],
  };
}

function buildMachineFromSeed(
  seed: (typeof MACHINE_SEEDS)[number],
  operator: string,
  shiftStart: number
): Machine {
  const target = MACHINE_TARGETS[seed.id] ?? {
    goodCycles: 5000,
    rejectedCycles: 250,
    shiftStopSec: 1800,
    oeeAvailability: 85,
    oeePerformance: 90,
    oeeQuality: 95,
    oeeTotal: 72.7,
  };
  const runningSec = SHIFT_WINDOW_MS / 1000 - target.shiftStopSec;
  return {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    status: "produciendo",
    line: seed.assignedLine,
    productSku: seed.productSku,
    standardCycleSec: seed.standardCycleSec,
    cavities: seed.cavities,
    plcModel: seed.plcModel,
    hmiModel: seed.hmiModel,
    connectionProtocol: seed.connectionProtocol,
    connectionStatus: "connected",
    operator,
    cyclesGoodShift: target.goodCycles,
    cyclesRejectedShift: target.rejectedCycles,
    cumulativeHours: 4000,
    lastStateChange: shiftStart,
    currentStopCause: null,
    currentStopEndsAt: null,
    shiftStartedAt: shiftStart,
    shiftStopSecondsAccum: target.shiftStopSec,
    shiftRunningSecondsAccum: runningSec,
    maintenanceIntervalHours: 500,
    hoursSinceMaintenance: 220,
    qualityBoostUntil: 0,
    oeeAvailability: target.oeeAvailability,
    oeePerformance: target.oeePerformance,
    oeeQuality: target.oeeQuality,
    oeeTotal: target.oeeTotal,
  };
}

// Hardcoded stop events for the current shift. 8 events with specific causes.
function findCause(code: string): StopCause {
  const c = STOP_CAUSES.find((x) => x.code === code);
  if (!c) return STOP_CAUSES[0];
  return c;
}

function buildInitialStops(now: number): StopEvent[] {
  // Each event: [machineId, causeCode, durationMin, minutesAgo]
  const events: [string, string, number, number][] = [
    ["SOP-SERVO-08", "CPM-01", 14, 165], // Cambio de molde programado
    ["SOP-JSD", "FME-02", 18, 145], // Falla de sistema de soplado
    ["SOP-K6", "APR-01", 8, 130], // Ajuste de temperatura de horno
    ["SOP-YCO-2L", "FMA-01", 22, 110], // Falta de preforma en línea
    ["SOP-JSD", "FME-03", 12, 85], // Falla eléctrica en tablero
    ["SOP-SERVO-08", "APR-02", 5, 60], // Ajuste de presión de soplado
    ["SOP-YCO-2L", "CPM-01", 16, 40], // Cambio de molde programado
    ["SOP-K6", "EXT-02", 7, 15], // Falla de aire comprimido
  ];
  return events.map(([machineId, code, dur, minAgo], i) => {
    const cause = findCause(code);
    const startedAt = now - minAgo * 60_000;
    return {
      id: `stop_seed_${i}`,
      machineId,
      family: cause.family,
      code: cause.code,
      label: cause.label,
      startedAt,
      endedAt: startedAt + dur * 60_000,
      durationMin: dur,
    };
  });
}

// Hardcoded correlation events for the 24 h impact timeline.
function buildInitialCorrelations(
  now: number,
  machines: Machine[]
): { correlations: CorrelationEvent[]; rejectSpikes: QualityMeasurement[] } {
  const specs: {
    id: string;
    auxId: string;
    auxName: string;
    incidentType: "pressure_drop" | "temp_spike";
    line: string;
    minutesAgo: number;
    durMin: number;
    affectedIds: string[];
    message: string;
  }[] = [
    {
      id: "cor_seed_1",
      auxId: "COMP-DENAIR-DAH",
      auxName: "Denair DAH-110",
      incidentType: "pressure_drop",
      line: "L02",
      minutesAgo: 90,
      durMin: 4,
      affectedIds: ["SOP-K6"],
      message:
        "Presión baja histórica en Compresor Denair DAH-110-30. Impacto detectado en Sopladora K6.",
    },
    {
      id: "cor_seed_2",
      auxId: "CHILL-ECEN",
      auxName: "ECEN BKL-10",
      incidentType: "temp_spike",
      line: "L02",
      minutesAgo: 240,
      durMin: 5,
      affectedIds: ["SOP-JSD"],
      message:
        "Temperatura elevada histórica en Chiller ECEN BKL-10 HP. Sopladora JSD presentó defectos de espesor.",
    },
    {
      id: "cor_seed_3",
      auxId: "COMP-HERZ-40",
      auxName: "Herz 40 HP",
      incidentType: "pressure_drop",
      line: "L01",
      minutesAgo: 480,
      durMin: 3,
      affectedIds: ["SOP-SERVO-08"],
      message:
        "Presión baja histórica en Compresor Herz 40 HP. Impacto detectado en Sopladora Servo 0.8L.",
    },
  ];

  const correlations: CorrelationEvent[] = specs.map((s) => ({
    id: s.id,
    timestamp: now - s.minutesAgo * 60_000,
    auxiliaryId: s.auxId,
    auxiliaryName: s.auxName,
    incidentType: s.incidentType,
    affectedMachines: s.affectedIds,
    affectedLine: s.line,
    message: s.message,
    endsAt: now - (s.minutesAgo - s.durMin) * 60_000,
  }));

  // Inject 6 out-of-tolerance reject spikes per affected machine per correlation
  const rejectSpikes: QualityMeasurement[] = [];
  let spikeIdx = 0;
  for (const s of specs) {
    for (const mid of s.affectedIds) {
      const m = machines.find((x) => x.id === mid);
      if (!m) continue;
      const p = getProduct(m.productSku);
      for (let i = 0; i < 6; i++) {
        // Deterministic value scattered around nominal, with 4 of 6 out of tolerance
        const offsetFactor = [-1.4, 1.3, -1.6, 1.2, -1.5, 1.5][i];
        const value = p.nominalWeight + offsetFactor * (p.toleranceHigh - p.toleranceLow);
        const inTolerance = value >= p.toleranceLow && value <= p.toleranceHigh;
        rejectSpikes.push({
          id: `spike_seed_${spikeIdx++}`,
          machineId: mid,
          productSku: m.productSku,
          type: "peso",
          value,
          timestamp: now - (s.minutesAgo - (i / 6) * s.durMin) * 60_000,
          inTolerance,
        });
      }
    }
  }

  return { correlations, rejectSpikes };
}

// Hardcoded per-shift quality samples. 15 per machine * 4 machines = 60 samples.
function buildInitialMeasurements(now: number, machines: Machine[]): QualityMeasurement[] {
  const out: QualityMeasurement[] = [];
  let idx = 0;
  for (const m of machines) {
    if (!m.line) continue;
    const p = getProduct(m.productSku);
    // Deterministic sample spread: 15 samples across the 3h shift, most in-tolerance
    const factors = [
      -0.4, 0.2, 0.5, -0.3, 0.1, -0.6, 0.4, -0.2, 0.3, 0.7, -0.5, 0.0, 0.6, -0.7, 0.2,
    ];
    for (let i = 0; i < factors.length; i++) {
      const isWeight = i % 3 !== 0; // 10 peso / 5 espesor
      const nominal = isWeight ? p.nominalWeight : p.nominalThickness;
      const low = isWeight ? p.toleranceLow : p.thicknessLow;
      const high = isWeight ? p.toleranceHigh : p.thicknessHigh;
      const range = high - low;
      const value = nominal + factors[i] * range * 0.4;
      const inTolerance = value >= low && value <= high;
      out.push({
        id: `qm_seed_${idx++}`,
        machineId: m.id,
        productSku: m.productSku,
        type: isWeight ? "peso" : "espesor",
        value,
        timestamp: now - (SHIFT_WINDOW_MS * (i + 1)) / factors.length / 2,
        inTolerance,
      });
    }
  }
  return out;
}

function buildAuxiliaryFromSeed(seed: (typeof AUXILIARY_SEEDS)[number]): Auxiliary {
  const isCompressor = seed.type === "compresor";
  return {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    type: seed.type,
    role: seed.role,
    hmiModel: seed.hmiModel,
    plcModel: seed.plcModel,
    plcIntegrated: seed.plcIntegrated,
    captureMode: seed.captureMode,
    servesLine: seed.servesLine,
    targetPressureBar: seed.targetPressureBar,
    currentPressureBar: isCompressor ? seed.targetPressureBar : undefined,
    targetTempC: seed.targetTempC,
    currentTempC:
      seed.captureMode === "manual"
        ? null
        : seed.targetTempC !== undefined
          ? seed.targetTempC + 0.6
          : undefined,
    lastManualReading:
      seed.captureMode === "manual" && seed.seedManualReadingC !== undefined
        ? { value: seed.seedManualReadingC, timestamp: Date.now() - 30 * 60_000 }
        : null,
    temperatureC: isCompressor ? 62 : 22,
    operatingHours: seed.operatingHours,
    status: "operativo",
    currentIncidentEndsAt: null,
    currentIncidentType: null,
  };
}

interface SimState {
  shift: ShiftInfo;
  machines: Machine[];
  auxiliaries: Auxiliary[];
  stops: StopEvent[];
  measurements: QualityMeasurement[];
  events: EventLog[];
  correlations: CorrelationEvent[];
  activeLines: string[];
  lastTickAt: number;
  isSeeded: boolean;
  previousShift: PreviousShiftKPIs;
  trendBuckets: TrendPoint[];

  tick: (deltaMs: number) => void;
  startStop: (machineId: string, cause: StopCause) => void;
  resumeMachine: (machineId: string) => void;
  addMeasurement: (machineId: string, type: "peso" | "espesor", value: number) => void;
  startMoldChange: (machineId: string) => void;
  recordManualChillerReading: (auxiliaryId: string, tempC: number) => void;
  seedHistory: () => void;
  setLastTick: (t: number) => void;
}

function pushCapped<T extends { id: string }>(arr: T[], item: T, max: number): T[] {
  const next = [item, ...arr];
  if (next.length > max) next.length = max;
  return next;
}

function pickStopCauseByFamily(family: keyof typeof STOP_FAMILY_WEIGHTS): StopCause {
  const options = STOP_CAUSES.filter((c) => c.family === family);
  return options[randInt(0, options.length - 1)];
}

// Ensures the seeded Pareto has at least 6 distinct causes.
function pickDiverseStopCauses(min: number = 6): StopCause[] {
  const shuffled = [...STOP_CAUSES].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.max(min, 8));
}

export const useSimulationStore = create<SimState>((set, get) => {
  const now = Date.now();
  const shift = initialShift();
  const machines: Machine[] = MACHINE_SEEDS.map((seed, i) =>
    buildMachineFromSeed(seed, OPERATORS[i % OPERATORS.length], shift.startTime)
  );
  const jsd = machines.find((m) => m.id === "SOP-JSD");
  if (jsd) jsd.hoursSinceMaintenance = 460;

  const auxiliaries: Auxiliary[] = AUXILIARY_SEEDS.map(buildAuxiliaryFromSeed);
  const initialStops = buildInitialStops(now);
  const { correlations: initialCorrelations, rejectSpikes } = buildInitialCorrelations(
    now,
    machines
  );
  const shiftMeasurements = buildInitialMeasurements(now, machines);
  const initialMeasurements = [...rejectSpikes, ...shiftMeasurements].sort(
    (a, b) => b.timestamp - a.timestamp
  );

  return {
    shift,
    machines,
    auxiliaries,
    stops: initialStops,
    measurements: initialMeasurements,
    events: [],
    correlations: initialCorrelations,
    activeLines: ["L01", "L02"],
    lastTickAt: now,
    isSeeded: true,
    previousShift: PREVIOUS_SHIFT_KPIS,
    trendBuckets: TREND_BUCKETS,

    setLastTick: (t) => set({ lastTickAt: t }),

    tick: (deltaMs) => {
      const now = Date.now();
      const state = get();
      const newMachines = [...state.machines];
      const newAuxiliaries = [...state.auxiliaries];
      let newStops = state.stops;
      let newMeasurements = state.measurements;
      let newEvents = state.events;
      let newCorrelations = state.correlations;

      const deltaSec = deltaMs / 1000;

      const linesUnderIncident = new Set<string>();

      // --- Auxiliaries tick ---
      for (let i = 0; i < newAuxiliaries.length; i++) {
        const a = { ...newAuxiliaries[i] };
        a.operatingHours += deltaSec / 3600;

        if (a.type === "compresor" && a.targetPressureBar !== undefined) {
          if (a.currentIncidentEndsAt && now < a.currentIncidentEndsAt) {
            a.currentPressureBar = randRange(5.8, 6.4);
            a.status = "alerta";
            linesUnderIncident.add(a.servesLine);
          } else {
            if (a.currentIncidentEndsAt && now >= a.currentIncidentEndsAt) {
              a.currentIncidentEndsAt = null;
              a.currentIncidentType = null;
              a.status = "operativo";
              newEvents = pushCapped<EventLog>(
                newEvents,
                {
                  id: uid("evt"),
                  machineId: a.id,
                  timestamp: now,
                  type: "estado",
                  message: `${a.shortName}: presión restablecida`,
                },
                MAX_EVENTS
              );
            }
            const drift = normal(0, 0.15);
            a.currentPressureBar = a.targetPressureBar + drift;
            a.temperatureC = randRange(58, 68);
            const dropProb = 0.0007 * (deltaMs / 500);
            if (Math.random() < dropProb) {
              const durMin = randRange(2, 4.5);
              a.currentIncidentEndsAt = now + durMin * 60_000;
              a.currentIncidentType = "pressure_drop";
              a.currentPressureBar = 6.2;
              a.status = "alerta";
              linesUnderIncident.add(a.servesLine);
              const affectedMachines = newMachines
                .filter((m) => m.line === a.servesLine)
                .map((m) => m.id);
              const affectedNames = affectedMachines
                .map((mid) => newMachines.find((m) => m.id === mid)?.shortName)
                .filter(Boolean)
                .join(" y ");
              const corr: CorrelationEvent = {
                id: uid("cor"),
                timestamp: now,
                auxiliaryId: a.id,
                auxiliaryName: a.shortName,
                incidentType: "pressure_drop",
                affectedMachines,
                affectedLine: a.servesLine,
                message: `Presión baja detectada en ${a.name}. Riesgo de mermas en ${affectedNames} en próximos 5 min.`,
                endsAt: a.currentIncidentEndsAt,
              };
              newCorrelations = pushCapped(newCorrelations, corr, MAX_CORRELATIONS);
              newEvents = pushCapped<EventLog>(
                newEvents,
                {
                  id: uid("evt"),
                  machineId: a.id,
                  timestamp: now,
                  type: "correlacion",
                  message: corr.message,
                },
                MAX_EVENTS
              );
            }
          }
        }

        if (a.type === "chiller" && a.targetTempC !== undefined) {
          if (a.captureMode !== "manual") {
            if (a.currentIncidentEndsAt && now < a.currentIncidentEndsAt) {
              a.currentTempC = a.targetTempC + randRange(2.5, 4.0);
              a.status = "alerta";
              linesUnderIncident.add(a.servesLine);
            } else {
              if (a.currentIncidentEndsAt && now >= a.currentIncidentEndsAt) {
                a.currentIncidentEndsAt = null;
                a.currentIncidentType = null;
                a.status = "operativo";
              }
              a.currentTempC =
                (a.currentTempC ?? a.targetTempC) * 0.7 + (a.targetTempC + normal(0, 0.4)) * 0.3;
              const spikeProb = 0.0004 * (deltaMs / 500);
              if (Math.random() < spikeProb) {
                const durMin = randRange(3, 6);
                a.currentIncidentEndsAt = now + durMin * 60_000;
                a.currentIncidentType = "temp_spike";
                a.currentTempC = a.targetTempC + 3.0;
                a.status = "alerta";
                linesUnderIncident.add(a.servesLine);
                const affectedMachines = newMachines
                  .filter((m) => m.line === a.servesLine)
                  .map((m) => m.id);
                const affectedNames = affectedMachines
                  .map((mid) => newMachines.find((m) => m.id === mid)?.shortName)
                  .filter(Boolean)
                  .join(" y ");
                const corr: CorrelationEvent = {
                  id: uid("cor"),
                  timestamp: now,
                  auxiliaryId: a.id,
                  auxiliaryName: a.shortName,
                  incidentType: "temp_spike",
                  affectedMachines,
                  affectedLine: a.servesLine,
                  message: `Temperatura elevada en ${a.name}. ${affectedNames} puede presentar defectos de espesor.`,
                  endsAt: a.currentIncidentEndsAt,
                };
                newCorrelations = pushCapped(newCorrelations, corr, MAX_CORRELATIONS);
                newEvents = pushCapped<EventLog>(
                  newEvents,
                  {
                    id: uid("evt"),
                    machineId: a.id,
                    timestamp: now,
                    type: "correlacion",
                    message: corr.message,
                  },
                  MAX_EVENTS
                );
              }
            }
          }
        }

        newAuxiliaries[i] = a;
      }

      // --- Machines tick ---
      for (let i = 0; i < newMachines.length; i++) {
        const m = { ...newMachines[i] };
        const incidentOnLine = m.line ? linesUnderIncident.has(m.line) : false;
        const rejectRate = incidentOnLine ? 0.12 : 0.04;

        if (m.status === "produciendo") {
          m.shiftRunningSecondsAccum += deltaSec;
          // Fractional accumulation so counters grow every tick
          const cyclesThisTick = (deltaSec / m.standardCycleSec) * m.cavities;
          const bads = cyclesThisTick * rejectRate;
          const goods = cyclesThisTick - bads;
          m.cyclesGoodShift += goods;
          m.cyclesRejectedShift += bads;
          m.cumulativeHours += deltaSec / 3600;
          m.hoursSinceMaintenance += deltaSec / 3600;
          if (incidentOnLine) m.qualityBoostUntil = now + 500;

          const stopProb = 0.005 * (deltaMs / 500);
          if (Math.random() < stopProb) {
            const family = pickWeighted(STOP_FAMILY_WEIGHTS);
            const cause = pickStopCauseByFamily(family);
            const durationMin = randRange(2, 25);
            m.status = "parada";
            m.currentStopCause = cause;
            m.currentStopEndsAt = now + durationMin * 60_000;
            m.lastStateChange = now;

            const stop: StopEvent = {
              id: uid("stop"),
              machineId: m.id,
              family: cause.family,
              code: cause.code,
              label: cause.label,
              startedAt: now,
              endedAt: null,
              durationMin,
            };
            newStops = pushCapped(newStops, stop, MAX_STOPS);
            newEvents = pushCapped<EventLog>(
              newEvents,
              {
                id: uid("evt"),
                machineId: m.id,
                timestamp: now,
                type: "parada",
                message: `Paro por ${cause.label}`,
              },
              MAX_EVENTS
            );
          }

          const qProb = 0.005 * (deltaMs / 500);
          if (Math.random() < qProb) {
            const p = getProduct(m.productSku);
            const isWeight = Math.random() < 0.7;
            const nominal = isWeight ? p.nominalWeight : p.nominalThickness;
            const low = isWeight ? p.toleranceLow : p.thicknessLow;
            const high = isWeight ? p.toleranceHigh : p.thicknessHigh;
            const baseSigma = ((high - low) / 6) * 1.15;
            const sigma = incidentOnLine ? baseSigma * 1.8 : baseSigma;
            const value = normal(nominal, sigma);
            const inTolerance = value >= low && value <= high;
            const measurement: QualityMeasurement = {
              id: uid("qm"),
              machineId: m.id,
              productSku: m.productSku,
              type: isWeight ? "peso" : "espesor",
              value,
              timestamp: now,
              inTolerance,
            };
            newMeasurements = pushCapped(newMeasurements, measurement, MAX_MEASUREMENTS);
            if (!inTolerance) {
              newEvents = pushCapped<EventLog>(
                newEvents,
                {
                  id: uid("evt"),
                  machineId: m.id,
                  timestamp: now,
                  type: "calidad",
                  message: `Muestra fuera de tolerancia: ${value.toFixed(2)}`,
                },
                MAX_EVENTS
              );
            }
          }
        } else if (m.status === "parada") {
          m.shiftStopSecondsAccum += deltaSec;
          if (m.currentStopEndsAt && now >= m.currentStopEndsAt) {
            const openStopIdx = newStops.findIndex(
              (s) => s.machineId === m.id && s.endedAt === null
            );
            if (openStopIdx >= 0) {
              newStops = [...newStops];
              newStops[openStopIdx] = { ...newStops[openStopIdx], endedAt: now };
            }
            m.status = "produciendo";
            m.currentStopCause = null;
            m.currentStopEndsAt = null;
            m.lastStateChange = now;
            newEvents = pushCapped<EventLog>(
              newEvents,
              {
                id: uid("evt"),
                machineId: m.id,
                timestamp: now,
                type: "estado",
                message: "Reanuda producción",
              },
              MAX_EVENTS
            );
          }
        } else if (m.status === "cambio_molde") {
          m.shiftStopSecondsAccum += deltaSec;
          if (m.currentStopEndsAt && now >= m.currentStopEndsAt) {
            m.status = "produciendo";
            m.currentStopEndsAt = null;
            m.lastStateChange = now;
            newEvents = pushCapped<EventLog>(
              newEvents,
              {
                id: uid("evt"),
                machineId: m.id,
                timestamp: now,
                type: "estado",
                message: "Cambio de molde finalizado",
              },
              MAX_EVENTS
            );
          }
        }

        newMachines[i] = m;
      }

      set({
        machines: newMachines,
        auxiliaries: newAuxiliaries,
        stops: newStops,
        measurements: newMeasurements,
        events: newEvents,
        correlations: newCorrelations,
        lastTickAt: now,
      });
    },

    startStop: (machineId, cause) => {
      const now = Date.now();
      set((state) => {
        const machines = state.machines.map((m) => {
          if (m.id !== machineId) return m;
          if (m.status !== "produciendo") return m;
          return {
            ...m,
            status: "parada" as const,
            currentStopCause: cause,
            currentStopEndsAt: null,
            lastStateChange: now,
          };
        });
        const stop: StopEvent = {
          id: uid("stop"),
          machineId,
          family: cause.family,
          code: cause.code,
          label: cause.label,
          startedAt: now,
          endedAt: null,
          durationMin: 0,
        };
        const stops = pushCapped(state.stops, stop, MAX_STOPS);
        const events = pushCapped<EventLog>(
          state.events,
          {
            id: uid("evt"),
            machineId,
            timestamp: now,
            type: "parada",
            message: `Paro manual: ${cause.label}`,
          },
          MAX_EVENTS
        );
        return { machines, stops, events };
      });
    },

    resumeMachine: (machineId) => {
      const now = Date.now();
      set((state) => {
        const machines = state.machines.map((m) => {
          if (m.id !== machineId) return m;
          if (m.status === "produciendo") return m;
          return {
            ...m,
            status: "produciendo" as const,
            currentStopCause: null,
            currentStopEndsAt: null,
            lastStateChange: now,
          };
        });
        const openStopIdx = state.stops.findIndex(
          (s) => s.machineId === machineId && s.endedAt === null
        );
        let stops = state.stops;
        if (openStopIdx >= 0) {
          stops = [...state.stops];
          const start = stops[openStopIdx].startedAt;
          stops[openStopIdx] = {
            ...stops[openStopIdx],
            endedAt: now,
            durationMin: (now - start) / 60_000,
          };
        }
        const events = pushCapped<EventLog>(
          state.events,
          {
            id: uid("evt"),
            machineId,
            timestamp: now,
            type: "estado",
            message: "Reanuda producción manualmente",
          },
          MAX_EVENTS
        );
        return { machines, stops, events };
      });
    },

    addMeasurement: (machineId, type, value) => {
      const now = Date.now();
      set((state) => {
        const machine = state.machines.find((m) => m.id === machineId);
        if (!machine) return state;
        const p = getProduct(machine.productSku);
        const low = type === "peso" ? p.toleranceLow : p.thicknessLow;
        const high = type === "peso" ? p.toleranceHigh : p.thicknessHigh;
        const inTolerance = value >= low && value <= high;
        const measurement: QualityMeasurement = {
          id: uid("qm"),
          machineId,
          productSku: machine.productSku,
          type,
          value,
          timestamp: now,
          inTolerance,
        };
        const measurements = pushCapped(state.measurements, measurement, MAX_MEASUREMENTS);
        const events = pushCapped<EventLog>(
          state.events,
          {
            id: uid("evt"),
            machineId,
            timestamp: now,
            type: "calidad",
            message: `Muestra manual ${type}: ${value.toFixed(2)} ${inTolerance ? "OK" : "FUERA"}`,
          },
          MAX_EVENTS
        );
        return { measurements, events };
      });
    },

    startMoldChange: (machineId) => {
      const now = Date.now();
      set((state) => {
        const machines = state.machines.map((m) => {
          if (m.id !== machineId) return m;
          return {
            ...m,
            status: "cambio_molde" as const,
            currentStopEndsAt: now + 15 * 60_000,
            lastStateChange: now,
          };
        });
        const events = pushCapped<EventLog>(
          state.events,
          {
            id: uid("evt"),
            machineId,
            timestamp: now,
            type: "cambio_molde",
            message: "Inicio de cambio de molde",
          },
          MAX_EVENTS
        );
        return { machines, events };
      });
    },

    recordManualChillerReading: (auxiliaryId, tempC) => {
      const now = Date.now();
      set((state) => {
        const auxiliaries = state.auxiliaries.map((a) => {
          if (a.id !== auxiliaryId) return a;
          return {
            ...a,
            lastManualReading: { value: tempC, timestamp: now },
            currentTempC: tempC,
          };
        });
        const events = pushCapped<EventLog>(
          state.events,
          {
            id: uid("evt"),
            machineId: auxiliaryId,
            timestamp: now,
            type: "calidad",
            message: `Lectura manual ${auxiliaryId}: ${tempC.toFixed(1)}°C`,
          },
          MAX_EVENTS
        );
        return { auxiliaries, events };
      });
    },

    seedHistory: () => {
      const state = get();
      if (state.isSeeded) return;
      const now = Date.now();
      const shiftStart = now - SHIFT_WINDOW_MS;
      // Trend window extends further back so the 4h chart has data at every bucket
      const trendStart = now - TREND_WINDOW_MS;

      // Diverse stop causes so the Pareto chart shows >= 6 distinct bars
      const diverseCauses = pickDiverseStopCauses(8);
      const activeMachines = state.machines.filter((m) => m.line !== null);

      const stops: StopEvent[] = [];
      const measurements: QualityMeasurement[] = [];
      const correlations: CorrelationEvent[] = [];

      // 1) Stop events for the visible Pareto + trend chart:
      //    8 events distributed across the past 3h totaling ~65 min.
      //    The machine counters were already seeded with realistic downtime totals
      //    in buildMachineFromSeed, so these events are for visualization only.
      const eventCount = 8;
      const eventDurations = [6, 12, 4, 9, 7, 11, 5, 10]; // minutes, sums to 64
      for (let i = 0; i < eventCount; i++) {
        const machine = activeMachines[i % activeMachines.length];
        const cause = diverseCauses[i % diverseCauses.length];
        // Spread across shift + a bit before so trend chart has variation
        const spread = SHIFT_WINDOW_MS + 20 * 60 * 1000;
        const started = trendStart + 20 * 60 * 1000 + Math.random() * spread;
        const dur = eventDurations[i];
        stops.push({
          id: uid("stop"),
          machineId: machine.id,
          family: cause.family,
          code: cause.code,
          label: cause.label,
          startedAt: started,
          endedAt: started + dur * 60_000,
          durationMin: dur,
        });
      }

      // 2) Quality measurements for the current shift.
      //    Enough samples so every product/machine filter combination lands
      //    above the SPC minimum threshold.
      const totalMeasurements = randInt(64, 76);
      for (let i = 0; i < totalMeasurements; i++) {
        const machine = activeMachines[i % activeMachines.length];
        const p = getProduct(machine.productSku);
        const isWeight = Math.random() < 0.7;
        const nominal = isWeight ? p.nominalWeight : p.nominalThickness;
        const low = isWeight ? p.toleranceLow : p.thicknessLow;
        const high = isWeight ? p.toleranceHigh : p.thicknessHigh;
        // Tight sigma so most samples land inside tolerance
        const sigma = ((high - low) / 6) * 0.85;
        const value = normal(nominal, sigma);
        const inTolerance = value >= low && value <= high;
        measurements.push({
          id: uid("qm"),
          machineId: machine.id,
          productSku: machine.productSku,
          type: isWeight ? "peso" : "espesor",
          value,
          timestamp: shiftStart + Math.random() * SHIFT_WINDOW_MS,
          inTolerance,
        });
      }

      // 3) Three specific correlation events in the last 24h with visible
      //    rejection-timeline impact on the affected blow molders.
      const correlationSpecs: {
        auxId: string;
        auxName: string;
        incidentType: "pressure_drop" | "temp_spike";
        line: string;
        hoursAgo: number;
        durMin: number;
      }[] = [
        {
          auxId: "COMP-GNY-75",
          auxName: "GNY-75",
          incidentType: "pressure_drop",
          line: "L01",
          hoursAgo: 18,
          durMin: 4,
        },
        {
          auxId: "COMP-DENAIR-DAH",
          auxName: "Denair DAH-110",
          incidentType: "pressure_drop",
          line: "L02",
          hoursAgo: 9,
          durMin: 3,
        },
        {
          auxId: "CHILL-ECEN",
          auxName: "ECEN BKL-10",
          incidentType: "temp_spike",
          line: "L02",
          hoursAgo: 2,
          durMin: 5,
        },
      ];

      for (const spec of correlationSpecs) {
        const ts = now - spec.hoursAgo * 3600_000;
        const affected = state.machines.filter((m) => m.line === spec.line);
        const affectedNames = affected.map((m) => m.shortName).join(" y ");
        const msg =
          spec.incidentType === "pressure_drop"
            ? `Presión baja histórica en ${spec.auxName}. Impacto detectado en ${affectedNames}.`
            : `Temperatura elevada histórica en ${spec.auxName}. ${affectedNames} presentó defectos de espesor.`;
        correlations.push({
          id: uid("cor"),
          timestamp: ts,
          auxiliaryId: spec.auxId,
          auxiliaryName: spec.auxName,
          incidentType: spec.incidentType,
          affectedMachines: affected.map((m) => m.id),
          affectedLine: spec.line,
          message: msg,
          endsAt: ts + spec.durMin * 60_000,
        });

        // Always inject out-of-tolerance reject spikes on affected machines
        // around the correlation window so the 24 h impact timeline shows
        // the auxiliary event lined up with a rejection cluster.
        for (const m of affected) {
          const p = getProduct(m.productSku);
          const nominal = p.nominalWeight;
          const low = p.toleranceLow;
          const high = p.toleranceHigh;
          const sigma = ((high - low) / 6) * 2.2;
          const spikeCount = 6;
          for (let i = 0; i < spikeCount; i++) {
            const value = normal(nominal, sigma);
            const inTolerance = value >= low && value <= high;
            measurements.push({
              id: uid("qm"),
              machineId: m.id,
              productSku: m.productSku,
              type: "peso",
              value,
              timestamp: ts + (i / spikeCount) * spec.durMin * 60_000,
              inTolerance,
            });
          }
        }
      }

      // Sort desc by time
      stops.sort((a, b) => b.startedAt - a.startedAt);
      measurements.sort((a, b) => b.timestamp - a.timestamp);
      correlations.sort((a, b) => b.timestamp - a.timestamp);

      // NOTE: machine counters (cyclesGoodShift / cyclesRejectedShift /
      // shiftStopSecondsAccum / shiftRunningSecondsAccum) were already seeded
      // in buildMachineFromSeed with per-machine values tuned to hit the
      // target OEE. We deliberately DO NOT overwrite them here so the
      // simulation ticker can add on top of the seeded baseline.
      set({
        stops: stops.slice(0, MAX_STOPS),
        measurements: measurements.slice(0, MAX_MEASUREMENTS),
        correlations: correlations.slice(0, MAX_CORRELATIONS),
        isSeeded: true,
      });
    },
  };
});

export { SHIFT_WINDOW_MS };

// Kick off the seed as soon as this module is loaded on the client so that the
// very first render already has stops, measurements and correlations. On the
// server we intentionally skip this so SSR emits an empty history (the client
// then hydrates with real data).
if (typeof window !== "undefined") {
  const s = useSimulationStore.getState();
  if (!s.isSeeded) s.seedHistory();
}
