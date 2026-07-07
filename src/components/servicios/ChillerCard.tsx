"use client";

import { useState } from "react";
import type { Auxiliary } from "@/lib/simulation/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { tempState } from "@/lib/simulation/auxiliaries";
import { useSimulationStore } from "@/lib/simulation/store";
import { cn, formatDuration } from "@/lib/utils";
import { Thermometer, Pencil } from "lucide-react";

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

export function ChillerCard({ aux, now }: { aux: Auxiliary; now: number }) {
  const recordManual = useSimulationStore((s) => s.recordManualChillerReading);
  const [modalOpen, setModalOpen] = useState(false);
  const [value, setValue] = useState("");

  const target = aux.targetTempC ?? 0;
  const currentTemp =
    aux.currentTempC ?? aux.lastManualReading?.value ?? target;
  const state = tempState(currentTemp, target);

  const handleSubmit = () => {
    const v = parseFloat(value);
    if (!isNaN(v)) {
      recordManual(aux.id, v);
      setValue("");
      setModalOpen(false);
    }
  };

  const isManual = aux.captureMode === "manual";

  return (
    <>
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
              <div className="font-semibold text-sm flex items-center gap-2">
                <Thermometer className="h-4 w-4 text-brand" />
                {aux.name}
              </div>
              <div className="text-xs text-muted-foreground">{aux.role}</div>
            </div>
            <div className="flex items-center gap-1 text-[10px]">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  aux.captureMode === "hmi"
                    ? "bg-good"
                    : "bg-warn"
                )}
              />
              {aux.captureMode === "hmi" ? "HMI" : "Manual"}
            </div>
          </div>

          {isManual ? (
            <div className="mt-3">
              <div className="text-xs text-muted-foreground">Última lectura manual</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className={cn("text-3xl font-bold", STATE_COLORS[state])}>
                  {aux.lastManualReading?.value.toFixed(1) ?? "—"}
                </span>
                <span className="text-sm text-muted-foreground">°C</span>
              </div>
              {aux.lastManualReading && (
                <div className="text-[11px] text-muted-foreground mt-1">
                  hace {formatDuration(now - aux.lastManualReading.timestamp)}
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full mt-3"
                onClick={() => setModalOpen(true)}
              >
                <Pencil className="h-3 w-3" />
                Registrar nueva lectura
              </Button>
            </div>
          ) : (
            <div className="mt-3">
              <div className="flex items-baseline gap-2">
                <span className={cn("text-4xl font-bold", STATE_COLORS[state])}>
                  {currentTemp.toFixed(1)}
                </span>
                <span className="text-sm text-muted-foreground">°C</span>
              </div>
              <div className="text-xs text-muted-foreground">
                Objetivo {target.toFixed(1)}°C
              </div>
              <div className="mt-3 relative h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn("absolute inset-y-0 transition-all", STATE_BG[state])}
                  style={{
                    left: 0,
                    width: `${Math.min(100, Math.max(10, ((currentTemp - (target - 2)) / 5) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {aux.hmiModel && (
            <div className="mt-3 pt-2 border-t border-border/60 font-mono text-[10px] text-muted-foreground">
              HMI {aux.hmiModel} · sirve {aux.servesLine}
            </div>
          )}
          {!aux.hmiModel && (
            <div className="mt-3 pt-2 border-t border-border/60 font-mono text-[10px] text-muted-foreground">
              Sin PLC · sirve {aux.servesLine}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar lectura manual</DialogTitle>
            <DialogDescription>{aux.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium block mb-2">
                Temperatura actual (°C)
              </label>
              <input
                type="number"
                step="0.1"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={target.toFixed(1)}
                className="w-full h-12 px-3 border-2 border-border rounded-lg text-lg font-mono focus:outline-none focus:border-brand"
                autoFocus
              />
              <div className="text-xs text-muted-foreground mt-2">
                Objetivo {target.toFixed(1)}°C
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                className="flex-1"
                disabled={value === "" || isNaN(parseFloat(value))}
                onClick={handleSubmit}
              >
                Guardar lectura
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
