# Privacy OPS · DataLexIA

Plataforma de gestión de cumplimiento de la Ley 21.719 sobre Protección de Datos Personales (Chile).
Comprende los siguientes módulos:

- Registro de actividades de tratamiento (RAT)
- Solicitudes de derechos ARCO+
- Riesgos
- Incidentes
- Usuarios y roles
- Auditoría

---

## Requisitos

| Herramienta | Versión | Propósito |
|---|---|---|
| Node.js | 20 o superior | Ejecución de la aplicación (Next.js 15) |
| Docker Desktop | Versión reciente | Base de datos MySQL 8.4 |
| Git | Cualquiera | Obtención del código fuente |

---

## Ejecución del sistema en un equipo local

```bash
# 1. Instalación de dependencias
npm install

# 2. Variables de entorno (valores de desarrollo; deben revisarse antes de cualquier publicación)
cp .env.example .env

# 3. Base de datos MySQL en Docker
docker compose up -d mysql

# 4. Esquema, triggers, datos iniciales y usuario administrador (solo la primera vez)
npm run db:setup

# 5. Índices de rendimiento (una sola vez, también en bases de datos creadas con anterioridad)
npm run db:indices

# 6. Inicio en modo desarrollo
npm run dev
```

Una vez iniciado, el sistema queda disponible en <http://localhost:3000>.
Sin una sesión activa, la ruta raíz redirige a la pantalla de inicio de sesión.

El administrador inicial corresponde a las credenciales definidas en `.env` (`ADMIN_EMAIL` y `ADMIN_PASSWORD`).

### Actualización de una base de datos existente

Si la base de datos se creó antes de incorporar el módulo de consentimientos, se debe ejecutar **una sola vez**:

```bash
npx prisma generate
npm run db:consentimiento
```

Una base creada con `npm run db:setup` ya incluye estos cambios y no requiere este paso.
El script no es repetible: si ya se aplicó, devuelve un error.

Si la base de datos se creó antes de incorporar el rol DPO y el responsable de las solicitudes ARCO+, se debe ejecutar:

```bash
npm run db:responsable-arco
```

Este script sí es repetible: si los cambios ya existen, no hace nada.

Si la base de datos se creó antes de la evidencia automática del término de consentimiento, se debe ejecutar:

```bash
npm run db:evidencia-terminos
```

Permite el estado `REEMPLAZADA` en `referencia_evidencia` y registra como evidencia cada versión del término que ya se
envió a titulares (responsable `migracion`; la más reciente de cada RAT queda `VIGENTE`). También es repetible.
