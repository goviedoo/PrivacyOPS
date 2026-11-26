// Descripción extendida de cada campo del formulario RAT (icono "?" del campo). Basada en las fichas de
// DataLexIA/campos/tratamiento/*.md y en la Ley 19.628 modificada por la Ley 21.719 (protección de datos personales, Chile).
// que = a qué se refiere el campo; como = qué escribir; ley = artículo o regla relacionada (opcional).
export type AyudaCampo = { que: string; como: string; ley?: string };

export const AYUDA_CAMPOS: Record<string, AyudaCampo> = {
  // Paso 1 · Actividad
  proceso: {
    que: "Proceso de negocio de nivel superior al que pertenece la actividad, según el mapa de procesos de la organización.",
    como: "Escribe el nombre del proceso tal como se usa internamente, por ejemplo «Gestión comercial» o «Recursos humanos».",
  },
  subproceso: {
    que: "Etapa o parte del proceso en la que ocurre el tratamiento.",
    como: "Indica la etapa concreta (p. ej. «Reclutamiento» dentro de RR.HH.). Si el proceso no se divide, déjalo vacío o escribe «No aplica».",
  },
  actividad_tratamiento: {
    que: "Operación concreta que se hace con datos personales. Es la unidad del registro: una actividad por ficha.",
    como: "Usa un verbo y un objeto, en pocas palabras: «Envío de estado de cuenta», «Control de asistencia».",
  },
  descripcion: {
    que: "Resumen de qué se hace con los datos y para qué.",
    como: "En dos o tres líneas, explica el flujo: qué datos se usan, quién los usa y con qué objetivo. Lenguaje simple, sin tecnicismos.",
  },
  area_propietaria: {
    que: "Unidad interna (área o gerencia) dueña del proceso y que decide cómo opera.",
    como: "Escribe el nombre del área o gerencia, por ejemplo «Gerencia de Personas».",
  },
  responsable_interno: {
    que: "Quien completa y mantiene actualizado este registro. No es el «responsable del tratamiento» de la ley (que es la organización).",
    como: "Indica el cargo, no el nombre de una persona: «Jefe de Remuneraciones».",
  },
  estado_actividad: {
    que: "Situación operativa actual del tratamiento.",
    como: "Elige «Activa» si ya opera, «En diseño» si aún no comienza, o «Suspendida» / «Finalizada» según corresponda.",
  },

  // Paso 2 · Finalidad y licitud
  cat_finalidad_id: {
    que: "Categoría general de la finalidad. Junto con los titulares y el tipo de dato, define la base de licitud y el plazo sugeridos.",
    como: "Elige la categoría del catálogo que mejor represente el propósito principal de la actividad.",
    ley: "Principio de finalidad: los datos solo pueden tratarse para fines específicos, explícitos y lícitos (art. 3).",
  },
  finalidad_especifica: {
    que: "Para qué se usan exactamente los datos en esta actividad. Una sola finalidad por registro.",
    como: "Escribe una frase concreta y verificable: «Calcular y pagar las remuneraciones mensuales». Evita fórmulas vagas como «fines comerciales».",
    ley: "Principio de finalidad (art. 3).",
  },
  cat_categoria_titular_id: {
    que: "Grupo de personas a las que se refieren los datos (clientes, trabajadores, postulantes, niños, niñas y adolescentes, etc.).",
    como: "Elige la categoría principal de titulares de esta actividad.",
    ley: "Si son niños, niñas o adolescentes se aplican reglas especiales (art. 16 quáter).",
  },
  categoria_dato_max_id: {
    que: "La categoría de dato más sensible que se trata en la actividad. Determina el nivel de protección exigido.",
    como: "Si se tratan varias categorías, elige la más sensible (p. ej. salud por sobre datos de contacto).",
    ley: "Los datos sensibles solo pueden tratarse con consentimiento o en los casos de excepción de la ley (art. 16).",
  },
  fundamento_licitud: {
    que: "Por qué aplica la base de licitud elegida.",
    como: "Cita la norma con su artículo (p. ej. «Código del Trabajo, art. 54») o explica brevemente. Si la base es el consentimiento puedes escribir «No aplica (base: consentimiento)».",
    ley: "Bases de licitud del tratamiento (arts. 12 y 13). Obligatorio para interés legítimo, datos sensibles y NNA.",
  },
  evidencia_licitud: {
    que: "Referencia al documento que respalda la base de licitud. Se registra la referencia, no el documento.",
    como: "Indica código, nombre, versión y ubicación: «Contrato de trabajo tipo v3, repositorio Legal». Para el consentimiento, la prueba de cómo se obtuvo.",
    ley: "Quien trata los datos debe poder acreditar el consentimiento (art. 12).",
  },
  estado_info_licitud: {
    que: "Qué tan confiable es la información de licitud registrada.",
    como: "Usa «Validado con evidencia» solo cuando la base, el fundamento y la evidencia ya fueron revisados. Si es una propuesta aún no confirmada, elige «Propuesta pendiente de validar».",
  },

  // Paso 3 · Datos y origen
  categorias_datos_detalle: {
    que: "Todas las categorías de datos personales que se usan en la actividad.",
    como: "Lista las categorías separadas por coma: «identificación, contacto, datos bancarios». Nunca escribas datos reales de personas.",
    ley: "Principio de proporcionalidad: solo los datos necesarios para la finalidad (art. 3).",
  },
  origen_datos: {
    que: "De dónde provienen los datos.",
    como: "Elige si los entrega el propio titular, un tercero, una fuente de acceso público o si se generan internamente.",
    ley: "Si los datos no se obtienen del titular, se le debe informar su origen (art. 14 ter).",
  },
  mecanismo_obtencion: {
    que: "Canal o medio concreto por el que se obtienen los datos.",
    como: "Describe el canal: formulario web, contrato, API de un proveedor, carga masiva, entrevista presencial…",
  },
  operaciones: {
    que: "Operaciones que se realizan sobre los datos durante la actividad.",
    como: "Lista separada por comas: recolección, registro, consulta, modificación, comunicación, almacenamiento, eliminación…",
  },
  sistemas: {
    que: "Dónde residen o se procesan los datos: sistemas, aplicaciones o soportes (también papel).",
    como: "Usa nombres genéricos: «ERP de remuneraciones», «planilla compartida», «archivo físico». Sin IP, URLs internas ni credenciales.",
  },
  decisiones_automatizadas: {
    que: "Si se toman decisiones basadas únicamente en el tratamiento automatizado de datos, incluida la elaboración de perfiles.",
    como: "Marca «Sí» si un sistema decide sin intervención humana (p. ej. aprobar o rechazar un crédito). Si es «Sí», el aviso al titular debe mencionarlo.",
    ley: "El titular tiene derecho a oponerse a decisiones automatizadas (art. 8 bis) y a ser informado (art. 14 ter). Suma 3 puntos de riesgo.",
  },
  gran_escala: {
    que: "Si el tratamiento abarca un volumen muy alto de titulares o datos, o un ámbito geográfico amplio.",
    como: "Considera cantidad de personas, volumen de datos, duración y extensión territorial. Si no lo sabes, elige «Pendiente de informar».",
    ley: "Es un factor para evaluar si se requiere una EIPD (art. 15 ter). Suma 2 puntos de riesgo.",
  },
  usa_ia: {
    que: "Si la actividad usa inteligencia artificial u otra tecnología nueva o innovadora.",
    como: "Marca «Sí» si intervienen modelos de IA, biometría, reconocimiento facial u otra tecnología emergente.",
    ley: "Factor de riesgo para la EIPD (art. 15 ter). Suma 1 punto de riesgo.",
  },

  // Paso 4 · Terceros y conservación
  intervienen_terceros: {
    que: "Si otra organización recibe o trata los datos: encargados (proveedores que tratan por cuenta tuya) o destinatarios (a quienes se comunican).",
    como: "Marca «Sí» si hay proveedores, filiales u organismos que acceden a los datos. Si es «Sí», detállalos en el campo siguiente.",
    ley: "El encargado trata los datos por cuenta del responsable mediante un contrato (art. 15 bis).",
  },
  encargados_destinatarios: {
    que: "Quiénes reciben o tratan los datos y para qué.",
    como: "Indica nombre del proveedor o destinatario y su función: «Proveedor de nómina (cálculo de sueldos)». Si no hay, escribe «No aplica (sin terceros)».",
  },
  transferencia_internacional: {
    que: "Si los datos se envían o se alojan fuera de Chile, incluido el uso de servicios en la nube con servidores en el extranjero.",
    como: "Marca «Sí» si algún sistema o proveedor guarda o accede a los datos desde otro país.",
    ley: "Transferencias internacionales (arts. 27 y 28). Suma 2 puntos de riesgo.",
  },
  paises_destino: {
    que: "Países donde se envían o alojan los datos.",
    como: "Lista los países separados por coma: «Estados Unidos, Brasil». Obligatorio si hay transferencia internacional.",
  },
  mecanismo_transferencia: {
    que: "Fundamento que hace lícita la transferencia internacional.",
    como: "Elige el mecanismo: país con nivel adecuado declarado por la Agencia, cláusulas contractuales, normas corporativas vinculantes o consentimiento/excepción legal. Sin transferencia, «No aplica».",
    ley: "Arts. 27 y 28. Obligatorio si hay transferencia internacional.",
  },
  plazo_conservacion: {
    que: "Cuánto tiempo se conservan los datos y desde cuándo se cuenta ese plazo.",
    como: "Indica plazo y evento de inicio: «5 años desde el término del contrato». Si depende de un criterio, descríbelo.",
    ley: "Los datos no deben conservarse más tiempo del necesario para la finalidad (art. 3).",
  },
  fundamento_plazo_eliminacion: {
    que: "Por qué se conservan durante ese plazo y cómo se eliminan o anonimizan al terminar.",
    como: "Cita la norma o política que fija el plazo y el método de eliminación: «Código Tributario art. 17; borrado seguro anual».",
  },

  // Paso 5 · Seguridad, información y control
  medidas_seguridad: {
    que: "Medidas técnicas y organizativas que protegen los datos frente a accesos, pérdida o alteración no autorizados.",
    como: "Describe en términos generales: control de acceso por perfiles, cifrado, respaldos, capacitación. Nunca incluyas contraseñas, IP ni vulnerabilidades.",
    ley: "Deber de adoptar medidas de seguridad apropiadas (art. 14 quinquies).",
  },
  evidencia_seguridad: {
    que: "Documento que respalda las medidas de seguridad declaradas.",
    como: "Indica nombre, versión y ubicación: «Política de Seguridad de la Información v2.1, intranet».",
  },
  medio_informacion: {
    que: "Cómo se informa al titular sobre el tratamiento de sus datos.",
    como: "Elige el medio: aviso de privacidad web, cláusula contractual, formulario de recolección, cartel físico… No lo confundas con cómo se obtienen los datos.",
    ley: "Deber de información y transparencia (art. 14 ter).",
  },
  referencia_aviso: {
    que: "El aviso o política de privacidad concreto que se entrega al titular.",
    como: "Indica nombre, versión, fecha y URL: «Política de Privacidad v4, 01-03-2026, https://…».",
    ley: "Art. 14 ter.",
  },
  canal_derechos: {
    que: "Canal por el que el titular puede ejercer sus derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo (ARCO+).",
    como: "Indica un correo, formulario o dirección que se monitoree: «privacidad@empresa.cl».",
    ley: "Derechos del titular (arts. 4 a 11) y deber de informar el canal (art. 14 ter).",
  },
  referencia_eipd: {
    que: "Referencia a la Evaluación de Impacto en Protección de Datos (EIPD) o la razón por la que no se requiere.",
    como: "Indica código, fecha y ubicación de la EIPD, o justifica: «No requiere: sin datos sensibles ni gran escala».",
    ley: "EIPD obligatoria cuando el tratamiento puede implicar un alto riesgo para los titulares (art. 15 ter).",
  },
  fecha_ultima_revision: {
    que: "Fecha en que se revisó este registro por última vez.",
    como: "Ingresa la fecha de la revisión más reciente. Conviene revisar el registro al menos una vez al año o cuando cambie la actividad.",
  },
  validado_por_cargo: {
    que: "Quién validó el registro: legal, cumplimiento o el delegado de protección de datos (DPD).",
    como: "Indica el cargo, no el nombre: «Oficial de Cumplimiento». Obligatorio para aprobar el registro.",
  },
  observaciones: {
    que: "Comentarios adicionales y fuente de la información registrada.",
    como: "Anota de dónde salió la información (entrevistas, documentos revisados), dudas pendientes o supuestos usados.",
  },
};
