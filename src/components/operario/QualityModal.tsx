"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getProduct } from "@/lib/simulation/catalog";
import { Check, AlertTriangle } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productSku: string;
  onSubmit: (type: "peso" | "espesor", value: number) => void;
}

export function QualityModal({ open, onOpenChange, productSku, onSubmit }: Props) {
  const product = getProduct(productSku);
  const [type, setType] = useState<"peso" | "espesor">("peso");
  const [value, setValue] = useState<string>("");

  useEffect(() => {
    if (!open) {
      setValue("");
      setType("peso");
    }
  }, [open]);

  const numericValue = parseFloat(value);
  const hasValue = value !== "" && !isNaN(numericValue);
  const low = type === "peso" ? product.toleranceLow : product.thicknessLow;
  const high = type === "peso" ? product.toleranceHigh : product.thicknessHigh;
  const nominal = type === "peso" ? product.nominalWeight : product.nominalThickness;
  const unit = type === "peso" ? "g" : "mm";
  const inRange = hasValue && numericValue >= low && numericValue <= high;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar muestra de calidad</DialogTitle>
          <DialogDescription>
            Producto {product.sku} · {product.name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div>
            <label className="text-sm font-medium block mb-2">Tipo de medición</label>
            <div className="grid grid-cols-2 gap-2">
              {(["peso", "espesor"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`border-2 rounded-lg p-3 text-sm font-medium capitalize transition-colors ${
                    type === t
                      ? "border-brand bg-brand/5 text-brand"
                      : "border-border hover:bg-secondary"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-sm font-medium block mb-2">
              Valor medido ({unit})
            </label>
            <input
              type="number"
              step="0.01"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={nominal.toFixed(2)}
              className="w-full h-12 px-3 border-2 border-border rounded-lg text-lg font-mono focus:outline-none focus:border-brand"
              autoFocus
            />
            <div className="text-xs text-muted-foreground mt-2">
              Nominal {nominal.toFixed(2)}{unit} · Rango {low.toFixed(2)}–{high.toFixed(2)}{unit}
            </div>
          </div>

          {hasValue && (
            <div
              className={`rounded-lg p-3 flex items-center gap-2 text-sm font-medium ${
                inRange
                  ? "bg-good/10 text-good border border-good/30"
                  : "bg-bad/10 text-bad border border-bad/30"
              }`}
            >
              {inRange ? (
                <>
                  <Check className="h-5 w-5" />
                  Dentro de tolerancia
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5" />
                  Fuera de tolerancia
                </>
              )}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              className="flex-1"
              disabled={!hasValue}
              onClick={() => {
                onSubmit(type, numericValue);
                onOpenChange(false);
              }}
            >
              Guardar medición
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
