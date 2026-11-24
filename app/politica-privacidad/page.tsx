import type { Metadata } from "next";
import { CabeceraPublica, PiePublico } from "../ejercer-derechos/_components/cabecera-publica";
import s from "../ejercer-derechos/_components/publico.module.css";

export const metadata: Metadata = { title: "Política de privacidad · DataLexIA" };

// HU-06 criterio 5: la política es consultable antes de aceptar. El texto legal NO está aprobado:
// esta página es un borrador. Lo que no está confirmado se marca como pendiente; no completar con texto definitivo.
const PENDIENTE = (texto: string) => <em>[Pendiente: {texto}]</em>;

export default function PoliticaPrivacidad() {
  return (
    <div className={s.pagina}>
      <CabeceraPublica />
      <main className={s.principal}>
        <div className={s.intro}>
          <h1>Política de privacidad</h1>
        </div>
        <section className={`tarjeta ${s.tarjeta}`} aria-label="Contenido de la política">
          <p className="aviso aviso-alerta" role="note">
            <strong>Borrador pendiente de aprobación.</strong> Este texto no es la política de privacidad definitiva. No debe
            usarse como política vigente hasta que la apruebe el área legal.
          </p>

          <h2>Responsable del tratamiento</h2>
          <p>{PENDIENTE("razón social, RUT y domicilio del responsable")}</p>

          <h2>Datos que recibimos en tu solicitud</h2>
          <p>Para atender tu solicitud recibimos tu RUT, tu nombre completo, tu correo electrónico, el tipo de solicitud y la descripción que escribas.</p>

          <h2>Para qué los usamos</h2>
          <p>
            Comparamos los datos enviados con los que ya tenemos registrados para comprobar que la solicitud proviene de ti.
            Si coinciden, registramos la solicitud y le damos respuesta. {PENDIENTE("finalidades y base legal, por confirmar")}
          </p>

          <h2>Acreditación de tu identidad</h2>
          <p>
            No creamos cuentas ni pedimos contraseñas para ejercer tus derechos. Si los datos enviados no coinciden con los
            registrados, la solicitud no se crea y no te indicaremos qué dato no coincidió.
          </p>

          <h2>Plazo de respuesta</h2>
          <p>
            El plazo máximo de respuesta configurado en el sistema es de 30 días corridos desde la recepción.{" "}
            {PENDIENTE("confirmar el plazo legal aplicable")}
          </p>

          <h2>Tus derechos</h2>
          <p>Puedes solicitar: acceso, rectificación, supresión, oposición, portabilidad y bloqueo de tus datos.</p>
          <p>{PENDIENTE("descripción legal de cada derecho y procedimiento")}</p>

          <h2>Conservación, destinatarios y transferencias</h2>
          <p>{PENDIENTE("plazos de conservación, encargados y destinatarios, y transferencias internacionales")}</p>

          <h2>Contacto</h2>
          <p>{PENDIENTE("canal de contacto oficial")}</p>

          <h2>Cambios a esta política</h2>
          <p>{PENDIENTE("procedimiento de actualización y fecha de vigencia")}</p>
        </section>
      </main>
      <PiePublico />
    </div>
  );
}
