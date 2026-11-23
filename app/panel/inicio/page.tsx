import Link from "next/link";
import { Icono, type NombreIcono } from "../../_components/iconos";
import { CabeceraVistaPrevia } from "../_components/cabecera";
import { ALERTAS, ESTADO_TRATAMIENTOS, PULSO } from "../_datos/ejemplo";

const ACCESOS: { texto: string; detalle: string; href: string; icono: NombreIcono }[] = [
  { texto: "Nuevo RAT", detalle: "Registrar una actividad de tratamiento", href: "/panel/rat/nuevo", icono: "mas" },
  { texto: "Evaluar incidente", detalle: "Impacto, riesgo y decisión de notificar", href: "/panel/incidentes", icono: "alerta" },
  { texto: "Reportes de mitigación", detalle: "Generar y revisar envíos", href: "/panel/reportes", icono: "documento" },
  { texto: "Crear usuario interno", detalle: "Cuentas y roles", href: "/panel/usuarios", icono: "usuarios" },
];

export default function Inicio() {
  const { aprobados, revision, borradores, completitud } = ESTADO_TRATAMIENTOS;
  const total = aprobados + revision + borradores;
  const segmentos = [
    { n: "Aprobados", v: aprobados, clase: "seg-exito" },
    { n: "En revisión", v: revision, clase: "seg-info" },
    { n: "Borradores", v: borradores, clase: "seg-neutro" },
  ];

  return (
    <>
      <CabeceraVistaPrevia titulo="Inicio" descripcion="Lo que requiere atención hoy en el programa de cumplimiento." />

      <section className="pulso" aria-label="Indicadores generales">
        {PULSO.map((p) => (
          <Link key={p.etiqueta} href={p.href} className="pulso-item">
            <span className="pulso-etiqueta">{p.etiqueta}</span>
            <span className="pulso-valor">{p.valor}</span>
            <span className={`pulso-nota ${p.tono ? `nota-${p.tono}` : ""}`}>{p.nota}</span>
          </Link>
        ))}
      </section>

      <div className="rejilla-inicio">
        <section className="tarjeta tarjeta-tabla">
          <div className="cabecera-tarjeta">
            <div>
              <h2>Alertas prioritarias</h2>
              <p className="muted">Ordenadas por criticidad y fecha</p>
            </div>
            <span className="badge badge-peligro sin-punto">{ALERTAS.filter((a) => a.tono.includes("peligro")).length} críticas</span>
          </div>
          <ul className="alertas">
            {ALERTAS.map((a) => (
              <li key={a.titulo + a.detalle}>
                <Link href={a.href} className="alerta-fila">
                  <span className="alerta-modulo">{a.modulo}</span>
                  <span className="alerta-texto">
                    <strong>{a.titulo}</strong>
                    <span>{a.detalle}</span>
                  </span>
                  <span className={a.tono}>{a.estado}</span>
                  <Icono nombre="derecha" className="icono alerta-chevron" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="columna-inicio">
          <section className="tarjeta">
            <h2>Estado de tratamientos</h2>
            <p className="muted">{total} RAT registrados · completitud promedio {completitud}%</p>
            <div className="barra-segmentada" role="img" aria-label={segmentos.map((s) => `${s.n}: ${s.v}`).join(", ")}>
              {segmentos.map((s) => <span key={s.n} className={s.clase} style={{ flexGrow: s.v }} />)}
            </div>
            <ul className="leyenda">
              {segmentos.map((s) => (
                <li key={s.n}><span className={`leyenda-punto ${s.clase}`} />{s.n}<strong>{s.v}</strong></li>
              ))}
            </ul>
          </section>

          <section className="tarjeta">
            <h2>Accesos rápidos</h2>
            <ul className="accesos">
              {ACCESOS.map((a) => (
                <li key={a.texto}>
                  <Link href={a.href}>
                    <span className="accesos-icono"><Icono nombre={a.icono} /></span>
                    <span><strong>{a.texto}</strong><small>{a.detalle}</small></span>
                    <Icono nombre="derecha" className="icono accesos-chevron" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
