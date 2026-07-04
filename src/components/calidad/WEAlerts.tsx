"use client";

import { AlertOctagon, AlertTriangle, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { WEViolation } from "@/lib/simulation/spc";
import { cn } from "@/lib/utils";

interface Props {
  violations: WEViolation[];
}

export function WEAlerts({ violations }: Props) {
  if (violations.length === 0) {
    return (
      <Card>
        <CardContent className="p-4 flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-good/10 flex items-center justify-center">
            <TrendingUp className="h-4 w-4 text-good" />
          </div>
          <div className="text-sm">
            <div className="font-medium text-good">Proceso bajo control</div>
            <div className="text-xs text-muted-foreground">
              Sin violaciones de reglas Western Electric en la muestra actual.
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {violations.map((v) => {
        const isRed = v.ruleId === "rule1";
        const Icon = v.direction === "high" ? TrendingUp : TrendingDown;
        return (
          <Card
            key={v.ruleId}
            className={cn(
              "border-2",
              isRed ? "border-bad/50 bg-bad/5" : "border-warn/50 bg-warn/5"
            )}
          >
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                {isRed ? (
                  <AlertOctagon className="h-5 w-5 text-bad" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-warn" />
                )}
                <div className={cn("font-semibold text-sm", isRed ? "text-bad" : "text-warn")}>
                  {v.ruleName}
                </div>
              </div>
              <div className="text-xs text-muted-foreground mt-2">
                Disparada en muestra #{v.sampleIndex + 1} ·{" "}
                <span className="inline-flex items-center gap-1">
                  <Icon className="h-3 w-3" />
                  tendencia {v.direction === "high" ? "hacia arriba" : "hacia abajo"}
                </span>
              </div>
              <div className="text-sm mt-3 font-medium">
                Acción sugerida
              </div>
              <div className="text-sm text-foreground">{v.suggestedAction}</div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
