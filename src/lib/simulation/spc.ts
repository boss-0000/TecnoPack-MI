import type { QualityMeasurement } from "./types";

export interface SPCStats {
  n: number;
  mean: number;
  sigma: number;
  ucl: number;
  lcl: number;
  cp: number;
  cpk: number;
  ppm: number;
}

export function computeSPC(
  samples: number[],
  usl: number,
  lsl: number
): SPCStats {
  const n = samples.length;
  if (n < 2) {
    return { n, mean: 0, sigma: 0, ucl: 0, lcl: 0, cp: 0, cpk: 0, ppm: 0 };
  }
  const mean = samples.reduce((s, x) => s + x, 0) / n;
  const variance =
    samples.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1);
  const sigma = Math.sqrt(variance);
  const ucl = mean + 3 * sigma;
  const lcl = mean - 3 * sigma;
  const cp = sigma > 0 ? (usl - lsl) / (6 * sigma) : 0;
  const cpu = sigma > 0 ? (usl - mean) / (3 * sigma) : 0;
  const cpl = sigma > 0 ? (mean - lsl) / (3 * sigma) : 0;
  const cpk = Math.min(cpu, cpl);
  // PPM from normal distribution
  const ppmHigh = normalTailPPM((usl - mean) / sigma);
  const ppmLow = normalTailPPM((mean - lsl) / sigma);
  const ppm = ppmHigh + ppmLow;
  return { n, mean, sigma, ucl, lcl, cp, cpk, ppm };
}

// Approx. normal upper-tail probability × 1e6
function normalTailPPM(z: number): number {
  if (!isFinite(z)) return 0;
  if (z <= 0) return 5e5;
  // Abramowitz & Stegun approx.
  const t = 1 / (1 + 0.2316419 * z);
  const d = 0.3989422804 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (0.319381530 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return p * 1e6;
}

export type WERuleId = "rule1" | "rule2" | "rule3";

export interface WEViolation {
  ruleId: WERuleId;
  ruleName: string;
  sampleIndex: number;
  direction: "high" | "low";
  suggestedAction: string;
}

export function evaluateWERules(
  samples: number[],
  mean: number,
  sigma: number
): WEViolation[] {
  const violations: WEViolation[] = [];
  const u1 = mean + sigma;
  const l1 = mean - sigma;
  const u2 = mean + 2 * sigma;
  const l2 = mean - 2 * sigma;
  const u3 = mean + 3 * sigma;
  const l3 = mean - 3 * sigma;

  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    // Rule 1: single point beyond 3σ
    if (v > u3 || v < l3) {
      const direction: "high" | "low" = v > u3 ? "high" : "low";
      violations.push({
        ruleId: "rule1",
        ruleName: "Regla 1 · Punto fuera de 3σ",
        sampleIndex: i,
        direction,
        suggestedAction:
          direction === "high"
            ? "Revisar temperatura de horno de precalentamiento y presión de soplado"
            : "Inspeccionar molde por desgaste y verificar temperatura de horno",
      });
    }
    // Rule 2: 2 of 3 consecutive points beyond 2σ on the same side
    if (i >= 2) {
      const win = samples.slice(i - 2, i + 1);
      const highs = win.filter((x) => x > u2).length;
      const lows = win.filter((x) => x < l2).length;
      if (highs >= 2) {
        violations.push({
          ruleId: "rule2",
          ruleName: "Regla 2 · 2 de 3 sobre +2σ",
          sampleIndex: i,
          direction: "high",
          suggestedAction:
            "Ajustar tiempo de ciclo y verificar presión de soplado",
        });
      } else if (lows >= 2) {
        violations.push({
          ruleId: "rule2",
          ruleName: "Regla 2 · 2 de 3 bajo -2σ",
          sampleIndex: i,
          direction: "low",
          suggestedAction:
            "Verificar temperatura de horno y peso de preforma cargada",
        });
      }
    }
    // Rule 3: 7 consecutive points on same side of the center
    if (i >= 6) {
      const win = samples.slice(i - 6, i + 1);
      const highs = win.filter((x) => x > mean).length;
      const lows = win.filter((x) => x < mean).length;
      if (highs === 7) {
        violations.push({
          ruleId: "rule3",
          ruleName: "Regla 3 · 7 puntos consecutivos sobre la media",
          sampleIndex: i,
          direction: "high",
          suggestedAction:
            "Corrimiento del proceso hacia arriba. Recalibrar setpoint del molde",
        });
      } else if (lows === 7) {
        violations.push({
          ruleId: "rule3",
          ruleName: "Regla 3 · 7 puntos consecutivos bajo la media",
          sampleIndex: i,
          direction: "low",
          suggestedAction:
            "Corrimiento del proceso hacia abajo. Inspeccionar desgaste de molde o cambio de lote de resina",
        });
      }
    }
  }

  // Deduplicate: keep only latest violation per rule
  const latest = new Map<WERuleId, WEViolation>();
  for (const v of violations) latest.set(v.ruleId, v);
  return Array.from(latest.values());
}

export function pointColor(
  value: number,
  mean: number,
  sigma: number,
  usl: number,
  lsl: number
): "good" | "warn" | "bad" {
  if (value > usl || value < lsl) return "bad";
  if (value > mean + 3 * sigma || value < mean - 3 * sigma) return "warn";
  return "good";
}

export function filterMeasurements(
  measurements: QualityMeasurement[],
  productSku: string,
  machineId: string | "all",
  type: "peso" | "espesor"
): QualityMeasurement[] {
  return measurements
    .filter(
      (m) =>
        m.productSku === productSku &&
        m.type === type &&
        (machineId === "all" || m.machineId === machineId)
    )
    .sort((a, b) => a.timestamp - b.timestamp);
}
