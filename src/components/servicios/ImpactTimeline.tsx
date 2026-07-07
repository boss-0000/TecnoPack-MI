"use client";

import type { CorrelationEvent, QualityMeasurement } from "@/lib/simulation/types";
import { cn } from "@/lib/utils";

interface Props {
  correlations: CorrelationEvent[];
  measurements: QualityMeasurement[];
  now: number;
}

export function ImpactTimeline({ correlations, measurements, now }: Props) {
  const windowMs = 24 * 3600 * 1000;
  const start = now - windowMs;

  const auxEvents = correlations.filter((c) => c.timestamp >= start);
  const rejectionEvents = measurements.filter(
    (m) => !m.inTolerance && m.timestamp >= start
  );

  const posPct = (ts: number) => {
    const p = ((ts - start) / windowMs) * 100;
    return Math.max(0, Math.min(100, p));
  };

  // hour ticks
  const ticks: { pct: number; label: string }[] = [];
  for (let i = 0; i <= 24; i += 4) {
    const ts = start + i * 3600_000;
    const d = new Date(ts);
    ticks.push({
      pct: (i / 24) * 100,
      label: `${d.getHours().toString().padStart(2, "0")}:00`,
    });
  }

  return (
    <div>
      <div className="text-sm mb-3">
        <span className="font-medium">El sistema detecta patrones entre servicios auxiliares y calidad de producción.</span>{" "}
        <span className="text-muted-foreground">
          Cada evento correlacionado se registra automáticamente para Kaizen.
        </span>
      </div>

      <div className="space-y-3">
        <TimelineRow
          label="Eventos auxiliares"
          sublabel="caídas de presión, picos de temperatura"
          markers={auxEvents.map((e) => ({
            id: e.id,
            pct: posPct(e.timestamp),
            title: `${e.auxiliaryName} · ${e.incidentType === "pressure_drop" ? "presión baja" : "temperatura alta"}`,
          }))}
          markerColor="bg-warn"
        />
        <TimelineRow
          label="Rechazos en sopladoras"
          sublabel="muestras fuera de tolerancia"
          markers={rejectionEvents.map((m) => ({
            id: m.id,
            pct: posPct(m.timestamp),
            title: `${m.machineId} · ${m.type} ${m.value.toFixed(2)}`,
          }))}
          markerColor="bg-bad"
        />
      </div>

      <div className="relative h-4 mt-2">
        {ticks.map((t) => (
          <div
            key={t.pct}
            className="absolute text-[10px] text-muted-foreground -translate-x-1/2"
            style={{ left: `${t.pct}%` }}
          >
            {t.label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4 text-xs text-muted-foreground mt-6 pt-4 border-t border-border/60">
        <div>
          <span className="font-semibold text-foreground">{auxEvents.length}</span> eventos de auxiliares en 24 h
        </div>
        <div>
          <span className="font-semibold text-foreground">{rejectionEvents.length}</span> rechazos en 24 h
        </div>
      </div>
    </div>
  );
}

function TimelineRow({
  label,
  sublabel,
  markers,
  markerColor,
}: {
  label: string;
  sublabel: string;
  markers: { id: string; pct: number; title: string }[];
  markerColor: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <div className="text-sm font-medium">{label}</div>
        <div className="text-[10px] text-muted-foreground">{sublabel}</div>
      </div>
      <div className="relative h-8 bg-slate-50 border border-border rounded">
        {markers.map((m) => (
          <div
            key={m.id}
            title={m.title}
            className={cn(
              "absolute top-1 bottom-1 w-1 rounded-full opacity-80 hover:opacity-100 hover:w-1.5 transition-all cursor-pointer",
              markerColor
            )}
            style={{ left: `${m.pct}%` }}
          />
        ))}
      </div>
    </div>
  );
}
