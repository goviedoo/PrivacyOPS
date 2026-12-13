# Historias de Usuario — PRIVACY OPS — MVP v2

**Proyecto:** PRIVACY OPS — Plataforma de Gestión Operativa de Protección y Privacidad de Datos
**Empresa:** DataLexIA Compliance & Solutions
**Asignatura:** Proyectos IV — Ingeniería Civil Informática
**Versión:** 3.0
**Fecha:** Noviembre 2026
**Basado en:** `Requerimientos_PrivacyOps_MVP_v2.md` e `Informe Primer Avance.pdf` (Sección V)
**Reemplaza:** Historias de Usuario v2 (`Historias_Usuario_PrivacyOps_MVP_v2.md`), con el estado de implementación auditado

> **Nota de alcance:** estas historias actualizan la v1 al MVP v2: **monoempresa**, **tres roles internos (Superadministrador, Auditor y Operativo)**, **titular sin cuenta**, **acreditación implícita del titular**, **formulario público ARCO+**, **acuse por correo**, **RAT alineado a la hoja RAT del Excel (solo como referencia de campos)**, **incidentes a nivel de sistema**. La generación de reportes PDF, el envío de correos (acuses, decisiones y reportes) y la configuración de correo quedan **pendientes** en la iteración actual. El envío directo a la APDP también queda pendiente, porque la APDP aún no está operativa. Se eliminan las historias de consentimiento, del portal del titular y el cálculo automático del RAT (HU-17).

---

## 0. Auditoría de implementación (noviembre 2026)

**Método:** revisión de código, rutas, modelo de datos y tests por bloque de épica (solo lectura). Rama `develop`, commit `019a83c`. No se ejecutaron las suites ni se levantó la base de datos, así que los tests se evaluaron por lectura.

### 0.1 Resumen

| Estado | Cantidad | Historias |
|---|---|---|
| Cumplida | 7 | HU-03, HU-04, HU-16, HU-22, HU-23, HU-24, HU-27 |
| Parcial | 18 | HU-01, HU-02, HU-05, HU-06, HU-09, HU-10, HU-11, HU-13, HU-14, HU-15, HU-19, HU-20, HU-21, HU-25, HU-26, HU-33, HU-34, HU-35 |
| Pendiente (alcance) | 7 | HU-07, HU-08, HU-28, HU-29, HU-30, HU-31, HU-32 |

### 0.2 Por épica

| Épica | Cumplidas | Parciales | Pendientes (alcance) |
|---|---|---|---|
| EP-01 Acceso y usuarios | HU-03, HU-04 | HU-01, HU-02, HU-05 | — |
| EP-02 Formulario público y acuse | — | HU-06 | HU-07, HU-08 |
| EP-03 Gestión ARCO+ | — | HU-09, HU-10, HU-11, HU-13, HU-14 | — |
| EP-04 RAT | HU-16 | HU-15, HU-19, HU-20 | — |
| EP-05 KPIs, riesgos y mitigación | HU-22, HU-23 | HU-21 | — |
| EP-06 Incidentes | HU-24, HU-27 | HU-25, HU-26 | — |
| EP-07 Reportes | — | — | HU-28 a HU-32 |
| EP-08 Dashboard, auditoría y búsqueda | — | HU-33, HU-34, HU-35 | — |

### 0.3 Hallazgos prioritarios

1. **Credenciales por defecto (seguridad).** `scripts/seed-admin.ts` usa `admin1234` si no se define `ADMIN_PASSWORD`. Con `NEXT_PUBLIC_DEMO=1`, el login precarga las credenciales del administrador y los formularios se prellenan. Hay que confirmar que el flag está apagado en producción.
2. **Altas públicas sin trazabilidad (HU-06).** La creación de solicitudes no se audita y el límite de envíos existe solo en el cliente.
3. **Auditoría incompleta (HU-34, HU-19).** RAT y ARCO+ se escriben sin `entidad` ni `entidad_id`, así que el filtro por módulo no devuelve esas filas. Los valores anterior/nuevo solo existen en cuentas. La inmutabilidad de `auditoria` depende de triggers que solo instalan los tests.
4. **Validación condicional del RAT (HU-15).** No se exigen país y mecanismo con transferencia, encargados ni detalle de IA o EIPD cuando corresponde.
5. **Zona horaria en vencimientos (HU-20, HU-22).** Las acciones y los RAT calculan el día en UTC, mientras la UI muestra la fecha en America/Santiago. Desde las 21:00 una acción con término hoy aparece como vencida y como 'vence hoy' a la vez.
6. **Sesión (HU-01, HU-02, HU-05).** El token dura 8 h sin expiración temprana. Sin sesión se responde 401 y ese rechazo no se audita. El aviso de sesión expirada no aparece.
7. **Conflicto de decisión (HU-09).** La historia exige titular y correo en la bandeja; `PRODUCT.md` lo excluye. Requiere decisión del Product Owner.

### 0.4 Decisiones pendientes que surgen de la auditoría

| Tema | Historias | Propuesta |
|---|---|---|
| Titular y correo en la bandeja ARCO+ | HU-09 | Decidir: mostrarlos (cumplir la historia) o mantener la exclusión y actualizar la historia. |
| Expiración del token de sesión | HU-01 | Acortar el token o agregar expiración por inactividad. |
| Código 401 o 403 sin sesión | HU-05 | Alinear con HU-05 (403 auditado) o documentar el 401 como excepción. |
| Límite de envíos en servidor | HU-06 | Aplicar límite por IP o por correo en la API. |
| Auditoría de RAT y ARCO+ | HU-19, HU-34 | Agregar `entidad` y `entidad_id` a las escrituras. |
| Estados del RAT | HU-16 | Aceptar los nombres Validado y Dado de baja como equivalentes de Aprobado y Desactivado. |
| Regla de riesgo residual | HU-21, HU-25 | Definir la regla formal; hoy es provisional. |

---

## 1. Actores

| Actor | Descripción | Autenticación |
|---|---|---|
| **Superadministrador** | Usuario con acceso total al sistema. Gestiona las cuentas de usuario y asigna o actualiza los roles **Auditor (1)** y **Operativo (2)**. | Sí (correo + contraseña) |
| **Auditor (rol 1)** | Usuario interno encargado del RAT, riesgos, KPIs, incidentes, reportes y consulta de auditoría. | Sí (correo + contraseña) |
| **Operativo (rol 2)** | Usuario interno encargado de la gestión de solicitudes ARCO+, reenvío de acuses, seguimiento de plazos y consulta del dashboard. | Sí (correo + contraseña) |
| **Titular de datos** | Persona cuyos datos son tratados. Envía una solicitud ARCO+ mediante un formulario público. No tiene cuenta ni puede consultar estado en línea. Sus datos ya obran en el sistema y se comparan de forma implícita con los de la solicitud. | No |
| **Sistema / Worker** | Procesos automáticos: envío de acuses, cálculo de vencimientos, generación de PDF, envío de reportes por correo configurable y registro de evidencia. | Interno |

> En estas historias, **Auditor** corresponde al usuario 1 y **Operativo** al usuario 2. Los roles de la v1 (Gestor de Privacidad, Responsable de Proceso, Usuario Operativo, Auditor/Revisor, Administrador TI, DPD) se simplifican en estos tres roles internos. El rol **Superadministrador** se aprovisiona en la configuración inicial y es el único que puede crear cuentas y cambiar roles. El modelo de datos y la verificación de permisos quedan preparados para roles futuros.

---

## 2. Convenciones

### 2.1 Tallas

