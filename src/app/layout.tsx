import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { HeaderBar } from "@/components/HeaderBar";
import { SimulationTicker } from "@/components/SimulationTicker";

export const metadata: Metadata = {
  title: "Tecnopack MX — Sistema Inteligente de Manufactura",
  description: "MVP demo · Odoo + IoT + IA para soplado de PET",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">
        <SimulationTicker />
        <div className="flex h-screen w-screen overflow-hidden bg-secondary">
          <Sidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <HeaderBar />
            <main className="flex-1 overflow-auto">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
