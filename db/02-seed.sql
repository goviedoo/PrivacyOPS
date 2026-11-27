-- 02-seed.sql · Catálogos semilla (MySQL 8.4).
-- Traducción de modelado-bd/sql/02-seed-catalogos.sql. Requiere 01-schema.sql.
-- Valores jurídicos referenciales: validar con el texto vigente de la Ley 21.719.
-- Roles del login (extensión): SUPERADMIN, DPO, AUDITOR y OPERATIVO (matriz en src/modules/usuarios/permisos.ts, HU-05).
-- El usuario administrador (SUPERADMIN) lo crea scripts/seed-admin.ts.
-- 02-seed-catalogos.sql · Valores semilla tomados de RAT_Actualizado_Ley_21719_2026-10-19.xlsx
--   cat_base_licitud     <- Listas!C (12 valores)
--   cat_finalidad        <- Catalogos!A:E (22 filas)
--   cat_finalidad_base   <- Catalogos!B, texto convertido a códigos (ver logica-sugerencia-base-licitud.md §4)
--   cat_categoria_dato   <- Catalogos!G:I (18 filas)
--   cat_categoria_titular<- Catalogos!K:L (10 filas)
-- Requiere 01-schema.sql. Los valores jurídicos son referenciales: validar con el texto vigente de la Ley 21.719.


-- ------------------------------------------------------------
-- Bases de licitud
-- ------------------------------------------------------------
INSERT INTO cat_base_licitud (cat_base_licitud_id, nombre, articulo, es_pendiente) VALUES
 ('CONSENTIMIENTO',           'Consentimiento (art. 12)',                                                        'art. 12',      false),
 ('OBLIG_ECONOMICAS',         'Obligaciones económicas, financieras, bancarias o comerciales (art. 13 a)',      'art. 13 a',    false),
 ('OBLIGACION_LEGAL',         'Obligación legal (art. 13 b)',                                                    'art. 13 b',    false),
 ('CONTRATO_PRECONTRACTUAL',  'Contrato o medidas precontractuales (art. 13 c)',                                 'art. 13 c',    false),
 ('INTERES_LEGITIMO',         'Interés legítimo (art. 13 d)',                                                    'art. 13 d',    false),
 ('EJERCICIO_DERECHOS',       'Formulación, ejercicio o defensa de derechos (art. 13 e)',                        'art. 13 e',    false),
 ('CONSENTIMIENTO_SENSIBLE',  'Dato sensible: consentimiento expreso (art. 16)',                                 'art. 16',      false),
 ('EXCEPCION_SENSIBLE',       'Dato sensible: excepción legal (art. 16, indicar)',                               'art. 16',      false),
 ('NNA_REPRESENTANTE',        'NNA: consentimiento de padres o representante (art. 16 quáter)',                  'art. 16 quáter', false),
 ('OTRA_FUENTE_LEGAL',        'Otra fuente legal (indicar en fundamento)',                                       'n/a',          false),
 ('PENDIENTE_INFORMAR',       'Pendiente de informar',                                                           'n/a',          true),
 ('PENDIENTE_VALIDAR',        'Pendiente de validar',                                                            'n/a',          true);