| Talla | Duración estimada | Descripción |
|---|---|---|
| **S** | 1 a 8 horas | Baja complejidad y bajo nivel de seguridad. |
| **M** | 1 a 2 días | Complejidad media, con validaciones y seguridad. |
| **L** | 3 días a 1 semana | Complejidad alta de lógica y estructuración. |
| **XL** | 1 a 2 semanas | Alta complejidad, evaluación inicial y desarrollo extenso. |

### 2.2 Priorización MoSCoW

- **Must:** imprescindible para el funcionamiento mínimo.
- **Should:** importante, no crítico para el primer despliegue.
- **Could:** deseable, no prioritario.
- **Won't:** fuera del alcance de la versión actual.

### 2.3 Estados propuestos

| Entidad | Estados |
|---|---|
| **Solicitud ARCO+** | Recibida → En revisión → Respondida / Rechazada → Cerrada |
| **RAT** | Borrador → En revisión → Aprobado → Desactivado. **Vencido** es una alerta derivada, no un estado manual. |
| **Incidente** | Abierto → En evaluación → En mitigación → Cerrado |
| **Reporte** | Generado → Enviado / Fallido (envío por correo pendiente) |

> Transiciones adicionales definidas en las historias: Solicitud ARCO+ Cerrada → En revisión (reapertura, HU-13); RAT En revisión → Borrador (con motivo) y Aprobado → En revisión (al modificarlo, HU-16); Incidente Cerrado → En evaluación (reapertura, HU-27).
>
> Los estados y plazos son parametrizables. La fecha límite de las solicitudes ARCO+ se calcula según el parámetro legal configurado; las historias no fijan un número de días.

---

## 3. Historias por épica

### EP-01 — Acceso y gestión de usuarios internos

**Objetivo:** autenticar a los usuarios internos, administrar sus cuentas, asignar roles y aplicar vistas y permisos diferenciados por rol.

#### HU-01 · Iniciar sesión de usuario interno
`RF-01` · `RNF-01` · `RNF-02` · **Talla M** · **Must**

> El usuario interno (Superadministrador, Auditor u Operativo) desea iniciar sesión con su correo y contraseña para acceder al backoffice de Privacy OPS.

> **Estado (auditoría nov-2026):** PARCIAL (6/8). Falta expiración temprana del token (dura 8 h, sin expiración por inactividad). El 429 por bloqueo revela si la cuenta existe. Los intentos con correo inexistente no se auditan.

**Criterios de aceptación**
1. El formulario solicita correo electrónico y contraseña, ambos obligatorios.
2. Se valida el formato del correo y la existencia de la cuenta activa.
3. Si las credenciales son incorrectas, se muestra un mensaje genérico ("Credenciales inválidas") sin indicar cuál campo falló.
4. Si el inicio de sesión es exitoso, se crea una sesión con token de expiración temprana.
5. El sistema identifica el rol del usuario y lo redirige a la vista inicial permitida para ese rol.
6. Si el inicio de sesión falla, el usuario permanece en la pantalla de login sin sesión activa.
7. La pantalla de login es exclusiva de usuarios internos; no existe login de titulares.
8. Se registra en auditoría el intento exitoso y el fallido, sin almacenar la contraseña.

#### HU-02 · Cerrar sesión de forma segura
`RF-01` · `RNF-02` · **Talla S** · **Must**

> El usuario interno (Superadministrador, Auditor u Operativo) desea cerrar sesión para proteger la confidencialidad de la información gestionada.

> **Estado (auditoría nov-2026):** PARCIAL (3/5). El botón está en el pie de la barra lateral, no en el encabezado. El aviso de sesión expirada no aparece, porque la cookie caduca junto con el token.

**Criterios de aceptación**
1. La opción "Cerrar sesión" está disponible en el encabezado de la plataforma.
2. Al cerrar sesión se invalida el token y la sesión en el servidor de forma inmediata.
3. Se redirige al login y el botón "Atrás" del navegador no restaura una vista autenticada.
4. Si el token expiró, el sistema redirige al login e informa que la sesión finalizó.
5. El cierre de sesión se registra en auditoría.

#### HU-03 · Crear cuenta de usuario interno y asignar rol
`RF-03` · `RAN-03` · **Talla M** · **Must**

> El Superadministrador desea crear cuentas de usuario interno y asignarles el rol Auditor (1) u Operativo (2) para incorporar a las personas que operarán la plataforma.

> **Estado (auditoría nov-2026):** CUMPLIDA (9/9). Nota: `scripts/seed-admin.ts` usa la contraseña por defecto `admin1234` si no se define `ADMIN_PASSWORD`, lo que no cumple la política.

**Criterios de aceptación**
1. El formulario solicita nombre completo, correo electrónico, teléfono (opcional), rol y contraseña con confirmación.
2. Los roles asignables desde el formulario son **Auditor (1)** y **Operativo (2)**.
3. El rol **Superadministrador** no se crea desde este formulario; se aprovisiona en la configuración inicial del sistema.
4. Se valida que el correo tenga formato válido y no esté registrado previamente.
5. La contraseña cumple la política definida (largo mínimo y complejidad) y coincide con su confirmación.
6. Al guardar, la cuenta queda activa y aparece en el listado de usuarios internos.
7. Si un campo es inválido, se muestra el error junto al campo y no se crea la cuenta.
8. Se registra en auditoría la creación (autor, fecha, correo y rol), sin almacenar la contraseña.
9. El modelo de datos permite incorporar nuevos roles en el futuro sin modificar la estructura base.

#### HU-04 · Editar, desactivar y actualizar el rol de usuarios internos
`RF-03` · `RAN-03` · **Talla M** · **Must**

> El Superadministrador desea editar o desactivar cuentas y actualizar el rol de los usuarios existentes entre Auditor (1) y Operativo (2) para mantener actualizado el equipo y retirar accesos.

> **Estado (auditoría nov-2026):** CUMPLIDA (8/8). Nota: `ACTUALIZAR_USUARIO` guarda correo y teléfono en claro en la auditoría.

**Criterios de aceptación**
1. El listado muestra nombre, correo, rol, estado (activo/inactivo) y último acceso.
2. Se pueden modificar nombre, correo y teléfono; el correo sigue siendo único.
3. El rol de un usuario existente puede actualizarse entre **Auditor (1)** y **Operativo (2)**.
4. Al cambiar el rol, el nuevo permiso se aplica de inmediato y se invalidan las sesiones activas del usuario para forzar la actualización de su vista.
5. La desactivación es lógica: la cuenta no se elimina y no puede iniciar sesión.
6. Al desactivar una cuenta, se invalidan sus sesiones activas.
7. El sistema impide desactivar la propia cuenta y la última cuenta activa de Superadministrador.
8. Se registra en auditoría el cambio con valores anterior y nuevo, sin datos sensibles.

#### HU-05 · Verificación de permisos y vistas por rol
`RF-04` · `RAN-03` · **Talla S** · **Must**

> El usuario interno desea que el sistema verifique su rol y le muestre solo las vistas y acciones permitidas para que el acceso sea controlado desde el inicio.

> **Estado (auditoría nov-2026):** PARCIAL (5/6). Sin sesión responde 401 (no 403) y ese rechazo no se audita. Las vistas sin permiso responden HTTP 200 con pantalla de acceso denegado.

**Criterios de aceptación**
1. Cada endpoint y vista valida que exista una sesión autenticada y un rol asignado.
2. La interfaz muestra únicamente las vistas y acciones permitidas para el rol.
3. La matriz de permisos del MVP es la siguiente:

