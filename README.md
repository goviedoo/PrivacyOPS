# Privacy OPS · DataLexIA

Plataforma de gestión de cumplimiento de la Ley 21.719 sobre Protección de Datos Personales (Chile).
Comprende los siguientes módulos:

- Registro de actividades de tratamiento (RAT)
- Solicitudes de derechos ARCO+
- Riesgos
- Incidentes
- Usuarios y roles
- Auditoría

El presente documento describe la [ejecución del sistema en un equipo local](#ejecución-del-sistema-en-un-equipo-local).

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

Las pruebas automatizadas se ejecutan con `npm test`.
