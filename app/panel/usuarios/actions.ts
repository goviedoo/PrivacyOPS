"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { resultadoDeError, SIN_PERMISO, sesionAutorizada, type ResultadoAccion } from "@/lib/acciones";
import { actualizarUsuario, crearUsuario, type CambiosUsuario } from "@/modules/usuarios/servicio";

// HU-03 / HU-04. Reglas y validación en el servicio (src/modules/usuarios/servicio.ts); aquí solo se recoge el formulario.
// Éxito: redirect al listado con ?aviso= (la página muestra el mensaje). Error: resultado con errores por campo.

// usuarioId null = alta; con id = edición de datos y rol.
export async function guardarUsuario(usuarioId: string | null, _previo: ResultadoAccion | null, formData: FormData): Promise<ResultadoAccion> {
  const sesion = await sesionAutorizada("cuentas", "gestionar");
  if (!sesion) return SIN_PERMISO;

  const texto = (campo: string) => String(formData.get(campo) ?? "");
  const nombre = texto("nombre");
  const correo = texto("correo_electronico");
  const telefono = texto("telefono");
  const tipoRol = texto("tipo_rol");

  try {
    if (usuarioId) {
      const cambios: CambiosUsuario = { nombre, correo_electronico: correo, telefono };
      // El SUPERADMIN no muestra el selector de rol: el campo no llega y no se cambia.
      if (formData.has("tipo_rol")) cambios.tipo_rol = tipoRol;
      await actualizarUsuario(prisma, usuarioId, cambios, sesion);
    } else {
      const password = texto("password");
      const confirmacion = texto("confirmacion");
      if (password !== confirmacion) return { ok: false, errores: { confirmacion: "Las contraseñas no coinciden" } };
      await crearUsuario(prisma, { nombre, correo_electronico: correo, telefono, tipo_rol: tipoRol, password }, sesion);
    }
  } catch (e) {
    return resultadoDeError(e);
  }
  redirect(`/panel/usuarios?aviso=${usuarioId ? "actualizado" : "creado"}`);
}

// HU-04 criterio 5: activar o desactivar (la desactivación es lógica). Se llama con el id y el estado nuevo ya ligados.
export async function cambiarEstadoCuenta(usuarioId: string, activar: boolean, _previo: ResultadoAccion | null, _formData: FormData): Promise<ResultadoAccion> {
  const sesion = await sesionAutorizada("cuentas", "gestionar");
  if (!sesion) return SIN_PERMISO;
  try {
    await actualizarUsuario(prisma, usuarioId, { activo: activar }, sesion);
  } catch (e) {
    return resultadoDeError(e);
  }
  redirect(`/panel/usuarios?aviso=${activar ? "activada" : "desactivada"}`);
}