| Módulo | Superadministrador | Auditor (1) | Operativo (2) |
|---|---|---|---|
| Cuentas y roles | Total | — | — |
| Solicitudes ARCO+ | Total | Consulta | Gestión |
| RAT | Total | Gestión | — |
| Riesgos, KPIs y mitigación | Total | Gestión | — |
| Incidentes | Total | Gestión | — |
| Reportes | Total | Gestión y descarga | — |
| Auditoría | Total | Consulta | — |
| Dashboard | Total | Consulta | Consulta |
| Búsqueda y filtros | Total | Sí | Sí (solo módulos permitidos) |

4. Un acceso sin sesión o sin permiso se rechaza con error 403 y se registra en auditoría.
5. La interfaz oculta o deshabilita acciones no permitidas para el rol.
6. La estructura de roles y permisos queda preparada para futuros roles.

---

### EP-02 — Formulario público ARCO+ y acuse de recibo

**Objetivo:** permitir que el titular ejerza sus derechos sin cuenta, acreditándose de forma implícita contra los datos ya existentes, y que reciba confirmación por correo con su número de caso.

#### HU-06 · Enviar solicitud ARCO+ mediante formulario público
`RF-02` · `RF-10` · `RNF-06` · **Talla M** · **Must**

> El titular de datos desea enviar una solicitud ARCO+ desde un formulario público para ejercer sus derechos sin crear una cuenta.

> **Estado (auditoría nov-2026):** PARCIAL (9/13). Faltan: auditoría de la creación (criterio 13), límite de envíos solo en el cliente (el servidor no lo aplica), descripción sin mínimo y 'Bloqueo' en los dominios. La acreditación sí compara datos reales.

**Criterios de aceptación**
1. El formulario es accesible desde una URL pública, sin inicio de sesión ni registro.
2. Solicita: tipo de solicitud (**Acceso, Rectificación, Supresión, Oposición o Portabilidad**), correo electrónico, nombre completo, descripción de la solicitud y aceptación de la política de privacidad.
3. Todos los campos son obligatorios; la descripción respeta un largo mínimo y máximo configurado.
4. Se valida el formato del correo y se exige marcar la aceptación de la política de privacidad.
5. La política de privacidad es consultable antes de aceptar.
6. Si los datos son inválidos, se muestran mensajes por campo y se conserva lo ingresado.
7. El sistema **no registra usuarios titulares ni crea cuentas**: la acreditación de que la solicitud proviene de un titular real es implícita y se basa en comparar los datos enviados con los datos del titular que ya obran en el sistema.
8. Si los datos no coinciden con los de un titular existente, la solicitud no se crea y se muestra un mensaje genérico que no revela qué dato falló.
9. Si los datos son válidos, se crea una solicitud con **ID único (número de caso)** y estado **Recibida**.
10. La pantalla de confirmación muestra el número de caso e indica que no existe consulta de estado en línea.
11. No se crea cuenta, no se solicita contraseña y no se habilita portal de seguimiento.
12. Se evita la creación duplicada por doble clic y se aplica un límite básico de envíos.
13. Se registra la solicitud en auditoría sin almacenar datos sensibles en logs.

#### HU-07 · Recibir acuse de recibo por correo
`RF-19` · `RNF-15` · **Talla M** · **Must**

> El titular de datos desea recibir un correo con el número de caso para tener constancia de que su solicitud fue recibida.
>
> **Estado:** pendiente (envío de correo fuera de la iteración actual).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Sin proveedor de correo ni modelo de acuse.

**Criterios de aceptación**
1. Tras crear la solicitud, el sistema envía automáticamente un correo al titular.
2. El correo incluye el número de caso, tipo de solicitud, fecha de recepción y un mensaje de que la solicitud será gestionada.
3. El correo no incluye datos sensibles ni un enlace de consulta de estado.
4. El envío se registra con estado (**pendiente, enviado, fallido**), fecha/hora, número de intentos y error, si existe.
5. Si el envío falla, se reintenta hasta el límite configurado; la solicitud permanece creada y el Operativo ve una alerta.
6. El acuse y sus reintentos quedan en auditoría.
7. El texto del correo corresponde a la plantilla aprobada para el MVP.

#### HU-08 · Reenviar acuse de recibo
`RF-19` · `RNF-15` · **Talla S** · **Should**

> El Operativo desea reenviar el acuse de recibo de una solicitud para asegurar que el titular reciba su número de caso.
>
> **Estado:** pendiente (envío de correo fuera de la iteración actual).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Sin acción de reenvío.

**Criterios de aceptación**
1. Desde el detalle de la solicitud, el Operativo puede reenviar el acuse.
2. El reenvío se envía únicamente al correo registrado en la solicitud.
3. Cada reenvío crea un nuevo registro de intento con estado, fecha/hora y resultado.
4. Se aplica un límite de reenvíos para evitar envíos masivos.
5. La acción queda registrada en auditoría.

---

### EP-03 — Gestión interna de solicitudes ARCO+

**Objetivo:** que el Operativo consulte, evalúe, responda, documente y cierre las solicitudes recibidas, sin campo "responsable".

#### HU-09 · Consultar bandeja de solicitudes ARCO+
`RF-11` · `RF-14` · **Talla M** · **Must**

> El Operativo desea ver la bandeja de solicitudes ARCO+ para conocer el estado y los plazos de todas las peticiones.

> **Estado (auditoría nov-2026):** PARCIAL (4/7). La bandeja no muestra titular ni correo (PRODUCT.md lo excluye, contra la historia). El Superadministrador tiene gestión y no solo consulta.

**Criterios de aceptación**
1. La bandeja muestra: ID/número de caso, fecha de recepción, tipo de derecho, titular, correo, estado y fecha límite de respuesta.
2. Los estados se distinguen visualmente por color.
3. Se puede filtrar por fecha, estado, tipo de solicitud y titular.
4. Se puede buscar por palabra clave (ID, nombre o correo).
5. La tabla permite paginación y ordenamiento por fecha o estado.
6. **No se muestra ni solicita un campo "responsable"**, porque la atención es del equipo interno.
7. El Operativo gestiona la bandeja; el Auditor y el Superadministrador acceden en modo consulta.

#### HU-10 · Ver detalle de una solicitud ARCO+
`RF-11` · **Talla S** · **Must**

> El Operativo desea ver el detalle de una solicitud ARCO+ para evaluar su contenido y su historial.

> **Estado (auditoría nov-2026):** PARCIAL (4/6). El detalle no muestra fechas en el flujo ni el historial de estados. El acuse queda pendiente.

**Criterios de aceptación**
1. El detalle muestra número de caso, tipo, titular, correo, fecha de recepción, fecha límite, estado y descripción completa.
2. Muestra el historial de estados con fecha, hora y acción realizada.
3. Muestra el estado del acuse y sus intentos de envío.
4. Muestra la respuesta o el motivo de rechazo, si ya fue gestionada.
5. No existe campo "responsable".
6. Las acciones disponibles dependen del estado de la solicitud.

#### HU-11 · Evaluar y responder una solicitud ARCO+
`RF-12` · **Talla M** · **Must**

> El Operativo desea evaluar y responder una solicitud ARCO+ para dar cumplimiento al derecho ejercido por el titular.

> **Estado (auditoría nov-2026):** PARCIAL (6/8). No hay campo de evaluación. RECIBIDA puede pasar a RECHAZADA sin revisión. El correo al titular queda pendiente.

