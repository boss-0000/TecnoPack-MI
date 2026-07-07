import type { Machine, ShiftInfo, StopEvent } from "./types";

export interface OEEBreakdown {
  disponibilidad: number;
  rendimiento: number;
  calidad: number;
  oee: number;
  plannedSec: number;
  stopSec: number;
  runningSec: number;
  goodCycles: number;
  totalCycles: number;
  rejectedCycles: number;
}

export function computeOEE(machine: Machine, shift: ShiftInfo, now: number): OEEBreakdown {
  const plannedSec = Math.max(1, (now - shift.startTime) / 1000);
  const stopSec = machine.shiftStopSecondsAccum;
  const runningSec = Math.max(0, plannedSec - stopSec);
  const goodCycles = machine.cyclesGoodShift;
  const rejectedCycles = machine.cyclesRejectedShift;
  const totalCycles = goodCycles + rejectedCycles;

  const disponibilidad = plannedSec > 0 ? (runningSec / plannedSec) * 100 : 0;
  const theoreticalUnits = (runningSec / machine.standardCycleSec) * (machine.cavities || 1);
  const rendimiento =
    theoreticalUnits > 0 ? Math.min(100, (totalCycles / theoreticalUnits) * 100) : 0;
  const calidad = totalCycles > 0 ? (goodCycles / totalCycles) * 100 : 100;
  const oee = (disponibilidad * rendimiento * calidad) / 10000;

  return {
    disponibilidad,
    rendimiento,
    calidad,
    oee,
    plannedSec,
    stopSec,
    runningSec,
    goodCycles,
    totalCycles,
    rejectedCycles,
  };
}

export function oeeColor(value: number): "good" | "warn" | "bad" {
  if (value >= 75) return "good";
  if (value >= 60) return "warn";
  return "bad";
}

export function oeeColorClass(value: number): string {
  const c = oeeColor(value);
  if (c === "good") return "text-good";
  if (c === "warn") return "text-warn";
  return "text-bad";
}

export function oeeBgClass(value: number): string {
  const c = oeeColor(value);
  if (c === "good") return "bg-good";
  if (c === "warn") return "bg-warn";
  return "bg-bad";
}

export function plantOEE(
  machines: Machine[],
  shift: ShiftInfo,
  now: number
): OEEBreakdown & { activeMachines: number } {
  const active = machines.filter((m) => m.line !== null);
  if (active.length === 0) {
    return {
      disponibilidad: 0,
      rendimiento: 0,
      calidad: 0,
      oee: 0,
      plannedSec: 0,
      stopSec: 0,
      runningSec: 0,
      goodCycles: 0,
      totalCycles: 0,
      rejectedCycles: 0,
      activeMachines: 0,
    };
  }
  const breakdowns = active.map((m) => computeOEE(m, shift, now));
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
  const disponibilidad = avg(breakdowns.map((b) => b.disponibilidad));
  const rendimiento = avg(breakdowns.map((b) => b.rendimiento));
  const calidad = avg(breakdowns.map((b) => b.calidad));
  return {
    disponibilidad,
    rendimiento,
    calidad,
    oee: (disponibilidad * rendimiento * calidad) / 10000,
    plannedSec: sum(breakdowns.map((b) => b.plannedSec)),
    stopSec: sum(breakdowns.map((b) => b.stopSec)),
    runningSec: sum(breakdowns.map((b) => b.runningSec)),
    goodCycles: sum(breakdowns.map((b) => b.goodCycles)),
    totalCycles: sum(breakdowns.map((b) => b.totalCycles)),
    rejectedCycles: sum(breakdowns.map((b) => b.rejectedCycles)),
    activeMachines: active.length,
  };
}

export interface OEEBucket {
  bucketStart: number;
  label: string;
  oeeByLine: Record<string, number>;
}

export function oeeTrendByLine(
  machines: Machine[],
  stops: StopEvent[],
  windowStart: number,
  windowEnd: number,
  bucketMinutes: number = 10
): OEEBucket[] {
  const buckets: OEEBucket[] = [];
  const bucketMs = bucketMinutes * 60_000;
  const machinesByLine = new Map<string, Machine[]>();
  for (const m of machines) {
    if (!m.line) continue;
    const arr = machinesByLine.get(m.line) ?? [];
    arr.push(m);
    machinesByLine.set(m.line, arr);
  }
  const lines = Array.from(machinesByLine.keys()).sort();

  for (let t = windowStart; t < windowEnd; t += bucketMs) {
    const bStart = t;
    const bEnd = t + bucketMs;
    const oeeByLine: Record<string, number> = {};
    for (const line of lines) {
      const linMachines = machinesByLine.get(line) ?? [];
      const oeeVals: number[] = [];
      for (const m of linMachines) {
        const stopSec = stops
          .filter(
            (s) =>
              s.machineId === m.id &&
              s.startedAt < bEnd &&
              (s.endedAt ?? bEnd) > bStart
          )
          .reduce((sum, s) => {
            const start = Math.max(s.startedAt, bStart);
            const end = Math.min(s.endedAt ?? bEnd, bEnd);
            return sum + Math.max(0, (end - start) / 1000);
          }, 0);
        const plannedSec = (bEnd - bStart) / 1000;
        const runningSec = Math.max(0, plannedSec - stopSec);
        const disponibilidad = (runningSec / plannedSec) * 100;
        // Assume nominal 92% rendimiento and 96% calidad for historical bucket
        const oee = (disponibilidad * 92 * 96) / 10000;
        oeeVals.push(oee);
      }
      oeeByLine[line] =
        oeeVals.length > 0 ? oeeVals.reduce((a, b) => a + b, 0) / oeeVals.length : 0;
    }
    const d = new Date(bStart);
    const label = `${d.getHours().toString().padStart(2, "0")}:${d
      .getMinutes()
      .toString()
      .padStart(2, "0")}`;
    buckets.push({ bucketStart: bStart, label, oeeByLine });
  }
  return buckets;
}

export function paretoStops(stops: StopEvent[], sinceMs: number) {
  const filtered = stops.filter((s) => s.startedAt >= sinceMs);
  const map = new Map<string, { label: string; minutes: number; count: number }>();
  for (const s of filtered) {
    const key = s.label;
    const dur = s.endedAt ? s.durationMin : (Date.now() - s.startedAt) / 60_000;
    const prev = map.get(key) ?? { label: key, minutes: 0, count: 0 };
    map.set(key, { label: key, minutes: prev.minutes + dur, count: prev.count + 1 });
  }
  const arr = Array.from(map.values()).sort((a, b) => b.minutes - a.minutes);
  const total = arr.reduce((s, x) => s + x.minutes, 0);
  let cum = 0;
  return arr.map((x) => {
    cum += x.minutes;
    return { ...x, cumulativePct: total > 0 ? (cum / total) * 100 : 0 };
  });
}
