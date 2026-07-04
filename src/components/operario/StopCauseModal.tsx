"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { STOP_CAUSES, STOP_FAMILY_LABELS } from "@/lib/simulation/catalog";
import type { StopCause, StopFamily } from "@/lib/simulation/types";
import { ArrowLeft } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (cause: StopCause) => void;
}

export function StopCauseModal({ open, onOpenChange, onSelect }: Props) {
  const [family, setFamily] = useState<StopFamily | null>(null);

  const handleClose = (o: boolean) => {
    if (!o) setFamily(null);
    onOpenChange(o);
  };

  const causesInFamily = family
    ? STOP_CAUSES.filter((c) => c.family === family)
    : [];

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Registrar parada</DialogTitle>
          <DialogDescription>
            {family
              ? "Seleccione la causa específica"
              : "Primero seleccione la familia de causa"}
          </DialogDescription>
        </DialogHeader>

        {!family && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 pt-2">
            {(Object.keys(STOP_FAMILY_LABELS) as StopFamily[]).map((fam) => (
              <button
                key={fam}
                onClick={() => setFamily(fam)}
                className="border-2 border-border hover:border-brand hover:bg-brand/5 rounded-lg p-4 text-sm font-medium text-left transition-colors min-h-[80px]"
              >
                {STOP_FAMILY_LABELS[fam]}
              </button>
            ))}
          </div>
        )}

        {family && (
          <div className="space-y-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFamily(null)}
              className="mb-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Cambiar familia
            </Button>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {causesInFamily.map((c) => (
                <button
                  key={c.code}
                  onClick={() => {
                    onSelect(c);
                    setFamily(null);
                  }}
                  className="border-2 border-border hover:border-bad hover:bg-bad/5 rounded-lg p-3 text-sm text-left transition-colors"
                >
                  <div className="font-mono text-xs text-muted-foreground">
                    {c.code}
                  </div>
                  <div className="font-medium">{c.label}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
