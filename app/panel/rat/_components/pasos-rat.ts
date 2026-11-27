// Pasos del formulario RAT: definición de campos, catálogos y marcas. Sin React: lo usan la página (servidor, para
// enviar solo los valores de estos campos) y el formulario (cliente).
import { ENUMS_RAT, type Catalogos } from "@/modules/rat/catalogos";
import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION } from "@/modules/rat/requeridos";
import { ESTADO, PENDIENTE, PENDIENTE_INFORMAR, type EstadoRegistro } from "@/modules/rat/dominios";
import { campoOculto, erroresCondicionales, requeridosCondicionales, type ContextoCondicional } from "@/modules/rat/condicionales";

export type Opcion = { value: string; label: string };
export type CampoDef = { name: string; label: string; ayuda?: string; tipo?: "area" | "fecha" | "select"; opciones?: Opcion[]; entradaLicitud?: "K" | "R" | "S" };

// Campos que alimentan la sugerencia de base (logica-sugerencia-base-licitud.md §2).
export const ETIQUETA_ENTRADA: Record<"K" | "R" | "S", string> = { K: "Entrada K · finalidad", R: "Entrada R · titulares", S: "Entrada S · dato más sensible" };
export type Paso = { titulo: string; intro: string; campos: CampoDef[]; sugerencia?: boolean };

export const enumOpts = (xs: string[]): Opcion[] => xs.map((x) => ({ value: x, label: x.replaceAll("_", " ") }));

