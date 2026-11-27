// Validación condicional del RAT (HU-15 criterio 4). Lógica pura, sin Prisma: la usan validarRat (servidor) y el
// formulario (cliente), para que ambos exijan y expliquen lo mismo. Aplica desde Borrador, en cada guardado.
// "Pendiente" (PENDIENTE / Pendiente de informar) nunca activa una regla: aún no se sabe la respuesta.
import { NO_APLICA, PENDIENTE } from "./dominios";

type Datos = Record<string, unknown>;

// Lo que validarRat no puede saber por sí solo: si la categoría de dato más sensible es de tipo Sensible o Especial.
// El servidor lo resuelve en cat_categoria_dato; el cliente, en el catálogo que ya recibió.
export type ContextoCondicional = { categoriaSensible: boolean };

// Tipos de cat_categoria_dato que exigen EIPD (Ley 21.719 art. 15 ter d).
const TIPOS_EIPD = ["Sensible", "Especial"];
export const esTipoSensible = (tipo: unknown): boolean => typeof tipo === "string" && TIPOS_EIPD.includes(tipo);

// Mecanismos que no habilitan una transferencia que sí existe.
const MECANISMOS_NO_HABILITANTES: readonly unknown[] = [NO_APLICA, PENDIENTE];

const SI = "Sí";
const NO = "No";

// Preguntas Sí/No con campos dependientes: con "Sí" los campos son obligatorios (por `motivo`); con "No" se ocultan en
// el formulario y se guardan con los valores de `limpieza`; pendiente, se muestran sin exigirse.
const DEPENDENCIAS: { pregunta: string; motivo: string; limpieza: Datos }[] = [
  {
    pregunta: "transferencia_internacional",
    motivo: "hay transferencia internacional",
    limpieza: { paises_destino: null, mecanismo_transferencia: NO_APLICA },
  },
  {
    pregunta: "intervienen_terceros",
    motivo: "intervienen encargados o destinatarios",
    limpieza: { encargados_destinatarios: null },
  },
];

// Sin valor: null, undefined o texto en blanco. La comparten validarRat y estas reglas.
export const vacio = (v: unknown): boolean => v == null || (typeof v === "string" && v.trim() === "");

// Disparadores de la EIPD en orden del artículo. El texto completa "Obligatorio: …".
const DISPARADORES_EIPD: { activo: (d: Datos, ctx: ContextoCondicional) => boolean; motivo: string }[] = [
  { activo: (d) => d.decisiones_automatizadas === "SI", motivo: "hay decisiones automatizadas o perfilamiento (art. 15 ter a)" },
  { activo: (d) => d.gran_escala === "SI", motivo: "el tratamiento es a gran escala (art. 15 ter b)" },
  { activo: (_d, ctx) => ctx.categoriaSensible, motivo: "se tratan datos sensibles o de categoría especial (art. 15 ter d)" },
  { activo: (d) => d.usa_ia === "SI", motivo: "usa IA o tecnología nueva (art. 15 ter, inciso 1)" },
];

// Motivos por los que la EIPD (o su justificación) es obligatoria; vacío = no se exige. Independiente de la base de licitud.
export function motivosEipd(datos: Datos, ctx: ContextoCondicional): string[] {
  return DISPARADORES_EIPD.filter((x) => x.activo(datos, ctx)).map((x) => x.motivo);
}

// Campos dependientes ocultos en el formulario: la respuesta que los activa es "No".
// Con "Sí" o pendiente se muestran (obligatorios solo con "Sí").
export function campoOculto(nombre: string, datos: Datos): boolean {
  return DEPENDENCIAS.some((d) => nombre in d.limpieza && datos[d.pregunta] === NO);
}

// Motivo por el que cada campo condicional es obligatorio ahora mismo (para marcarlo en el formulario).
export function requeridosCondicionales(datos: Datos, ctx: ContextoCondicional): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of DEPENDENCIAS) {
    if (datos[d.pregunta] === SI) for (const campo of Object.keys(d.limpieza)) out[campo] = d.motivo;
  }
  const eipd = motivosEipd(datos, ctx);
  // Todos los motivos: la API REST no tiene la nota del formulario, el error debe bastar solo.
  if (eipd.length) out.referencia_eipd = eipd.join("; ");
  return out;
}

// Errores de las reglas condicionales: dicen por qué el campo es obligatorio.
export function erroresCondicionales(datos: Datos, ctx: ContextoCondicional): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const [campo, motivo] of Object.entries(requeridosCondicionales(datos, ctx))) {
    if (vacio(datos[campo])) errores[campo] = `Obligatorio: ${motivo}`;
  }
  const mecanismo = datos.mecanismo_transferencia;
  if (datos.transferencia_internacional === SI && MECANISMOS_NO_HABILITANTES.includes(mecanismo)) {
    errores.mecanismo_transferencia = "Elige el mecanismo habilitante: hay transferencia internacional (no vale NO APLICA ni PENDIENTE)";
  }
  return errores;
}

// Con "No", los campos dependientes no aplican: se limpian al guardar para no dejar datos contradictorios.
// Devuelve solo los valores a forzar (vacío si no hay nada que limpiar).
export function limpiezaCondicional(datos: Datos): Datos {
  const out: Datos = {};
  for (const d of DEPENDENCIAS) if (datos[d.pregunta] === NO) Object.assign(out, d.limpieza);
  return out;
}
