# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Usuarios internos de DataLexIA que operan el backoffice de Privacy OPS, con dos roles definidos en la BD (`rol`): **Operativo** (`OPERATIVO`) y **Auditor** (`AUDITOR`). Trabajan desde escritorio, dentro de una sesión.

El titular de datos (quien presenta una solicitud ARCO) no usa esta interfaz: envía su solicitud por un formulario público (HU-02), que hoy solo existe como API.

## Product Purpose
Gestionar el cumplimiento de la Ley 21.719: registro de actividades de tratamiento (RAT) y solicitudes de derechos ARCO. Para las solicitudes ARCO, el éxito es responder dentro del plazo máximo de 30 días corridos y que dos administradores nunca manipulen la misma solicitud a la vez.

## Operating Context
Los administradores revisan una cola de solicitudes, abren una para trabajarla y la liberan al terminar. Un administrador puede dejar una solicitud tomada sin liberarla, por eso la toma es exclusiva y visible.

## Capabilities and Constraints
- Solicitud ARCO: nace en *Recibida* con número de caso y fecha límite a 30 días.
- Toma exclusiva: `activo` indica que alguien la está manipulando; `usuario_activo_id` indica quién.
- Solo el rol `OPERATIVO` puede tomar y liberar solicitudes (decisión de esta entrega); `AUDITOR` ve la lista.
- Sin límite de tiempo para liberar una toma (pendiente).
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
- Una solicitud tomada nunca se edita a la vez por dos personas.
- El plazo de respuesta es visible en cada solicitud, no sólo en el informe.
- La interfaz no muestra datos personales del titular en listas; sólo en el detalle de la solicitud.
