import { prisma } from "@/lib/prisma";
import { json } from "@/lib/api";
import { conPermiso } from "@/modules/usuarios/permisos";

type Ctx = { params: Promise<{ id: string }> };

// GET: estado y responsable de la solicitud. El detalle lo consulta cada pocos segundos para recargarse si cambió algo.
// Contrato fijo: solo estos dos campos. La carpeta conserva el nombre "activo" porque lo usa el frontend.
export const GET = conPermiso<Ctx>("arco", "consultar", async (_req, sesion, { params }) => {
  const s = await prisma.solicitud_arco.findUnique({
    where: { solicitud_arco_id: (await params).id },
    select: { estado_arco_id: true, responsable_id: true },
  });
  // Un OPERATIVO solo ve sus asignadas: si se la reasignaron, el 404 hace que el detalle se recargue (y muestre 404).
  if (!s || (sesion.rol === "OPERATIVO" && s.responsable_id !== sesion.usuarioId)) return json({ error: "Solicitud no encontrada" }, 404);
  return json({ estado_arco_id: s.estado_arco_id, responsable_id: s.responsable_id });
});
