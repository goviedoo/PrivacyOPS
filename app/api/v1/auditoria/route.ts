import { prisma } from "@/lib/prisma";
import { json } from "@/lib/api";
import { esFechaIso, finDiaSantiago, inicioDiaSantiago } from "@/lib/fecha";
import { leerPaginacion, PAGE_SIZE_DEFECTO } from "@/lib/paginacion";
import { leerTexto } from "@/lib/query";
import { conPermiso } from "@/modules/usuarios/permisos";
import { ENTIDADES_AUDITADAS } from "@/modules/usuarios/matriz";
import { listarAuditoria, type FiltrosAuditoria } from "@/modules/auditoria/consulta";

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const INICIO_FECHA = /^\d{4}-\d{2}-\d{2}/;

// desde/hasta: YYYY-MM-DD (día de Santiago; "hasta" incluye el día completo) o fecha ISO completa.
// Una fecha con forma YYYY-MM-DD que no existe (2026-02-31) es inválida; no se deja que JS la desplace.
function leerFecha(texto: string, esHasta: boolean): Date | null {
  if (INICIO_FECHA.test(texto) && !esFechaIso(texto.slice(0, 10))) return null;
  if (SOLO_FECHA.test(texto)) return esHasta ? finDiaSantiago(texto) : inicioDiaSantiago(texto);
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? null : d;
}

// HU-34: consulta de auditoría (auditoria · consultar: SUPERADMIN, DPO y AUDITOR). Parámetros con whitelist, sin SQL crudo.
export const GET = conPermiso("auditoria", "consultar", async (req, sesion) => {
  const sp = new URL(req.url).searchParams;
  const errors: Record<string, string> = {};
  const f: FiltrosAuditoria = { page: 1, pageSize: PAGE_SIZE_DEFECTO, rol: sesion.rol };

  const desde = sp.get("desde");
  if (desde) {
    const d = leerFecha(desde, false);
    if (d) f.desde = d;
    else errors.desde = "Fecha no válida";
  }
  const hasta = sp.get("hasta");
  if (hasta) {
    const d = leerFecha(hasta, true);
    if (d) f.hasta = d;
    else errors.hasta = "Fecha no válida";
  }
  if (f.desde && f.hasta && f.desde > f.hasta) errors.desde = "Debe ser anterior o igual a hasta";

  const usuario = leerTexto(sp, "usuario_id", 30);
  if (usuario.error) errors.usuario_id = usuario.error;
  else f.usuario_id = usuario.valor;

  const modulo = leerTexto(sp, "modulo");
  if (modulo.valor !== undefined && !(ENTIDADES_AUDITADAS as readonly string[]).includes(modulo.valor)) errors.modulo = "Módulo no válido";
  else f.modulo = modulo.valor;

  const accion = leerTexto(sp, "accion", 60);
  if (accion.error) errors.accion = accion.error;
  else f.accion = accion.valor;

  const pag = leerPaginacion(sp);
  Object.assign(errors, pag.errors);
  f.page = pag.page;
  f.pageSize = pag.pageSize;

  if (Object.keys(errors).length) return json({ error: "Filtro no válido", errors }, 422);
  return json(await listarAuditoria(prisma, f));
});
