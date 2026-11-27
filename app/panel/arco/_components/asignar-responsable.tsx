"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";

type Operativo = { usuario_id: string; nombre: string };
type Props = { solicitudId: string; responsable: Operativo | null; operativos: Operativo[] };

const CAMPO = "responsable_id";
const SIN_RESPONSABLE = "";

// DPO o SUPERADMIN: elige el operativo que evalúa la solicitud, o ninguno. Solo ese responsable puede cambiar su estado (OPERATIVO).
export function AsignarResponsable({ solicitudId, responsable, operativos }: Props) {
  const router = useRouter();
  // Un responsable que ya no está activo no aparece en la lista: se añade para que el select no muestre otra opción.
  const opciones = responsable && !operativos.some((o) => o.usuario_id === responsable.usuario_id) ? [responsable, ...operativos] : operativos;
  const idResponsable = responsable?.usuario_id ?? null;
  const [valor, setValor] = useState(idResponsable ?? SIN_RESPONSABLE);
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const contenedor = useFocoErrores<HTMLFormElement>(errores);
  // Si el servidor cambia el responsable (p. ej. tras un 409 o desde otra pestaña), el select vuelve a ese valor.
  useEffect(() => {
    setValor(idResponsable ?? SIN_RESPONSABLE);
  }, [idResponsable]);

  async function asignar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErrores({});
    setGeneral("");
    try {
      const r = await enviarJson(`/api/v1/arco/${solicitudId}/responsable`, "PATCH", { responsable_id: valor || null });
      if (r.ok) {
        router.refresh();
        return;
      }
      // 409: la solicitud se cerró o cambió. Se recarga para mostrar su situación real.
      if (r.status === 409) {
        setValor(idResponsable ?? SIN_RESPONSABLE);
        router.refresh();
      }
      const datos = erroresDe(r.data);
      const campos = datos.errors ?? {};
      setErrores(campos);
      setGeneral(campos[CAMPO] ? "" : (datos.error ?? "No se pudo asignar el responsable"));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form ref={contenedor} className="acciones-arco" onSubmit={asignar}>
      <CampoFormulario id={CAMPO} etiqueta="Responsable" requerido={false} marca={null} error={errores[CAMPO]}>
        <select id={CAMPO} value={valor} onChange={(e) => setValor(e.target.value)} {...atributosCampo(CAMPO, undefined, errores[CAMPO])}>
          <option value={SIN_RESPONSABLE}>Sin responsable</option>
          {opciones.map((o) => (
            <option key={o.usuario_id} value={o.usuario_id}>{o.nombre}</option>
          ))}
        </select>
      </CampoFormulario>
      <div className="botones-arco">
        <button type="submit" className="btn btn-pill" disabled={enviando}>Asignar</button>
      </div>
      {general && <p className="error-campo" role="alert">{general}</p>}
    </form>
  );
}
