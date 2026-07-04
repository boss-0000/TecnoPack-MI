"use client";

import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";
import { oeeColorClass } from "@/lib/simulation/oee";

interface Props {
  oee: number;
  disponibilidad: number;
  good: number;
  rejected: number;
  oeePrev: number;
  disponibilidadPrev: number;
  goodPrev: number;
  rejectedPrev: number;
}

export function KPICards({
  oee,
  disponibilidad,
  good,
  rejected,
  oeePrev,
  disponibilidadPrev,
  goodPrev,
  rejectedPrev,
}: Props) {
  const scrapPct = good + rejected > 0 ? (rejected / (good + rejected)) * 100 : 0;
  const scrapPrevPct =
    goodPrev + rejectedPrev > 0 ? (rejectedPrev / (goodPrev + rejectedPrev)) * 100 : 0;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <KPICard
        title="OEE de planta"
        value={`${oee.toFixed(1)}%`}
        prev={oeePrev.toFixed(1) + "%"}
        delta={oee - oeePrev}
        goodDirection="up"
        valueClass={oeeColorClass(oee)}
      />
      <KPICard
        title="Disponibilidad"
        value={`${disponibilidad.toFixed(1)}%`}
        prev={`${disponibilidadPrev.toFixed(1)}%`}
        delta={disponibilidad - disponibilidadPrev}
        goodDirection="up"
      />
      <KPICard
        title="Producción del turno"
        value={formatNumber(good)}
        prev={formatNumber(goodPrev)}
        delta={good - goodPrev}
        goodDirection="up"
        suffix="unid."
      />
      <KPICard
        title="Merma del turno"
        value={`${formatNumber(rejected)} (${scrapPct.toFixed(1)}%)`}
        prev={`${scrapPrevPct.toFixed(1)}%`}
        delta={scrapPct - scrapPrevPct}
        goodDirection="down"
      />
    </div>
  );
}

function KPICard({
  title,
  value,
  prev,
  delta,
  goodDirection,
  valueClass,
  suffix,
}: {
  title: string;
  value: string;
  prev: string;
  delta: number;
  goodDirection: "up" | "down";
  valueClass?: string;
  suffix?: string;
}) {
  const isImprovement =
    Math.abs(delta) < 0.05 ? null : goodDirection === "up" ? delta > 0 : delta < 0;
  const Icon =
    isImprovement === null ? Minus : delta > 0 ? ArrowUp : ArrowDown;
  const color =
    isImprovement === null
      ? "text-muted-foreground"
      : isImprovement
        ? "text-good"
        : "text-bad";
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {title}
        </div>
        <div className={cn("text-2xl font-bold mt-1", valueClass)}>{value}</div>
        <div className="flex items-center gap-1 text-xs mt-1">
          <Icon className={cn("h-3 w-3", color)} />
          <span className={color}>{prev}</span>
          <span className="text-muted-foreground">turno anterior{suffix ? ` · ${suffix}` : ""}</span>
        </div>
      </CardContent>
    </Card>
  );
}
