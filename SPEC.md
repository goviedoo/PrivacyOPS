# SPEC — Módulo RAT (Privacy OPS) · Iteración 1

> **Nota (nombres de BD):** los nombres de tablas, columnas y dominios de este documento son los del diseño anterior. La implementación actual usa `db/01-schema.sql`: `Rat`→`tratamiento`, `id`→`tratamiento_id`, `estadoRegistro`→`estado_registro` (BORRADOR→Borrador, EN_REVISION→En revisión (sin validar), APROBADO→Validado, DESACTIVADO→Dado de baja), `Usuario`→`usuario_administrador` (`email`→`correo_electronico`, `passwordHash`→`password_hash`), `AuditLog`→`auditoria` (sin detalle ni historial de estados), y `Regla` se reemplaza por la constante `VIGENCIA_MESES = 12`. Los campos de la sección 2 mantienen su significado con el nombre de columna del script.

Fuente de verdad del alcance. Origen de datos:
- `../RAT_Actualizado_Ley_21719_2026-10-19.xlsx` (hojas RAT, Catalogos, Reglas, Listas, Terceros, Brechas_Acciones)
- `../historias_de_usuario.md` (HU-04, HU-05)
- `../01-arquitectura-sistema.md` (stack)

## 1. Stack

- Next.js 15 (App Router, TypeScript) — UI y API en `app/api/v1/*` (route handlers).
- Prisma + MySQL 8. Esquema en `db/01-schema.sql` (fuente de verdad de nombres y dominios); Prisma se genera por introspección (`prisma db pull`).
- Tests: Vitest (unitarios de dominio) + tests de integración contra MySQL real.
- Auth mínima (HU-01 sólo lo necesario para operar): usuario admin sembrado por script, contraseña con bcrypt, sesión JWT (`jose`) en cookie httpOnly.
- Docker Compose para MySQL 8 (y Redis en el compose, sin usar aún).
- Proyecto en esta carpeta (`develop/`): `package.json` en la raíz de `develop/`.
- Librerías: usar la documentación vía context7 antes de escribir código de cada librería.

## 2. Modelo de datos normalizado

### 2.1 Catálogos (sembrados desde hoja `Catalogos` / `Reglas` / `Listas`)

- `CatalogoFinalidad`: id, nombre (único), baseSugerida, admiteExcepcionSensible (bool), plazoSugerido, nota.
- `CatalogoCategoriaDato`: id, nombre (único), tipo ENUM(PERSONAL, ESPECIAL, SENSIBLE), ejemplos.
- `CatalogoCategoriaTitular`: id, nombre (único), vulnerable (bool).
- Verificar columnas exactas leyendo las celdas (las fórmulas del Excel referencian: Catalogos A/B/C/D/E finalidad; G/H categoría de dato y tipo; K/L categoría de titular y vulnerable).

### 2.2 RAT (una fila por tratamiento y finalidad)

Campos persistidos (todos los de la hoja salvo los `▸auto`):

