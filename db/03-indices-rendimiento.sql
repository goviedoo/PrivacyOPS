-- Índices de rendimiento para bases creadas antes de que existieran en 01-schema.sql.
-- Ejecutar una sola vez:  npm run db:indices
-- (Una base nueva creada con `npm run db:setup` ya los trae; volver a ejecutarlo da "Duplicate key name".)

-- Auditoría: la tabla que más crece; el listado ordena y filtra por fecha_hora.
CREATE INDEX idx_auditoria_fecha ON auditoria (fecha_hora, auditoria_id);

-- Solicitudes ARCO: bandeja e inicio buscan vencidas / por vencer y ordenan por plazo.
CREATE INDEX idx_solicitud_limite ON solicitud_arco (fecha_hora_limite);
