// DATOS DE EJEMPLO para las pantallas en vista previa (Incidentes, Reportes, Riesgos y KPIs). Tomados del mockup "PRIVACY OPS — Mockup MVP". No vienen de la BD:
// estas pantallas son sólo interfaz hasta que existan sus servicios y API. Reemplazar por consultas reales.

export type Nivel = "Bajo" | "Medio" | "Alto" | "Crítico";
export const NIVELES: Nivel[] = ["Bajo", "Medio", "Alto", "Crítico"];

// Tono de badge por nivel de riesgo o severidad (mismo vocabulario de color que RAT y ARCO+).
export const TONO_NIVEL: Record<Nivel, string> = {
  Bajo: "badge badge-exito",
  Medio: "badge badge-advertencia",
  Alto: "badge badge-alerta",
  Crítico: "badge badge-peligro",
};

// Matriz probabilidad × impacto (filas: impacto de Crítico a Bajo; columnas: probabilidad de Baja a Crítica).
export const MATRIZ: { impacto: Nivel; celdas: Nivel[] }[] = [
  { impacto: "Crítico", celdas: ["Alto", "Crítico", "Crítico", "Crítico"] },
  { impacto: "Alto", celdas: ["Medio", "Alto", "Crítico", "Crítico"] },
  { impacto: "Medio", celdas: ["Bajo", "Medio", "Alto", "Crítico"] },
  { impacto: "Bajo", celdas: ["Bajo", "Bajo", "Medio", "Alto"] },
];
export const PROBABILIDADES = ["Baja", "Media", "Alta", "Crítica"] as const;

// ——— Estado de tratamientos (Riesgos y KPIs) ———
export const ESTADO_TRATAMIENTOS = { aprobados: 5, revision: 2, borradores: 1, completitud: 82 };

// ——— Incidentes ———
export type Incidente = {
  id: string; tipo: string; fecha: string; hora: string; sistemas: string; rats: string[];
  severidad: Nivel; estado: string; origen: string; contacto: string; alcance: string;
  descripcion: string; medidas: string;
  evaluacion?: {
    tipologia: string; categoria: string; fecha: string; probabilidad: Nivel; impacto: Nivel;
    notificar: boolean; fundamento: string; reporte?: string;
  };
};

export const TONO_ESTADO_INCIDENTE: Record<string, string> = {
  Abierto: "badge badge-info",
  "En evaluación": "badge badge-advertencia",
  "En mitigación": "badge badge-alerta",
  Cerrado: "badge",
};

export const INCIDENTES: Incidente[] = [
  {
    id: "INC-001", tipo: "Robo de dispositivo portátil", fecha: "12-03-2026", hora: "18:40", sistemas: "Portátil corporativo", rats: ["RAT-001"],
    severidad: "Crítico", estado: "Abierto", origen: "Externo — robo físico", contacto: "seguridad@datalexia.cl", alcance: "340 titulares · 1 equipo",
    descripcion: "Robo de un portátil corporativo con copia local de planillas de remuneraciones. El disco no estaba cifrado.",
    medidas: "Bloqueo remoto del equipo, rotación de credenciales del usuario y denuncia policial.",
    evaluacion: { tipologia: "Datos financieros", categoria: "Remuneraciones y cuentas bancarias", fecha: "13-03-2026", probabilidad: "Alto", impacto: "Crítico", notificar: true, fundamento: "Pérdida de datos financieros sin cifrar de 340 titulares.", reporte: "REP-006 · Generado 14-03-2026 · Simulado" },
  },
  {
    id: "INC-002", tipo: "Envío de correo a destinatario erróneo", fecha: "28-04-2026", hora: "11:02", sistemas: "Correo corporativo", rats: ["RAT-002"],
    severidad: "Alto", estado: "En evaluación", origen: "Interno — error humano", contacto: "privacidad@datalexia.cl", alcance: "1 titular · 1 sistema",
    descripcion: "Se envió el detalle de una campaña con datos de un cliente a un proveedor externo no autorizado.",
    medidas: "Solicitud de eliminación al destinatario y confirmación por escrito.",
  },
  {
    id: "INC-003", tipo: "Acceso no autorizado a base de datos", fecha: "05-06-2026", hora: "08:32", sistemas: "BD de clientes · API", rats: ["RAT-001", "RAT-003"],
    severidad: "Crítico", estado: "En mitigación", origen: "Externo — ataque de credenciales", contacto: "seguridad@datalexia.cl", alcance: "1.200 titulares · 1 sistema",
    descripcion: "Se detectaron intentos de acceso repetidos a la base de datos de RRHH desde una IP externa, con éxito parcial en una cuenta de servicio.",
    medidas: "Bloqueo de la cuenta de servicio, activación de MFA y revisión de registros de acceso.",
    evaluacion: { tipologia: "Datos personales identificativos", categoria: "Credenciales de acceso", fecha: "06-06-2026", probabilidad: "Crítico", impacto: "Crítico", notificar: true, fundamento: "Acceso no autorizado a credenciales que afecta a datos identificativos de 1.200 titulares, con riesgo alto de fraude. Corresponde notificación.", reporte: "REP-002 · Generado 06-06-2026 · Pendiente de envío" },
  },
  {
    id: "INC-004", tipo: "Pérdida de documentación en papel", fecha: "19-07-2026", hora: "09:15", sistemas: "Archivo físico", rats: ["RAT-005"],
    severidad: "Medio", estado: "Abierto", origen: "Interno — extravío", contacto: "rrhh@datalexia.cl", alcance: "25 titulares · archivo físico",
    descripcion: "Extravío de una carpeta con currículums de postulantes durante un traslado de oficina.",
    medidas: "Búsqueda en las dependencias y revisión del protocolo de traslado.",
  },
  {
    id: "INC-005", tipo: "Configuración incorrecta de almacenamiento", fecha: "02-09-2026", hora: "16:48", sistemas: "Bucket en la nube", rats: [],
    severidad: "Bajo", estado: "Cerrado", origen: "Interno — configuración", contacto: "ti@datalexia.cl", alcance: "Sin titulares afectados",
    descripcion: "Un bucket de pruebas quedó con lectura pública durante 2 horas. No contenía datos personales.",
    medidas: "Se revirtió el permiso público y se agregó una regla de bloqueo a nivel de cuenta.",
  },
];

