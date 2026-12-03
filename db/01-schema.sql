-- 01-schema.sql · Modelo general de BD (sistema + RAT) · MySQL 8.4
-- Traducción de modelado-bd/sql/01-schema.sql (PostgreSQL) a MySQL, con las extensiones acordadas:
--   * usuario_administrador.password_hash (login).
--   * tratamiento: 13 columnas del modelo anterior que el script no tiene (sección "Extensiones").
--   * auditoria.accion como TEXT (los motivos de transición se guardan ahí; no hay tabla de historial).
--   * ARCO: titulares.rut y titulares.nombre_completo (obligatorios); correo_titular obligatorio;
--     solicitud_arco.usuario_activo_id (quién tiene tomada la solicitud; activo = true exige este valor).
-- Correcciones de ancho respecto al script (sus propios valores de dominio no caben):
--   * tratamiento.estado_registro: varchar(20) -> varchar(30) ('En revisión (sin validar)' tiene 25).
--   * tratamiento.intervienen_terceros y transferencia_internacional: varchar(20) -> varchar(30) ('Pendiente de informar' tiene 21).
-- Triggers: no van aquí (un trigger con BEGIN...END no se puede enviar en un lote con ';').
--   Se instalan con src/lib/db-triggers.ts (aplicarTriggers) tras este script.
-- Ejecutar: npm run db:schema (crea tablas, CHECK, FK y la vista) y luego npm run db:seed.

SET NAMES utf8mb4;

-- ============================================================
-- Catálogos del RAT
-- ============================================================

CREATE TABLE cat_base_licitud (
    cat_base_licitud_id varchar(30)  NOT NULL PRIMARY KEY,
    nombre              varchar(160) NOT NULL UNIQUE,
    articulo            varchar(60)  NOT NULL,
    es_pendiente        boolean      NOT NULL DEFAULT false
);

CREATE TABLE cat_finalidad (
    cat_finalidad_id          varchar(10)  NOT NULL PRIMARY KEY,
    nombre                    varchar(120) NOT NULL UNIQUE,
    admite_excepcion_sensible boolean      NOT NULL,
    plazo_referencial         varchar(160) NOT NULL,
    nota                      varchar(255)
);

CREATE TABLE cat_finalidad_base (
    cat_finalidad_id    varchar(10) NOT NULL,
    cat_base_licitud_id varchar(30) NOT NULL,
    orden               smallint    NOT NULL CHECK (orden >= 1),
    PRIMARY KEY (cat_finalidad_id, cat_base_licitud_id),
    UNIQUE KEY uq_cat_finalidad_base_orden (cat_finalidad_id, orden),
    CONSTRAINT fk_cfb_finalidad FOREIGN KEY (cat_finalidad_id) REFERENCES cat_finalidad(cat_finalidad_id),
    CONSTRAINT fk_cfb_base FOREIGN KEY (cat_base_licitud_id) REFERENCES cat_base_licitud(cat_base_licitud_id)
);

CREATE TABLE cat_categoria_dato (
    cat_categoria_dato_id varchar(10)  NOT NULL PRIMARY KEY,
    nombre                varchar(120) NOT NULL UNIQUE,
    tipo                  varchar(12)  NOT NULL CHECK (tipo IN ('Personal', 'Especial', 'Sensible')),
    ejemplos              text
);

CREATE TABLE cat_categoria_titular (
    cat_categoria_titular_id varchar(10)  NOT NULL PRIMARY KEY,
    nombre                   varchar(120) NOT NULL UNIQUE,
    es_vulnerable            boolean      NOT NULL DEFAULT false
);

CREATE TABLE cat_medidas_nivel (
    nivel   varchar(10) NOT NULL PRIMARY KEY CHECK (nivel IN ('Bajo', 'Medio', 'Alto')),
    medidas text        NOT NULL
);

CREATE TABLE parametro_riesgo (
    clave    varchar(40)  NOT NULL PRIMARY KEY,
    valor    smallint     NOT NULL CHECK (valor >= 0),
    criterio varchar(255)
);

-- ============================================================
-- Catálogos de brechas y de solicitudes ARCO
-- ============================================================

CREATE TABLE catalogo_tipo (
    catalogo_tipo_id varchar(30) NOT NULL PRIMARY KEY,
    valor            varchar(60) NOT NULL UNIQUE
);

CREATE TABLE catalogo_prioridad (
    catalogo_prioridad_id varchar(10) NOT NULL PRIMARY KEY,
    valor                 varchar(20) NOT NULL UNIQUE,
    orden                 smallint    NOT NULL UNIQUE CHECK (orden >= 1)
);