// Cinco pasos en el orden de la hoja RAT. Cada campo tiene una ayuda corta en lenguaje simple.
export function pasos(c: Catalogos): Paso[] {
  const sino = enumOpts(c.enums.siNoPendiente);
  const sinoTexto = c.enums.siNoPendienteTexto.map((x) => ({ value: x, label: x }));
  const fk = (xs: { id: string; nombre: string }[]): Opcion[] => xs.map((x) => ({ value: x.id, label: x.nombre }));
  return [
    {
      titulo: "Actividad",
      intro: "Describe la actividad en lenguaje simple. Es lo primero que revisará quien valide el registro.",
      campos: [
        { name: "proceso", label: "Proceso", ayuda: "Ej.: Gestión comercial" },
        { name: "subproceso", label: "Subproceso", ayuda: "Opcional" },
        { name: "actividad_tratamiento", label: "Actividad de tratamiento", ayuda: "Ej.: Envío de estado de cuenta" },
        { name: "descripcion", label: "Descripción", tipo: "area", ayuda: "Qué se hace con los datos y para qué, en dos o tres líneas" },
        { name: "area_propietaria", label: "Área propietaria", ayuda: "La unidad que decide cómo opera este proceso" },
        { name: "responsable_interno", label: "Responsable interno", ayuda: "Cargo, no nombre de persona" },
        { name: "estado_actividad", label: "Estado de la actividad", tipo: "select", opciones: enumOpts(c.enums.estadoActividad) },
      ],
    },
    {
      titulo: "Finalidad y licitud",
      intro: "Los campos marcados en azul (K, R y S) determinan la base de licitud sugerida. Completa esos tres primero.",
      sugerencia: true,
      campos: [
        { name: "cat_finalidad_id", label: "Finalidad", tipo: "select", opciones: fk(c.finalidades.map((x) => ({ id: x.cat_finalidad_id, nombre: x.nombre }))), entradaLicitud: "K" },
        { name: "finalidad_especifica", label: "Finalidad específica", tipo: "area", ayuda: "Para qué se usan exactamente los datos en esta actividad" },
        { name: "cat_categoria_titular_id", label: "Categoría de titulares", tipo: "select", opciones: fk(c.categoriasTitular.map((x) => ({ id: x.cat_categoria_titular_id, nombre: x.nombre }))), entradaLicitud: "R" },
        { name: "categoria_dato_max_id", label: "Categoría de dato más sensible", tipo: "select", opciones: fk(c.categoriasDato.map((x) => ({ id: x.cat_categoria_dato_id, nombre: x.nombre }))), ayuda: "Si tratas más de una, elige la más sensible", entradaLicitud: "S" },
        { name: "fundamento_licitud", label: "Fundamento legal", tipo: "area", ayuda: "Norma con artículo o una explicación breve" },
        { name: "evidencia_licitud", label: "Evidencia de la licitud", tipo: "area", ayuda: "Documento que lo respalda, con nombre y versión" },
        { name: "estado_info_licitud", label: "Estado de la información de licitud", tipo: "select", opciones: enumOpts(c.enums.estadoInfoLicitud) },
      ],
    },
    {
      titulo: "Datos y origen",
      intro: "Qué datos se usan, de dónde vienen y cómo se procesan.",
      campos: [
        { name: "categorias_datos_detalle", label: "Todas las categorías de datos", tipo: "area", ayuda: "Separadas por coma. No escribas datos de personas" },
        { name: "origen_datos", label: "Origen de los datos", tipo: "select", opciones: enumOpts(c.enums.origenDatos) },
        { name: "mecanismo_obtencion", label: "Cómo se obtienen", tipo: "area", ayuda: "Formulario, contrato, API, carga masiva…" },
        { name: "operaciones", label: "Operaciones realizadas", tipo: "area", ayuda: "Recolección, registro, consulta, comunicación…" },
        { name: "sistemas", label: "Sistemas, aplicaciones y soportes", tipo: "area", ayuda: "Nombre genérico, sin direcciones ni claves" },
        { name: "decisiones_automatizadas", label: "¿Decisiones automatizadas o perfilamiento?", tipo: "select", opciones: sino },
        { name: "gran_escala", label: "¿Tratamiento a gran escala?", tipo: "select", opciones: sino },
        { name: "usa_ia", label: "¿Usa IA o tecnología nueva?", tipo: "select", opciones: sino },
      ],
    },
    {
      titulo: "Terceros y conservación",
      intro: "Quién más recibe o trata los datos, y cuánto tiempo se conservan.",
      campos: [
        { name: "intervienen_terceros", label: "¿Intervienen encargados o destinatarios?", tipo: "select", opciones: sinoTexto },
        { name: "encargados_destinatarios", label: "Encargados y destinatarios", tipo: "area", ayuda: "Nombre del proveedor o destinatario y su función" },
        { name: "transferencia_internacional", label: "¿Transferencia internacional?", tipo: "select", opciones: sinoTexto },
        { name: "paises_destino", label: "País(es) de destino", tipo: "area" },
        { name: "mecanismo_transferencia", label: "Mecanismo habilitante de la transferencia", tipo: "select", opciones: enumOpts(c.enums.mecanismoTransferencia) },
        { name: "plazo_conservacion", label: "Plazo de conservación", tipo: "area", ayuda: "Ej.: 5 años desde el término del contrato" },
        { name: "fundamento_plazo_eliminacion", label: "Fundamento del plazo y forma de eliminación", tipo: "area" },
      ],
    },
    {
      titulo: "Seguridad, información y control",
      intro: "Cómo se protegen los datos, cómo se informa al titular y quién valida el registro.",
      campos: [
        { name: "medidas_seguridad", label: "Medidas de seguridad", tipo: "area", ayuda: "Descripción general, sin contraseñas ni direcciones IP" },
        { name: "evidencia_seguridad", label: "Evidencia de seguridad", tipo: "area", ayuda: "Política o procedimiento, con versión" },
        { name: "medio_informacion", label: "Medio de información al titular", tipo: "select", opciones: enumOpts(c.enums.medioInformacion) },
        { name: "referencia_aviso", label: "Aviso o política (versión y URL)" },
        { name: "canal_derechos", label: "Canal para ejercer derechos", ayuda: "Correo o formulario que se monitorea" },
        { name: "referencia_eipd", label: "Referencia de la EIPD o justificación", tipo: "area", ayuda: "Ej.: EIPD-2026-03 v1.2, o por qué no corresponde hacerla" },
        { name: "fecha_ultima_revision", label: "Fecha de última revisión", tipo: "fecha" },
        { name: "validado_por_cargo", label: "Validado por (cargo)", ayuda: "Cargo de quien revisa, por ejemplo Oficial de Cumplimiento" },
        { name: "observaciones", label: "Observaciones", tipo: "area", ayuda: "De dónde salió la información, si hubo entrevistas, etc." },
      ],
    },
  ];
}

// Marca de obligatoriedad según el estado contra el que valida el guardado (validarRat: Borrador para un RAT nuevo o en
// borrador, estadoAlEditar para uno en revisión o validado). Lo que ese estado ya exige es "obligatorio"; lo que exigirá un
// estado posterior se anuncia. Las obligatorias por una regla condicional (condicionales.ts) las marca el formulario en vivo.
export function marca(name: string, destino: EstadoRegistro = ESTADO.BORRADOR): string | null {
  if ((REQUERIDOS_BORRADOR as readonly string[]).includes(name)) return "obligatorio";
  if ((REQUERIDOS_EN_REVISION as readonly string[]).includes(name)) return destino !== ESTADO.BORRADOR ? "obligatorio" : "para enviar a revisión";
  if ((REQUERIDOS_APROBADO as readonly string[]).includes(name)) return destino === ESTADO.VALIDADO ? "obligatorio" : "para aprobar";
  return null;
}

