// Reglas puras de incidentes: validación del registro (HU-24), de la evaluación y propuesta de nivel (HU-25).
// Sin dependencias de servidor: las usa también el formulario de evaluación para mostrar la propuesta en vivo.
import { ESTADO } from "../rat/dominios";
import { NIVELES, esNivel, nivelDeMatriz, rango, type Nivel } from "../riesgos/matriz";

type Entrada = Record<string, unknown>;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const TEXTO_LARGO_MAX = 5000;
const INT_MAX = 2_147_483_647;

// Campos del formulario (HU-24 criterio 1) con su longitud máxima (columnas de incidente_sys).
export const CAMPOS_INCIDENTE = {
  tipo: 120,
  origen: 120,
  descripcion: TEXTO_LARGO_MAX,
  sistemas_afectados: 255,
  alcance: 255,
  punto_contacto: 255,
  consecuencias: TEXTO_LARGO_MAX,
  medidas_inmediatas: TEXTO_LARGO_MAX,
} as const;

function textoObligatorio(e: Entrada, campo: string, max: number, errores: Record<string, string>) {
  const t = texto(e[campo]);
  if (!t) errores[campo] = "Obligatorio";
  else if (t.length > max) errores[campo] = `Máximo ${max} caracteres`;
}

// Devuelve { campo: mensaje }; vacío = válido. fecha_hora: instante ISO (el cliente lo envía con zona). rats: lista de ids.
export function validarIncidente(e: Entrada, ahora: Date = new Date()): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const [campo, max] of Object.entries(CAMPOS_INCIDENTE)) textoObligatorio(e, campo, max, errores);
  const fecha = typeof e.fecha_hora === "string" && e.fecha_hora ? new Date(e.fecha_hora) : null;
  if (!fecha) errores.fecha_hora = "Obligatorio";
  else if (Number.isNaN(fecha.getTime())) errores.fecha_hora = "Fecha no válida";
  else if (fecha.getTime() > ahora.getTime()) errores.fecha_hora = "No puede ser posterior a la fecha actual";
  if (e.rats !== undefined && !(Array.isArray(e.rats) && e.rats.every((r) => typeof r === "string"))) errores.rats = "Selección no válida";
  return errores;
}

// Datos de un RAT vinculado que intervienen en la propuesta.
export type RatParaPropuesta = { estado_registro: string; sensible: boolean; gran_escala: string };

// Un RAT vigente (Validado = Aprobado, HU-16 criterio 6) con datos sensibles o a gran escala eleva la propuesta.
export function elevaPorRat(rats: readonly RatParaPropuesta[]): boolean {
  return rats.some((r) => r.estado_registro === ESTADO.VALIDADO && (r.sensible || r.gran_escala === "SI"));
}

// shortcut: propuesta provisional, reemplazar cuando el cliente defina el criterio
// Nivel de la matriz probabilidad × impacto, subido un nivel (máximo Crítico) si elevaPorRat.
export function nivelPropuesto(probabilidad: Nivel, impacto: Nivel, rats: readonly RatParaPropuesta[]): Nivel {
  const base = nivelDeMatriz(probabilidad, impacto);
  return elevaPorRat(rats) ? NIVELES[Math.min(rango(base) + 1, NIVELES.length - 1)] : base;
}

// Alto o Crítico: la decisión de notificar se destaca (HU-25 criterio 6).
export const esAltoRiesgo = (n: string) => n === "Alto" || n === "Crítico";

const entero = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= INT_MAX;

// Valida la evaluación. Devuelve errores y, si probabilidad e impacto son válidos, el nivel propuesto.
export function validarEvaluacion(e: Entrada, rats: readonly RatParaPropuesta[]): { errores: Record<string, string>; propuesto: Nivel | null } {
  const errores: Record<string, string> = {};
  textoObligatorio(e, "tipologia_datos", 255, errores);
  if (!entero(e.titulares_afectados)) errores.titulares_afectados = "Ingresa un número entero mayor o igual a 0";
  if (!entero(e.sistemas_afectados_n)) errores.sistemas_afectados_n = "Ingresa un número entero mayor o igual a 0";
  if (!esNivel(e.probabilidad)) errores.probabilidad = "Selecciona un nivel";
  if (!esNivel(e.impacto)) errores.impacto = "Selecciona un nivel";
  if (!esNivel(e.nivel_asignado)) errores.nivel_asignado = "Selecciona un nivel";
  const propuesto = esNivel(e.probabilidad) && esNivel(e.impacto) ? nivelPropuesto(e.probabilidad, e.impacto, rats) : null;
  const justificacion = texto(e.justificacion_ajuste);
  if (propuesto && esNivel(e.nivel_asignado) && e.nivel_asignado !== propuesto && !justificacion) {
    errores.justificacion_ajuste = "Justifica el ajuste respecto del nivel propuesto";
  } else if (justificacion.length > TEXTO_LARGO_MAX) errores.justificacion_ajuste = `Máximo ${TEXTO_LARGO_MAX} caracteres`;
  if (typeof e.notificar_apdp !== "boolean") errores.notificar_apdp = "Indica si corresponde notificar";
  textoObligatorio(e, "fundamento_notificacion", TEXTO_LARGO_MAX, errores);
  return { errores, propuesto };
}