CREATE TABLE estados_brecha (
    estado_brecha_id varchar(20) NOT NULL PRIMARY KEY,
    valor            varchar(20) NOT NULL UNIQUE,
    cuenta_abierta   boolean     NOT NULL
);

CREATE TABLE estados_solicitud_arco (
    estado_arco_id varchar(20) NOT NULL PRIMARY KEY,
    valor          varchar(40) NOT NULL UNIQUE
);

-- ============================================================
-- Usuarios, roles y auditoría (sistema)
-- ============================================================

CREATE TABLE rol (
    rol_id     varchar(30)  NOT NULL PRIMARY KEY,
    nombre_rol varchar(120) NOT NULL UNIQUE
);

CREATE TABLE usuario_administrador (
    usuario_id         varchar(30)  NOT NULL PRIMARY KEY,
    tipo_rol           varchar(30)  NOT NULL,
    correo_electronico varchar(255) NOT NULL UNIQUE,
    password_hash      varchar(255) NOT NULL,           -- extensión: login (bcrypt)
    nombre             varchar(120) NOT NULL DEFAULT '', -- HU-03: nombre completo
    telefono           varchar(30)  NULL,               -- HU-03: opcional
    activo             boolean      NOT NULL DEFAULT TRUE, -- HU-04: desactivación lógica
    ultimo_acceso      datetime(3)  NULL,               -- HU-04: se actualiza en cada inicio de sesión
    version_sesion     int          NOT NULL DEFAULT 0, -- HU-04/HU-02: el token lleva esta versión; al cambiar, la sesión deja de valer
    intentos_fallidos  int          NOT NULL DEFAULT 0, -- límite de login: fallos consecutivos desde el último acceso correcto (o último bloqueo)
    bloqueado_hasta    datetime(3)  NULL,               -- límite de login: cuenta bloqueada hasta esta fecha (NULL = sin bloqueo)
    CONSTRAINT fk_usuario_rol FOREIGN KEY (tipo_rol) REFERENCES rol(rol_id)
);

CREATE TABLE historial_rol (
    id          int         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    usuario_id  varchar(30) NOT NULL,
    rol_id      varchar(30) NOT NULL,
    fecha_hora  datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_historial_rol_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id),
    CONSTRAINT fk_historial_rol_rol FOREIGN KEY (rol_id) REFERENCES rol(rol_id)
);