export type CompletitudPaso = {
  requeridos: number;
  requeridosCompletos: number;
  opcionales: number;
  opcionalesCompletos: number;
  completo: boolean;
  pct: number; // obligatorios completos, 0–100 (100 si el paso no tiene obligatorios)
  // Selecciones visibles respondidas "pendiente": el paso puede estar completo y aún tener respuestas por confirmar.
  pendientes: number;
};

const RESPUESTAS_PENDIENTES = new Set<string>([PENDIENTE, PENDIENTE_INFORMAR]);

// Reglas condicionales vigentes para unos valores: qué campos exigen ahora (con su motivo) y cuáles rechazan su valor.
// Dependen de todo el formulario, no de un paso: se calculan una vez y sirven a la completitud de todos los pasos.
export type ReglasCondicionales = { requeridos: Record<string, string>; errores: Record<string, string> };

export function reglasCondicionales(valores: Record<string, string>, ctx: ContextoCondicional): ReglasCondicionales {
  return { requeridos: requeridosCondicionales(valores, ctx), errores: erroresCondicionales(valores, ctx) };
}

// Avance de un paso (ayuda del formulario; no es la completitud del registro de vigencia.ts). Cuenta como obligatorios los
// marcados "obligatorio" y los que una regla condicional exige ahora; el resto de los visibles son opcionales. Los campos
// ocultos por una respuesta "No" no cuentan. Un condicional con valor que la regla rechaza (p. ej. mecanismo NO APLICA
// con transferencia) no está completo. `reglas`: reglasCondicionales de los mismos valores. `destino` es el mismo estado contra el que valida el guardado (ver marca).
export function completitudPaso(
  campos: CampoDef[],
  valores: Record<string, string>,
  { requeridos: condicionales, errores }: ReglasCondicionales,
  destino: EstadoRegistro = ESTADO.BORRADOR,
): CompletitudPaso {
  const r = { requeridos: 0, requeridosCompletos: 0, opcionales: 0, opcionalesCompletos: 0, pendientes: 0 };
  for (const c of campos) {
    if (campoOculto(c.name, valores)) continue;
    const lleno = (valores[c.name] ?? "").trim() !== "";
    if (c.tipo === "select" && RESPUESTAS_PENDIENTES.has(valores[c.name] ?? "")) r.pendientes++;
    if (marca(c.name, destino) === "obligatorio" || c.name in condicionales) {
      r.requeridos++;
      if (lleno && !errores[c.name]) r.requeridosCompletos++;
    } else {
      r.opcionales++;
      if (lleno) r.opcionalesCompletos++;
    }
  }
  const pct = r.requeridos ? Math.round((r.requeridosCompletos / r.requeridos) * 100) : 100;
  return { ...r, completo: r.requeridosCompletos === r.requeridos, pct };
}

// Etiqueta legible de cada columna del RAT (p. ej. para la auditoría). Las etiquetas no dependen de los catálogos:
// se arman los pasos sin catálogos de la BD. Incluye las columnas que se guardan con otro nombre que el campo.
function etiquetasCamposRat(): Record<string, string> {
  const c: Catalogos = { finalidades: [], categoriasTitular: [], categoriasDato: [], enums: ENUMS_RAT };
  const mapa: Record<string, string> = Object.fromEntries(pasos(c).flatMap((p) => p.campos.map((x) => [x.name, x.label])));
  mapa.area_propietaria_id = mapa.area_propietaria;
  mapa.cat_base_licitud_id = "Base de licitud";
  mapa.estado_registro = "Estado del registro";
  return mapa;
}

// Columnas del RAT con su etiqueta del formulario: "RAT editado" muestra "Proceso", no "proceso".
export const CAMPOS_RAT = etiquetasCamposRat();

// Nombres de todos los campos de los pasos (lo que el formulario lee y envía): el servidor solo pasa estos valores al cliente.
export function nombresCampos(c: Catalogos): string[] {
  return pasos(c).flatMap((p) => p.campos.map((x) => x.name));
}
