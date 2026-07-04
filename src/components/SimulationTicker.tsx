"use client";

import { useEffect } from "react";
import { useSimulationStore } from "@/lib/simulation/store";

export function SimulationTicker() {
  const tick = useSimulationStore((s) => s.tick);
  const seedHistory = useSimulationStore((s) => s.seedHistory);
  const isSeeded = useSimulationStore((s) => s.isSeeded);

  useEffect(() => {
    if (!isSeeded) seedHistory();
  }, [isSeeded, seedHistory]);

  useEffect(() => {
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const delta = now - last;
      last = now;
      tick(delta);
    }, 500);
    return () => clearInterval(id);
  }, [tick]);

  return null;
}
