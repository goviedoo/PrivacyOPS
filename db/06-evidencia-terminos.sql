-- 06-evidencia-terminos.sql · Actualiza una BD creada antes de la evidencia automática del término de consentimiento:
-- referencia_evidencia.estado admite REEMPLAZADA (versión anterior del término, que se conserva como prueba) y se
-- registran como evidencia los términos de los consentimientos que ya existían.
-- Una BD nueva ya trae el CHECK en 01-schema.sql. Se puede ejecutar más de una vez: npm run db:evidencia-terminos

-- El CHECK original es anónimo: se busca por su contenido y se reemplaza por chk_evidencia_estado (solo si falta).
SET @nuevo := (SELECT COUNT(*) FROM information_schema.table_constraints
               WHERE constraint_schema = DATABASE() AND table_name = 'referencia_evidencia'
                 AND constraint_name = 'chk_evidencia_estado');
SET @viejo := (SELECT cc.constraint_name FROM information_schema.check_constraints cc
               JOIN information_schema.table_constraints tc
                 ON tc.constraint_schema = cc.constraint_schema AND tc.constraint_name = cc.constraint_name
               WHERE cc.constraint_schema = DATABASE() AND tc.table_name = 'referencia_evidencia'
                 AND cc.check_clause LIKE '%ELIMINADA%' AND cc.constraint_name <> 'chk_evidencia_estado' LIMIT 1);
SET @sql := IF(@nuevo = 0 AND @viejo IS NOT NULL, CONCAT('ALTER TABLE referencia_evidencia DROP CHECK `', @viejo, '`'), 'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@nuevo = 0,
    'ALTER TABLE referencia_evidencia ADD CONSTRAINT chk_evidencia_estado CHECK (estado IN (''VIGENTE'', ''REEMPLAZADA'', ''ELIMINADA''))',
    'DO 0');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Relleno: cada versión distinta del término ya enviada a titulares (consentimientos creados antes de la evidencia
-- automática) queda registrada como evidencia, con el mismo id determinista que usa la aplicación
-- (EVI-<RAT>-<12 primeros del hash>). INSERT IGNORE: no toca las evidencias que ya existen.
-- fecha_registro: la primera invitación con ese texto, que es desde cuando existe la versión.
INSERT IGNORE INTO referencia_evidencia
    (evidencia_id, tratamiento_id, descripcion, tipo_documento, responsable, fecha_registro, hash_integridad, estado)
SELECT CONCAT('EVI-', c.tratamiento_id, '-', LEFT(c.hash_integridad, 12)), c.tratamiento_id,
       ANY_VALUE(c.termino_consentimiento), 'TERMINO_CONSENTIMIENTO', 'migracion', MIN(c.fecha_solicitud),
       c.hash_integridad, 'REEMPLAZADA'
FROM consentimiento c
WHERE c.hash_integridad IS NOT NULL AND c.termino_consentimiento IS NOT NULL
GROUP BY c.tratamiento_id, c.hash_integridad;

-- En los RAT que quedaron sin evidencia VIGENTE, la versión de la invitación más reciente pasa a VIGENTE.
-- Las tablas derivadas con DISTINCT/GROUP BY se materializan: MySQL no deja leer la tabla que se actualiza (error 1093).
-- shortcut: si dos versiones empatan en la fecha más reciente (ms) quedan ambas VIGENTE; la aplicación lo corrige en
-- la siguiente invitación o confirmación con el término vigente.
UPDATE referencia_evidencia e
JOIN (SELECT c.tratamiento_id, c.hash_integridad
      FROM consentimiento c
      JOIN (SELECT tratamiento_id, MAX(fecha_solicitud) AS ultima FROM consentimiento
            WHERE hash_integridad IS NOT NULL GROUP BY tratamiento_id) u
        ON u.tratamiento_id = c.tratamiento_id AND u.ultima = c.fecha_solicitud
      WHERE c.hash_integridad IS NOT NULL) ult
  ON e.evidencia_id = CONCAT('EVI-', ult.tratamiento_id, '-', LEFT(ult.hash_integridad, 12))
LEFT JOIN (SELECT DISTINCT tratamiento_id FROM referencia_evidencia
           WHERE tipo_documento = 'TERMINO_CONSENTIMIENTO' AND estado = 'VIGENTE') v
  ON v.tratamiento_id = e.tratamiento_id
SET e.estado = 'VIGENTE'
WHERE e.responsable = 'migracion' AND v.tratamiento_id IS NULL;