// Nivel resultante de la matriz para un par probabilidad/impacto (probabilidad expresada como Nivel).
export function nivelMatriz(probabilidad: Nivel, impacto: Nivel): Nivel {
  const fila = MATRIZ.find((f) => f.impacto === impacto)!;
  return fila.celdas[NIVELES.indexOf(probabilidad)];
}

// ——— Reportes ———
export const TONO_ENVIO: Record<string, string> = {
  Enviado: "badge badge-exito",
  Pendiente: "badge badge-advertencia",
  Simulado: "badge badge-info",
  Fallido: "badge badge-peligro",
};

export const REPORTES = [
  { id: "REP-001", tipo: "Mitigación", incidente: "INC-001", fecha: "13-03-2026", destinatario: "apdp@protecciondatos.cl", estado: "Enviado", hash: "a1b2c3d4" },
  { id: "REP-002", tipo: "Alto riesgo", incidente: "INC-003", fecha: "06-06-2026", destinatario: "destinatario@datalexia.cl", estado: "Pendiente", hash: "d4e5f6a7" },
  { id: "REP-003", tipo: "Mitigación", incidente: "INC-002", fecha: "29-04-2026", destinatario: null, estado: "Simulado", hash: "9f8e7d6c" },
  { id: "REP-004", tipo: "Mitigación", incidente: "INC-003", fecha: "07-06-2026", destinatario: "apdp@protecciondatos.cl", estado: "Fallido", hash: "7c6b5a49" },
  { id: "REP-005", tipo: "Mitigación", incidente: "INC-004", fecha: "20-07-2026", destinatario: "destinatario@datalexia.cl", estado: "Enviado", hash: "b9c8d7e6" },
  { id: "REP-006", tipo: "Alto riesgo", incidente: "INC-001", fecha: "14-03-2026", destinatario: null, estado: "Simulado", hash: "f1e2d3c4" },
];

// ——— Riesgos y KPIs ———
export const RIESGO_CONSOLIDADO: { id: string; tratamiento: string; inherente: Nivel; residual: Nivel; estado: string; controles: number }[] = [
  { id: "RAT-001", tratamiento: "Gestión de nómina", inherente: "Alto", residual: "Medio", estado: "Vigente", controles: 3 },
  { id: "RAT-003", tratamiento: "Videovigilancia de instalaciones", inherente: "Medio", residual: "Bajo", estado: "Vigente", controles: 2 },
  { id: "RAT-005", tratamiento: "Selección de personal", inherente: "Medio", residual: "Medio", estado: "En revisión", controles: 1 },
  { id: "RAT-002", tratamiento: "Marketing y newsletters", inherente: "Alto", residual: "Alto", estado: "En revisión", controles: 1 },
];
export const RAT_POR_NIVEL: Record<Nivel, number> = { Bajo: 3, Medio: 3, Alto: 2, Crítico: 1 };
export const ACCIONES_MITIGACION = [
  { id: "MIT-001", accion: "Corrección del endpoint SQL", rat: "RAT-001", responsable: "Jefe de TI", vence: "30-10-2026", estado: "Vencida" },
  { id: "MIT-002", accion: "Cifrado de discos en portátiles", rat: "RAT-001", responsable: "Seguridad", vence: "15-12-2026", estado: "En curso" },
  { id: "MIT-003", accion: "Doble opt-in en newsletters", rat: "RAT-002", responsable: "Marketing", vence: "20-01-2027", estado: "Pendiente" },
];
