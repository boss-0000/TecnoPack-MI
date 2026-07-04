"use client";

import { AlertTriangle, Wrench, RefreshCw, FlaskConical } from "lucide-react";
import type { Machine, QualityMeasurement, StopEvent } from "@/lib/simulation/types";
import { cn, formatDuration } from "@/lib/utils";

interface Alert {
  id: string;
  timestamp: number;
  severity: "red" | "amber" | "blue";
  icon: "stop" | "wrench" | "mold" | "quality";
  machineId: string;
  message: string;
}

interface Props {
  machines: Machine[];
  stops: StopEvent[];
  measurements: QualityMeasurement[];
  now: number;
}

export function AlertsFeed({ machines, stops, measurements, now }: Props) {
  const alerts: Alert[] = [];

  // Long-running stops (>10 min)
  for (const s of stops) {
    const dur = s.endedAt ? s.durationMin : (now - s.startedAt) / 60_000;
    if (dur > 10) {
      alerts.push({
        id: `stop-${s.id}`,
        timestamp: s.startedAt,
        severity: "red",
        icon: "stop",
        machineId: s.machineId,
        message: `${s.machineId} · paro >10 min: ${s.label}`,
      });
    }
  }

  // Out-of-tolerance measurements
  for (const m of measurements.slice(0, 60)) {
    if (!m.inTolerance) {
      alerts.push({
        id: `qm-${m.id}`,
        timestamp: m.timestamp,
        severity: "red",
        icon: "quality",
        machineId: m.machineId,
        message: `${m.machineId} · muestra ${m.type} fuera de tolerancia: ${m.value.toFixed(2)}`,
      });
    }
  }

  // Maintenance approaching threshold
  for (const machine of machines) {
    const pct = machine.hoursSinceMaintenance / machine.maintenanceIntervalHours;
    if (pct >= 0.9) {
      alerts.push({
        id: `mnt-${machine.id}`,
        timestamp: now - 60_000,
        severity: "amber",
        icon: "wrench",
        machineId: machine.id,
        message: `${machine.id} · mantto preventivo próximo (${(pct * 100).toFixed(0)}% del intervalo)`,
      });
    }
  }

  // Mold changes and state resumes
  for (const machine of machines) {
    if (machine.status === "cambio_molde") {
      alerts.push({
        id: `mold-${machine.id}`,
        timestamp: machine.lastStateChange,
        severity: "blue",
        icon: "mold",
        machineId: machine.id,
        message: `${machine.id} · cambio de molde en curso`,
      });
    }
  }

  const sorted = alerts.sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);

  if (sorted.length === 0) {
    return (
      <div className="text-sm text-muted-foreground italic text-center py-6">
        Sin alertas activas.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {sorted.map((a) => {
        const Icon =
          a.icon === "stop"
            ? AlertTriangle
            : a.icon === "wrench"
              ? Wrench
              : a.icon === "mold"
                ? RefreshCw
                : FlaskConical;
        const color =
          a.severity === "red"
            ? "text-bad"
            : a.severity === "amber"
              ? "text-warn"
              : "text-brand";
        return (
          <li key={a.id} className="flex items-start gap-2 py-2 text-sm">
            <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", color)} />
            <div className="flex-1 min-w-0">
              <div className="text-foreground text-xs leading-snug">{a.message}</div>
              <div className="text-[10px] text-muted-foreground">
                hace {formatDuration(now - a.timestamp)}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
