"use client";

import { useRouter } from "next/navigation";
import type { Machine, ShiftInfo } from "@/lib/simulation/types";
import { computeOEE, oeeColorClass } from "@/lib/simulation/oee";
import { cn, formatDuration, formatNumber } from "@/lib/utils";

const STATUS_LABEL: Record<string, string> = {
  produciendo: "Produciendo",
  parada: "Parada",
  cambio_molde: "Cambio molde",
  detenida: "Detenida",
};

const STATUS_BADGE: Record<string, string> = {
  produciendo: "bg-good/10 text-good border border-good/30",
  parada: "bg-bad/10 text-bad border border-bad/30",
  cambio_molde: "bg-warn/10 text-warn border border-warn/30",
  detenida: "bg-slate-100 text-slate-600 border border-slate-200",
};

interface Props {
  machines: Machine[];
  shift: ShiftInfo;
  now: number;
}

export function MachineTable({ machines, shift, now }: Props) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[11px] uppercase text-muted-foreground border-b border-border">
            <th className="text-left py-2 pl-2">Máquina</th>
            <th className="text-left py-2">Línea</th>
            <th className="text-left py-2">Producto</th>
            <th className="text-left py-2">Estado</th>
            <th className="text-right py-2">OEE</th>
            <th className="text-right py-2">Buenos</th>
            <th className="text-right py-2">Rechazos</th>
            <th className="text-right py-2 pr-2">Tiempo paro</th>
          </tr>
        </thead>
        <tbody>
          {machines.map((m) => {
            const oee = computeOEE(m, shift, now);
            return (
              <tr
                key={m.id}
                onClick={() => router.push(`/operario?m=${m.id}`)}
                className="border-b border-border/60 hover:bg-secondary cursor-pointer transition-colors"
              >
                <td className="py-2.5 pl-2 font-mono font-semibold">{m.id}</td>
                <td className="py-2.5">{m.line ?? "—"}</td>
                <td className="py-2.5">{m.productSku}</td>
                <td className="py-2.5">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded text-[11px] font-medium",
                      STATUS_BADGE[m.status]
                    )}
                  >
                    {STATUS_LABEL[m.status]}
                  </span>
                </td>
                <td className={cn("py-2.5 text-right font-semibold tabular-nums", oeeColorClass(oee.oee))}>
                  {oee.oee.toFixed(1)}%
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {formatNumber(oee.goodCycles)}
                </td>
                <td className="py-2.5 text-right tabular-nums text-bad">
                  {formatNumber(oee.rejectedCycles)}
                </td>
                <td className="py-2.5 pr-2 text-right tabular-nums text-muted-foreground">
                  {formatDuration(oee.stopSec * 1000)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
