"use client";

import { useEffect, useState } from "react";
import { Wind, Snowflake, AlertOctagon } from "lucide-react";
import { useSimulationStore } from "@/lib/simulation/store";
import { auxiliaryHealth } from "@/lib/simulation/auxiliaries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CompressorCard } from "@/components/servicios/CompressorCard";
import { ChillerCard } from "@/components/servicios/ChillerCard";
import { ImpactTimeline } from "@/components/servicios/ImpactTimeline";
import { cn } from "@/lib/utils";

export default function ServiciosPage() {
  const auxiliaries = useSimulationStore((s) => s.auxiliaries);
  const correlations = useSimulationStore((s) => s.correlations);
  const measurements = useSimulationStore((s) => s.measurements);
  const lastTick = useSimulationStore((s) => s.lastTickAt);

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const currentTs = lastTick || now;
  const compressors = auxiliaries.filter((a) => a.type === "compresor");
  const chillers = auxiliaries.filter((a) => a.type === "chiller");
  const health = auxiliaryHealth(auxiliaries);
  const activeCorrelations = correlations.filter((c) => c.endsAt >= currentTs - 60_000);

  return (
    <div className="p-6 space-y-4 max-w-[1600px] mx-auto">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Servicios auxiliares</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Aire comprimido y enfriamiento · monitoreo integrado con correlación a producción
          </p>
        </div>
      </div>

      {/* Active correlation banner */}
      {activeCorrelations.length > 0 && (
        <Card className="border-2 border-warn/50 bg-gradient-to-r from-warn/10 via-warn/5 to-transparent">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertOctagon className="h-5 w-5 text-warn shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-semibold text-warn text-sm">
                {activeCorrelations.length === 1
                  ? "Correlación activa detectada"
                  : `${activeCorrelations.length} correlaciones activas detectadas`}
              </div>
              <ul className="text-xs text-foreground mt-1 space-y-0.5">
                {activeCorrelations.slice(0, 3).map((c) => (
                  <li key={c.id}>· {c.message}</li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Section 1 — Compressors */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wind className="h-4 w-4" />
            Aire comprimido · {compressors.length} compresores
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {compressors.map((c) => (
              <CompressorCard key={c.id} aux={c} />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Health bar between sections */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium">Estado de servicios en tiempo real</div>
            <div
              className={cn(
                "text-lg font-bold",
                health >= 90 ? "text-good" : health >= 70 ? "text-warn" : "text-bad"
              )}
            >
              {health.toFixed(0)}%
            </div>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full transition-all",
                health >= 90 ? "bg-good" : health >= 70 ? "bg-warn" : "bg-bad"
              )}
              style={{ width: `${health}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
            <span>Crítico</span>
            <span>Alerta</span>
            <span>Nominal</span>
          </div>
        </CardContent>
      </Card>

      {/* Section 2 — Chillers */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Snowflake className="h-4 w-4" />
            Enfriamiento · {chillers.length} chillers
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {chillers.map((c) => (
              <ChillerCard key={c.id} aux={c} now={currentTs} />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Section 3 — Impact timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Impacto en producción — últimas 24 h</CardTitle>
        </CardHeader>
        <CardContent>
          <ImpactTimeline
            correlations={correlations}
            measurements={measurements}
            now={currentTs}
          />
        </CardContent>
      </Card>
    </div>
  );
}
