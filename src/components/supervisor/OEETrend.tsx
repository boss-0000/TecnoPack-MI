"use client";

import {
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OEEBucket } from "@/lib/simulation/oee";

const LINE_COLORS = ["#1e3a8a", "#16a34a", "#d97706"];

interface Props {
  buckets: OEEBucket[];
}

export function OEETrend({ buckets }: Props) {
  if (buckets.length === 0) {
    return (
      <div className="text-sm text-muted-foreground italic text-center py-6">
        Sin datos de tendencia.
      </div>
    );
  }
  const lines = Array.from(
    new Set(buckets.flatMap((b) => Object.keys(b.oeeByLine)))
  ).sort();
  const data = buckets.map((b) => {
    const row: Record<string, number | string> = { label: b.label };
    for (const l of lines) row[l] = Math.round(b.oeeByLine[l] * 10) / 10;
    return row;
  });

  return (
    <div className="w-full h-56">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "#64748b" }}
            interval={Math.max(0, Math.floor(data.length / 8) - 1)}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: "#64748b" }}
            label={{
              value: "OEE %",
              angle: -90,
              position: "insideLeft",
              fontSize: 10,
              fill: "#64748b",
            }}
          />
          <ReferenceLine y={75} stroke="#16a34a" strokeDasharray="3 3" />
          <ReferenceLine y={85} stroke="#0ea5e9" strokeDasharray="3 3" />
          <Tooltip
            contentStyle={{
              fontSize: 12,
              borderRadius: 8,
              border: "1px solid #e2e8f0",
            }}
            formatter={(v) =>
              typeof v === "number" ? `${v.toFixed(1)}%` : String(v)
            }
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {lines.map((l, i) => (
            <Line
              key={l}
              type="monotone"
              dataKey={l}
              stroke={LINE_COLORS[i % LINE_COLORS.length]}
              strokeWidth={2}
              dot={false}
              name={`Línea ${l}`}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