-- ------------------------------------------------------------
-- Finalidades (22)
-- ------------------------------------------------------------
INSERT INTO cat_finalidad (cat_finalidad_id, nombre, admite_excepcion_sensible, plazo_referencial, nota) VALUES
 ('F01', 'Gestión de nómina y remuneraciones',                              true,  'Vigencia del contrato + plazo legal laboral/previsional (referencial: 5 años)', 'Código del Trabajo, normativa previsional'),
 ('F02', 'Reclutamiento y selección',                                       false, 'Duración del proceso; banco de CV solo con consentimiento (referencial: 6-12 meses)', 'Postulantes no seleccionados'),
 ('F03', 'Gestión de clientes y contratos',                                 false, 'Vigencia del contrato + plazo de prescripción (referencial: 5 años)', NULL),
 ('F04', 'Facturación y cobranza',                                          true,  'Plazo tributario/contable (referencial: 6 años)', 'Normativa tributaria (SII)'),
 ('F05', 'Cumplimiento tributario y contable',                              true,  'Plazo legal tributario (referencial: 6 años)', NULL),
 ('F06', 'Prevención de lavado de activos y financiamiento del terrorismo', true,  'Plazo legal (referencial: 5 años)', 'Normativa UAF'),
 ('F07', 'Gestión de proveedores y contratistas',                           false, 'Vigencia del contrato + prescripción (referencial: 5 años)', NULL),
 ('F08', 'Atención de reclamos, consultas y soporte',                       false, 'Hasta resolver el caso + prescripción (referencial: 2-5 años)', NULL),
 ('F09', 'Marketing directo y publicidad',                                  false, 'Hasta revocación del consentimiento', 'Opt-in verificable'),
 ('F10', 'Envío de newsletter y comunicaciones comerciales',                false, 'Hasta revocación del consentimiento', NULL),
 ('F11', 'Perfilamiento comercial y segmentación',                          false, 'Hasta revocación del consentimiento', 'Evaluar EIPD'),
 ('F12', 'Cookies y analítica web',                                         false, 'Según vigencia de la cookie (referencial: 13 meses)', 'Banner de cookies'),
 ('F13', 'Videovigilancia y control de acceso físico',                      false, 'Referencial: 30-90 días', 'Test de ponderación y señalética'),
 ('F14', 'Registro de visitas',                                             false, 'Referencial: 12 meses', NULL),
 ('F15', 'Seguridad de la información y prevención de fraude',             false, 'Referencial: 12-24 meses (logs)', 'Test de ponderación'),
 ('F16', 'Encuestas de satisfacción',                                       false, 'Referencial: 24 meses', 'Anonimizar cuando sea posible'),
 ('F17', 'Control de asistencia y jornada',                                 true,  'Plazo laboral (referencial: 5 años)', NULL),
 ('F18', 'Salud ocupacional y seguridad laboral',                           true,  'Plazo legal (referencial: hasta 20 años según normativa de riesgos)', 'Datos de salud: acceso restringido'),
 ('F19', 'Evaluación de desempeño',                                         false, 'Vigencia del contrato (referencial: 5 años)', NULL),
 ('F20', 'Defensa judicial y reclamos',                                     true,  'Hasta término del litigio + prescripción', NULL),
 ('F21', 'Investigación y análisis estadístico',                            false, 'Según protocolo (anonimizar al término)', NULL),
 ('F22', 'Otra finalidad (definir)',                                        false, 'Por definir', NULL);

-- ------------------------------------------------------------
-- Bases sugeridas por finalidad (Catalogos!B -> códigos)
-- "Ejecución de contrato" y "Medidas precontractuales" no existen en Listas: se asignan a CONTRATO_PRECONTRACTUAL (art. 13 c).
-- "Ejecución de contrato y obligación legal" -> dos filas, orden 1 y 2.
-- ------------------------------------------------------------
INSERT INTO cat_finalidad_base (cat_finalidad_id, cat_base_licitud_id, orden) VALUES
 ('F01', 'CONTRATO_PRECONTRACTUAL', 1), ('F01', 'OBLIGACION_LEGAL', 2),
 ('F02', 'CONTRATO_PRECONTRACTUAL', 1),
 ('F03', 'CONTRATO_PRECONTRACTUAL', 1),
 ('F04', 'CONTRATO_PRECONTRACTUAL', 1), ('F04', 'OBLIGACION_LEGAL', 2),
 ('F05', 'OBLIGACION_LEGAL', 1),
 ('F06', 'OBLIGACION_LEGAL', 1),
 ('F07', 'CONTRATO_PRECONTRACTUAL', 1),
 ('F08', 'CONTRATO_PRECONTRACTUAL', 1),
 ('F09', 'CONSENTIMIENTO', 1),
 ('F10', 'CONSENTIMIENTO', 1),
 ('F11', 'CONSENTIMIENTO', 1),
 ('F12', 'CONSENTIMIENTO', 1),
 ('F13', 'INTERES_LEGITIMO', 1),
 ('F14', 'INTERES_LEGITIMO', 1),
 ('F15', 'INTERES_LEGITIMO', 1),
 ('F16', 'INTERES_LEGITIMO', 1),
 ('F17', 'OBLIGACION_LEGAL', 1),
 ('F18', 'OBLIGACION_LEGAL', 1),
 ('F19', 'CONTRATO_PRECONTRACTUAL', 1),
 ('F20', 'EJERCICIO_DERECHOS', 1),
 ('F21', 'CONSENTIMIENTO', 1),
 ('F22', 'PENDIENTE_INFORMAR', 1);

