"use client";

import { AlertTriangle, Wrench, RefreshCw, FlaskConical, Zap } from "lucide-react";
import type {
  CorrelationEvent,
  Machine,
  QualityMeasurement,
  StopEvent,
} from "@/lib/simulation/types";
import { cn, formatDuration } from "@/lib/utils";

interface Alert {
  id: string;
  timestamp: number;
  severity: "red" | "amber" | "blue" | "correlation";
  icon: "stop" | "wrench" | "mold" | "quality" | "correlation";
  machineId: string;
  message: string;
}

interface Props {
  machines: Machine[];
  stops: StopEvent[];
  measurements: QualityMeasurement[];
  correlations: CorrelationEvent[];
  now: number;
}

function shortLabel(machineId: string, machines: Machine[]): string {
  return machines.find((m) => m.id === machineId)?.shortName ?? machineId;
}

export function AlertsFeed({ machines, stops, measurements, correlations, now }: Props) {
  const alerts: Alert[] = [];

  // Active correlation alerts (highest priority)
  for (const c of correlations) {
    if (c.endsAt >= now - 60_000) {
      alerts.push({
        id: `cor-${c.id}`,
        timestamp: c.timestamp,
        severity: "correlation",
        icon: "correlation",
        machineId: c.auxiliaryId,
        message: c.message,
      });
    }
  }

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
        message: `${shortLabel(s.machineId, machines)} · paro >10 min: ${s.label}`,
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
        message: `${shortLabel(m.machineId, machines)} · muestra ${m.type} fuera de tolerancia: ${m.value.toFixed(2)}`,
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
        message: `${machine.shortName} · mantto preventivo próximo (${(pct * 100).toFixed(0)}% del intervalo)`,
      });
    }
  }

  // Mold changes
  for (const machine of machines) {
    if (machine.status === "cambio_molde") {
      alerts.push({
        id: `mold-${machine.id}`,
        timestamp: machine.lastStateChange,
        severity: "blue",
        icon: "mold",
        machineId: machine.id,
        message: `${machine.shortName} · cambio de molde en curso`,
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
                : a.icon === "correlation"
                  ? Zap
                  : FlaskConical;
        const color =
          a.severity === "red"
            ? "text-bad"
            : a.severity === "amber"
              ? "text-warn"
              : a.severity === "correlation"
                ? "text-warn"
                : "text-brand";
        const wrapperClass =
          a.severity === "correlation"
            ? "border-l-2 border-warn bg-gradient-to-r from-warn/10 to-transparent pl-2 py-2"
            : "py-2";
        return (
          <li key={a.id} className={cn("flex items-start gap-2 text-sm", wrapperClass)}>
            <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", color)} />
            <div className="flex-1 min-w-0">
              <div className="text-foreground text-xs leading-snug">
                {a.severity === "correlation" && (
                  <span className="font-semibold text-warn">Correlación · </span>
                )}
                {a.message}
              </div>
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