**Criterios de aceptación**
1. El Operativo puede registrar la evaluación de la descripción y del derecho invocado. Al iniciar la evaluación, la solicitud pasa a **En revisión**.
2. Puede **aceptar** o **rechazar** la solicitud.
3. Si acepta, debe registrar el texto de respuesta; el estado cambia automáticamente a **Respondida**.
4. Si rechaza, debe registrar el motivo del rechazo; el estado cambia automáticamente a **Rechazada**.
5. En ambos casos se envía una notificación por correo al titular con la decisión y el fundamento correspondiente. *(Pendiente: envío de correo fuera de la iteración actual.)*
6. El cambio de estado se registra con fecha y hora.
7. Cualquier usuario con rol Operativo puede gestionar la solicitud; **no se asigna responsable**.
8. Toda la operación queda en auditoría.

#### HU-13 · Cerrar una solicitud ARCO+
`RF-12` · **Talla S** · **Should**

> El Operativo desea cerrar una solicitud ARCO+ para finalizar su gestión y dejar el caso resuelto.

> **Estado (auditoría nov-2026):** PARCIAL (5/6). No existe reapertura de solicitudes cerradas (reconocido en `docs/pendientes-arco+.md`).

**Criterios de aceptación**
1. Solo se pueden cerrar solicitudes en estado **Respondida** o **Rechazada**.
2. Al cerrar se registra fecha/hora, usuario Operativo y resumen de cierre.
3. El estado cambia a **Cerrada** y la solicitud deja de ser editable.
4. La solicitud cerrada sigue disponible para consulta y auditoría.
5. Se permite reabrir solo con justificación registrada y auditoría; el estado vuelve a **En revisión**.
6. El cierre se registra en auditoría.

#### HU-14 · Alertas de vencimiento de solicitudes ARCO+
`RAN-01` · **Talla S** · **Should**

> El usuario con rol Operativo o Auditor desea ver alertas de vencimiento de las solicitudes ARCO+ para responder dentro del plazo legal.

> **Estado (auditoría nov-2026):** PARCIAL (6/7). La bandeja muestra los días restantes, pero el dashboard solo muestra conteos. Las alertas por umbral aparecen solo en el panel.

**Criterios de aceptación**
1. El sistema calcula la fecha límite a partir de la fecha de recepción y del parámetro legal configurado.
2. La bandeja y el dashboard muestran los días restantes de cada solicitud.
3. Se generan alertas en los umbrales configurables antes del vencimiento.
4. Las solicitudes vencidas se destacan visualmente.
5. Se puede filtrar por "por vencer" y "vencidas".
6. El sistema no responde ni cierra solicitudes automáticamente; solo alerta.
7. El Operativo gestiona las alertas; el Auditor las consulta.

---

### EP-04 — Gestión del RAT

**Objetivo:** que el Auditor registre y mantenga las actividades de tratamiento con la estructura de campos de la hoja RAT del Excel (usada solo como referencia), adjunte evidencia y controle estados y vencimientos.

> **Sobre el Excel:** `RAT_Actualizado_Ley_21719_2026-10-19.xlsx` se usa **únicamente como referencia** para definir los campos, grupos y validaciones del RAT. Los valores **no se cargan ni se editan en Excel**: se ingresan en el formulario web del módulo RAT. El Excel no es una entrada del sistema ni un requisito de operación.

#### HU-15 · Registrar una actividad de tratamiento (RAT)
`RF-05` · `RAN-01` · **Talla L** · **Must**

> El Auditor desea registrar una actividad de tratamiento siguiendo la estructura de campos del RAT para dejar constancia del tratamiento de datos personales.

**Campos de entrada (basados en la hoja RAT del Excel `RAT_Actualizado_Ley_21719_2026-10-19.xlsx`)**

| Grupo | Campos |
|---|---|
| Identificación y estado | ID tratamiento, Estado del registro, Estado de la actividad, Proceso, Subproceso, Actividad de tratamiento, Descripción, Área propietaria, Responsable interno de mantener la fila |
| Finalidad y licitud | Finalidad (categoría), Finalidad específica, Base de licitud CONFIRMADA, Fundamento legal específico / justificación, Evidencia de la licitud, Estado de la información de licitud |
| Titulares y datos | Categoría de titulares, Categoría de dato MÁS sensible, Todas las categorías de datos tratadas (detalle) |
| Origen, operaciones y sistemas | Origen de los datos, Mecanismo de obtención, Operaciones realizadas, Sistemas/aplicaciones/soportes, ¿Decisiones automatizadas?, ¿Tratamiento a gran escala?, ¿Usa IA?, ¿Intervienen encargados?, Encargados y destinatarios |
| Transferencias | ¿Transferencia internacional?, País(es) de destino, Mecanismo habilitante |
| Conservación | Plazo de conservación CONFIRMADO, Fundamento del plazo y forma de eliminación |
| Seguridad | Medidas de seguridad, Evidencia de seguridad |
| Información y derechos | Medio de información al titular, Referencia al aviso o política, Canal para ejercer derechos |
| Riesgo y EIPD | Referencia de la EIPD o justificación, Puntaje de riesgo (calculado), Nivel de riesgo (calculado) |
| Control y seguimiento | Fecha de última revisión, Validado por (cargo), Observaciones |

> **Estado (auditoría nov-2026):** PARCIAL (7/9). No hay validación condicional (país y mecanismo, encargados, detalle de IA, EIPD). El formulario tiene 5 pasos y no las 11 secciones del backlog.

**Criterios de aceptación**
1. El formulario agrupa los campos en las secciones indicadas y respeta la estructura de la hoja RAT.
2. Los campos marcados como **Ingresar** en el diccionario del Excel son editables; los campos `▸auto` son solo lectura.
3. Se aplican validaciones de obligatoriedad, formato y consistencia por campo.
4. Los campos condicionales se exigen según la respuesta: país y mecanismo si hay transferencia internacional; detalle si intervienen encargados; detalle si usa IA; referencia o justificación si requiere EIPD.
5. Al guardar, el RAT se crea con ID único y estado **Borrador**.
6. Si hay errores, se muestran por campo y se conserva la información ingresada.
7. No existe `tenant_id` ni selector de organización.
8. El formulario no carga ni exporta el archivo Excel; la hoja RAT solo se usa como referencia de estructura y validaciones.
9. La creación queda registrada en auditoría.

#### HU-16 · Editar un RAT y gestionar sus estados
`RF-07` · **Talla M** · **Should**

> El Auditor desea editar un RAT y cambiar su estado para mantener su trazabilidad durante todo el ciclo de vida.

> **Estado (auditoría nov-2026):** CUMPLIDA (8/8). Los estados se llaman Validado y Dado de baja, y En revisión→Validado exige base de licitud revisada. Los registros de auditoría de RAT no llevan `entidad_id`.

**Criterios de aceptación**
1. Se puede editar un RAT en estado **Borrador**, **En revisión** o **Aprobado** (en este último caso aplica el criterio 4).
2. Las transiciones permitidas son: Borrador → En revisión → Aprobado; Aprobado → Desactivado; En revisión → Borrador con motivo.
3. La desactivación exige un motivo y registra fecha/hora y autor.
4. Si se modifica un RAT **Aprobado**, pasa nuevamente a **En revisión** y el cambio queda auditado.
5. Todo cambio de estado se registra con fecha, hora, usuario y estado anterior/nuevo.
6. Solo los RAT **Aprobados** se consideran vigentes para KPIs, evaluación de incidentes y reportes.
7. **Vencido** no es un estado manual: se muestra como alerta derivada de la fecha de revisión o conservación.
8. La edición y los cambios de estado quedan en auditoría.

