"use client";

import { useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import { useSimulationStore } from "@/lib/simulation/store";
import { PRODUCTS, getProduct } from "@/lib/simulation/catalog";
import {
  computeSPC,
  evaluateWERules,
  filterMeasurements,
} from "@/lib/simulation/spc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ControlChart } from "@/components/calidad/ControlChart";
import { CapabilityCards } from "@/components/calidad/CapabilityCards";
import { WEAlerts } from "@/components/calidad/WEAlerts";
import { QualityModal } from "@/components/operario/QualityModal";
import { formatNumber } from "@/lib/utils";

const MACHINES = ["all", "M01", "M02", "M03", "M04", "M05"];

export default function CalidadPage() {
  const measurements = useSimulationStore((s) => s.measurements);
  const machines = useSimulationStore((s) => s.machines);
  const addMeasurement = useSimulationStore((s) => s.addMeasurement);

  const [productSku, setProductSku] = useState("ENV-500");
  const [machineFilter, setMachineFilter] = useState<string>("all");
  const [type, setType] = useState<"peso" | "espesor">("peso");
  const [manualOpen, setManualOpen] = useState(false);

  const product = getProduct(productSku);
  const nominal = type === "peso" ? product.nominalWeight : product.nominalThickness;
  const usl = type === "peso" ? product.toleranceHigh : product.thicknessHigh;
  const lsl = type === "peso" ? product.toleranceLow : product.thicknessLow;
  const unit = type === "peso" ? "g" : "mm";

  const filtered = useMemo(
    () => filterMeasurements(measurements, productSku, machineFilter, type),
    [measurements, productSku, machineFilter, type]
  );

  const displaySamples = filtered.slice(-50);
  const values = displaySamples.map((m) => m.value);
  const spc = useMemo(() => computeSPC(values, usl, lsl), [values, usl, lsl]);
  const violations = useMemo(
    () => (values.length >= 3 ? evaluateWERules(values, spc.mean, spc.sigma) : []),
    [values, spc.mean, spc.sigma]
  );

  const machineForManual =
    machineFilter !== "all"
      ? machineFilter
      : machines.find((m) => m.productSku === productSku)?.id ?? machines[0].id;

  return (
    <div className="p-6 space-y-4 max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Calidad · Control estadístico de proceso</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Cartas X-barra · reglas Western Electric · capacidad de proceso Cp/Cpk
          </p>
        </div>
        <Button onClick={() => setManualOpen(true)}>
          <FlaskConical className="h-4 w-4" />
          Registrar medición manual
        </Button>
      </div>

      {/* Section 1 — Selectors */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs uppercase tracking-wide text-muted-foreground block mb-1">
                Producto
              </label>
              <select
                value={productSku}
                onChange={(e) => setProductSku(e.target.value)}
                className="w-full h-10 px-3 border border-border rounded-md text-sm bg-white"
              >
                {PRODUCTS.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-wide text-muted-foreground block mb-1">
                Máquina
              </label>
              <select
                value={machineFilter}
                onChange={(e) => setMachineFilter(e.target.value)}
                className="w-full h-10 px-3 border border-border rounded-md text-sm bg-white"
              >
                {MACHINES.map((m) => (
                  <option key={m} value={m}>
                    {m === "all" ? "Todas" : m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-wide text-muted-foreground block mb-1">
                Tipo de medición
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as "peso" | "espesor")}
                className="w-full h-10 px-3 border border-border rounded-md text-sm bg-white"
              >
                <option value="peso">Peso</option>
                <option value="espesor">Espesor</option>
              </select>
            </div>
          </div>
          <div className="text-xs text-muted-foreground mt-3">
            Nominal: <span className="font-semibold text-foreground">{nominal.toFixed(2)}{unit}</span>
            {" · "}Límite inferior: <span className="font-semibold text-foreground">{lsl.toFixed(2)}{unit}</span>
            {" · "}Límite superior: <span className="font-semibold text-foreground">{usl.toFixed(2)}{unit}</span>
            {" · "}Muestras cargadas: <span className="font-semibold text-foreground">{formatNumber(filtered.length)}</span>
          </div>
        </CardContent>
      </Card>

      {/* Section 2 — Control chart */}
      <Card>
        <CardHeader>
          <CardTitle>
            Carta de control X — {productSku} — {type}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {values.length < 20 ? (
            <div className="text-sm text-muted-foreground italic text-center py-16">
              Cargando muestras suficientes para el análisis…
              <div className="text-xs mt-2">
                {values.length} de 20 mínimas capturadas con el filtro actual.
              </div>
            </div>
          ) : (
            <ControlChart
              samples={values}
              nominal={nominal}
              usl={usl}
              lsl={lsl}
              mean={spc.mean}
              sigma={spc.sigma}
              ucl={spc.ucl}
              lcl={spc.lcl}
              unit={unit}
            />
          )}
        </CardContent>
      </Card>

      {/* WE alerts */}
      {values.length >= 20 && <WEAlerts violations={violations} />}

      {/* Section 3 — Capability */}
      {values.length >= 20 && (
        <CapabilityCards cp={spc.cp} cpk={spc.cpk} ppm={spc.ppm} n={spc.n} />
      )}

      <QualityModal
        open={manualOpen}
        onOpenChange={setManualOpen}
        productSku={productSku}
        onSubmit={(t, v) => addMeasurement(machineForManual, t, v)}
      />
    </div>
  );
}
