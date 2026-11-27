-- Índices de rendimiento para bases creadas antes de que existieran en 01-schema.sql.
-- Ejecutar:  npm run db:indices
-- Se puede repetir: cada índice se crea solo si no existe (MySQL no tiene CREATE INDEX IF NOT EXISTS, así que se
-- consulta information_schema y se ejecuta la sentencia preparada; si ya existe, se ejecuta un SELECT inocuo).
-- Una base nueva creada con `npm run db:setup` ya los trae.

-- Auditoría: la tabla que más crece; el listado ordena y filtra por fecha_hora.
SET @sql = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX idx_auditoria_fecha ON auditoria (fecha_hora, auditoria_id)', 'SELECT 1')
            FROM information_schema.statistics
            WHERE table_schema = DATABASE() AND table_name = 'auditoria' AND index_name = 'idx_auditoria_fecha');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- Auditoría: filtro por módulo (entidad) e historial de una ficha (entidad + entidad_id), ordenados por fecha.
SET @sql = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX idx_auditoria_entidad ON auditoria (entidad, entidad_id, fecha_hora)', 'SELECT 1')
            FROM information_schema.statistics
            WHERE table_schema = DATABASE() AND table_name = 'auditoria' AND index_name = 'idx_auditoria_entidad');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- Solicitudes ARCO: bandeja e inicio buscan vencidas / por vencer y ordenan por plazo.
SET @sql = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX idx_solicitud_limite ON solicitud_arco (fecha_hora_limite)', 'SELECT 1')
            FROM information_schema.statistics
            WHERE table_schema = DATABASE() AND table_name = 'solicitud_arco' AND index_name = 'idx_solicitud_limite');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;
