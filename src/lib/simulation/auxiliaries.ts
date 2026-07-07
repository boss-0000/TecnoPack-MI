import type { Auxiliary } from "./types";

export function pressureState(current: number, target: number): "good" | "warn" | "bad" {
  const delta = Math.abs(current - target);
  if (delta <= 0.3) return "good";
  if (delta <= 0.7) return "warn";
  return "bad";
}

export function tempState(current: number, target: number): "good" | "warn" | "bad" {
  const delta = current - target;
  if (delta <= 1.0) return "good";
  if (delta <= 2.0) return "warn";
  return "bad";
}

export function auxiliaryHealth(auxiliaries: Auxiliary[]): number {
  if (auxiliaries.length === 0) return 100;
  let score = 100;
  for (const a of auxiliaries) {
    if (a.type === "compresor" && a.targetPressureBar && a.currentPressureBar !== undefined) {
      const s = pressureState(a.currentPressureBar, a.targetPressureBar);
      if (s === "warn") score -= 5;
      else if (s === "bad") score -= 15;
    }
    if (a.type === "chiller" && a.targetTempC !== undefined) {
      const currentTemp =
        a.currentTempC ?? a.lastManualReading?.value ?? a.targetTempC;
      const s = tempState(currentTemp, a.targetTempC);
      if (s === "warn") score -= 5;
      else if (s === "bad") score -= 15;
    }
  }
  return Math.max(0, score);
}
