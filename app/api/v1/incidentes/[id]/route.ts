import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { json } from "@/lib/api";
import { obtenerIncidente } from "@/modules/incidentes/service";

type Ctx = { params: Promise<{ id: string }> };

// HU-26: detalle con RAT vinculados, evaluaciones y línea de tiempo. Sin DELETE: los incidentes no se eliminan.
export const GET = conPermiso<Ctx>("incidentes", "consultar", async (_req, _s, { params }) => {
  const inc = await obtenerIncidente(prisma, (await params).id);
  return inc ? json(inc) : json({ error: "Incidente no existe" }, 404);
});
