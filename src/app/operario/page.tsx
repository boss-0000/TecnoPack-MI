"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, FlaskConical, Play, RefreshCw } from "lucide-react";
import { useSimulationStore } from "@/lib/simulation/store";
import { computeOEE, oeeColorClass, oeeBgClass } from "@/lib/simulation/oee";
import { getProduct } from "@/lib/simulation/catalog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StopCauseModal } from "@/components/operario/StopCauseModal";
import { QualityModal } from "@/components/operario/QualityModal";
import { EventFeed } from "@/components/operario/EventFeed";
import { cn, formatDuration, formatNumber } from "@/lib/utils";

const STATUS_LABEL: Record<string, string> = {
  produciendo: "Produciendo",
  parada: "Parada",
  cambio_molde: "Cambio de molde",
  detenida: "Detenida",
};

const STATUS_DOT: Record<string, string> = {
  produciendo: "bg-good",
  parada: "bg-bad",
  cambio_molde: "bg-warn",
  detenida: "bg-slate-400",
};

const STATUS_BG: Record<string, string> = {
  produciendo: "bg-good/10 text-good",
  parada: "bg-bad/10 text-bad",
  cambio_molde: "bg-warn/10 text-warn",
  detenida: "bg-slate-100 text-slate-600",
};

function OperarioContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const machines = useSimulationStore((s) => s.machines);
  const shift = useSimulationStore((s) => s.shift);
  const events = useSimulationStore((s) => s.events);
  const lastTick = useSimulationStore((s) => s.lastTickAt);
  const startStop = useSimulationStore((s) => s.startStop);
  const resumeMachine = useSimulationStore((s) => s.resumeMachine);
  const addMeasurement = useSimulationStore((s) => s.addMeasurement);
  const startMoldChange = useSimulationStore((s) => s.startMoldChange);

  const initialId = searchParams.get("m") ?? machines[0]?.id ?? "SOP-SERVO-08";
  const [selectedId, setSelectedId] = useState(initialId);
  const [stopModalOpen, setStopModalOpen] = useState(false);
  const [qualityModalOpen, setQualityModalOpen] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const machine = machines.find((m) => m.id === selectedId) ?? machines[0];
  const product = getProduct(machine.productSku);
  const oee = computeOEE(machine, shift, lastTick || now);
  const machineEvents = useMemo(
    () => events.filter((e) => e.machineId === machine.id).slice(0, 8),
    [events, machine.id]
  );

  return (
    <div className="p-6 space-y-4 max-w-7xl mx-auto">
      {/* Machine tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {machines.map((m) => {
          const active = m.id === selectedId;
          return (
            <button
              key={m.id}
              onClick={() => {
                setSelectedId(m.id);
                const url = new URL(window.location.href);
                url.searchParams.set("m", m.id);
                router.replace(url.pathname + url.search);
              }}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border-2 transition-colors shrink-0",
                active
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-white hover:border-brand/50"
              )}
            >
              <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_DOT[m.status])} />
              Sopladora {m.shortName}
            </button>
          );
        })}
      </div>

      {/* Section 1 — Estado actual */}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                Máquina
              </div>
              <div className="flex items-baseline gap-3 mt-1">
                <div className="text-2xl font-bold">{machine.name}</div>
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold uppercase",
                    STATUS_BG[machine.status]
                  )}
                >
                  {STATUS_LABEL[machine.status]}
                </span>
              </div>
              <div className="text-sm text-muted-foreground mt-2">
                {machine.line ? `Línea ${machine.line}` : "Sin línea asignada"}
                {machine.currentStopCause && (
                  <> · Causa: {machine.currentStopCause.label}</>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      machine.connectionStatus === "connected" ? "bg-good" : "bg-slate-400"
                    )}
                  />
                  {machine.connectionProtocol}
                </span>
                <span>PLC {machine.plcModel}</span>
                <span>HMI {machine.hmiModel}</span>
                <span>{machine.cavities} cavidades</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  Producto
                </div>
                <div className="font-semibold mt-1">{product.sku}</div>
                <div className="text-xs text-muted-foreground">{product.name}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  Operario
                </div>
                <div className="font-semibold mt-1">{machine.operator}</div>
                <div className="text-xs text-muted-foreground">Turno {shift.code}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  En estado actual
                </div>
                <div className="font-semibold mt-1">
                  {formatDuration(now - machine.lastStateChange)}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  Ciclo estándar
                </div>
                <div className="font-semibold mt-1">
                  {machine.standardCycleSec.toFixed(1)} s
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 2 — OEE en vivo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <OEETile
          title="Disponibilidad"
          value={oee.disponibilidad}
          subtitle={`Corrida ${formatDuration(oee.runningSec * 1000)} · paro ${formatDuration(oee.stopSec * 1000)}`}
        />
        <OEETile
          title="Rendimiento"
          value={oee.rendimiento}
          subtitle={`${formatNumber(oee.totalCycles)} ciclos totales`}
        />
        <OEETile
          title="Calidad"
          value={oee.calidad}
          subtitle={`${formatNumber(oee.goodCycles)} buenos · ${formatNumber(oee.rejectedCycles)} rechazados`}
        />
      </div>

      <Card className="relative overflow-hidden">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                OEE del turno
              </div>
              <div className={cn("text-5xl font-bold mt-1", oeeColorClass(oee.oee))}>
                {oee.oee.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Referencia clase mundial: 85% · Meta interna: 75%
              </div>
            </div>
            <div className="flex-1 max-w-md ml-8">
              <div className="relative h-4 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn("h-full transition-all", oeeBgClass(oee.oee))}
                  style={{ width: `${Math.min(100, oee.oee)}%` }}
                />
                <div
                  className="absolute top-0 h-full w-0.5 bg-slate-700"
                  style={{ left: "85%" }}
                  title="Clase mundial 85%"
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                <span>0%</span>
                <span>60</span>
                <span>75</span>
                <span className="font-semibold">85</span>
                <span>100%</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 3 — Acciones */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {machine.status === "produciendo" ? (
          <Button
            variant="destructive"
            size="xl"
            className="w-full"
            onClick={() => setStopModalOpen(true)}
          >
            <AlertTriangle className="h-6 w-6" />
            Registrar parada
          </Button>
        ) : (
          <Button
            variant="good"
            size="xl"
            className="w-full"
            onClick={() => resumeMachine(machine.id)}
          >
            <Play className="h-6 w-6" />
            Reanudar producción
          </Button>
        )}
        <Button
          size="xl"
          className="w-full"
          onClick={() => setQualityModalOpen(true)}
          disabled={machine.status !== "produciendo"}
        >
          <FlaskConical className="h-6 w-6" />
          Registrar muestra
        </Button>
        <Button
          variant="warn"
          size="xl"
          className="w-full"
          onClick={() => startMoldChange(machine.id)}
          disabled={machine.status === "cambio_molde"}
        >
          <RefreshCw className="h-6 w-6" />
          Cambio de molde
        </Button>
      </div>

      {/* Event feed */}
      <Card>
        <CardHeader>
          <CardTitle>Últimos eventos — Sopladora {machine.shortName}</CardTitle>
        </CardHeader>
        <CardContent>
          <EventFeed events={machineEvents} now={now} />
        </CardContent>
      </Card>

      <StopCauseModal
        open={stopModalOpen}
        onOpenChange={setStopModalOpen}
        onSelect={(cause) => {
          startStop(machine.id, cause);
          setStopModalOpen(false);
        }}
      />

      <QualityModal
        open={qualityModalOpen}
        onOpenChange={setQualityModalOpen}
        productSku={machine.productSku}
        onSubmit={(type, value) => addMeasurement(machine.id, type, value)}
      />
    </div>
  );
}

function OEETile({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: number;
  subtitle: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">
          {title}
        </div>
        <div className={cn("text-4xl font-bold mt-1", oeeColorClass(value))}>
          {value.toFixed(1)}%
        </div>
        <div className="text-xs text-muted-foreground mt-2 leading-snug">
          {subtitle}
        </div>
      </CardContent>
    </Card>
  );
}

export default function OperarioPage() {
  return (
    <Suspense fallback={<div className="p-8">Cargando…</div>}>
      <OperarioContent />
    </Suspense>
  );
}