> **Nota:** la historia HU-17 (cálculo automático y completitud del RAT) se retira del backlog por decisión de alcance. Se abordará como tarea técnica interna con apoyo de IA, fuera de las historias de usuario. Los campos derivados que dependan de esa capacidad se mantienen como solo lectura en el formulario.

#### HU-19 · Consultar bandeja y detalle de RAT
`RF-05` · `RF-14` · **Talla M** · **Should**

> El Auditor desea consultar los RAT registrados y ver su detalle para supervisar el estado del tratamiento de datos.

> **Estado (auditoría nov-2026):** PARCIAL (5/6). No hay historial de cambios en la ficha del RAT. La auditoría no permite filtrar por RAT.

**Criterios de aceptación**
1. La bandeja muestra ID, actividad de tratamiento, área propietaria, finalidad, estado, nivel de riesgo, completitud, última revisión y vencimiento.
2. Se puede filtrar por estado, área, nivel de riesgo y vencimiento.
3. Se puede buscar por palabra clave (ID, actividad, finalidad o área).
4. El detalle muestra todas las secciones del RAT, los campos automáticos y el historial de cambios.
5. El nivel de riesgo se muestra con un indicador visual.
6. Solo usuarios autenticados con rol Auditor o Superadministrador acceden a la bandeja y al detalle.

#### HU-20 · Alertas de vencimiento del RAT
`RAN-01` · **Talla S** · **Should**

> El Auditor desea recibir alertas de vencimiento del RAT para revisar o actualizar los tratamientos a tiempo.

> **Estado (auditoría nov-2026):** PARCIAL (4/6). Solo calcula desde la última revisión (+12 meses); el plazo de conservación no entra en el cálculo. Hay una sola alerta 'Por vencer', no alertas por umbral.

**Criterios de aceptación**
1. El sistema calcula el vencimiento a partir de la fecha de última revisión o del plazo de conservación registrado.
2. Se muestran alertas en los umbrales configurables antes del vencimiento.
3. La bandeja y el dashboard muestran las etiquetas derivadas **Por vencer** y **Vencido**.
4. Las etiquetas no modifican automáticamente el estado del RAT.
5. Se puede filtrar por RAT por vencer y vencidos.
6. El sistema no elimina ni desactiva RAT automáticamente.

---

### EP-05 — KPIs, riesgos y plan de mitigación

**Objetivo:** evaluar el riesgo de cada tratamiento, definir controles y acciones de mitigación, y visualizar el estado consolidado.

#### HU-21 · Registrar la evaluación de riesgo de un RAT
`RF-06` · `RAN-04` · **Talla M** · **Should**

> El Auditor desea registrar la probabilidad, el impacto y los controles de un RAT para conocer su nivel de riesgo y su riesgo residual.

> **Estado (auditoría nov-2026):** PARCIAL (6/7). La regla de riesgo residual es provisional (baja un nivel si hay al menos dos tipos de control).

**Criterios de aceptación**
1. Se registran probabilidad e impacto en una matriz estándar con niveles **Bajo, Medio, Alto y Crítico**.
2. El sistema calcula el nivel de riesgo inherente a partir de la matriz.
3. Se registran los tipos de control aplicados: **técnicos, contractuales y organizacionales**, con descripción.
4. El sistema calcula el riesgo residual después de aplicar los controles.
5. Se registra la referencia de la EIPD o su justificación cuando corresponda.
6. La evaluación se guarda asociada al RAT y se muestra en su detalle y en el panel de KPIs.
7. La creación y modificación de la evaluación quedan en auditoría.

#### HU-22 · Gestionar el plan de mitigación de un riesgo
`RAN-04` · **Talla M** · **Must**

> El Auditor desea registrar las acciones de mitigación de un riesgo para evidenciar responsables, fechas y estados de avance.

> **Estado (auditoría nov-2026):** CUMPLIDA (6/6). Defecto: las acciones vencidas usan día UTC y el texto de la UI usa America/Santiago; desde las 21:00 aparecen vencidas el mismo día del término.

**Criterios de aceptación**
1. Se pueden crear una o más acciones de mitigación asociadas a un riesgo y a un RAT.
2. Cada acción registra descripción, responsable, fecha de inicio, fecha de término y estado (**Pendiente, En curso, Completado**).
3. Las acciones vencidas se destacan visualmente y aparecen en el dashboard.
4. Los cambios de estado y de responsable quedan en auditoría.
5. El plan se muestra en el detalle del RAT y en el panel de riesgos.
6. El sistema no cierra una acción automáticamente; solo alerta su vencimiento.

#### HU-23 · Visualizar panel de KPIs y riesgo consolidado
`RF-06` · `RAN-01` · **Talla M** · **Should**

> El Auditor desea visualizar los KPIs y el riesgo consolidado de los tratamientos para tomar decisiones sobre el programa de protección de datos.

> **Estado (auditoría nov-2026):** CUMPLIDA (7/7). Nota: el panel de riesgo por nivel cuenta solo RAT validados. Un comentario de `kpis/panel.ts` contradice el código.

**Criterios de aceptación**
1. El panel muestra cantidad de RAT por estado, por nivel de riesgo y completitud promedio.
2. Muestra el riesgo consolidado de los tratamientos vigentes y el riesgo residual.
3. Muestra los vencimientos próximos y las acciones de mitigación pendientes o vencidas.
4. Permite filtrar por área, estado, nivel de riesgo y rango de fechas.
5. Los indicadores se actualizan al cambiar los datos de origen.
6. La información es agregada y no expone datos personales sensibles.
7. Solo usuarios autenticados con rol Auditor o Superadministrador acceden al panel.

---

### EP-06 — Incidentes y ataques

**Objetivo:** registrar incidentes a nivel de sistema, vincularlos opcionalmente a RAT y evaluar su impacto para decidir la notificación a la APDP.

#### HU-24 · Registrar un incidente o ataque
`RF-15` · **Talla M** · **Must**

> El Auditor desea registrar un incidente o ataque sufrido por el sistema para mantener el historial de vulnerabilidades.

> **Estado (auditoría nov-2026):** CUMPLIDA (7/7).

**Criterios de aceptación**
1. El formulario solicita: tipo/naturaleza de la vulneración, origen, fecha y hora de detección, descripción, sistemas o componentes afectados, alcance y volumen estimado, punto de contacto, consecuencias estimadas y medidas inmediatas adoptadas.
2. Se puede vincular el incidente a **uno o más RAT afectados**.
3. La vinculación a RAT es opcional; si no se conoce el tratamiento afectado, el incidente se guarda sin vínculo.
4. Al guardar, el incidente recibe un ID único y estado **Abierto**.
5. Se validan los campos obligatorios y se conserva lo ingresado si hay errores.
6. El incidente se registra en auditoría.
7. En esta etapa no se exige decidir la notificación a la APDP; eso ocurre en la evaluación.

#### HU-25 · Evaluar el impacto y riesgo de un incidente
`RF-16` · **Talla L** · **Should**

> El Auditor desea evaluar el impacto de un incidente usando los datos de los RAT afectados para clasificar su riesgo y decidir si corresponde notificar a la APDP.

> **Estado (auditoría nov-2026):** PARCIAL (7/8). Falta habilitar el reporte de alto riesgo (depende de HU-30, pendiente). La propuesta de nivel es provisional y no usa el dato de IA.

