"use client";

import Link from "next/link";
import { Factory, LineChart, FlaskConical, Settings, Wind, ArrowRight } from "lucide-react";
import { useSimulationStore } from "@/lib/simulation/store";
import { plantOEE, oeeColorClass } from "@/lib/simulation/oee";
import { Card, CardContent } from "@/components/ui/card";
import { formatNumber } from "@/lib/utils";

const SECTIONS = [
  {
    href: "/operario",
    label: "Operario",
    desc: "Captura en línea, OEE en vivo, registro de paradas y calidad",
    icon: Factory,
  },
  {
    href: "/supervisor",
    label: "Supervisor",
    desc: "Panorama de planta, Pareto de paradas, tendencias de turno",
    icon: LineChart,
  },
  {
    href: "/calidad",
    label: "Calidad",
    desc: "Cartas de control SPC, capacidad de proceso Cp/Cpk",
    icon: FlaskConical,
  },
  {
    href: "/servicios",
    label: "Servicios auxiliares",
    desc: "Compresores y chillers · correlación con calidad de sopladoras",
    icon: Wind,
  },
  {
    href: "/configuracion",
    label: "Configuración",
    desc: "Sopladoras, PLCs, productos, causas de paro, parámetros",
    icon: Settings,
  },
];

export default function HomePage() {
  const machines = useSimulationStore((s) => s.machines);
  const shift = useSimulationStore((s) => s.shift);
  const lastTick = useSimulationStore((s) => s.lastTickAt);
  const plant = plantOEE(machines, shift, lastTick || Date.now());
  const active = machines.filter((m) => m.line !== null).length;
  const producing = machines.filter((m) => m.status === "produciendo").length;

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Sistema Inteligente de Manufactura
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Tecnopack de México · Soplado de envases PET · 4 sopladoras · 4 compresores · 3 chillers
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <Link key={s.href} href={s.href}>
              <Card className="hover:border-brand transition-colors group cursor-pointer h-full">
                <CardContent className="p-6 flex items-start gap-4">
                  <div className="h-12 w-12 rounded-lg bg-brand/10 flex items-center justify-center shrink-0">
                    <Icon className="h-6 w-6 text-brand" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold text-base">{s.label}</h2>
                      <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-brand transition-colors" />
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">{s.desc}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Turno</div>
              <div className="text-lg font-semibold">{shift.code}</div>
              <div className="text-xs text-muted-foreground">{shift.supervisor}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Máquinas activas</div>
              <div className="text-lg font-semibold">{producing} / {active}</div>
              <div className="text-xs text-muted-foreground">produciendo ahora</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">OEE planta</div>
              <div className={`text-lg font-semibold ${oeeColorClass(plant.oee)}`}>
                {plant.oee.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground">
                D {plant.disponibilidad.toFixed(0)}% · R {plant.rendimiento.toFixed(0)}% · C {plant.calidad.toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Producción turno</div>
              <div className="text-lg font-semibold">{formatNumber(plant.goodCycles)}</div>
              <div className="text-xs text-muted-foreground">unidades buenas</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="text-[11px] text-muted-foreground mt-8 text-center">
        Prototipo MVP con datos simulados. En producción cada valor se calcula sobre datos reales capturados de máquina o tablet.
      </p>
    </div>
  );
}
