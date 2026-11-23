import mysql from "mysql2/promise";

// Reglas de negocio que MySQL aplica en la BD, independientes de la aplicación.
// Equivalen a los triggers plpgsql de modelado-bd/sql/01-schema.sql (fn_valida_base_revisada,
// fn_valida_justificativo_arco, fn_valida_cierre_brecha) más la regla R2 de la base de licitud.
// Viven aquí y no en el script de esquema: un trigger con BEGIN...END no puede enviarse en un
// lote con ';' (ni Prisma acepta DELIMITER). Se instalan con `aplicarTriggers` tras el esquema.

// Base de licitud -> subtabla que la prueba (regla R2). Las bases pendientes no tienen subtabla.
const SUBTABLA_DE_BASE = `
  IF NEW.cat_base_licitud_id IN ('CONSENTIMIENTO', 'CONSENTIMIENTO_SENSIBLE') THEN
    SELECT COUNT(*) INTO propia FROM licitud_consentimiento WHERE tratamiento_id = NEW.tratamiento_id;
  ELSEIF NEW.cat_base_licitud_id = 'INTERES_LEGITIMO' THEN
    SELECT COUNT(*) INTO propia FROM licitud_interes_legitimo WHERE tratamiento_id = NEW.tratamiento_id;
  ELSEIF NEW.cat_base_licitud_id = 'CONTRATO_PRECONTRACTUAL' THEN
    SELECT COUNT(*) INTO propia FROM licitud_contrato WHERE tratamiento_id = NEW.tratamiento_id;
  ELSEIF NEW.cat_base_licitud_id = 'EXCEPCION_SENSIBLE' THEN
    SELECT COUNT(*) INTO propia FROM licitud_excepcion_sensible WHERE tratamiento_id = NEW.tratamiento_id;
  ELSEIF NEW.cat_base_licitud_id = 'NNA_REPRESENTANTE' THEN
    SELECT COUNT(*) INTO propia FROM licitud_nna WHERE tratamiento_id = NEW.tratamiento_id;
  ELSE
    SELECT COUNT(*) INTO propia FROM licitud_fuente_legal WHERE tratamiento_id = NEW.tratamiento_id;
  END IF;`;

const CONTEO_TOTAL = [
  "licitud_consentimiento", "licitud_interes_legitimo", "licitud_contrato",
  "licitud_fuente_legal", "licitud_excepcion_sensible", "licitud_nna",
].map((t) => `(SELECT COUNT(*) FROM ${t} WHERE tratamiento_id = NEW.tratamiento_id)`).join(" + ");

const CHEQUEO_PENDIENTE = `
  IF NEW.estado_base_licitud = 'revisado' THEN
    IF (SELECT es_pendiente FROM cat_base_licitud WHERE cat_base_licitud_id = NEW.cat_base_licitud_id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Base pendiente: no puede quedar revisada';
    END IF;
  END IF;`;

export const TRIGGERS_LICITUD: string[] = [
  "DROP TRIGGER IF EXISTS trg_tratamiento_base_bi",
  "DROP TRIGGER IF EXISTS trg_tratamiento_base_bu",
  "DROP TRIGGER IF EXISTS trg_solicitud_justificativo_bi",
  "DROP TRIGGER IF EXISTS trg_solicitud_justificativo_bu",
  "DROP TRIGGER IF EXISTS trg_brecha_cierre_bi",
  "DROP TRIGGER IF EXISTS trg_brecha_cierre_bu",
  // Base pendiente no puede quedar revisada (fn_valida_base_revisada).
  `CREATE TRIGGER trg_tratamiento_base_bi BEFORE INSERT ON tratamiento FOR EACH ROW
BEGIN${CHEQUEO_PENDIENTE}
END`,
  // Base pendiente + regla R2: revisada exige exactamente una subtabla, la de su base.
  `CREATE TRIGGER trg_tratamiento_base_bu BEFORE UPDATE ON tratamiento FOR EACH ROW
BEGIN
  DECLARE total INT DEFAULT 0;
  DECLARE propia INT DEFAULT 0;${CHEQUEO_PENDIENTE}
  IF NEW.estado_base_licitud = 'revisado' THEN
    SELECT ${CONTEO_TOTAL} INTO total;
    IF total <> 1 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Base revisada requiere exactamente una subtabla de licitud (R2)';
    END IF;${SUBTABLA_DE_BASE}
    IF propia <> 1 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La subtabla de licitud no corresponde a la base revisada (R2)';
    END IF;
  END IF;
END`,
  // Rechazada o Cerrada exige justificativo (fn_valida_justificativo_arco).
  `CREATE TRIGGER trg_solicitud_justificativo_bi BEFORE INSERT ON solicitud_arco FOR EACH ROW
BEGIN
  IF (SELECT valor FROM estados_solicitud_arco WHERE estado_arco_id = NEW.estado_arco_id) IN ('Rechazada', 'Cerrada')
     AND (NEW.justificativo IS NULL OR TRIM(NEW.justificativo) = '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La solicitud requiere justificativo para el estado indicado';
  END IF;
END`,
  `CREATE TRIGGER trg_solicitud_justificativo_bu BEFORE UPDATE ON solicitud_arco FOR EACH ROW
BEGIN
  IF (SELECT valor FROM estados_solicitud_arco WHERE estado_arco_id = NEW.estado_arco_id) IN ('Rechazada', 'Cerrada')
     AND (NEW.justificativo IS NULL OR TRIM(NEW.justificativo) = '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La solicitud requiere justificativo para el estado indicado';
  END IF;
END`,
  // Brecha cerrada exige evidencia de cierre (fn_valida_cierre_brecha).
  `CREATE TRIGGER trg_brecha_cierre_bi BEFORE INSERT ON brecha FOR EACH ROW
BEGIN
  IF (SELECT valor FROM estados_brecha WHERE estado_brecha_id = NEW.estado_brecha_id) = 'Cerrada'
     AND (NEW.evidencia_cierre IS NULL OR TRIM(NEW.evidencia_cierre) = '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La brecha está Cerrada y requiere evidencia_cierre';
  END IF;
END`,
  `CREATE TRIGGER trg_brecha_cierre_bu BEFORE UPDATE ON brecha FOR EACH ROW
BEGIN
  IF (SELECT valor FROM estados_brecha WHERE estado_brecha_id = NEW.estado_brecha_id) = 'Cerrada'
     AND (NEW.evidencia_cierre IS NULL OR TRIM(NEW.evidencia_cierre) = '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La brecha está Cerrada y requiere evidencia_cierre';
  END IF;
END`,
];

// HU-34 criterio 4: la auditoría es inmutable. Cualquier UPDATE o DELETE sobre auditoria falla en la BD,
// con independencia de la aplicación.
export const TRIGGERS_AUDITORIA: string[] = [
  "DROP TRIGGER IF EXISTS trg_auditoria_inmutable_bu",
  "DROP TRIGGER IF EXISTS trg_auditoria_inmutable_bd",
  `CREATE TRIGGER trg_auditoria_inmutable_bu BEFORE UPDATE ON auditoria FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La auditoría es inmutable: no se puede modificar';
END`,
  `CREATE TRIGGER trg_auditoria_inmutable_bd BEFORE DELETE ON auditoria FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La auditoría es inmutable: no se puede eliminar';
END`,
];

export async function aplicarTriggers(databaseUrl: string) {
  const conn = await mysql.createConnection({ uri: databaseUrl, multipleStatements: false });
  try {
    for (const sql of [...TRIGGERS_LICITUD, ...TRIGGERS_AUDITORIA]) await conn.query(sql);
  } finally {
    await conn.end();
  }
}
