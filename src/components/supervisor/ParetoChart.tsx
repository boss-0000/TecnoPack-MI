"use client";

import {
  Bar,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface Props {
  data: { label: string; minutes: number; count: number; cumulativePct: number }[];
}

export function ParetoChart({ data }: Props) {
  const top = data.slice(0, 8).map((d) => ({
    ...d,
    labelShort: d.label.length > 22 ? d.label.slice(0, 20) + "…" : d.label,
    minutes: Math.round(d.minutes),
  }));

  if (top.length === 0) {
    return (
      <div className="text-sm text-muted-foreground italic text-center py-10">
        Sin paradas registradas en el turno.
      </div>
    );
  }

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={top} margin={{ top: 10, right: 20, left: 0, bottom: 50 }}>
          <XAxis
            dataKey="labelShort"
            angle={-30}
            textAnchor="end"
            tick={{ fontSize: 10, fill: "#64748b" }}
            interval={0}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 10, fill: "#64748b" }}
            label={{
              value: "min",
              angle: -90,
              position: "insideLeft",
              fontSize: 10,
              fill: "#64748b",
            }}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: "#64748b" }}
            label={{
              value: "% acum.",
              angle: 90,
              position: "insideRight",
              fontSize: 10,
              fill: "#64748b",
            }}
          />
          <Tooltip
            contentStyle={{
              fontSize: 12,
              borderRadius: 8,
              border: "1px solid #e2e8f0",
            }}
            formatter={(v, name) => {
              if (name === "minutes") return [`${v} min`, "Duración"];
              if (name === "cumulativePct" && typeof v === "number")
                return [`${v.toFixed(1)}%`, "Acumulado"];
              return [String(v), String(name)];
            }}
            labelFormatter={(l, payload) => {
              const first = payload?.[0]?.payload;
              return `${first?.label ?? l} · ${first?.count ?? 0} ocurrencias`;
            }}
          />
          <Bar yAxisId="left" dataKey="minutes" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="cumulativePct"
            stroke="#dc2626"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
          <ReferenceLine
            yAxisId="right"
            y={80}
            stroke="#d97706"
            strokeDasharray="4 4"
            label={{ value: "80%", position: "right", fontSize: 10, fill: "#d97706" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
