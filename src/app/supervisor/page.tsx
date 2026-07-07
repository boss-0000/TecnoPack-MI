"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Wind, ArrowRight } from "lucide-react";
import { useSimulationStore } from "@/lib/simulation/store";
import { plantOEE, paretoStops, oeeTrendByLine } from "@/lib/simulation/oee";
import { auxiliaryHealth } from "@/lib/simulation/auxiliaries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KPICards } from "@/components/supervisor/KPICards";
import { MachineTable } from "@/components/supervisor/MachineTable";
import { ParetoChart } from "@/components/supervisor/ParetoChart";
import { OEEByLine } from "@/components/supervisor/OEEByLine";
import { AlertsFeed } from "@/components/supervisor/AlertsFeed";
import { OEETrend } from "@/components/supervisor/OEETrend";
import { cn } from "@/lib/utils";

export default function SupervisorPage() {
  const machines = useSimulationStore((s) => s.machines);
  const stops = useSimulationStore((s) => s.stops);
  const measurements = useSimulationStore((s) => s.measurements);
  const correlations = useSimulationStore((s) => s.correlations);
  const auxiliaries = useSimulationStore((s) => s.auxiliaries);
  const shift = useSimulationStore((s) => s.shift);
  const lastTick = useSimulationStore((s) => s.lastTickAt);

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(id);
  }, []);

  const currentTs = lastTick || now;

  const plant = useMemo(
    () => plantOEE(machines, shift, currentTs),
    [machines, shift, currentTs]
  );

  const pareto = useMemo(
    () => paretoStops(stops, shift.startTime),
    [stops, shift.startTime]
  );

  const trendBuckets = useMemo(() => {
    const end = currentTs;
    const start = end - 4 * 3600 * 1000;
    return oeeTrendByLine(machines, stops, start, end, 10);
  }, [machines, stops, currentTs]);

  const health = auxiliaryHealth(auxiliaries);
  const activeCorrelations = correlations.filter((c) => c.endsAt >= currentTs - 60_000).length;

  const oeePrev = Math.max(0, plant.oee - 2.3);
  const dispPrev = Math.max(0, plant.disponibilidad - 1.8);
  const goodPrev = Math.round(plant.goodCycles * 0.94);
  const rejectedPrev = Math.round(plant.rejectedCycles * 1.15);

  return (
    <div className="p-6 space-y-4 max-w-[1600px] mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dashboard Supervisor</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Turno {shift.code} · {shift.supervisor} · {plant.activeMachines} sopladoras activas
          </p>
        </div>
        <Link href="/servicios" className="block">
          <Card
            className={cn(
              "hover:border-brand transition-colors cursor-pointer",
              activeCorrelations > 0 && "border-warn/50 bg-warn/5"
            )}
          >
            <CardContent className="p-3 flex items-center gap-3 min-w-[280px]">
              <div
                className={cn(
                  "h-10 w-10 rounded-lg flex items-center justify-center shrink-0",
                  activeCorrelations > 0 ? "bg-warn/15" : "bg-brand/10"
                )}
              >
                <Wind
                  className={cn(
                    "h-5 w-5",
                    activeCorrelations > 0 ? "text-warn" : "text-brand"
                  )}
                />
              </div>
              <div className="flex-1">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Servicios auxiliares
                </div>
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      "text-xl font-bold",
                      health >= 90 ? "text-good" : health >= 70 ? "text-warn" : "text-bad"
                    )}
                  >
                    {health.toFixed(0)}%
                  </span>
                  {activeCorrelations > 0 && (
                    <span className="text-xs text-warn font-medium">
                      · {activeCorrelations} correlación activa
                    </span>
                  )}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Zone 1 — KPI top strip */}
      <KPICards
        oee={plant.oee}
        disponibilidad={plant.disponibilidad}
        good={plant.goodCycles}
        rejected={plant.rejectedCycles}
        oeePrev={oeePrev}
        disponibilidadPrev={dispPrev}
        goodPrev={goodPrev}
        rejectedPrev={rejectedPrev}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Zone 2 — Left column 2/3 */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Estado de sopladoras</CardTitle>
            </CardHeader>
            <CardContent>
              <MachineTable machines={machines} shift={shift} now={currentTs} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Pareto de paradas — turno actual</CardTitle>
            </CardHeader>
            <CardContent>
              <ParetoChart data={pareto} />
            </CardContent>
          </Card>
        </div>

        {/* Zone 3 — Right column 1/3 */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>OEE por línea</CardTitle>
            </CardHeader>
            <CardContent>
              <OEEByLine machines={machines} shift={shift} now={currentTs} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Últimas alertas</CardTitle>
            </CardHeader>
            <CardContent>
              <AlertsFeed
                machines={machines}
                stops={stops}
                measurements={measurements}
                correlations={correlations}
                now={currentTs}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Zone 4 — Bottom strip */}
      <Card>
        <CardHeader>
          <CardTitle>Tendencia de OEE — últimas 4 horas</CardTitle>
        </CardHeader>
        <CardContent>
          <OEETrend buckets={trendBuckets} />
        </CardContent>
      </Card>
    </div>
  );
}
