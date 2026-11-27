# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Usuarios internos de DataLexIA que operan el backoffice de Privacy OPS, con dos roles definidos en la BD (`rol`): **Operativo** (`OPERATIVO`) y **Auditor** (`AUDITOR`). Trabajan desde escritorio, dentro de una sesión.

El titular de datos (quien presenta una solicitud ARCO) no usa esta interfaz: envía su solicitud por un formulario público (HU-02), que hoy solo existe como API.

## Product Purpose
Gestionar el cumplimiento de la Ley 21.719: registro de actividades de tratamiento (RAT) y solicitudes de derechos ARCO. Para las solicitudes ARCO, el éxito es responder dentro del plazo máximo de 30 días corridos y que cada solicitud tenga un único responsable a la vez.

## Operating Context
Los administradores revisan una cola de solicitudes. El DPO o el Superadministrador asigna a cada solicitud un operativo responsable, que es quien la trabaja; la asignación se ve en la cola y en el detalle.

## Capabilities and Constraints
- Solicitud ARCO: nace en *Recibida* con número de caso y fecha límite a 30 días.
- Responsable: `responsable_id` indica el operativo asignado por el DPO o el Superadministrador; sin asignar, es `null`.
- Solo el responsable (rol `OPERATIVO`) puede cambiar el estado de su solicitud; el DPO y el Superadministrador pueden hacerlo siempre. `AUDITOR` solo ve la lista.
- Stack existente: Next.js 15 (App Router), MySQL 8.4 + Prisma, CSS propio sin framework (`app/globals.css`).
- Idioma de la interfaz: español (Chile).

## Brand Commitments
- Nombre: DataLexIA · Privacy OPS.
- Estilo ya en uso en `app/login/page.tsx` y `app/globals.css`: azul profundo, tarjetas blancas con borde suave, badges semánticos.

## Evidence on Hand
- `../historias_de_usuario.md` (HU-01 a HU-05; HU-02 es ARCO+).
- `../01-arquitectura-sistema.md` y `SPEC.md`.
- No hay métricas reales de uso ni datos de clientes; no inventar cifras.

## Product Principles
- Cada solicitud tiene un único responsable: solo él (o el DPO o el Superadministrador) cambia su estado.
- El plazo de respuesta es visible en cada solicitud, no sólo en el informe.
- La interfaz no muestra datos personales del titular en listas; sólo en el detalle de la solicitud.
