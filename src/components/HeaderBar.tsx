"use client";

import { useEffect, useState } from "react";
import { useSimulationStore } from "@/lib/simulation/store";

export function HeaderBar() {
  const [now, setNow] = useState(() => new Date());
  const shift = useSimulationStore((s) => s.shift);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const fmtTime = now.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const fmtDate = now.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <header className="h-14 border-b border-border bg-white flex items-center justify-between px-6">
      <div>
        <div className="text-sm font-semibold text-foreground">
          Tecnopack MX — Sistema Inteligente de Manufactura
        </div>
        <div className="text-xs text-muted-foreground capitalize">{fmtDate}</div>
      </div>
      <div className="flex items-center gap-6">
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Turno</div>
          <div className="text-sm font-semibold">{shift.code} · {shift.supervisor}</div>
        </div>
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Hora local</div>
          <div className="text-sm font-mono font-semibold tabular-nums">{fmtTime}</div>
        </div>
      </div>
    </header>
  );
}
