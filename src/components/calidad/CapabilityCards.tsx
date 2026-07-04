"use client";

import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";

interface Props {
  cp: number;
  cpk: number;
  ppm: number;
  n: number;
}

function level(v: number): "good" | "warn" | "bad" {
  if (v < 1) return "bad";
  if (v < 1.33) return "warn";
  return "good";
}

function levelColor(l: "good" | "warn" | "bad"): string {
  return l === "good" ? "text-good" : l === "warn" ? "text-warn" : "text-bad";
}

function ppmLevel(v: number): "good" | "warn" | "bad" {
  if (v < 100) return "good";
  if (v < 6210) return "warn";
  return "bad";
}

export function CapabilityCards({ cp, cpk, ppm, n }: Props) {
  const cpL = level(cp);
  const cpkL = level(cpk);
  const ppmL = ppmLevel(ppm);
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Cp — Capacidad potencial
          </div>
          <div className={cn("text-4xl font-bold mt-1", levelColor(cpL))}>
            {cp.toFixed(2)}
          </div>
          <div className="text-xs text-muted-foreground mt-2 leading-snug">
            {cpL === "good"
              ? "Proceso capaz (≥ 1.33)"
              : cpL === "warn"
                ? "Capacidad marginal (1.00–1.33)"
                : "Proceso no capaz (< 1.00)"}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Cpk — Capacidad centrada
          </div>
          <div className={cn("text-4xl font-bold mt-1", levelColor(cpkL))}>
            {cpk.toFixed(2)}
          </div>
          <div className="text-xs text-muted-foreground mt-2 leading-snug">
            Considera desplazamiento del proceso vs. tolerancia
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Rechazo estimado
          </div>
          <div className={cn("text-4xl font-bold mt-1", levelColor(ppmL))}>
            {formatNumber(Math.round(ppm))}
          </div>
          <div className="text-xs text-muted-foreground mt-2 leading-snug">
            partes por millón · calculado sobre distribución normal · n = {n}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
