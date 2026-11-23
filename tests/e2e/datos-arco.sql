-- Datos de prueba ARCO+ para la base e2e (rat_test). Se aplica desde prepare-db.ts después de crear las cuentas,
-- porque usuario_activo_id referencia usuario_administrador. Columnas según db/01-schema.sql.
-- Fechas relativas a NOW(): vigente = límite en 20 días; vencida = límite hace 10 días.

INSERT INTO titulares (titulares_id, rut, nombre_completo, soli_tipo, correo_titular, cat_categoria_titular_id) VALUES
  ('TIT-E2E-001', '12345678-5', 'Titular E2E', 'Acceso', 'titular.e2e@test.local', 'T01');

INSERT INTO solicitud_arco
  (solicitud_arco_id, titulares_id, correo_titular, estado_arco_id, soli_tipo, numero_caso,
   fecha_hora_limite, fecha_hora_creacion, descripcion, justificativo, activo, usuario_activo_id)
VALUES
  -- Recibidas y en proceso con plazo vigente (cola y dashboard).
  ('SOL-E2E-REC-1',  'TIT-E2E-001', 'titular.e2e@test.local', 'RECIBIDA',   'Acceso', 'ARCO-E2E-01',
     NOW(3) + INTERVAL 20 DAY, NOW(3), 'Solicitud de acceso E2E 1', NULL, false, NULL),
  ('SOL-E2E-REC-2',  'TIT-E2E-001', 'titular.e2e@test.local', 'RECIBIDA',   'Acceso', 'ARCO-E2E-02',
     NOW(3) + INTERVAL 20 DAY, NOW(3), 'Solicitud de acceso E2E 2', NULL, false, NULL),
  -- EN_PROCESO: objetivo de I8 (justificativo con XSS). Libre.
  ('SOL-E2E-PROC-1', 'TIT-E2E-001', 'titular.e2e@test.local', 'EN_PROCESO', 'Acceso', 'ARCO-E2E-03',
     NOW(3) + INTERVAL 20 DAY, NOW(3), 'Solicitud en revisión E2E', NULL, false, NULL),
  -- RECIBIDA: objetivo de L3 (la toma OPERATIVO y un tercero intenta cambiarla). Libre al inicio.
  ('SOL-E2E-TOMADA', 'TIT-E2E-001', 'titular.e2e@test.local', 'RECIBIDA',   'Acceso', 'ARCO-E2E-04',
     NOW(3) + INTERVAL 20 DAY, NOW(3), 'Solicitud para toma E2E', NULL, false, NULL),
  -- EN_PROCESO: objetivo de L4 (la toma REVOCABLE y se desactiva la cuenta). Libre al inicio.
  ('SOL-E2E-DESACT', 'TIT-E2E-001', 'titular.e2e@test.local', 'EN_PROCESO', 'Acceso', 'ARCO-E2E-05',
     NOW(3) + INTERVAL 20 DAY, NOW(3), 'Solicitud para desactivación E2E', NULL, false, NULL),
  -- Vencida: plazo pasado y no cerrada (indicador de vencidas).
  ('SOL-E2E-VENCIDA', 'TIT-E2E-001', 'titular.e2e@test.local', 'RECIBIDA',  'Acceso', 'ARCO-E2E-06',
     NOW(3) - INTERVAL 10 DAY, NOW(3) - INTERVAL 40 DAY, 'Solicitud vencida E2E', NULL, false, NULL),
  -- Cerrada: terminal, con justificativo, plazo pasado pero no cuenta como vencida.
  ('SOL-E2E-CERRADA', 'TIT-E2E-001', 'titular.e2e@test.local', 'CERRADA',   'Acceso', 'ARCO-E2E-07',
     NOW(3) - INTERVAL 10 DAY, NOW(3) - INTERVAL 40 DAY, 'Solicitud cerrada E2E', 'Respondida y cerrada E2E', false, NULL);
