"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { UsuarioVista } from "@/modules/usuarios/servicio";
import type { ResultadoAccion } from "@/lib/acciones";
import { rolEtiqueta } from "../../_components/etiquetas";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { guardarUsuario } from "../actions";
import { DEMO, DEMO_USUARIO } from "@/lib/demo";

// Roles asignables desde la UI (HU-03 criterio 2). Copia de ROLES_ASIGNABLES: el servicio no se importa en cliente.
const ROLES_FORMULARIO = ["DPO", "AUDITOR", "OPERATIVO"] as const;

type Errores = Record<string, string>;
type Props = { modo: "alta" } | { modo: "edicion"; usuario: UsuarioVista };

// Referencia estable: useFocoErrores enfoca al cambiar el objeto de errores, así que no se crea uno nuevo en cada render.
const SIN_ERRORES: Errores = {};

// Alta (crearUsuario) y edición (actualizarUsuario) por Server Action. Errores por campo junto al control (HU-03 criterio 7).
// Éxito: la acción redirige al listado con ?aviso=.
export function FormularioUsuario(props: Props) {
  const edicion = props.modo === "edicion";
  const usuario = props.modo === "edicion" ? props.usuario : undefined;
  const esSuperadmin = usuario?.tipo_rol === "SUPERADMIN";

  const [nombre, setNombre] = useState(usuario?.nombre ?? (DEMO ? DEMO_USUARIO.nombre : ""));
  const [correo, setCorreo] = useState(usuario?.correo_electronico ?? (DEMO ? DEMO_USUARIO.correo : ""));
  const [telefono, setTelefono] = useState(usuario?.telefono ?? (DEMO && !usuario ? DEMO_USUARIO.telefono : ""));
  const [rol, setRol] = useState<string>(usuario && !esSuperadmin ? usuario.tipo_rol : "AUDITOR");
  const [password, setPassword] = useState(DEMO && !usuario ? DEMO_USUARIO.password : "");
  const [confirmacion, setConfirmacion] = useState(DEMO && !usuario ? DEMO_USUARIO.password : "");

  const [resultado, accion, enviando] = useActionState<ResultadoAccion | null, FormData>(
    guardarUsuario.bind(null, usuario?.usuario_id ?? null),
    null,
  );
  const errores: Errores = resultado && !resultado.ok && resultado.errores ? resultado.errores : SIN_ERRORES;
  const general = resultado && !resultado.ok
    ? Object.keys(errores).length > 0 ? "Revisa los campos marcados." : (resultado.error ?? "No se pudo guardar. Intenta nuevamente.")
    : "";
  const formulario = useFocoErrores<HTMLFormElement>(errores);

  const ayudaTelefono = "Solo dígitos, + y espacios.";
  const ayudaPassword = "Mínimo 12 caracteres, con al menos una letra y un número.";

  return (
    <form ref={formulario} action={accion} noValidate>
      {general && <p className="aviso aviso-error" role="alert">{general}</p>}

      <div className="rejilla">
        <CampoFormulario id="nombre" etiqueta="Nombre completo" requerido error={errores.nombre}>
          <input id="nombre" name="nombre" autoComplete="name" required maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)}
            {...atributosCampo("nombre", undefined, errores.nombre)} />
        </CampoFormulario>

        <CampoFormulario id="correo_electronico" etiqueta="Correo electrónico" requerido error={errores.correo_electronico}>
          <input id="correo_electronico" name="correo_electronico" type="email" autoComplete="email" required value={correo} onChange={(e) => setCorreo(e.target.value)}
            {...atributosCampo("correo_electronico", undefined, errores.correo_electronico)} />
        </CampoFormulario>

        <CampoFormulario id="telefono" etiqueta="Teléfono" requerido={false} ayuda={ayudaTelefono} error={errores.telefono}>
          <input id="telefono" name="telefono" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={telefono} onChange={(e) => setTelefono(e.target.value)}
            {...atributosCampo("telefono", ayudaTelefono, errores.telefono)} />
        </CampoFormulario>

        {esSuperadmin ? (
          <div className="campo">
            <span className="etiqueta-fija">Rol</span>
            <p className="rol-fijo">Superadministrador</p>
            <span className="ayuda">Se asigna en la configuración inicial y no se cambia desde aquí.</span>
          </div>
        ) : (
          <CampoFormulario id="tipo_rol" etiqueta="Rol" requerido error={errores.tipo_rol}>
            <select id="tipo_rol" name="tipo_rol" required value={rol} onChange={(e) => setRol(e.target.value)}
              {...atributosCampo("tipo_rol", undefined, errores.tipo_rol)}>
              {ROLES_FORMULARIO.map((r) => (
                <option key={r} value={r}>{rolEtiqueta(r, { numerado: true })}</option>
              ))}
            </select>
          </CampoFormulario>
        )}

        {!edicion && (
          <>
            <CampoFormulario id="password" etiqueta="Contraseña" requerido ayuda={ayudaPassword} error={errores.password}>
              <input id="password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)}
                {...atributosCampo("password", ayudaPassword, errores.password)} />
            </CampoFormulario>

            <CampoFormulario id="confirmacion" etiqueta="Confirmar contraseña" requerido error={errores.confirmacion}>
              <input id="confirmacion" name="confirmacion" type="password" autoComplete="new-password" required value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)}
                {...atributosCampo("confirmacion", undefined, errores.confirmacion)} />
            </CampoFormulario>
          </>
        )}
      </div>

      <div className="acciones">
        <button className="btn btn-primario" type="submit" disabled={enviando}>
          {enviando ? "Guardando…" : edicion ? "Guardar cambios" : "Crear usuario"}
        </button>
        <Link className="btn" href="/panel/usuarios">Cancelar</Link>
      </div>
    </form>
  );
}
