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

const PRESSURE_DROP_THRESHOLD_BAR = 6.5;
const TEMP_SPIKE_DELTA_C = 2.0;

function initialShift(): ShiftInfo {
  const now = Date.now();
  const hour = new Date(now).getHours();
  const code: "T1" | "T2" | "T3" = hour < 14 ? "T1" : hour < 22 ? "T2" : "T3";
  const startHour = code === "T1" ? 6 : code === "T2" ? 14 : 22;
  const start = new Date();
  start.setHours(startHour, 0, 0, 0);
  const end = new Date(start);
  end.setHours(start.getHours() + 8);
  return {
    code,
    startTime: start.getTime(),
    endTime: end.getTime(),
    supervisor: SUPERVISORS[0],
  };
}

function buildMachineFromSeed(seed: (typeof MACHINE_SEEDS)[number], operator: string, shiftStart: number): Machine {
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
    cyclesGoodShift: 0,
    cyclesRejectedShift: 0,
    cumulativeHours: 4000 + Math.random() * 3000,
    lastStateChange: shiftStart,
    currentStopCause: null,
    currentStopEndsAt: null,
    shiftStartedAt: shiftStart,
    shiftStopSecondsAccum: 0,
    shiftRunningSecondsAccum: 0,
    maintenanceIntervalHours: 500,
    hoursSinceMaintenance: Math.random() * 460,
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
          ? seed.targetTempC + randRange(-0.5, 1.2)
          : undefined,
    lastManualReading:
      seed.captureMode === "manual" && seed.seedManualReadingC !== undefined
        ? { value: seed.seedManualReadingC, timestamp: Date.now() - 30 * 60_000 }
        : null,
    temperatureC: isCompressor ? randRange(55, 70) : randRange(15, 30),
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

      // --- Auxiliaries tick ---
      const linesUnderIncident = new Set<string>();

      for (let i = 0; i < newAuxiliaries.length; i++) {
        const a = { ...newAuxiliaries[i] };
        a.operatingHours += deltaSec / 3600;

        if (a.type === "compresor" && a.targetPressureBar !== undefined) {
          if (a.currentIncidentEndsAt && now < a.currentIncidentEndsAt) {
            // Ongoing pressure drop
            a.currentPressureBar = randRange(5.8, 6.4);
            a.status = "alerta";
            linesUnderIncident.add(a.servesLine);
          } else {
            if (a.currentIncidentEndsAt && now >= a.currentIncidentEndsAt) {
              // Incident ended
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
            a.temperatureC = a.type === "compresor" ? randRange(58, 68) : a.temperatureC;
            // Chance of triggering pressure drop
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
              a.currentTempC = (a.currentTempC ?? a.targetTempC) * 0.7 + (a.targetTempC + normal(0, 0.4)) * 0.3;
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
          const cyclesThisTick = (deltaSec / m.standardCycleSec) * m.cavities;
          const good = Math.max(
            0,
            cyclesThisTick > 1 ? Math.round(cyclesThisTick * (1 - rejectRate)) : 0
          );
          const bad = cyclesThisTick > 1 ? Math.round(cyclesThisTick * rejectRate) : 0;
          m.cyclesGoodShift += good;
          m.cyclesRejectedShift += bad;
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

          const qProb = 0.003 * (deltaMs / 500);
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
      const fourHoursAgo = now - 4 * 3600 * 1000;
      const twentyFourAgo = now - 24 * 3600 * 1000;
      const stops: StopEvent[] = [];
      const measurements: QualityMeasurement[] = [];
      const correlations: CorrelationEvent[] = [];

      for (const m of state.machines) {
        if (!m.line) continue;
        const p = getProduct(m.productSku);
        const stopCount = randInt(12, 22);
        for (let i = 0; i < stopCount; i++) {
          const family = pickWeighted(STOP_FAMILY_WEIGHTS);
          const cause = pickStopCauseByFamily(family);
          const started = fourHoursAgo + Math.random() * (4 * 3600 * 1000);
          const dur = randRange(2, 25);
          stops.push({
            id: uid("stop"),
            machineId: m.id,
            family: cause.family,
            code: cause.code,
            label: cause.label,
            startedAt: started,
            endedAt: started + dur * 60_000,
            durationMin: dur,
          });
        }
        const measCount = randInt(60, 90);
        for (let i = 0; i < measCount; i++) {
          const isWeight = Math.random() < 0.7;
          const nominal = isWeight ? p.nominalWeight : p.nominalThickness;
          const low = isWeight ? p.toleranceLow : p.thicknessLow;
          const high = isWeight ? p.toleranceHigh : p.thicknessHigh;
          const sigma = ((high - low) / 6) * 1.15;
          const value = normal(nominal, sigma);
          const inTolerance = value >= low && value <= high;
          measurements.push({
            id: uid("qm"),
            machineId: m.id,
            productSku: m.productSku,
            type: isWeight ? "peso" : "espesor",
            value,
            timestamp: fourHoursAgo + Math.random() * (4 * 3600 * 1000),
            inTolerance,
          });
        }
      }

      // Seed correlations over last 24h for the impact timeline
      for (const a of state.auxiliaries) {
        if (a.type === "compresor") {
          const count = randInt(2, 4);
          for (let i = 0; i < count; i++) {
            const ts = twentyFourAgo + Math.random() * (24 * 3600 * 1000);
            const affected = state.machines.filter((m) => m.line === a.servesLine);
            correlations.push({
              id: uid("cor"),
              timestamp: ts,
              auxiliaryId: a.id,
              auxiliaryName: a.shortName,
              incidentType: "pressure_drop",
              affectedMachines: affected.map((m) => m.id),
              affectedLine: a.servesLine,
              message: `Presión baja histórica en ${a.shortName}`,
              endsAt: ts + randRange(2, 5) * 60_000,
            });
          }
        } else if (a.type === "chiller" && a.captureMode !== "manual") {
          const count = randInt(1, 2);
          for (let i = 0; i < count; i++) {
            const ts = twentyFourAgo + Math.random() * (24 * 3600 * 1000);
            const affected = state.machines.filter((m) => m.line === a.servesLine);
            correlations.push({
              id: uid("cor"),
              timestamp: ts,
              auxiliaryId: a.id,
              auxiliaryName: a.shortName,
              incidentType: "temp_spike",
              affectedMachines: affected.map((m) => m.id),
              affectedLine: a.servesLine,
              message: `Temperatura elevada histórica en ${a.shortName}`,
              endsAt: ts + randRange(3, 6) * 60_000,
            });
          }
        }
      }

      stops.sort((a, b) => b.startedAt - a.startedAt);
      measurements.sort((a, b) => b.timestamp - a.timestamp);
      correlations.sort((a, b) => b.timestamp - a.timestamp);

      const machines = state.machines.map((m) => {
        if (!m.line) return m;
        const elapsedSec = (now - state.shift.startTime) / 1000;
        const stopSec = stops
          .filter((s) => s.machineId === m.id && s.startedAt >= state.shift.startTime)
          .reduce((sum, s) => sum + s.durationMin * 60, 0);
        const runningSec = Math.max(0, elapsedSec - stopSec);
        const cyclesTheoretical = (runningSec / m.standardCycleSec) * m.cavities;
        const good = Math.floor(cyclesTheoretical * 0.94);
        const bad = Math.floor(cyclesTheoretical * 0.04);
        return {
          ...m,
          shiftStopSecondsAccum: stopSec,
          shiftRunningSecondsAccum: runningSec,
          cyclesGoodShift: good,
          cyclesRejectedShift: bad,
        };
      });

      set({
        stops: stops.slice(0, MAX_STOPS),
        measurements: measurements.slice(0, MAX_MEASUREMENTS),
        correlations: correlations.slice(0, MAX_CORRELATIONS),
        machines,
        isSeeded: true,
      });
    },
  };
});

// Exported constants for use in helpers
export { PRESSURE_DROP_THRESHOLD_BAR, TEMP_SPIKE_DELTA_C };
