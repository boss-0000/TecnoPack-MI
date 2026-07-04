"use client";

import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { Machine, ShiftInfo } from "@/lib/simulation/types";
import { computeOEE, oeeColor } from "@/lib/simulation/oee";

interface Props {
  machines: Machine[];
  shift: ShiftInfo;
  now: number;
}

const COLORS: Record<string, string> = {
  good: "#16a34a",
  warn: "#d97706",
  bad: "#dc2626",
};

export function OEEByLine({ machines, shift, now }: Props) {
  const byLine = new Map<string, number[]>();
  for (const m of machines) {
    if (!m.line) continue;
    const oee = computeOEE(m, shift, now).oee;
    const arr = byLine.get(m.line) ?? [];
    arr.push(oee);
    byLine.set(m.line, arr);
  }
  const data = Array.from(byLine.entries())
    .sort()
    .map(([line, vals]) => ({
      line,
      oee: vals.reduce((a, b) => a + b, 0) / vals.length,
    }));

  if (data.length === 0) {
    return (
      <div className="text-sm text-muted-foreground italic text-center py-6">
        Sin líneas activas.
      </div>
    );
  }

  return (
    <div className="w-full h-40">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 5, right: 40, left: 5, bottom: 5 }}>
          <XAxis type="number" domain={[0, 100]} hide />
          <YAxis type="category" dataKey="line" tick={{ fontSize: 11 }} width={40} />
          <Bar dataKey="oee" radius={[0, 4, 4, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={COLORS[oeeColor(d.oee)]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
        {data.map((d) => (
          <div key={d.line} className="flex justify-between px-1">
            <span className="font-medium">{d.line}</span>
            <span style={{ color: COLORS[oeeColor(d.oee)] }} className="font-semibold">
              {d.oee.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
