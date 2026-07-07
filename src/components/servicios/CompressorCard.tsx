"use client";

import type { Auxiliary } from "@/lib/simulation/types";
import { Card, CardContent } from "@/components/ui/card";
import { pressureState } from "@/lib/simulation/auxiliaries";
import { cn, formatNumber } from "@/lib/utils";

const STATE_COLORS = {
  good: "text-good",
  warn: "text-warn",
  bad: "text-bad",
};

const STATE_BG = {
  good: "bg-good",
  warn: "bg-warn",
  bad: "bg-bad",
};

export function CompressorCard({ aux }: { aux: Auxiliary }) {
  const current = aux.currentPressureBar ?? 0;
  const target = aux.targetPressureBar ?? 0;
  const state = pressureState(current, target);
  const min = target - 1.5;
  const max = target + 1.0;
  const barPct = Math.max(0, Math.min(100, ((current - min) / (max - min)) * 100));

  return (
    <Card
      className={cn(
        state !== "good" && "border-2",
        state === "warn" && "border-warn/50",
        state === "bad" && "border-bad/50 bg-bad/5"
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-2">
          <div>
            <div className="font-semibold text-sm">{aux.name}</div>
            <div className="text-xs text-muted-foreground">{aux.role}</div>
          </div>
          <div className="flex items-center gap-1 text-[10px]">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                aux.plcIntegrated ? "bg-good" : "bg-warn"
              )}
            />
            {aux.plcIntegrated ? "Integrado" : "Manual"}
          </div>
        </div>

        <div className="flex items-baseline gap-2 mt-3">
          <span className={cn("text-4xl font-bold", STATE_COLORS[state])}>
            {current.toFixed(1)}
          </span>
          <span className="text-sm text-muted-foreground">bar</span>
        </div>
        <div className="text-xs text-muted-foreground">
          Objetivo {target.toFixed(1)} bar
        </div>

        <div className="mt-3 relative h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={cn("absolute inset-y-0 transition-all", STATE_BG[state])}
            style={{ left: 0, width: `${barPct}%` }}
          />
          <div
            className="absolute top-0 h-full w-0.5 bg-slate-700"
            style={{ left: `${((target - min) / (max - min)) * 100}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
          <div>
            <div className="text-muted-foreground">Temperatura</div>
            <div className="font-semibold">{aux.temperatureC.toFixed(0)}°C</div>
          </div>
          <div>
            <div className="text-muted-foreground">Horas operación</div>
            <div className="font-semibold">{formatNumber(Math.round(aux.operatingHours))}</div>
          </div>
        </div>

        {aux.hmiModel && (
          <div className="mt-3 pt-2 border-t border-border/60 font-mono text-[10px] text-muted-foreground">
            HMI {aux.hmiModel} · sirve {aux.servesLine}
          </div>
        )}
        {aux.plcModel && !aux.hmiModel && (
          <div className="mt-3 pt-2 border-t border-border/60 font-mono text-[10px] text-muted-foreground">
            PLC {aux.plcModel} · sirve {aux.servesLine}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
