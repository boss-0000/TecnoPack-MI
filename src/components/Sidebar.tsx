"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Factory, LineChart, FlaskConical, Settings, Zap, Wind } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Inicio", icon: LayoutDashboard },
  { href: "/operario", label: "Operario", icon: Factory },
  { href: "/supervisor", label: "Supervisor", icon: LineChart },
  { href: "/calidad", label: "Calidad", icon: FlaskConical },
  { href: "/servicios", label: "Servicios auxiliares", icon: Wind },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="w-60 shrink-0 bg-[#0f172a] text-slate-100 flex flex-col">
      <div className="px-5 py-5 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded bg-brand flex items-center justify-center">
            <Zap className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">Tecnopack MX</div>
            <div className="text-[11px] text-slate-400 leading-tight">Sistema Inteligente</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 py-3">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-slate-800 transition-colors",
                active
                  ? "bg-slate-800 text-white border-l-2 border-brand-light font-medium"
                  : "text-slate-300"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-700 px-5 py-3 text-[11px] text-slate-400">
        MVP demo · datos simulados
      </div>
    </aside>
  );
}
