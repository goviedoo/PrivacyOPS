import { Lexend, Source_Sans_3 } from "next/font/google";
import "./globals.css";

// Títulos en Lexend (legibilidad) y texto en Source Sans 3. Se exponen como variables CSS (globals.css).
const titulos = Lexend({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--fuente-titulos" });
const texto = Source_Sans_3({ subsets: ["latin"], variable: "--fuente-texto" });

export const metadata = { title: "RAT · Privacy OPS" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${titulos.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
