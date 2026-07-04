"use client";

import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ComposedChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { pointColor } from "@/lib/simulation/spc";

interface Props {
  samples: number[];
  nominal: number;
  usl: number;
  lsl: number;
  mean: number;
  sigma: number;
  ucl: number;
  lcl: number;
  unit: string;
}

const COLORS = {
  good: "#16a34a",
  warn: "#d97706",
  bad: "#dc2626",
};

export function ControlChart({
  samples,
  nominal,
  usl,
  lsl,
  mean,
  sigma,
  ucl,
  lcl,
  unit,
}: Props) {
  const data = samples.map((v, i) => ({
    index: i + 1,
    value: Number(v.toFixed(3)),
    color: COLORS[pointColor(v, mean, sigma, usl, lsl)],
  }));

  const values = samples.slice();
  const yMin = Math.min(lsl, lcl, ...values) - Math.abs(sigma) * 0.5;
  const yMax = Math.max(usl, ucl, ...values) + Math.abs(sigma) * 0.5;

  return (
    <div className="w-full h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis
            dataKey="index"
            tick={{ fontSize: 10, fill: "#64748b" }}
            label={{
              value: "Muestra",
              position: "insideBottom",
              offset: -2,
              fontSize: 10,
              fill: "#64748b",
            }}
          />
          <YAxis
            domain={[Number(yMin.toFixed(3)), Number(yMax.toFixed(3))]}
            tick={{ fontSize: 10, fill: "#64748b" }}
            label={{
              value: unit,
              angle: -90,
              position: "insideLeft",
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
            formatter={(v) =>
              typeof v === "number" ? `${v.toFixed(3)} ${unit}` : String(v)
            }
          />
          <ReferenceLine
            y={nominal}
            stroke={COLORS.good}
            strokeDasharray="6 4"
            strokeWidth={1.5}
            label={{ value: "Nominal", position: "right", fontSize: 10, fill: COLORS.good }}
          />
          <ReferenceLine
            y={usl}
            stroke={COLORS.bad}
            strokeWidth={1.5}
            label={{ value: "USL", position: "right", fontSize: 10, fill: COLORS.bad }}
          />
          <ReferenceLine
            y={lsl}
            stroke={COLORS.bad}
            strokeWidth={1.5}
            label={{ value: "LSL", position: "right", fontSize: 10, fill: COLORS.bad }}
          />
          <ReferenceLine
            y={ucl}
            stroke={COLORS.warn}
            strokeDasharray="4 4"
            label={{ value: "UCL", position: "right", fontSize: 10, fill: COLORS.warn }}
          />
          <ReferenceLine
            y={lcl}
            stroke={COLORS.warn}
            strokeDasharray="4 4"
            label={{ value: "LCL", position: "right", fontSize: 10, fill: COLORS.warn }}
          />
          <Line
            type="linear"
            dataKey="value"
            stroke="#94a3b8"
            strokeWidth={1}
            dot={false}
            isAnimationActive={false}
          />
          <Scatter dataKey="value" isAnimationActive={false}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Scatter>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
