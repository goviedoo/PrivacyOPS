import mysql from "mysql2/promise";

// Reglas de base de licitud que MySQL aplica en la BD, independientes de la aplicación.
// Viven aquí y no en la migración: Prisma no acepta DELIMITER y su protocolo preparado no
// permite CREATE TRIGGER (error 1295). Se instalan con `aplicarTriggers` (protocolo de texto
// vía mysql2) tras `prisma migrate deploy`.

const SUBTABLAS = [
  "LicitudConsentimiento", "LicitudInteresLegitimo", "LicitudContrato",
  "LicitudFuenteLegal", "LicitudExcepcionSensible", "LicitudNna",
] as const;

const PENDIENTES = "('PENDIENTE_INFORMAR', 'PENDIENTE_VALIDAR')";

const CONTEO_TOTAL = SUBTABLAS.map((t) => `(SELECT COUNT(*) FROM \`${t}\` WHERE ratId = NEW.id)`).join(" + ");

// Base de cada enum -> subtabla que la prueba (regla R2).
const SUBTABLA_DE_BASE = `
  IF NEW.baseLicitudConfirmada IN ('CONSENTIMIENTO', 'CONSENTIMIENTO_SENSIBLE') THEN
    SELECT COUNT(*) INTO propia FROM \`LicitudConsentimiento\` WHERE ratId = NEW.id;
  ELSEIF NEW.baseLicitudConfirmada = 'INTERES_LEGITIMO' THEN
    SELECT COUNT(*) INTO propia FROM \`LicitudInteresLegitimo\` WHERE ratId = NEW.id;
  ELSEIF NEW.baseLicitudConfirmada = 'CONTRATO_PRECONTRACTUAL' THEN
    SELECT COUNT(*) INTO propia FROM \`LicitudContrato\` WHERE ratId = NEW.id;
  ELSEIF NEW.baseLicitudConfirmada = 'EXCEPCION_SENSIBLE' THEN
    SELECT COUNT(*) INTO propia FROM \`LicitudExcepcionSensible\` WHERE ratId = NEW.id;
  ELSEIF NEW.baseLicitudConfirmada = 'NNA_REPRESENTANTE' THEN
    SELECT COUNT(*) INTO propia FROM \`LicitudNna\` WHERE ratId = NEW.id;
  ELSE
    SELECT COUNT(*) INTO propia FROM \`LicitudFuenteLegal\` WHERE ratId = NEW.id;
  END IF;`;

const CHEQUEO_REVISADO = `
  IF NEW.estadoBaseLicitud = 'REVISADO' THEN
    IF NEW.baseLicitudConfirmada IS NULL OR NEW.baseLicitudConfirmada IN ${PENDIENTES} THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Base pendiente: no puede quedar revisada';
    END IF;
    IF NEW.baseRevisadaPor IS NULL OR NEW.baseRevisadaAt IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Base revisada exige usuario y fecha';
    END IF;`;

export const TRIGGERS_LICITUD: string[] = [
  "DROP TRIGGER IF EXISTS trg_rat_base_revisada_bi",
  "DROP TRIGGER IF EXISTS trg_rat_base_revisada_bu",
  `CREATE TRIGGER trg_rat_base_revisada_bi BEFORE INSERT ON \`Rat\` FOR EACH ROW
BEGIN${CHEQUEO_REVISADO}
  END IF;
END`,
  `CREATE TRIGGER trg_rat_base_revisada_bu BEFORE UPDATE ON \`Rat\` FOR EACH ROW
BEGIN
  DECLARE total INT DEFAULT 0;
  DECLARE propia INT DEFAULT 0;${CHEQUEO_REVISADO}
    SELECT ${CONTEO_TOTAL} INTO total;
    IF total <> 1 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Base revisada requiere exactamente una subtabla de licitud (R2)';
    END IF;${SUBTABLA_DE_BASE}
    IF propia <> 1 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La subtabla de licitud no corresponde a la base revisada (R2)';
    END IF;
  END IF;
END`,
];

export async function aplicarTriggers(databaseUrl: string) {
  const conn = await mysql.createConnection({ uri: databaseUrl, multipleStatements: false });
  try {
    for (const sql of TRIGGERS_LICITUD) await conn.query(sql);
  } finally {
    await conn.end();
  }
}
