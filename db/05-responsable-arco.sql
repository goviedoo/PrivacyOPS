-- 05-responsable-arco.sql · Actualiza una BD creada antes del rol DPO y del responsable único por solicitud ARCO+
-- (columna solicitud_arco.responsable_id, su índice y FK, y el rol DPO). Una BD nueva ya lo trae en 01-schema.sql
-- y 02-seed.sql: este script es solo para las existentes. Se puede ejecutar más de una vez: npm run db:responsable-arco

-- Rol DPO (02-seed.sql lo inserta en BD nuevas).
INSERT IGNORE INTO rol (rol_id, nombre_rol) VALUES ('DPO', 'Delegado de Protección de Datos');

-- Columna responsable_id (solo si falta).
SET @sql := (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE solicitud_arco ADD COLUMN responsable_id varchar(30) NULL AFTER usuario_activo_id',
    'DO 0')
  FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'solicitud_arco' AND column_name = 'responsable_id');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- Índice idx_solicitud_responsable (solo si falta).
SET @sql := (SELECT IF(COUNT(*) = 0,
    'CREATE INDEX idx_solicitud_responsable ON solicitud_arco (responsable_id)',
    'DO 0')
  FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'solicitud_arco' AND index_name = 'idx_solicitud_responsable');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK fk_solicitud_responsable (solo si falta).
SET @sql := (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE solicitud_arco ADD CONSTRAINT fk_solicitud_responsable FOREIGN KEY (responsable_id) REFERENCES usuario_administrador(usuario_id)',
    'DO 0')
  FROM information_schema.table_constraints
  WHERE constraint_schema = DATABASE() AND table_name = 'solicitud_arco' AND constraint_name = 'fk_solicitud_responsable');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
