// Vista del RAT que se envía al cliente (H9): solo lo que usa el formulario (estado, base de licitud y valores de sus campos).
// No se serializa el registro completo. Módulo sin directiva: lo usa la página (servidor).
import type { Base } from "@/modules/rat/licitud-reglas";
import type { obtenerRat } from "@/modules/rat/service";
import type { AvisoVencimiento } from "@/modules/rat/vencimiento";
import { isoDia } from "@/lib/fecha";
import { fechaDia } from "../../_components/fecha";

type RatCompleto = NonNullable<Awaited<ReturnType<typeof obtenerRat>>>;

export type RatCliente = {
  tratamiento_id: string;
  actividad_tratamiento: string;
  estado_registro: string;
  // HU-20: vencimiento derivado (etiqueta, días, umbral alcanzado), su fecha como YYYY-MM-DD y ya formateada para mostrar.
  // El texto se arma en el servidor: Intl en servidor y navegador puede diferir (ICU) y romper la hidratación.
  vencimiento: AvisoVencimiento & { fecha: string | null; fechaTexto: string | null };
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
  if (v instanceof Date) return isoDia(v);
  return String(v);
}

export function ratParaCliente(rat: RatCompleto, nombres: string[]): RatCliente {
  return {
    tratamiento_id: rat.tratamiento_id,
    actividad_tratamiento: rat.actividad_tratamiento,
    estado_registro: rat.estado_registro,
    vencimiento: {
      ...rat.vencimiento,
      fecha: rat.vencimiento.fecha ? isoDia(rat.vencimiento.fecha) : null,
      fechaTexto: rat.vencimiento.fecha ? fechaDia(rat.vencimiento.fecha) : null,
    },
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