| Campo | Tipo | Notas |
|---|---|---|
| id | string PK | `RAT-###`, secuencia generada por el sistema |
| estadoRegistro | ENUM(BORRADOR, EN_REVISION, APROBADO, DESACTIVADO) | Ver §3. Mapeo desde la hoja: Borrador→BORRADOR, En revisión (sin validar)→EN_REVISION, Validado→APROBADO, Dado de baja→DESACTIVADO. "Ejemplo" no se importa como estado (son filas de ejemplo). |
| estadoActividad | ENUM(ACTIVA, EN_DISENO, SUSPENDIDA, FINALIZADA, DADA_DE_BAJA) | Campo aparte del ciclo de vida. |
| proceso, subproceso?, actividad, descripcion | string | |
| areaPropietaria, responsableFila | string | |
| finalidadId | FK CatalogoFinalidad | |
| finalidadEspecifica | text | |
| baseLicitudConfirmada | ENUM (ver §2.3) | Obligatorio para APROBADO. |
| fundamentoLicitud | text | |
| evidenciaLicitud | text | Referencia documental. |
| estadoInfoLicitud | ENUM(INFORMADO, NORMALIZADO, PROPUESTO, VALIDADO_CON_EVIDENCIA, PENDIENTE) | Hoja: "Estado de la información de licitud". |
| categoriaTitularId | FK CatalogoCategoriaTitular | |
| categoriaDatoMaxId | FK CatalogoCategoriaDato | |
| categoriasDatosDetalle | text | |
| origenDatos | ENUM(TITULAR, TERCEROS, PUBLICO, INTERNO, OTRO) | Valores de `lst_origen`. |
| mecanismoObtencion, operaciones, sistemas | text | |
| decisionesAutomatizadas, granEscala, usaIA, intervienenTerceros, transferenciaInternacional | ENUM(SI, NO, PENDIENTE) | Persistidos; lógica condicional fuera de iteración 1. |
| encargadosDetalle | text | Texto original. Detalle formal en `Tercero`. |
| paisesDestino | text | Fuera de iteración 1 (lógica). |
| mecanismoTransferencia | string? | Enum de `lst_mec_trans`. Fuera de iteración 1 (lógica). |
| plazoConservacionConfirmado, fundamentoPlazo | text | |
| medidasSeguridad, evidenciaSeguridad | text | |
| medioInformacion | ENUM de `lst_medio_info` | |
| referenciaAviso, canalDerechos | text | |
| referenciaEipd | text | Fuera de iteración 1 (lógica). |
| fechaUltimaRevision | date | Base para "Vencida". |
| validadoPorCargo | string | |
| observaciones | text | |
| createdAt, updatedAt | datetime | |
| motivoDesactivacion | text | Obligatorio al pasar a DESACTIVADO (HU-05). |
| motivoRetornoBorrador | text | Obligatorio al pasar EN_REVISION→BORRADOR (HU-05). |
| desactivadoAt, desactivadoPorId | datetime, FK Usuario | HU-05. |

Campos automáticos (`▸auto`): NO se persisten; se calculan en servicio de dominio. En iteración 1 se implementan **sólo**: `estadoRevision` (VIGENTE / VENCIDA / SIN_FECHA, con vigencia de 12 meses desde `fechaUltimaRevision`, parámetro en tabla `Regla`) y `completitud` (% de campos clave llenados). Base propuesta, tipo de dato, puntaje, nivel de riesgo, indicador EIPD, plazo propuesto, medidas sugeridas, alertas y brechas abiertas: **fuera de iteración 1**.

### 2.3 Enumeraciones de base de licitud

`CONSENTIMIENTO`, `OBLIGACION_LEGAL`, `OBLIGACIONES_ECONOMICAS` (art. 13 a), `CONTRATO_PRECONTRACTUAL` (art. 13 c), `INTERES_LEGITIMO` (art. 13 d), `EJERCICIO_DERECHOS` (art. 13 e), `CONSENTIMIENTO_SENSIBLE`, `EXCEPCION_SENSIBLE`, `NNA_REPRESENTANTE`, `OTRA_FUENTE_LEGAL`, `PENDIENTE`. Valores exactos desde `lst_bases` (normalizar a enum al importar).

### 2.4 Tablas adicionales (esquema en iteración 1; sin UI)

- `Tercero`: id, rat_id FK, rol (ENCARGADO, DESTINATARIO, CORRESPONSABLE), nombre, funcion, paisDestino, mecanismoTransferencia, contrato. (Modelo presente, sin endpoints.)
- `Usuario`: id, email (único), nombre, passwordHash, rol (ADMIN, AUDITOR) — mínimo para auth.
- `Regla`: clave (único), valor numérico (para umbral de vigencia y factores de riesgo; los factores quedan sin uso en iteración 1).
- `AuditLog`: id, usuarioId, accion, entidad, entidadId, detalle (JSON texto), estadoAnterior?, estadoNuevo?, at. **Append-only**: el código sólo expone `insert`; no hay update/delete en el repositorio de auditoría.
- `CambioEstado`: id, ratId, de, a, motivo?, usuarioId, at. (Historial de transiciones; HU-05.)