**Criterios de aceptación**
1. Al seleccionar un incidente, el sistema muestra los datos de los RAT vinculados: categorías de datos, categoría más sensible, tratamiento a gran escala, uso de IA, referencia de EIPD y nivel de riesgo.
2. Se registra la tipología de los datos afectados y la estimación de alcance (usuarios y sistemas afectados).
3. Se registra la matriz de riesgo (probabilidad e impacto) y el nivel de severidad resultante.
4. El sistema propone un nivel de riesgo a partir de la matriz y de los datos del RAT; el Auditor puede ajustarlo dejando justificación.
5. Se registra la decisión de notificar a la APDP (**Sí/No**) con su fundamento.
6. Si el riesgo es alto, la decisión de notificación se destaca y se habilita la generación del reporte correspondiente.
7. Al iniciar la evaluación, el incidente pasa a **En evaluación**; al guardar la evaluación, pasa a **En mitigación**.
8. La evaluación queda en auditoría.

#### HU-26 · Consultar historial y detalle de incidentes
`RF-15` · `RF-14` · **Talla M** · **Should**

> El Auditor desea consultar el historial de incidentes y su detalle para supervisar las vulnerabilidades y sus reportes.

> **Estado (auditoría nov-2026):** PARCIAL (5/7). Falta el estado del reporte y la sección de reportes generados (dependen de HU-28 a HU-30).

**Criterios de aceptación**
1. El listado muestra ID, tipo de incidente, fecha, sistemas afectados, RAT vinculados, severidad, estado y estado del reporte.
2. Se puede filtrar por fecha, tipo, severidad, estado y RAT vinculado.
3. Se puede buscar por palabra clave (ID, tipo o sistema afectado).
4. El detalle muestra todos los datos del incidente, la evaluación, los RAT vinculados y los reportes generados.
5. Se muestra una línea de tiempo con los cambios de estado.
6. No se permite eliminar incidentes; el cierre se realiza conforme a HU-27 y queda auditado.
7. Solo usuarios autenticados con rol Auditor o Superadministrador acceden al historial.

#### HU-27 · Cerrar un incidente y registrar seguimiento
`RF-15` · `RF-17` · **Talla S** · **Should**

> El Auditor desea cerrar un incidente registrando el seguimiento de las medidas para dejar constancia de su resolución.

> **Estado (auditoría nov-2026):** CUMPLIDA (6/6).

**Criterios de aceptación**
1. Solo se puede cerrar un incidente en estado **En mitigación**.
2. El cierre exige un resumen de seguimiento y la verificación de las acciones de mitigación.
3. Se registra fecha/hora, usuario Auditor y estado final **Cerrado**.
4. El incidente cerrado permanece disponible para consulta y auditoría.
5. Se permite reabrir con justificación registrada, volviendo a **En evaluación**.
6. El cierre y la reapertura quedan en auditoría.

---

### EP-07 — Reportes de mitigación y entrega

**Objetivo:** generar reportes PDF descargables, registrar evidencia verificable de su entrega y permitir el envío por correo a un destinatario configurable. La APDP aún no está operativa, por lo que el envío directo a ella queda pendiente.

#### HU-28 · Generar reporte de mitigación en PDF
`RF-17` · `RNF-14` · **Talla M** · **Should**

> El Auditor desea generar un reporte de mitigación en PDF para documentar las acciones de contención y las medidas correctivas de un incidente.
>
> **Estado:** pendiente (generación de PDF fuera de la iteración actual).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Existe el modelo de datos (tabla `reporte`) y una maqueta con datos de ejemplo.

**Criterios de aceptación**
1. El reporte se genera a partir de un incidente evaluado.
2. Incluye: identificación del incidente, RAT afectados, acciones de contención, medidas correctivas, seguimiento, estado y responsable del plan.
3. El PDF incluye encabezado, fecha de generación, alcance, número de caso y hash/firma de integridad.
4. Se puede previsualizar y descargar.
5. El PDF queda almacenado y vinculado al incidente.
6. No se permite generar el reporte si faltan campos obligatorios de la evaluación.
7. La generación queda en auditoría.

#### HU-29 · Descargar reporte y registrar evidencia de entrega
`RF-17` · `RNF-15` · **Talla S** · **Could**

> El Auditor desea descargar el reporte de mitigación y registrar la evidencia de su entrega para conservar respaldo del cumplimiento mientras la APDP no esté operativa.
>
> **Estado:** pendiente (descarga, entrega y envío fuera de la iteración actual).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Existen solo los campos de entrega en la tabla `reporte`. Sin descarga, sin envío y sin auditoría.

**Criterios de aceptación**
1. El sistema permite descargar el PDF del reporte generado.
2. Antes de descargar se solicita confirmación del reporte seleccionado.
3. Se puede registrar la entrega indicando destinatario o medio de entrega, fecha/hora, hash del archivo y usuario.
4. Opcionalmente, se puede enviar el reporte por correo a una dirección configurada. *(Pendiente.)*
5. Si el envío falla, se puede reintentar sin perder el historial de intentos.
6. El reporte pasa a **Enviado** o **Fallido** según corresponda. *(Pendiente.)*
7. El envío directo a la APDP queda pendiente hasta que la APDP disponga de un canal operativo; la descarga y la entrega por correo permiten cumplir el respaldo mientras tanto.
8. La descarga, el envío y los reintentos quedan en auditoría.

#### HU-30 · Generar reporte de incidente de alto riesgo
`RF-18` · `RNF-14` · **Talla L** · **Could**

> El Auditor desea generar un reporte específico para incidentes de alto riesgo y enviarlo por correo al destinatario configurado, de modo que esté disponible para la notificación cuando la APDP lo requiera.
>
> **Estado:** pendiente (generación de PDF y envío fuera de la iteración actual; la notificación a la APDP también queda pendiente).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Existe solo la relación con la evaluación. El detalle del incidente indica que el reporte queda pendiente.

**Criterios de aceptación**
1. El reporte está disponible para incidentes de alto riesgo o cuando la evaluación justifica la notificación.
2. Incluye: naturaleza de la vulneración, alcance y volumen, punto de contacto, consecuencias estimadas y medidas de mitigación.
3. El PDF incluye encabezado, fecha, número de caso y hash/firma de integridad.
4. Queda vinculado al incidente y a su evaluación.
5. Se muestra en el historial de reportes del incidente.
6. Se puede descargar y, si existe un correo configurado, enviar mediante el flujo de HU-29.
7. El envío automático a la APDP queda pendiente hasta que la APDP esté operativa.
8. La generación, la descarga y el envío quedan en auditoría.

#### HU-31 · Consultar historial y evidencia de reportes
`RF-17` · `RF-18` · `RNF-15` · **Talla M** · **Should**

> El Auditor desea consultar los reportes generados y la evidencia de sus entregas para demostrar el cumplimiento ante una fiscalización.
>
> **Estado:** pendiente (depende de HU-28 a HU-30, fuera de la iteración actual).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Maqueta con datos de ejemplo. La página afirma inmutabilidad, pero no hay trigger sobre la tabla `reporte`.

**Criterios de aceptación**
1. El listado muestra ID, tipo de reporte (mitigación / alto riesgo), incidente asociado, fecha, destinatario, estado y hash.
2. Se puede filtrar por tipo, fecha, estado e incidente.
3. Se puede descargar el PDF y consultar la evidencia de la entrega.
4. El reenvío crea un nuevo intento y conserva el historial anterior.
5. Los registros de reportes y entregas son inmutables y no se pueden eliminar desde la interfaz.
6. La consulta y descarga quedan en auditoría.

