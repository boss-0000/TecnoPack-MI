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
  QualityMeasurement,
  ShiftInfo,
  StopCause,
  StopEvent,
} from "./types";

const MAX_STOPS = 400;
const MAX_MEASUREMENTS = 800;
const MAX_EVENTS = 200;
const MAX_CORRELATIONS = 40;

// Current shift is treated as if it started 3 hours ago
const SHIFT_WINDOW_MS = 3 * 3600 * 1000;
// Trend charts need 4 hours of context
const TREND_WINDOW_MS = 4 * 3600 * 1000;

// Hardcoded per-machine target state for the current shift so that the first
// paint (SSR + hydration) already shows realistic OEE and cycle counters.
// Values are tuned so displayed OEE lands on the target listed below.
interface MachineTarget {
  goodCycles: number;
  rejectedCycles: number;
  shiftStopSec: number;
  targetOEE: number;
}

// OEE simplifies to good_cycles × cycle_sec / (planned_sec × cavities) × 100,
// so good_cycles is derived directly from the target OEE. Stop time is chosen
// so that Disponibilidad / Rendimiento / Calidad each land in the 89-95% band
// (realistic breakdown that multiplies to the target OEE).
const MACHINE_TARGETS: Record<string, MachineTarget> = {
  // 78% OEE, 6.5s cycle, 4 cavities, 3h shift
  "SOP-SERVO-08": { goodCycles: 5184, rejectedCycles: 273, shiftStopSec: 1200, targetOEE: 78 },
  // 72% OEE, 6.0s cycle, 4 cavities
  "SOP-JSD": { goodCycles: 5184, rejectedCycles: 273, shiftStopSec: 1900, targetOEE: 72 },
  // 82% OEE, 5.5s cycle, 6 cavities
  "SOP-K6": { goodCycles: 9660, rejectedCycles: 509, shiftStopSec: 700, targetOEE: 82 },
  // 68% OEE, 8.0s cycle, 6 cavities
  "SOP-YCO-2L": { goodCycles: 5508, rejectedCycles: 290, shiftStopSec: 2400, targetOEE: 68 },
};

function initialShift(): ShiftInfo {
  const now = Date.now();
  const hour = new Date(now).getHours();
  const code: "T1" | "T2" | "T3" = hour < 6 ? "T3" : hour < 14 ? "T1" : hour < 22 ? "T2" : "T3";
  // The demo treats the current shift as if it started 3h before real time
  return {
    code,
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
    targetOEE: 75,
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
  };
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
  const shift = initialShift();
  const machines: Machine[] = MACHINE_SEEDS.map((seed, i) =>
    buildMachineFromSeed(seed, OPERATORS[i % OPERATORS.length], shift.startTime)
  );
  // Push SOP-JSD close to maintenance threshold for demo alerts
  const jsd = machines.find((m) => m.id === "SOP-JSD");
  if (jsd) jsd.hoursSinceMaintenance = 460;

  const auxiliaries: Auxiliary[] = AUXILIARY_SEEDS.map(buildAuxiliaryFromSeed);

  return {
    shift,
    machines,
    auxiliaries,
    stops: [],
    measurements: [],
    events: [],
    correlations: [],
    activeLines: ["L01", "L02"],
    lastTickAt: Date.now(),
    isSeeded: false,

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
