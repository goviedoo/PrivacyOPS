import { prisma } from "@/lib/prisma";
import { json } from "@/lib/api";
import { dashboardParaRol, obtenerDashboard } from "@/modules/dashboard/indicadores";
import { conPermiso, puede } from "@/modules/usuarios/permisos";
import { soloAsignadasA } from "@/modules/arco/busqueda";

// HU-33: dashboard para todos los roles (dashboard · consultar). Los indicadores RAT, incidentes y riesgos solo se
// devuelven a quien puede consultar ese módulo; a los demás roles se les devuelven ceros (no datos de otro módulo).
export const GET = conPermiso("dashboard", "consultar", async (_req, sesion) => {
  const d = await obtenerDashboard(prisma, new Date(), undefined, puede(sesion.rol, "riesgos", "consultar"), soloAsignadasA(sesion));
  return json(dashboardParaRol(d, sesion.rol, puede(sesion.rol, "rat", "consultar")));
});
