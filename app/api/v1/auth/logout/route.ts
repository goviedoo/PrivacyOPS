import { cerrarSesionDe, COOKIE, conOrigenValido, cookieOpciones, sesionDeRequest } from "@/lib/auth";
import { json } from "@/lib/api";

// HU-02: invalida la sesión en servidor (incrementa version_sesion, así que todos los tokens del usuario dejan de valer)
// y audita el cierre. Sin sesión válida solo borra la cookie.
// conOrigenValido: el cierre de sesión también es una mutación con cookie (CSRF), así que valida Origin.
export const POST = conOrigenValido(async (req: Request) => {
  const sesion = await sesionDeRequest(req);
  if (sesion) await cerrarSesionDe(sesion.usuarioId);
  const res = json({ ok: true });
  res.cookies.set(COOKIE, "", cookieOpciones(0));
  return res;
});
