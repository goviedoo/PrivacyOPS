import type { Metadata } from "next";
import { CabeceraPublica, PiePublico } from "./_components/cabecera-publica";
import { FormularioArco } from "./_components/formulario-arco";
import s from "./_components/publico.module.css";

export const metadata: Metadata = { title: "Ejerce tus derechos · DataLexIA" };

// HU-06: formulario público ARCO+. Ruta fuera de /panel: sin sesión ni cuenta.
// Envía a POST /api/v1/arco, que acredita al titular de forma implícita (ver src/modules/arco/service.ts).
export default function EjercerDerechos() {
  return (
    <div className={s.pagina}>
      <CabeceraPublica />
      <main className={s.principal}>
        <FormularioArco />
      </main>
      <PiePublico />
    </div>
  );
}