## 3. Máquina de estados (HU-05)

Transiciones permitidas, sólo estas:
- BORRADOR → EN_REVISION
- EN_REVISION → APROBADO
- EN_REVISION → BORRADOR (exige `motivo`)
- APROBADO → DESACTIVADO (exige `motivo`; registra fecha/hora y autor)

Reglas:
- Editable sólo en BORRADOR o EN_REVISION.
- Editar un APROBADO lo pasa a EN_REVISION y se audita el cambio.
- Cada transición crea `CambioEstado` y `AuditLog` (fecha, hora, usuario, estado anterior/nuevo).
- Sólo APROBADO cuenta como vigente (filtro `estadoRegistro = APROBADO` en listados de "vigentes" y futuros KPIs).
- VENCIDA no es un estado: es `estadoRevision` derivado.

Implementar la máquina como función pura (`src/modules/rat/state-machine.ts`) con tests unitarios.

## 4. Validación (iteración 1)

- Obligatorios para crear (BORRADOR): id generado, proceso, actividad, descripción, área, finalidad, categoría de titulares, categoría de dato, origen de datos, medio de información.
- Obligatorios para pasar a EN_REVISION: todo lo anterior + baseLicitudConfirmada + fundamentoLicitud + plazoConservacionConfirmado + canalDerechos.
- Obligatorios para APROBADO: todo lo anterior + evidenciaLicitud + validadoPorCargo + fechaUltimaRevision.
- Formato: fecha válida; enums válidos; textos no vacíos tras trim.
- Errores por campo: la respuesta API devuelve `{ errors: { campo: mensaje } }` y el formulario conserva los valores ingresados.
- Validación condicional (transferencia, encargados, IA, EIPD, NNA, sensible) **fuera de iteración 1**, pero los campos existen en el modelo.

## 5. API (`/api/v1`)

- `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`.
- `GET /api/v1/rat` (lista; filtros: estadoRegistro, estadoRevision).
- `POST /api/v1/rat` (crea en BORRADOR; devuelve id).
- `GET /api/v1/rat/{id}`.
- `PUT /api/v1/rat/{id}` (edita; sólo BORRADOR o EN_REVISION; APROBADO→EN_REVISION).
- `PATCH /api/v1/rat/{id}/estado` body `{ a, motivo? }`.
- `GET /api/v1/catalogos` (finalidades, categorías de dato y titular, enums).

Todas las rutas (excepto login) exigen sesión válida. Error de dominio → 422 con `errors`; no autorizado → 401; transición inválida → 409.

## 6. UI (iteración 1)

- `/login`: email y contraseña, errores por requisito no cumplido (HU-01).
- `/panel/rat`: lista con estado y estado de revisión.
- `/panel/rat/nuevo` y `/panel/rat/[id]`: formulario agrupado en las 10 secciones de la hoja; errores por campo; conservar lo ingresado.
- Botones de transición según estado actual.
- Sin tenant_id ni selector de organización. Sin carga/exportación de Excel.

## 7. Criterios de hecho (iteración 1)

1. `docker compose up -d` levanta MySQL; `npm run db:setup` (esquema, triggers, seed, administrador y RAT importados) corre sin error sobre una base vacía.
2. Los catálogos vienen de `db/02-seed.sql` (traducción del seed del modelo general).
3. Tests unitarios de la máquina de estados y validación pasan (`npm test`).
4. Test de integración: crear RAT → BORRADOR; EN_REVISION sin motivo válido rechazado; APROBADO→EN_REVISION al editar; DESACTIVADO exige motivo; cada cambio deja AuditLog.
5. Build de Next.js sin errores (`npm run build`).
6. Los campos fuera de iteración 1 existen en el esquema y no tienen validación condicional.

## 8. Fuera de esta iteración (registrar, no implementar)

Validación condicional (sensible, NNA, transferencia, EIPD, encargados, IA), cálculo de puntaje/nivel de riesgo/base propuesta, módulo Terceros con UI, Brechas_Acciones, KPIs, worker BullMQ, Redis en uso, ARCO+, consentimientos, reportes, Responsable.