-- ------------------------------------------------------------
-- Categorías de dato (18)
-- ------------------------------------------------------------
INSERT INTO cat_categoria_dato (cat_categoria_dato_id, nombre, tipo, ejemplos) VALUES
 ('D01', 'Identificación (nombre, RUT, firma)',                       'Personal',  'Nombre, RUT, nacionalidad, estado civil'),
 ('D02', 'Contacto (correo, teléfono, dirección)',                    'Personal',  'Correo, teléfono, domicilio'),
 ('D03', 'Laborales y profesionales',                                 'Personal',  'Cargo, CV, antecedentes laborales'),
 ('D04', 'Académicos',                                                'Personal',  'Títulos, certificados'),
 ('D05', 'Económicos y financieros',                                  'Personal',  'Remuneración, cuentas, deudas (verificar si aplica régimen especial)'),
 ('D06', 'Transaccionales / consumo',                                 'Personal',  'Compras, historial de servicios'),
 ('D07', 'Imagen y voz (fotos, video)',                               'Personal',  'Videovigilancia, grabaciones'),
 ('D08', 'Datos de navegación / dispositivo',                         'Personal',  'IP, cookies, ID de dispositivo'),
 ('D09', 'Geolocalización',                                           'Especial',  'Ubicación en tiempo real o histórica'),
 ('D10', 'Datos de salud',                                            'Sensible',  'Licencias, exámenes, condición médica'),
 ('D11', 'Datos biométricos',                                         'Sensible',  'Huella, reconocimiento facial'),
 ('D12', 'Datos genéticos / perfil biológico',                        'Sensible',  NULL),
 ('D13', 'Origen étnico o racial',                                    'Sensible',  NULL),
 ('D14', 'Afiliación sindical, política o social',                    'Sensible',  'Cuota sindical, militancia'),
 ('D15', 'Convicciones religiosas, ideológicas o filosóficas',        'Sensible',  NULL),
 ('D16', 'Vida sexual, orientación sexual o identidad de género',     'Sensible',  NULL),
 ('D17', 'Datos de niños, niñas y adolescentes',                      'Especial',  'Régimen reforzado (verificar edad y consentimiento)'),
 ('D18', 'Datos de infracciones / antecedentes penales',              'Especial',  'Régimen especial (verificar fuente legal)');

-- ------------------------------------------------------------
-- Categorías de titular (10)
-- ------------------------------------------------------------
INSERT INTO cat_categoria_titular (cat_categoria_titular_id, nombre, es_vulnerable) VALUES
 ('T01', 'Clientes',                              false),
 ('T02', 'Trabajadores',                          false),
 ('T03', 'Candidatos / postulantes',              false),
 ('T04', 'Proveedores y contratistas',            false),
 ('T05', 'Visitantes',                            false),
 ('T06', 'Usuarios web / app',                    false),
 ('T07', 'Accionistas / socios',                  false),
 ('T08', 'Niños, niñas y adolescentes',           true),
 ('T09', 'Pacientes / beneficiarios',             false),
 ('T10', 'Otros',                                 false);


-- ------------------------------------------------------------
-- Roles de usuario (extensión: el login usa usuario_administrador.tipo_rol)
-- ------------------------------------------------------------
INSERT INTO rol (rol_id, nombre_rol) VALUES
 ('SUPERADMIN', 'Superadministrador'),
 ('DPO', 'Delegado de Protección de Datos'),
 ('AUDITOR', 'Auditor'),
 ('OPERATIVO', 'Operativo');

-- ------------------------------------------------------------
-- Catálogos de brechas y solicitudes ARCO
-- ------------------------------------------------------------
INSERT INTO catalogo_tipo (catalogo_tipo_id, valor) VALUES
 ('INF_FALTANTE',         'Información faltante'),
 ('INCONSISTENCIA',       'Inconsistencia'),
 ('EVIDENCIA_FALTANTE',   'Evidencia faltante'),
 ('VALIDACION_PENDIENTE', 'Validación pendiente'),
 ('ESTRUCTURAL',          'Estructural');

INSERT INTO catalogo_prioridad (catalogo_prioridad_id, valor, orden) VALUES
 ('ALTA',  'Alta',  1),
 ('MEDIA', 'Media', 2),
 ('BAJA',  'Baja',  3);

INSERT INTO estados_brecha (estado_brecha_id, valor, cuenta_abierta) VALUES
 ('ABIERTA',    'Abierta',    true),
 ('EN_CURSO',   'En curso',   true),
 ('CERRADA',    'Cerrada',    false),
 ('DESCARTADA', 'Descartada', false);

INSERT INTO estados_solicitud_arco (estado_arco_id, valor) VALUES
 ('RECIBIDA',   'Recibida'),
 ('EN_PROCESO', 'En revisión'),
 ('RESPONDIDA', 'Respondida'),
 ('CERRADA',    'Cerrada'),
 ('RECHAZADA',  'Rechazada');

