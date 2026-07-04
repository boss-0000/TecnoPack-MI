"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PRODUCTS, STOP_CAUSES, STOP_FAMILY_LABELS } from "@/lib/simulation/catalog";
import { useSimulationStore } from "@/lib/simulation/store";

export default function ConfiguracionPage() {
  const machines = useSimulationStore((s) => s.machines);
  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Configuración</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Catálogos y parámetros que alimentan la simulación. En producción se administran desde Odoo.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Máquinas</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-muted-foreground border-b border-border">
              <tr>
                <th className="text-left py-2">ID</th>
                <th className="text-left py-2">Línea</th>
                <th className="text-left py-2">Producto</th>
                <th className="text-left py-2">Ciclo est. (s)</th>
                <th className="text-left py-2">Operario</th>
                <th className="text-left py-2">Horas acum.</th>
                <th className="text-left py-2">Prox. mantto</th>
              </tr>
            </thead>
            <tbody>
              {machines.map((m) => (
                <tr key={m.id} className="border-b border-border/60">
                  <td className="py-2 font-mono font-semibold">{m.id}</td>
                  <td className="py-2">{m.line ?? "—"}</td>
                  <td className="py-2">{m.productSku}</td>
                  <td className="py-2">{m.standardCycleSec.toFixed(1)}</td>
                  <td className="py-2">{m.operator}</td>
                  <td className="py-2">{m.cumulativeHours.toFixed(0)}</td>
                  <td className="py-2">
                    {(m.maintenanceIntervalHours - m.hoursSinceMaintenance).toFixed(0)} h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Productos</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="text-left py-2">SKU</th>
                  <th className="text-left py-2">Nombre</th>
                  <th className="text-left py-2">Peso nom.</th>
                  <th className="text-left py-2">Tolerancia</th>
                </tr>
              </thead>
              <tbody>
                {PRODUCTS.map((p) => (
                  <tr key={p.sku} className="border-b border-border/60">
                    <td className="py-2 font-mono">{p.sku}</td>
                    <td className="py-2">{p.name}</td>
                    <td className="py-2">{p.nominalWeight}g</td>
                    <td className="py-2">
                      {p.toleranceLow}–{p.toleranceHigh}g
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Familias de causa de paro</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm space-y-2">
              {Object.entries(STOP_FAMILY_LABELS).map(([key, label]) => {
                const count = STOP_CAUSES.filter((c) => c.family === key).length;
                return (
                  <li key={key} className="flex justify-between border-b border-border/60 pb-1">
                    <span>{label}</span>
                    <span className="text-muted-foreground text-xs">{count} causas</span>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted-foreground mt-4">
              Total: {STOP_CAUSES.length} causas configuradas. Editables por jefe de planta.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Parámetros de simulación</CardTitle>
        </CardHeader>
        <CardContent className="text-sm space-y-1">
          <div>
            <span className="text-muted-foreground">Probabilidad de rechazo por ciclo:</span> ~4%
          </div>
          <div>
            <span className="text-muted-foreground">Probabilidad de paro por tick (500 ms):</span> ~0.5% por máquina
          </div>
          <div>
            <span className="text-muted-foreground">Duración simulada de paro:</span> 2 a 25 min
          </div>
          <div>
            <span className="text-muted-foreground">Sigma de medición:</span> ~1.15 × tolerancia/6
          </div>
          <p className="text-xs text-muted-foreground pt-2">
            En producción estos parámetros no existen. Los valores se leen de PLC o tablet en línea.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
