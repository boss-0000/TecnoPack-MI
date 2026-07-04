"use client";

import { create } from "zustand";
import {
  PRODUCTS,
  STOP_CAUSES,
  STOP_FAMILY_WEIGHTS,
  OPERATORS,
  SUPERVISORS,
  getProduct,
} from "./catalog";
import { normal, pickWeighted, randInt, randRange, uid } from "./rng";
import type {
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

function buildMachine(id: string, line: string | null, productSku: string, operator: string, shiftStart: number): Machine {
  const product = getProduct(productSku);
  return {
    id,
    name: `Sopladora ${id}`,
    status: line ? "produciendo" : "detenida",
    line,
    productSku,
    standardCycleSec: product.standardCycleSec,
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
  };
}

interface SimState {
  shift: ShiftInfo;
  machines: Machine[];
  stops: StopEvent[];
  measurements: QualityMeasurement[];
  events: EventLog[];
  activeLines: string[];
  lastTickAt: number;
  isSeeded: boolean;

  tick: (deltaMs: number) => void;
  startStop: (machineId: string, cause: StopCause) => void;
  resumeMachine: (machineId: string) => void;
  addMeasurement: (machineId: string, type: "peso" | "espesor", value: number) => void;
  startMoldChange: (machineId: string) => void;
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
  const machines: Machine[] = [
    buildMachine("M01", "L01", "ENV-500", OPERATORS[0], shift.startTime),
    buildMachine("M02", "L01", "ENV-1000", OPERATORS[1], shift.startTime),
    buildMachine("M03", "L02", "ENV-2500", OPERATORS[2], shift.startTime),
    buildMachine("M04", "L02", "ENV-350", OPERATORS[3], shift.startTime),
    buildMachine("M05", null, "ENV-500", OPERATORS[4], shift.startTime),
  ];
  // M02 close to preventive maintenance threshold for demo alerts
  machines[1].hoursSinceMaintenance = 460;

  return {
    shift,
    machines,
    stops: [],
    measurements: [],
    events: [],
    activeLines: ["L01", "L02"],
    lastTickAt: Date.now(),
    isSeeded: false,

    setLastTick: (t) => set({ lastTickAt: t }),

    tick: (deltaMs) => {
      const now = Date.now();
      const state = get();
      const newMachines = [...state.machines];
      let newStops = state.stops;
      let newMeasurements = state.measurements;
      let newEvents = state.events;

      const deltaSec = deltaMs / 1000;

      for (let i = 0; i < newMachines.length; i++) {
        const m = { ...newMachines[i] };

        if (m.status === "produciendo") {
          m.shiftRunningSecondsAccum += deltaSec;
          const cyclesThisTick = deltaSec / m.standardCycleSec;
          const good = Math.floor(cyclesThisTick * (Math.random() < 0.96 ? 1 : 0.95));
          const bad = cyclesThisTick - good > 0 && Math.random() < 0.04 ? 1 : 0;
          m.cyclesGoodShift += Math.max(good, cyclesThisTick > 1 ? Math.round(cyclesThisTick * 0.96) : 0);
          m.cyclesRejectedShift += bad;
          m.cumulativeHours += deltaSec / 3600;
          m.hoursSinceMaintenance += deltaSec / 3600;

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
            newEvents = pushCapped(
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
            const sigma = (high - low) / 6 * 1.15;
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
              newEvents = pushCapped(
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
            newEvents = pushCapped(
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
            newEvents = pushCapped(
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
        stops: newStops,
        measurements: newMeasurements,
        events: newEvents,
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

    seedHistory: () => {
      const state = get();
      if (state.isSeeded) return;
      const now = Date.now();
      const fourHoursAgo = now - 4 * 3600 * 1000;
      const stops: StopEvent[] = [];
      const measurements: QualityMeasurement[] = [];

      for (const m of state.machines) {
        if (!m.line) continue;
        const p = getProduct(m.productSku);
        // ~15-25 stops per machine over 4h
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
        // ~60-90 measurements per machine over 4h
        const measCount = randInt(60, 90);
        for (let i = 0; i < measCount; i++) {
          const isWeight = Math.random() < 0.7;
          const nominal = isWeight ? p.nominalWeight : p.nominalThickness;
          const low = isWeight ? p.toleranceLow : p.thicknessLow;
          const high = isWeight ? p.toleranceHigh : p.thicknessHigh;
          const sigma = (high - low) / 6 * 1.15;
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

      // Sort desc by time then trim
      stops.sort((a, b) => b.startedAt - a.startedAt);
      measurements.sort((a, b) => b.timestamp - a.timestamp);

      // Seed shift-so-far counters
      const machines = state.machines.map((m) => {
        if (!m.line) return m;
        const elapsedSec = (now - state.shift.startTime) / 1000;
        const stopSec = stops
          .filter((s) => s.machineId === m.id && s.startedAt >= state.shift.startTime)
          .reduce((sum, s) => sum + s.durationMin * 60, 0);
        const runningSec = Math.max(0, elapsedSec - stopSec);
        const cyclesTheoretical = runningSec / m.standardCycleSec;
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
        machines,
        isSeeded: true,
      });
    },
  };
});
