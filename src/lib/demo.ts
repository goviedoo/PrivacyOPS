// Valores precargados para la presentación de avance (los mismos de .datos-demo.md).
// Solo se activan con NEXT_PUBLIC_DEMO=1 en .env (requiere reiniciar `next dev`); sin la variable, todo queda vacío como siempre.
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export const DEMO_LOGIN = { email: "admin@rat.local", password: "admin1234" };

export const DEMO_USUARIO = {
  nombre: "Laura Gómez Fuentes",
  correo: "auditor@rat.local",
  telefono: "+56 9 1234 5678",
  password: "Auditor12345",
};

export const DEMO_ARCO = {
  soli_tipo: "Acceso",
  rut: "12.345.678-5",
  nombre_completo: "Ana Pérez Soto",
  correo_titular: "ana.perez@ejemplo.cl",
  descripcion: "Solicito conocer qué datos personales míos tiene la empresa, con qué finalidad se usan y con quién se han compartido durante el último año.",
  politica_aceptada: true,
};

export const DEMO_JUSTIFICATIVO = "Se envió al titular el detalle de sus datos personales, finalidades y destinatarios por correo electrónico el 26-11-2026.";

export const DEMO_RAT: Record<string, string> = {
  proceso: "Gestión de personas",
  subproceso: "Remuneraciones",
  actividad_tratamiento: "Cálculo y pago de remuneraciones mensuales",
  descripcion: "Cálculo de sueldos, descuentos legales y pago mensual a trabajadores, incluyendo emisión de liquidaciones.",
  area_propietaria: "Recursos Humanos",
  responsable_interno: "Jefa de Remuneraciones",
  estado_actividad: "Activa",
  cat_finalidad_id: "F01",
  finalidad_especifica: "Pagar remuneraciones y cumplir obligaciones laborales y previsionales del empleador.",
  cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D05",
  fundamento_licitud: "Código del Trabajo arts. 41 y 54; DL 3.500 sobre cotizaciones previsionales.",
  evidencia_licitud: "Contratos de trabajo firmados y registro de cotizaciones en Previred.",
  estado_info_licitud: "INFORMADO",
  categorias_datos_detalle: "Identificación, contacto, laborales, económicos (remuneración, cuenta bancaria).",
  origen_datos: "Titular directamente",
  mecanismo_obtencion: "Formulario de ingreso y contrato de trabajo.",
  operaciones: "Recolección, registro, cálculo, almacenamiento, comunicación a instituciones previsionales.",
  sistemas: "Software de remuneraciones y carpeta digital de personal.",
  decisiones_automatizadas: "NO",
  gran_escala: "NO",
  usa_ia: "NO",
  intervienen_terceros: "Sí",
  encargados_destinatarios: "Previred (cotizaciones), banco pagador, proveedor del software de remuneraciones.",
  transferencia_internacional: "No",
  mecanismo_transferencia: "NO_APLICA",
  plazo_conservacion: "5 años desde el término de la relación laboral.",
  fundamento_plazo_eliminacion: "Plazo de prescripción laboral y tributaria; eliminación segura del registro digital al cumplirse.",
  medidas_seguridad: "Acceso por roles, cifrado en reposo, respaldo diario, registro de accesos.",
  evidencia_seguridad: "Política de seguridad v2.1 y matriz de accesos del software.",
  medio_informacion: "Cláusula contractual",
  referencia_aviso: "Política de privacidad interna v1.0 – intranet/privacidad",
  canal_derechos: "privacidad@empresa.cl",
  fecha_ultima_revision: "2026-11-26",
  validado_por_cargo: "Delegado de Protección de Datos",
};

export const DEMO_INCIDENTE = {
  fecha_hora: "2026-11-25T09:30",
  valores: {
    tipo: "Acceso no autorizado",
    origen: "Interno",
    sistemas_afectados: "Software de remuneraciones",
    alcance: "Liquidaciones de sueldo de 40 trabajadores del área comercial",
    punto_contacto: "Jefe de TI – ti@empresa.cl",
    descripcion: "Un usuario de otra área accedió a la carpeta de liquidaciones por un permiso mal asignado.",
    consecuencias: "Exposición interna de remuneraciones; sin evidencia de extracción fuera de la empresa.",
    medidas_inmediatas: "Se revocó el permiso, se cambió la contraseña y se revisó el log de accesos.",
  } as Record<string, string>,
};

// Nivel asignado distinto del propuesto (Medio × Medio) para mostrar que exige justificación.
export const DEMO_EVALUACION_INCIDENTE = {
  tipologia_datos: "Identificación y económicos (remuneraciones)",
  titulares_afectados: "40",
  sistemas_afectados_n: "1",
  probabilidad: "Medio",
  impacto: "Medio",
  nivel_asignado: "Alto",
  justificacion_ajuste: "Se eleva por tratarse de datos de remuneraciones, con riesgo reputacional alto.",
  notificar_apdp: "si",
  fundamento_notificacion: "Afecta a datos económicos de 40 titulares; se evalúa como riesgo alto según la política interna.",
};

export const DEMO_CIERRE_INCIDENTE = "Permisos corregidos, se capacitó al área y se auditaron los accesos de los últimos 90 días sin nuevos hallazgos.";

// Probabilidad Medio × Impacto Alto; dos tipos de control distintos bajan el residual.
export const DEMO_RIESGO = {
  probabilidad: "Medio",
  impacto: "Alto",
  controles: [
    { tipo: "TECNICO", descripcion: "Cifrado de la base de remuneraciones y acceso por roles." },
    { tipo: "ORGANIZACIONAL", descripcion: "Procedimiento de revisión trimestral de accesos." },
  ],
  eipd: "No requerida: tratamiento sin gran escala ni datos sensibles.",
} as const;

// La segunda acción queda vencida a propósito, para mostrar la alerta.
export const DEMO_MITIGACION = [
  { descripcion: "Implementar doble factor de autenticación en el software de remuneraciones.", responsable: "Jefe de TI", fecha_inicio: "2026-12-01", fecha_termino: "2027-01-31" },
  { descripcion: "Actualizar la matriz de accesos del personal de RR.HH.", responsable: "Jefa de Remuneraciones", fecha_inicio: "2026-10-01", fecha_termino: "2026-11-15" },
];