#### HU-32 · Configurar correo y plantillas de reportes
`RF-17` · `RF-18` · **Talla S** · **Could**

> El Superadministrador desea configurar el correo y las plantillas de envío de reportes para que las entregas se generen con los datos correctos.
>
> **Estado:** pendiente (configuración de correo fuera de la iteración actual).

> **Estado (auditoría nov-2026):** PENDIENTE (alcance). Formulario de maqueta sin persistencia. El valor por defecto es una dirección de la APDP.

**Criterios de aceptación**
1. Se puede configurar una dirección de correo destinataria, validando su formato. La dirección de la APDP se usará cuando esta esté operativa.
2. Se puede configurar el asunto y el cuerpo base del correo de envío.
3. Los cambios quedan registrados en auditoría.
4. En el MVP existe una sola dirección activa para reportes.

---

### EP-08 — Dashboard, auditoría y búsqueda

**Objetivo:** entregar una visión general del estado de cumplimiento, registrar las operaciones críticas y permitir la consulta transversal.

#### HU-33 · Visualizar dashboard general
`RAN-01` · **Talla M** · **Must**

> El usuario con rol Auditor u Operativo desea ver un dashboard general para conocer el estado de las solicitudes, tratamientos, incidentes y riesgos.

> **Estado (auditoría nov-2026):** PARCIAL (4/6). Los indicadores de ARCO+, RAT, incidentes y riesgos funcionan. El indicador de reportes pendientes de envío es un marcador 'Próximamente', sin dato ni enlace.

**Criterios de aceptación**
1. El dashboard muestra: solicitudes ARCO+ pendientes y vencidas, RAT en revisión, incidentes abiertos, riesgos vigentes, vencimientos próximos y reportes pendientes de envío.
2. Cada indicador permite navegar al módulo correspondiente.
3. Las alertas se ordenan por criticidad y fecha.
4. La información es agregada y no expone datos personales sensibles.
5. Los datos se actualizan al refrescar la vista.
6. Solo usuarios autenticados con rol Auditor, Operativo o Superadministrador acceden al dashboard.

#### HU-34 · Consultar auditoría de operaciones críticas
`RNF-03` · `RNF-12` · **Talla M** · **Must**

> El Auditor desea consultar el historial de operaciones críticas para demostrar trazabilidad y apoyar una fiscalización.

> **Estado (auditoría nov-2026):** PARCIAL (4/8). Faltan: auditoría del envío público de ARCO+, `entidad_id` en RAT y ARCO+ (el filtro por módulo no devuelve sus registros), valores anterior/nuevo fuera de cuentas y configuración de retención. La inmutabilidad usa triggers que solo instalan los tests.

**Criterios de aceptación**
1. Se registran: inicio y cierre de sesión, CRUD de RAT, cambios de estado del RAT, envío de solicitudes ARCO+, gestión y cierre de ARCO+, CRUD y evaluación de incidentes, generación y envío de reportes, creación de cuentas y actualización de roles.
2. Cada registro incluye fecha/hora, usuario, acción, entidad, ID de entidad, resultado y origen de la solicitud.
3. Cuando corresponde, se registran valores anterior y nuevo.
4. Los registros son inmutables y no se pueden editar ni eliminar desde la interfaz.
5. Se puede filtrar por fecha, usuario, módulo y acción.
6. Solo usuarios autenticados con rol Auditor o Superadministrador acceden a la auditoría.
7. No se almacenan contraseñas, tokens ni datos personales sensibles en los logs.
8. El período de retención es configurable.

#### HU-35 · Buscar y filtrar información por módulo
`RF-14` · **Talla S** · **Could**

> El usuario con rol Auditor u Operativo desea buscar y filtrar información en cada módulo para encontrar rápidamente los registros que necesita.

> **Estado (auditoría nov-2026):** PARCIAL. ARCO+ cumple (6/6). Faltan: búsqueda de cuentas que deja el correo en la URL (criterio 5), orden en incidentes, riesgos y cuentas, y tests de filtros de incidentes y riesgos.

**Criterios de aceptación**
1. Cada módulo dispone de búsqueda por palabra clave y filtros pertinentes (fecha, estado, tipo, área, riesgo, etc.).
2. Los resultados respetan los permisos del rol.
3. La tabla permite paginación, ordenamiento y limpieza de filtros.
4. Se muestra el número de resultados y un estado vacío cuando no hay coincidencias.
5. No se exponen datos sensibles en la URL ni en los logs.
6. La búsqueda no permite acceder a registros de módulos no autorizados.

---

## 4. Criterios transversales (aplican a todas las historias)

1. **Seguridad:** HTTPS, contraseñas con hash seguro (bcrypt/argon2) y tokens no modificables con expiración (RNF-01, RNF-02).
2. **Integridad:** validación en cliente y servidor de todos los formularios y datos (RNF-06).
3. **Privacidad por defecto:** minimización de datos, campos opcionales justificados y ausencia de datos sensibles en logs y URLs (RNF-13).
4. **Trazabilidad:** toda operación crítica genera un registro de auditoría (RNF-03).
5. **Mantenibilidad:** código modular y documentación de cada funcionalidad (RNF-04).
6. **Interoperabilidad:** API REST/JSON versionada y documentada para los módulos que la requieran (RNF-08).
7. **Testabilidad:** pruebas unitarias, de integración y de aceptación por servicio (RNF-09).
8. **Despliegue:** instalación reproducible con Docker Compose y documentación (RNF-10).
9. **Observabilidad:** logs de error sin exponer datos sensibles (RNF-12).
10. **Entrega de correos:** acuses y reportes registran estado, reintentos y evidencia (RNF-15). *(Pendiente: envío de correos fuera de la iteración actual.)*

### Definición de Terminado (DoD)

Una historia se considera terminada cuando:
- Cumple todos sus criterios de aceptación en un ambiente de pruebas.
- Tiene pruebas unitarias, de integración y de aceptación asociadas.
- Genera los registros de auditoría correspondientes.
- No expone datos sensibles en logs, URLs ni mensajes de error.
- Incluye validaciones de servidor y manejo de errores.
- Está documentada y es reproducible con la configuración del proyecto.
- Fue revisada por el equipo y aceptada por el Product Owner.

---

## 5. Matriz de trazabilidad requisito → historia

