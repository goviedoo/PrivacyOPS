// Vista del RAT que se envía al cliente (H9): solo lo que usa el formulario (estado, base de licitud y valores de sus campos).
// No se serializa el registro completo. Módulo sin directiva: lo usa la página (servidor).
import type { Base } from "@/modules/rat/licitud-reglas";
import type { obtenerRat } from "@/modules/rat/service";

type RatCompleto = NonNullable<Awaited<ReturnType<typeof obtenerRat>>>;

export type RatCliente = {
  tratamiento_id: string;
  actividad_tratamiento: string;
  estado_registro: string;
  estadoRevision: string;
  estado_base_licitud: string;
  completitud: number;
  cat_base_licitud_id: string | null;
  base_revisada_por: string | null;
  base_revisada_at: string | null;
  sugerenciaBase: { candidatos: Base[]; cambio: boolean };
  licitud: Record<string, unknown> | null;
  valores: Record<string, string>;
};

// Texto plano para un control: fechas como YYYY-MM-DD (input type date); null/undefined → "".
function textoDeCampo(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

export function ratParaCliente(rat: RatCompleto, nombres: string[]): RatCliente {
  return {
    tratamiento_id: rat.tratamiento_id,
    actividad_tratamiento: rat.actividad_tratamiento,
    estado_registro: rat.estado_registro,
    estadoRevision: rat.estadoRevision,
    estado_base_licitud: rat.estado_base_licitud,
    completitud: rat.completitud,
    cat_base_licitud_id: rat.cat_base_licitud_id,
    base_revisada_por: rat.base_revisada_por,
    base_revisada_at: rat.base_revisada_at ? new Date(rat.base_revisada_at).toISOString() : null,
    sugerenciaBase: { candidatos: rat.sugerenciaBase.candidatos as Base[], cambio: rat.sugerenciaBase.cambio },
    licitud: (rat.licitud as Record<string, unknown> | null) ?? null,
    valores: Object.fromEntries(nombres.map((n) => [n, textoDeCampo(rat[n as keyof RatCompleto])])),
  };
}
