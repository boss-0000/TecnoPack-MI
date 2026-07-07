"use client";

import { AlertTriangle, FlaskConical, Play, RefreshCw, Zap } from "lucide-react";
import type { EventLog } from "@/lib/simulation/types";
import { formatDuration } from "@/lib/utils";

interface Props {
  events: EventLog[];
  now: number;
}

const ICONS: Record<EventLog["type"], typeof AlertTriangle> = {
  parada: AlertTriangle,
  calidad: FlaskConical,
  estado: Play,
  cambio_molde: RefreshCw,
  correlacion: Zap,
};

const COLORS: Record<EventLog["type"], string> = {
  parada: "text-bad",
  calidad: "text-brand",
  estado: "text-good",
  cambio_molde: "text-warn",
  correlacion: "text-warn",
};

export function EventFeed({ events, now }: Props) {
  if (events.length === 0) {
    return (
      <div className="text-sm text-muted-foreground italic text-center py-6">
        Sin eventos recientes en esta máquina.
      </div>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {events.map((e) => {
        const Icon = ICONS[e.type];
        const color = COLORS[e.type];
        return (
          <li key={e.id} className="flex items-start gap-3 py-2 text-sm">
            <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${color}`} />
            <div className="flex-1 min-w-0">
              <div className="text-foreground">{e.message}</div>
              <div className="text-xs text-muted-foreground">
                hace {formatDuration(now - e.timestamp)}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
