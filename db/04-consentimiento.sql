-- 04-consentimiento.sql · Actualiza una BD creada antes del flujo de consentimiento (fecha_solicitud, fecha_rechazo,
-- estados PENDIENTE y RECHAZADO). Una BD nueva ya lo trae en 01-schema.sql: este script es solo para las existentes.
-- Ejecutar una sola vez: npm run db:consentimiento

ALTER TABLE consentimiento
    ADD COLUMN fecha_solicitud datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER tratamiento_id,
    ADD COLUMN fecha_rechazo   datetime(3) AFTER fecha_aceptado;

-- El CHECK original es anónimo: se busca su nombre y se reemplaza.
SET @chk := (SELECT cc.constraint_name FROM information_schema.check_constraints cc
             JOIN information_schema.table_constraints tc
               ON tc.constraint_schema = cc.constraint_schema AND tc.constraint_name = cc.constraint_name
             WHERE cc.constraint_schema = DATABASE() AND tc.table_name = 'consentimiento' AND cc.check_clause LIKE '%OTORGADO%' LIMIT 1);
SET @sql := IF(@chk IS NULL, 'DO 0', CONCAT('ALTER TABLE consentimiento DROP CHECK `', @chk, '`'));
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

UPDATE consentimiento SET estado = 'PENDIENTE' WHERE estado IS NULL;
ALTER TABLE consentimiento
    MODIFY estado varchar(40) NOT NULL DEFAULT 'PENDIENTE',
    ADD CONSTRAINT chk_consentimiento_estado CHECK (estado IN ('PENDIENTE', 'OTORGADO', 'RECHAZADO', 'REVOCADO'));
