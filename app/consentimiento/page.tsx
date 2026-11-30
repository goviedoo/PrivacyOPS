import type { Metadata } from "next";
import { CabeceraPublica, PiePublico } from "../ejercer-derechos/_components/cabecera-publica";
import s from "../ejercer-derechos/_components/publico.module.css";
import { GestionConsentimientos } from "./_components/gestion-consentimientos";

export const metadata: Metadata = { title: "Tus consentimientos · DataLexIA" };

// Página pública del titular (sin sesión): aceptar, rechazar o retirar consentimientos. API en /api/v1/consentimientos.
export default function Consentimiento() {
  return (
    <div className={s.pagina}>
      <CabeceraPublica />
      <main className={s.principal}>
        <GestionConsentimientos />
      </main>
      <PiePublico />
    </div>
  );
}