| Requisito | Historias | Estado |
|---|---|---|
| RF-01 | HU-01, HU-02 | Cubierto |
| RF-02 | HU-06 | Cubierto (reemplaza login de titulares) |
| RF-03 | HU-03, HU-04 | Cubierto |
| RF-04 | HU-05 | Cubierto |
| RF-05 | HU-15, HU-19 | Cubierto (HU-17 retirada) |
| RF-06 | HU-21, HU-23 | Cubierto |
| RF-07 | HU-16 | Cubierto |
| RF-08 | — | Retirado (adjuntos fuera del alcance) |
| RF-09 | — | Fuera de alcance v2 |
| RF-10 | HU-06 | Cubierto |
| RF-11 | HU-09, HU-10 | Cubierto |
| RF-12 | HU-11, HU-13 | Cubierto |
| RF-13 | — | Retirado (adjuntos fuera del alcance) |
| RF-14 | HU-09, HU-19, HU-26, HU-35 | Cubierto |
| RF-15 | HU-24, HU-26, HU-27 | Cubierto |
| RF-16 | HU-25 | Cubierto |
| RF-17 | HU-27, HU-28, HU-29, HU-31, HU-32 | Cubierto (descarga y entrega; envío APDP pendiente) |
| RF-18 | HU-30, HU-31, HU-32 | Cubierto (generación; envío APDP pendiente) |
| RF-19 | HU-07, HU-08 | Cubierto |
| RAN-01 | HU-14, HU-15, HU-20, HU-23, HU-33 | Cubierto |
| RAN-02 | — | Fuera de alcance v2 |
| RAN-03 | HU-03 a HU-05 | Cubierto (roles y permisos) |
| RAN-04 | HU-21, HU-22 | Cubierto |
| RNF-01 | HU-01; sección 4 (criterio 1) | Cubierto |
| RNF-02 | HU-01, HU-02; sección 4 (criterio 1) | Cubierto |
| RNF-03 | HU-34 | Cubierto |
| RNF-04 | Sección 4 (criterio 5) | Cubierto (transversal) |
| RNF-06 | HU-06; sección 4 (criterio 2) | Cubierto |
| RNF-08 | Sección 4 (criterio 6) | Cubierto (transversal) |
| RNF-09 | Sección 4 (criterio 7) | Cubierto (transversal) |
| RNF-10 | Sección 4 (criterio 8) | Cubierto (transversal) |
| RNF-12 | HU-34; sección 4 (criterio 9) | Cubierto |
| RNF-13 | Sección 4 (criterio 3) | Cubierto (transversal) |
| RNF-14 | HU-28, HU-30 | Cubierto |
| RNF-15 | HU-07, HU-08, HU-29, HU-31 | Cubierto (acuse y entrega) |

> **Nota:** RF-17 y RF-18 están cubiertos por las historias, pero su implementación (generación de PDF, descarga, envío por correo y configuración de correo) y el envío automático a la APDP (HU-29, HU-30 y HU-32) están **pendientes** en la iteración actual.

---

## 6. Historias de la v1: ajuste o retiro

| Historia v1 | Tratamiento en v2 |
|---|---|
| Inicio de sesión (Administración) | Se mantiene y amplía en **HU-01** y **HU-02**. |
| Ingreso de Solicitud de Derechos ARCO+ | Se reemplaza por **HU-06** (formulario público, sin login) y **HU-07** (acuse por correo). |
| Cerrar Sesión | Se mantiene en **HU-02**. |
| Crear Usuario | Se ajusta a **HU-03** (solo el Superadministrador crea cuentas y asigna los roles Auditor u Operativo). |
| Delegación de roles | Se reemplaza por **HU-03**, **HU-04** y **HU-05** (asignación y actualización de los roles Auditor y Operativo, con vistas por rol). |
| Historial de Solicitudes ARCO+ | Se ajusta en **HU-09** y **HU-10** (sin campo responsable). |
| Comprobación de Solicitudes ARCO+ | Se ajusta en **HU-11** y **HU-13**. |
| Registrar KPIs del RAT | Se ajusta en **HU-21** y **HU-23**. |
| Visualizar estados del RAT | Se ajusta en **HU-16**, **HU-19** y **HU-20**. |
| Historial de registro de RAT | Se ajusta en **HU-19**. |
| Historial de Reportes de Incidentes | Se ajusta en **HU-26** y **HU-31**. |
| Registrar Evaluación de Incidentes | Se ajusta en **HU-24**, **HU-25** y **HU-30**. |
| Cálculo automático del RAT | Se retira como historia (**HU-17**); se abordará como tarea técnica con apoyo de IA, fuera del backlog de historias. |
| Entrega de consentimiento | Se retira: RAN-02 y RF-09 pasan a backlog. |
| Portal del titular | Se retira: sin cuenta, sin login y sin consulta de estado; la acreditación es implícita. |
| Roles múltiples | Se implementan tres roles internos: **Superadministrador**, **Auditor (1)** y **Operativo (2)**. |
| Multi-tenant | Se retira: el MVP es monoempresa. |

---

## 7. Backlog fuera de alcance (no se implementa en el MVP)

| Item | Motivo |
|---|---|
| Multi-tenant / aislamiento por empresa | El MVP opera para una sola organización. |
| Portal del titular con login y seguimiento | Reemplazado por formulario público + acuse por correo. |
| Módulo de consentimientos (RAN-02 / RF-09) | Fuera del alcance acordado en v2. |
| RBAC granular y permisos personalizados | El MVP implementa tres roles fijos (Superadministrador, Auditor y Operativo); el modelo queda preparado para permisos granulares futuros. |
| Envío automático a la APDP | La APDP aún no está operativa. Pendiente: notificación a la APDP. |
| Cálculo automático del RAT con IA | Retirado del backlog de historias; se abordará como tarea técnica interna. |
| Acreditación documental explícita del titular | El MVP compara de forma implícita los datos de la solicitud con los ya existentes. |
| Módulo avanzado de riesgos / DPIA | Fuera del alcance del MVP. |
| Firma electrónica avanzada de reportes | El MVP usa hash/firma de integridad. |
| Carga de archivos adjuntos (evidencia de solicitudes y RAT) | Retirado del alcance: no es necesario para el proyecto. Se eliminan HU-12 y HU-18. |
| Envío de correos (acuses HU-07 y HU-08, decisión HU-11, reportes HU-29 a HU-31) | Pendiente por decisión de alcance: proveedor de correo y plantillas sin definir. |
| Generación de PDF de reportes (HU-28, HU-30) | Pendiente por decisión de alcance. |
| Configuración de correo y plantillas de reportes (HU-32) | Pendiente por decisión de alcance. |
| Modo simulación para la demo | Retirado: no se implementa. |

---

## 8. Orden sugerido del backlog

| Iteración | Contenido | Historias |
|---|---|---|
| 1 | Base de acceso, usuarios, roles, dashboard y auditoría | HU-01 a HU-05, HU-33, HU-34 |
| 2 | Formulario público ARCO+ (acuse y reenvío pendientes) | HU-06 a HU-08 |
| 3 | Gestión interna ARCO+ | HU-09 a HU-14, HU-35 |
| 4 | RAT: registro y edición | HU-15, HU-16 |
| 5 | RAT: consulta y vencimientos | HU-19 y HU-20 |
| 6 | KPIs, riesgos y plan de mitigación | HU-21 a HU-23 |
| 7 | Incidentes y evaluación de impacto | HU-24 a HU-27 |
| 8 | Reportes PDF, descarga y entrega (pendiente; fuera de la iteración actual) | HU-28 a HU-32 |
| 9 | Integración, pruebas end-to-end y hardening | Todas |
| 10 | Demostración, documentación y cierre | Todas |

---

## 9. Decisiones pendientes que afectan las historias

| Decisión | Historias afectadas |
|---|---|
| Dirección de correo destinataria de reportes y de la APDP | HU-29, HU-30, HU-32 |
| Plantilla del correo de acuse al titular | HU-07, HU-08 |
| Formato exacto del PDF de mitigación/incidente | HU-28, HU-30 |
| Motor de base de datos y stack definitivo | Todas |
| Criterio de comparación de datos para la acreditación implícita del titular | HU-06 |
| Matriz definitiva de permisos por rol | HU-05 |
| Alcance del cálculo automático derivado del RAT (tarea técnica con IA) | HU-15, HU-16 |
| Umbrales de alerta de vencimiento | HU-14, HU-20 |
| Plazo legal configurable para ARCO+ | HU-14 |

---

*Documento generado a partir del `Informe Primer Avance.pdf` (Sección V) y del `Requerimientos_PrivacyOps_MVP_v2.md`. Cualquier cambio posterior debe reflejarse en este backlog y en la matriz de trazabilidad.*