CREATE TABLE sesion (
    sesion_id   varchar(60) NOT NULL PRIMARY KEY,
    usuario_id  varchar(30) NOT NULL,
    fecha_hora  datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_sesion_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

-- accion en TEXT (no varchar(255)): los motivos de cambio de estado del RAT se guardan aquí.
-- HU-34: entidad/entidad_id, resultado (EXITO | FALLIDO | DENEGADO), origen y valores anterior/nuevo.
-- Inmutable: los triggers trg_auditoria_inmutable_bu/_bd (src/lib/db-triggers.ts) impiden UPDATE y DELETE.
CREATE TABLE auditoria (
    auditoria_id   varchar(60) NOT NULL PRIMARY KEY,
    usuario_id     varchar(30) NOT NULL,
    fecha_hora     datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    accion         text        NOT NULL,
    entidad        varchar(60) NULL,
    entidad_id     varchar(60) NULL,
    resultado      varchar(20) NOT NULL DEFAULT 'EXITO' CHECK (resultado IN ('EXITO', 'FALLIDO', 'DENEGADO')),
    origen         varchar(20) NOT NULL DEFAULT 'WEB',
    valor_anterior text        NULL,
    valor_nuevo    text        NULL,
    INDEX idx_auditoria_fecha (fecha_hora, auditoria_id),           -- listado de auditoría: orden y filtro por fecha
    INDEX idx_auditoria_entidad (entidad, entidad_id, fecha_hora),  -- filtro por módulo e historial de una ficha (RAT)
    CONSTRAINT fk_auditoria_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

CREATE TABLE area_propietaria (
    area_prop_id   varchar(30)  NOT NULL PRIMARY KEY,
    nombre         varchar(120) NOT NULL UNIQUE,
    descripcion    text,
    fecha_creacion datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- ============================================================
-- Titulares y solicitudes ARCO (sistema)
-- ============================================================

CREATE TABLE titulares (
    titulares_id             varchar(30)  NOT NULL PRIMARY KEY,
    rut                      varchar(12)  NOT NULL UNIQUE,   -- formato 12345678-5 (validado con dígito verificador en la aplicación)
    nombre_completo          varchar(200) NOT NULL,
    soli_tipo                varchar(60)  CHECK (soli_tipo IN ('Acceso', 'Rectificación', 'Supresión', 'Oposición', 'Portabilidad', 'Bloqueo')),
    correo_titular           varchar(255) NOT NULL,
    cat_categoria_titular_id varchar(10),
    CONSTRAINT fk_titulares_categoria FOREIGN KEY (cat_categoria_titular_id) REFERENCES cat_categoria_titular(cat_categoria_titular_id)
);

CREATE TABLE solicitud_arco (
    solicitud_arco_id    varchar(30)  NOT NULL PRIMARY KEY,
    titulares_id         varchar(30)  NOT NULL,
    correo_titular       varchar(255),
    estado_arco_id       varchar(20)  NOT NULL,
    soli_tipo            varchar(60)  NOT NULL CHECK (soli_tipo IN ('Acceso', 'Rectificación', 'Supresión', 'Oposición', 'Portabilidad', 'Bloqueo')),
    numero_caso          varchar(40)  UNIQUE,
    fecha_hora_limite    datetime(3),
    fecha_hora_creacion  datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    descripcion          text         NOT NULL,
    justificativo        text,
    activo               boolean      NOT NULL DEFAULT false,         -- true mientras un administrador la está manipulando
    usuario_activo_id    varchar(30)  NULL,                           -- administrador que la tiene tomada (null si activo = false)
    responsable_id       varchar(30)  NULL,                           -- operativo asignado por el DPO para evaluarla (único; null = sin asignar)
    INDEX idx_solicitud_limite (fecha_hora_limite),                  -- bandeja e inicio: vencidas, por vencer y orden por plazo
    INDEX idx_solicitud_responsable (responsable_id),
    CONSTRAINT fk_solicitud_titular FOREIGN KEY (titulares_id) REFERENCES titulares(titulares_id),
    CONSTRAINT fk_solicitud_estado FOREIGN KEY (estado_arco_id) REFERENCES estados_solicitud_arco(estado_arco_id),
    CONSTRAINT fk_solicitud_usuario_activo FOREIGN KEY (usuario_activo_id) REFERENCES usuario_administrador(usuario_id),
    CONSTRAINT fk_solicitud_responsable FOREIGN KEY (responsable_id) REFERENCES usuario_administrador(usuario_id),
    CONSTRAINT ck_solicitud_activo CHECK ((activo = false AND usuario_activo_id IS NULL) OR (activo = true AND usuario_activo_id IS NOT NULL))
);

CREATE TABLE historial_solicitud_arco (
    historial_solicitud_arco_id int         NOT NULL AUTO_INCREMENT PRIMARY KEY,
    solicitud_arco_id           varchar(30) NOT NULL,
    usuario_id                  varchar(30) NOT NULL,
    fecha_hora                  datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_hist_arco_solicitud FOREIGN KEY (solicitud_arco_id) REFERENCES solicitud_arco(solicitud_arco_id),
    CONSTRAINT fk_hist_arco_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

-- ============================================================
-- Responsable del tratamiento (una sola fila, id siempre 1)
-- ============================================================

CREATE TABLE responsable (
    id                         smallint     NOT NULL PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    razon_social               varchar(200) NOT NULL,
    rut                        varchar(12)  NOT NULL,
    domicilio_postal           varchar(300) NOT NULL,
    contacto_solicitudes       varchar(255) NOT NULL,
    politica_url               varchar(500) NOT NULL,
    politica_version           varchar(60)  NOT NULL,
    representante_legal        varchar(200) NOT NULL,
    responsable_mantencion_rat varchar(200) NOT NULL,
    dpd_designado              boolean      NOT NULL DEFAULT false,
    dpd_nombre_cargo           varchar(200),
    encargado_prevencion       varchar(200),
    corresponsables            text         NOT NULL
);

-- ============================================================
-- Registro de tratamientos (RAT)
-- ============================================================

CREATE TABLE tratamiento (
    tratamiento_id              varchar(10)  NOT NULL PRIMARY KEY CHECK (tratamiento_id REGEXP '^RAT-[0-9]{3,}$'),

    -- 1. Identificación
    proceso                     varchar(120) NOT NULL,
    actividad_tratamiento       varchar(150) NOT NULL,
    descripcion                 text         NOT NULL,
    area_propietaria_id         varchar(30)  NOT NULL,
    responsable_interno         varchar(120) NOT NULL,
    creado_por                  varchar(30),
    estado_registro             varchar(30)  NOT NULL DEFAULT 'Borrador'
                                CHECK (estado_registro IN ('Borrador', 'En revisión (sin validar)', 'Validado', 'Dado de baja')),
    estado_actividad            varchar(40)  NOT NULL DEFAULT 'Pendiente de informar'
                                CHECK (estado_actividad IN ('Activa', 'En diseño (antes de iniciar)', 'Suspendida',
                                                            'Finalizada', 'Pendiente de informar')),

    -- 2. Finalidad y licitud. La base sugerida y la confirmada comparten esta única columna.
    cat_finalidad_id            varchar(10)  NOT NULL,
    finalidad_especifica        text         NOT NULL,
    cat_base_licitud_id         varchar(30)  NOT NULL,
    estado_base_licitud         varchar(10)  NOT NULL DEFAULT 'sugerido'
                                CHECK (estado_base_licitud IN ('sugerido', 'revisado')),
    base_revisada_por           varchar(120),
    base_revisada_at            datetime(3),

    -- 3. Titulares y datos
    cat_categoria_titular_id    varchar(10)  NOT NULL,
    categoria_dato_max_id       varchar(10)  NOT NULL,

    -- 4. Origen, operaciones y sistemas
    origen_datos                varchar(40)  NOT NULL
                                CHECK (origen_datos IN ('Titular directamente', 'Terceros', 'Fuente de acceso público',
                                                        'Generado internamente', 'Pendiente de informar')),
    mecanismo_obtencion         varchar(255) NOT NULL,
    operaciones                 text         NOT NULL,
    sistemas                    varchar(255) NOT NULL,

    -- 5. Terceros y transferencias (ancho 30: 'Pendiente de informar' tiene 21 caracteres)
    intervienen_terceros        varchar(30)  NOT NULL
                                CHECK (intervienen_terceros IN ('Sí', 'No', 'Pendiente de informar')),
    encargados_destinatarios    text,
    transferencia_internacional varchar(30)  NOT NULL
                                CHECK (transferencia_internacional IN ('Sí', 'No', 'Pendiente de informar')),

    -- 6. Conservación
    plazo_conservacion          varchar(255) NOT NULL,
    fundamento_plazo_eliminacion text        NOT NULL,

    -- 7. Seguridad
    medidas_seguridad           text         NOT NULL,
    evidencia_seguridad         varchar(255) NOT NULL,

    -- 8. Información y derechos
    medio_informacion           varchar(60)  NOT NULL
                                CHECK (medio_informacion IN ('Aviso de privacidad web', 'Cláusula contractual',
                                                             'Formulario de recolección', 'Cartel o aviso físico',
                                                             'Otro', 'Pendiente de informar')),
    canal_derechos              varchar(255) NOT NULL,

    -- 9. EIPD. El nivel de riesgo NO se guarda: se calcula en v_tratamiento_calculado
    --    y el nivel vigente sale de la última evaluación en registro_evaluacion_riesgo.
    referencia_eipd             varchar(255),

    -- 10. Control
    fecha_ultima_revision       date,

    created_at                  datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at                  datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    -- Extensiones (no están en el script; se conservan del modelo anterior del proyecto)
    subproceso                  varchar(255),
    fundamento_licitud          text,
    evidencia_licitud           varchar(255),
    estado_info_licitud         varchar(30)  NOT NULL DEFAULT 'PENDIENTE'
                                CHECK (estado_info_licitud IN ('INFORMADO', 'NORMALIZADO', 'PROPUESTO', 'VALIDADO_CON_EVIDENCIA', 'PENDIENTE')),
    categorias_datos_detalle    text,
    decisiones_automatizadas    varchar(10)  NOT NULL DEFAULT 'PENDIENTE' CHECK (decisiones_automatizadas IN ('SI', 'NO', 'PENDIENTE')),
    gran_escala                 varchar(10)  NOT NULL DEFAULT 'PENDIENTE' CHECK (gran_escala IN ('SI', 'NO', 'PENDIENTE')),
    usa_ia                      varchar(10)  NOT NULL DEFAULT 'PENDIENTE' CHECK (usa_ia IN ('SI', 'NO', 'PENDIENTE')),
    paises_destino              text,
    mecanismo_transferencia     varchar(40)
                                CHECK (mecanismo_transferencia IN ('PAIS_NIVEL_ADECUADO', 'GARANTIAS_CLAUSULAS', 'NORMAS_CORPORATIVAS',
                                                                   'CONSENTIMIENTO_EXCEPCION', 'NO_APLICA', 'PENDIENTE')),
    referencia_aviso            varchar(255),
    validado_por_cargo          varchar(120),
    observaciones               text,

    -- Revisado exige quién y cuándo confirmó
    CONSTRAINT chk_revisado_con_responsable CHECK (
        estado_base_licitud <> 'revisado'
        OR (base_revisada_por IS NOT NULL AND base_revisada_at IS NOT NULL)
    ),
    CONSTRAINT fk_tratamiento_area FOREIGN KEY (area_propietaria_id) REFERENCES area_propietaria(area_prop_id),
    CONSTRAINT fk_tratamiento_creador FOREIGN KEY (creado_por) REFERENCES usuario_administrador(usuario_id),
    CONSTRAINT fk_tratamiento_finalidad FOREIGN KEY (cat_finalidad_id) REFERENCES cat_finalidad(cat_finalidad_id),
    CONSTRAINT fk_tratamiento_base FOREIGN KEY (cat_base_licitud_id) REFERENCES cat_base_licitud(cat_base_licitud_id),
    CONSTRAINT fk_tratamiento_titular FOREIGN KEY (cat_categoria_titular_id) REFERENCES cat_categoria_titular(cat_categoria_titular_id),
    CONSTRAINT fk_tratamiento_dato_max FOREIGN KEY (categoria_dato_max_id) REFERENCES cat_categoria_dato(cat_categoria_dato_id)
);

-- Categorías de datos tratadas (detalle de la categoría de datos del RAT)
CREATE TABLE tratamiento_categoria_dato (
    tratamiento_id        varchar(10) NOT NULL,
    cat_categoria_dato_id varchar(10) NOT NULL,
    PRIMARY KEY (tratamiento_id, cat_categoria_dato_id),
    CONSTRAINT fk_tcd_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE,
    CONSTRAINT fk_tcd_categoria FOREIGN KEY (cat_categoria_dato_id) REFERENCES cat_categoria_dato(cat_categoria_dato_id)
);

-- Terceros (encargados, destinatarios o corresponsables de cada tratamiento)
CREATE TABLE tercero (
    tercero_id     int          NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tratamiento_id varchar(10)  NOT NULL,
    rol            varchar(20)  NOT NULL CHECK (rol IN ('Encargado', 'Destinatario', 'Corresponsable')),
    nombre         varchar(200) NOT NULL,
    CONSTRAINT fk_tercero_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

-- ============================================================
-- Subtablas de licitud (1:0..1 con tratamiento, según base).
-- La regla "exactamente una subtabla, la que indica la base" se aplica con triggers (db-triggers.ts).
-- ============================================================

CREATE TABLE licitud_consentimiento (
    tratamiento_id         varchar(10)  NOT NULL PRIMARY KEY,
    fecha_obtencion        datetime(3),
    forma_obtencion        varchar(255),
    registro_evidencia_ref varchar(30),
    canal_revocacion       varchar(255),
    CONSTRAINT fk_lic_consent_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

CREATE TABLE licitud_interes_legitimo (
    tratamiento_id        varchar(10)  NOT NULL PRIMARY KEY,
    interes_invocado      text,
    ponderacion_ref       varchar(255),
    resultado_ponderacion varchar(60),
    mecanismo_oposicion   varchar(255),
    fecha_ponderacion     datetime(3),
    CONSTRAINT fk_lic_interes_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

CREATE TABLE licitud_contrato (
    tratamiento_id    varchar(10)  NOT NULL PRIMARY KEY,
    contrato_ref      varchar(255) NOT NULL,
    es_precontractual boolean      NOT NULL DEFAULT false,
    CONSTRAINT fk_lic_contrato_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

CREATE TABLE licitud_fuente_legal (
    tratamiento_id varchar(10)  NOT NULL PRIMARY KEY,
    tipo_fuente    varchar(60)  NOT NULL,
    norma_ref      varchar(255) NOT NULL,
    CONSTRAINT fk_lic_fuente_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

CREATE TABLE licitud_excepcion_sensible (
    tratamiento_id varchar(10)  NOT NULL PRIMARY KEY,
    causal_art16   varchar(255) NOT NULL,
    norma_ref      varchar(255) NOT NULL,
    CONSTRAINT fk_lic_excep_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

CREATE TABLE licitud_nna (
    tratamiento_id           varchar(10)  NOT NULL PRIMARY KEY,
    consentiente             varchar(120) NOT NULL,
    verificacion_edad_metodo varchar(255) NOT NULL,
    evidencia_ref            varchar(255),
    CONSTRAINT fk_lic_nna_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

-- ============================================================
-- Evaluación de riesgo interna (histórico)
-- ============================================================

CREATE TABLE registro_evaluacion_riesgo (
    reg_eva_riesgo_id varchar(30) NOT NULL PRIMARY KEY,
    tratamiento_id    varchar(10) NOT NULL,
    usuario_id        varchar(30) NOT NULL,
    fecha_hora        datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    -- HU-21: probabilidad e impacto en la matriz estándar (src/modules/riesgos/matriz.ts).
    impacto           varchar(40) CHECK (impacto IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    probabilidad      varchar(40) CHECK (probabilidad IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    puntaje_sugerido  smallint    CHECK (puntaje_sugerido >= 0),
    -- nivel_sugerido = riesgo inherente (matriz); nivel_asignado = riesgo residual tras los controles.
    -- El nivel de riesgo vigente de un RAT es el nivel_asignado de su evaluación más reciente.
    nivel_sugerido    varchar(10) CHECK (nivel_sugerido IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    nivel_asignado    varchar(10) NOT NULL CHECK (nivel_asignado IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    eipd_referencia   text,
    CONSTRAINT fk_reg_riesgo_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE,
    CONSTRAINT fk_reg_riesgo_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

-- HU-21: controles aplicados en una evaluación de riesgo.
CREATE TABLE control_riesgo (
    control_riesgo_id int          NOT NULL AUTO_INCREMENT PRIMARY KEY,
    reg_eva_riesgo_id varchar(30)  NOT NULL,
    tipo              varchar(20)  NOT NULL CHECK (tipo IN ('TECNICO', 'CONTRACTUAL', 'ORGANIZACIONAL')),
    descripcion       text         NOT NULL,
    CONSTRAINT fk_control_evaluacion FOREIGN KEY (reg_eva_riesgo_id) REFERENCES registro_evaluacion_riesgo(reg_eva_riesgo_id) ON DELETE CASCADE
);

-- HU-22: acciones del plan de mitigación de un riesgo (asociadas a la evaluación y a su RAT).
CREATE TABLE accion_mitigacion (
    accion_mitigacion_id varchar(30)  NOT NULL PRIMARY KEY,
    reg_eva_riesgo_id    varchar(30)  NOT NULL,
    tratamiento_id       varchar(10)  NOT NULL,
    descripcion          text         NOT NULL,
    responsable          varchar(120) NOT NULL,
    fecha_inicio         date         NOT NULL,
    fecha_termino        date         NOT NULL,
    estado               varchar(20)  NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'EN_CURSO', 'COMPLETADO')),
    creado_en            datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    actualizado_en       datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT ck_accion_fechas CHECK (fecha_termino >= fecha_inicio),
    CONSTRAINT fk_accion_evaluacion FOREIGN KEY (reg_eva_riesgo_id) REFERENCES registro_evaluacion_riesgo(reg_eva_riesgo_id) ON DELETE CASCADE,
    CONSTRAINT fk_accion_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE CASCADE
);

-- ============================================================
-- Brechas (hoja Brechas_Acciones del Excel)
-- ============================================================

CREATE TABLE brecha (
    brecha_id             int          NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tratamiento_id        varchar(10),
    reg_eva_riesgo_id     varchar(30),
    descripcion           text         NOT NULL,
    campo_aspecto         varchar(120) NOT NULL,
    catalogo_tipo_id      varchar(30)  NOT NULL,
    catalogo_prioridad_id varchar(10)  NOT NULL,
    fecha_compromiso      date,
    referencia_normativa  varchar(255) NOT NULL,
    responsable_accion    varchar(120) NOT NULL,
    estado_brecha_id      varchar(20)  NOT NULL,
    accion_propuesta      text         NOT NULL,
    fuente_hallazgo       varchar(255) NOT NULL,
    evidencia_cierre      varchar(255),
    CONSTRAINT fk_brecha_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id) ON DELETE SET NULL,
    CONSTRAINT fk_brecha_riesgo FOREIGN KEY (reg_eva_riesgo_id) REFERENCES registro_evaluacion_riesgo(reg_eva_riesgo_id) ON DELETE SET NULL,
    CONSTRAINT fk_brecha_tipo FOREIGN KEY (catalogo_tipo_id) REFERENCES catalogo_tipo(catalogo_tipo_id),
    CONSTRAINT fk_brecha_prioridad FOREIGN KEY (catalogo_prioridad_id) REFERENCES catalogo_prioridad(catalogo_prioridad_id),
    CONSTRAINT fk_brecha_estado FOREIGN KEY (estado_brecha_id) REFERENCES estados_brecha(estado_brecha_id)
);

-- ============================================================
-- Consentimiento y evidencias
-- ============================================================

CREATE TABLE consentimiento (
    consentimiento_id      varchar(30)  NOT NULL PRIMARY KEY,
    titulares_id           varchar(30)  NOT NULL,
    tratamiento_id         varchar(10)  NOT NULL,
    fecha_solicitud        datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),  -- invitación creada por un administrador
    fecha_aceptado         datetime(3),
    fecha_rechazo          datetime(3),
    termino_consentimiento text,
    -- PENDIENTE -> OTORGADO | RECHAZADO; OTORGADO -> REVOCADO. RECHAZADO y REVOCADO son finales.
    estado                 varchar(40)  NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'OTORGADO', 'RECHAZADO', 'REVOCADO')),
    version_termino        varchar(60),
    canal_origen           varchar(60),
    fecha_revocacion       datetime(3),
    canal_revocacion       varchar(60),
    motivo_revocacion      text,
    hash_integridad        varchar(128),
    CONSTRAINT fk_consent_titular FOREIGN KEY (titulares_id) REFERENCES titulares(titulares_id),
    CONSTRAINT fk_consent_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id)
);

CREATE TABLE referencia_evidencia (
    evidencia_id    varchar(30)  NOT NULL PRIMARY KEY,
    tratamiento_id  varchar(10),
    descripcion     text,
    tipo_documento  varchar(60),
    responsable     varchar(120),
    fecha_registro  datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    hash_integridad varchar(128),
    estado          varchar(40),                       -- REEMPLAZADA: versión anterior del término; se conserva como prueba
    CONSTRAINT chk_evidencia_estado CHECK (estado IN ('VIGENTE', 'REEMPLAZADA', 'ELIMINADA')),
    CONSTRAINT fk_evidencia_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id)
);

ALTER TABLE licitud_consentimiento
    ADD CONSTRAINT fk_licitud_consentimiento_evidencia
    FOREIGN KEY (registro_evidencia_ref) REFERENCES referencia_evidencia(evidencia_id);

-- ============================================================
-- Incidentes y reportes (sistema)
-- ============================================================

-- HU-24 a HU-27. Estados: ABIERTO → EN_EVALUACION → EN_MITIGACION → CERRADO; CERRADO → EN_EVALUACION (reapertura).
CREATE TABLE incidente_sys (
    incidente_sys_id      varchar(30)  NOT NULL PRIMARY KEY,
    tipo                  varchar(120) NOT NULL,
    origen                varchar(120) NOT NULL,
    fecha_hora            datetime(3)  NOT NULL,
    descripcion           text         NOT NULL,
    sistemas_afectados    varchar(255) NOT NULL,
    alcance               varchar(255) NOT NULL,
    punto_contacto        varchar(255) NOT NULL,
    consecuencias         text         NOT NULL,
    medidas_inmediatas    text         NOT NULL,
    estado                varchar(20)  NOT NULL DEFAULT 'ABIERTO' CHECK (estado IN ('ABIERTO', 'EN_EVALUACION', 'EN_MITIGACION', 'CERRADO')),
    -- Severidad: el nivel asignado en la última evaluación (NULL hasta evaluarlo).
    severidad             varchar(10)  CHECK (severidad IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    resumen_seguimiento   text,
    usuario_id            varchar(30)  NOT NULL,
    creado_en             datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    actualizado_en        datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_incidente_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

-- HU-25: evaluación de impacto (histórico; la vigente es la más reciente).
CREATE TABLE evaluacion_incidente (
    eva_incidente_id       varchar(30)  NOT NULL PRIMARY KEY,
    incidente_sys_id       varchar(30)  NOT NULL,
    usuario_id             varchar(30)  NOT NULL,
    fecha_hora             datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    tipologia_datos        varchar(255) NOT NULL,
    titulares_afectados    int          NOT NULL CHECK (titulares_afectados >= 0),
    sistemas_afectados_n   int          NOT NULL CHECK (sistemas_afectados_n >= 0),
    probabilidad           varchar(10)  NOT NULL CHECK (probabilidad IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    impacto                varchar(10)  NOT NULL CHECK (impacto IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    nivel_propuesto        varchar(10)  NOT NULL CHECK (nivel_propuesto IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    nivel_asignado         varchar(10)  NOT NULL CHECK (nivel_asignado IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    justificacion_ajuste   text,
    notificar_apdp         boolean      NOT NULL,
    fundamento_notificacion text        NOT NULL,
    CONSTRAINT fk_eva_incidente FOREIGN KEY (incidente_sys_id) REFERENCES incidente_sys(incidente_sys_id),
    CONSTRAINT fk_eva_incidente_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

-- HU-24: RAT afectados (vínculo opcional, uno o más).
CREATE TABLE incidente_rat (
    incidente_sys_id varchar(30) NOT NULL,
    tratamiento_id   varchar(10) NOT NULL,
    PRIMARY KEY (incidente_sys_id, tratamiento_id),
    CONSTRAINT fk_inc_rat_tratamiento FOREIGN KEY (tratamiento_id) REFERENCES tratamiento(tratamiento_id),
    CONSTRAINT fk_inc_rat_incidente FOREIGN KEY (incidente_sys_id) REFERENCES incidente_sys(incidente_sys_id)
);

-- HU-26/HU-27: línea de tiempo de estados (incluye motivo de cierre y de reapertura).
CREATE TABLE historial_incidente (
    historial_incidente_id int          NOT NULL AUTO_INCREMENT PRIMARY KEY,
    incidente_sys_id       varchar(30)  NOT NULL,
    usuario_id             varchar(30)  NOT NULL,
    fecha_hora             datetime(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    estado_anterior        varchar(20),
    estado_nuevo           varchar(20)  NOT NULL,
    motivo                 text,
    CONSTRAINT fk_hist_inc_incidente FOREIGN KEY (incidente_sys_id) REFERENCES incidente_sys(incidente_sys_id),
    CONSTRAINT fk_hist_inc_usuario FOREIGN KEY (usuario_id) REFERENCES usuario_administrador(usuario_id)
);

CREATE TABLE reporte (
    reporte_id              varchar(30)  NOT NULL PRIMARY KEY,
    evaluacion_incidente_id varchar(30)  NOT NULL,
    fecha_creacion          datetime(3),
    hash_integridad         varchar(128),
    correo_destinatario     varchar(255),
    estado_envio            varchar(40)  CHECK (estado_envio IN ('PENDIENTE', 'ENVIADO', 'FALLIDO')),
    tipo_reporte            varchar(60)  CHECK (tipo_reporte IN ('Mitigación', 'APDP')),
    fecha_envio             datetime(3),
    intentos                int          NOT NULL DEFAULT 0,
    error                   text,
    CONSTRAINT fk_reporte_eva FOREIGN KEY (evaluacion_incidente_id) REFERENCES evaluacion_incidente(eva_incidente_id)
);

-- ============================================================
-- Campos calculados que SÍ se resuelven en SQL (los demás van en la aplicación)
-- ============================================================

CREATE VIEW v_tratamiento_calculado AS
SELECT
    t.tratamiento_id,
    cd.tipo                                       AS tipo_dato_max,
    (SELECT count(*) FROM tercero x
      WHERE x.tratamiento_id = t.tratamiento_id)  AS n_terceros,
    -- estado_revision NO es autoritativo: CURDATE() usa la zona de la sesión MySQL y entre ~20:00 y 24:00 de
    -- Santiago contradice a la aplicación. La regla vigente es estadoRevision (src/modules/rat/vigencia.ts, día de
    -- Santiago). Ningún código lee esta columna; se mantiene solo por compatibilidad del esquema.
    CASE
        WHEN t.fecha_ultima_revision IS NULL THEN 'Sin fecha'
        WHEN DATE_ADD(t.fecha_ultima_revision, INTERVAL 12 MONTH) < CURDATE() THEN 'Vencida'
        ELSE 'Vigente'
    END                                           AS estado_revision,
    (SELECT count(*) FROM brecha b
       JOIN estados_brecha eb ON eb.estado_brecha_id = b.estado_brecha_id
      WHERE b.tratamiento_id = t.tratamiento_id
        AND eb.cuenta_abierta)                    AS brechas_abiertas
FROM tratamiento t
JOIN cat_categoria_dato cd ON cd.cat_categoria_dato_id = t.categoria_dato_max_id;
