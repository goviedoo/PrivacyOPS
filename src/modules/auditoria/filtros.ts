// HU-34 criterio 5 y HU-35 criterio 5: filtros de la auditoría leídos desde la URL. Solo funciones puras.
// La URL nunca lleva datos personales: el usuario se filtra por su ID interno (USR-…), jamás por correo.
import { finDiaSantiago, inicioDiaSantiago } from "../../lib/fecha";
import { leerTexto } from "../../lib/query";
import { ENTIDADES_AUDITADAS } from "../usuarios/matriz";

// ID de usuario interno: letras, dígitos, guion y guion bajo. Un correo (con @ o punto) no lo cumple.
export const PATRON_ID_USUARIO = /^[A-Za-z0-9_-]{1,30}$/;

export type OrdenAuditoria = "desc" | "asc";

export type FiltrosAuditoriaUrl = {
  usuario_id?: string;
  modulo?: string; // valor de ENTIDADES_AUDITADAS (matriz)
  accion?: string; // prefijo de la acción
  desdeTexto: string; // YYYY-MM-DD válido o ""
  hastaTexto: string;
  desde?: Date;
  hasta?: Date;
  orden: OrdenAuditoria; // por fecha; desc es el defecto
};

// Valores inválidos se descartan: un correo en usuario_id, un módulo que no existe o una fecha mal formada no filtran nada.
export function leerFiltrosAuditoria(sp: URLSearchParams): FiltrosAuditoriaUrl {
  const usuarioTexto = leerTexto(sp, "usuario_id", 30).valor ?? "";
  const moduloTexto = sp.get("modulo") ?? "";
  const desde = inicioDiaSantiago(sp.get("desde") ?? "");
  const hasta = finDiaSantiago(sp.get("hasta") ?? "");
  return {
    usuario_id: PATRON_ID_USUARIO.test(usuarioTexto) ? usuarioTexto : undefined,
    modulo: (ENTIDADES_AUDITADAS as readonly string[]).includes(moduloTexto) ? moduloTexto : undefined,
    accion: leerTexto(sp, "accion", 60).valor,
    desdeTexto: desde ? (sp.get("desde") ?? "") : "",
    hastaTexto: hasta ? (sp.get("hasta") ?? "") : "",
    desde: desde ?? undefined,
    hasta: hasta ?? undefined,
    orden: sp.get("orden") === "asc" ? "asc" : "desc",
  };
}

// Query string con solo lo que difiere del defecto, más los extra (page, pageSize). Para los enlaces de la UI.
export function queryAuditoria(f: FiltrosAuditoriaUrl, extra: Record<string, string | number | undefined> = {}): string {
  const p = new URLSearchParams();
  if (f.usuario_id) p.set("usuario_id", f.usuario_id);
  if (f.modulo) p.set("modulo", f.modulo);
  if (f.accion) p.set("accion", f.accion);
  if (f.desdeTexto) p.set("desde", f.desdeTexto);
  if (f.hastaTexto) p.set("hasta", f.hastaTexto);
  if (f.orden !== "desc") p.set("orden", f.orden);
  for (const [clave, valor] of Object.entries(extra)) {
    if (valor !== undefined && valor !== "") p.set(clave, String(valor));
  }
  const texto = p.toString();
  return texto ? `?${texto}` : "";
}
