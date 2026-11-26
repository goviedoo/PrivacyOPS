// Matriz estándar probabilidad × impacto (HU-21 y HU-25), tal como la muestra el mockup (Riesgos y KPIs, detalle
// de incidente). Fuente única para la evaluación de riesgo de un RAT y la de un incidente. Módulo puro.

export const NIVELES = ["Bajo", "Medio", "Alto", "Crítico"] as const;
export type Nivel = (typeof NIVELES)[number];

// MATRIZ[impacto][probabilidad]
const MATRIZ: Record<Nivel, Record<Nivel, Nivel>> = {
  Bajo: { Bajo: "Bajo", Medio: "Bajo", Alto: "Medio", Crítico: "Alto" },
  Medio: { Bajo: "Bajo", Medio: "Medio", Alto: "Alto", Crítico: "Crítico" },
  Alto: { Bajo: "Medio", Medio: "Alto", Alto: "Crítico", Crítico: "Crítico" },
  Crítico: { Bajo: "Alto", Medio: "Crítico", Alto: "Crítico", Crítico: "Crítico" },
};

export function esNivel(v: unknown): v is Nivel {
  return typeof v === "string" && (NIVELES as readonly string[]).includes(v);
}

export function nivelDeMatriz(probabilidad: Nivel, impacto: Nivel): Nivel {
  return MATRIZ[impacto][probabilidad];
}

// Para ordenar y comparar (Bajo = 0 … Crítico = 3).
export function rango(n: Nivel): number {
  return NIVELES.indexOf(n);
}
