# Skills del proyecto RAT (Privacy OPS)

Este documento explica por qué instalamos skills de Claude Code en el repositorio, cuáles están instaladas y cómo restaurarlas en tu equipo.

## Objetivo

Las skills son instrucciones que Claude Code carga para tareas concretas. Las instalamos a nivel de proyecto (no global) para que todo el equipo use las mismas reglas y las mismas herramientas de revisión. Los objetivos son:

1. **Buenas prácticas de API** en `app/api/v1/*`, consistentes con `SPEC.md` §5.
2. **Manejo de errores** uniforme: errores de dominio (`ErrorDominio`), validación por campo (`{ errors: { campo: mensaje } }`) y respuestas 401/404/409/422/500 coherentes.
3. **Calidad de interfaz**: auditar y pulir las pantallas de login, lista de RAT y formulario por pasos, sin rediseñar lo que `SPEC.md` §6 define como UI mínima.
4. **Buenas prácticas de React y Next.js 15**: componentes de servidor por defecto y uso mínimo de `"use client"`.
5. **Pruebas end-to-end** desde terminal con Playwright CLI, para recorrer flujos y tomar capturas.

`SPEC.md` tiene prioridad sobre cualquier skill. Si una skill recomienda algo que contradice el SPEC, se sigue el SPEC.

## Skills instaladas

Las versiones y rutas están en `skills-lock.json` (en la raíz del proyecto).

| Skill | Fuente | Para qué sirve en el proyecto |
|---|---|---|
| `impeccable` | `pbakaus/impeccable` | Auditar y pulir la interfaz (`/audit`, `/polish`, `/typeset`). |
| `interface-design` | `Dammyjay93/interface-design` | Criterios de diseño para paneles, formularios y tablas de datos. |
| `vercel-react-best-practices` | `vercel-labs/agent-skills` (`skills/react-best-practices`) | Buenas prácticas de React/Next.js: servidor por defecto, carga de datos, rendimiento. |
| `api-design-principles` | `wshobson/agents` | Revisión de diseño REST: nombres de recursos, códigos HTTP, paginación, errores. |
| `playwright-cli` | `@playwright/cli` (carpeta `.claude/skills/playwright-cli`) | Automatizar y probar la app en el navegador desde la terminal. |

**No instalada:** `error-handler-patterns`. No encontramos una skill con ese nombre en el registro de skills. Si el equipo tiene una fuente, se puede añadir. Mientras tanto, la convención de errores está documentada en `src/modules/rat/errors.ts` y `src/lib/api.ts`.

## Cómo restaurar las skills en tu equipo

Clona el repositorio y ejecuta desde la raíz del proyecto:

```bash
# Restaura las skills listadas en skills-lock.json
npx skills experimental_install

# Instala las skills de Playwright CLI
npx -y @playwright/cli@latest install --skills

# Instala la CLI de Playwright globalmente sin sudo (binario en ~/.local/bin)
npm install -g --prefix "$HOME/.local" @playwright/cli@latest
```

Requisitos: Node.js 20 o superior.

Para revisar qué se instalará sin cambiar nada:

```bash
npx skills experimental_install --dry-run
```

## Cómo usar Playwright CLI

Playwright CLI sirve para explorar y verificar flujos. **No reemplaza** a los tests de regresión.

```bash
npx -y @playwright/cli@latest open http://localhost:3000/login
npx -y @playwright/cli@latest snapshot
npx -y @playwright/cli@latest click e15
npx -y @playwright/cli@latest screenshot
npx -y @playwright/cli@latest close
```

Para tests que deban quedarse en el repositorio y correr en CI, usaremos `@playwright/test` en la carpeta `tests/`. Eso es una decisión pendiente del equipo.

Antes de probar, levanta el entorno:

1. `docker compose up -d` (MySQL 8).
2. `npm run db:setup` en una base vacía.
3. Define `SESSION_SECRET` (mínimo 32 caracteres) en `.env`.
4. `npm run dev`.

La CLI guarda su configuración en `.playwright/cli.config.json`. Su salida (`.playwright-cli/`) está en `.gitignore` porque puede contener credenciales.

## Advertencias de seguridad

- **Las skills se ejecutan con los permisos completos del agente.** Revísalas antes de usarlas, sobre todo si cambian de versión.
- El instalador de `impeccable` reportó una alerta de Socket y un riesgo medio de Snyk. Revisamos el código: no encontramos llamadas a servicios externos fuera de la descarga de su propio motor desde GitHub Releases. El script incluye un `engine-checksums.txt`, pero no revisamos si lo valida en todos los casos. Conviene revisarlo antes de aprobarlo en el equipo.
- El modo *live* de `impeccable` levanta un servidor local y puede modificar archivos fuente. Úsalo solo en `localhost`, nunca contra producción, y revisa los cambios con `git diff` antes de confirmarlos.
- No subas `.playwright-cli/` ni capturas con datos reales al repositorio.

## Estado y pendientes

- [x] `impeccable`, `interface-design`, `vercel-react-best-practices`, `api-design-principles` instaladas a nivel de proyecto.
- [x] `playwright-cli` instalada a nivel de proyecto (`.claude/skills/playwright-cli`).
- [ ] `error-handler-patterns`: sin fuente localizada.
- [x] `@playwright/cli` instalada globalmente en `~/.local/bin/playwright-cli` (versión 0.1.24). El prefijo por defecto `/usr/local` pertenece a root, así que se usó `--prefix "$HOME/.local"`.
- [ ] Decidir si los tests E2E con `@playwright/test` entran en esta iteración.
- [ ] Decidir si `skills-lock.json` y `.claude/skills/` se confirman en git. Recomendación: sí, para que todo el equipo use la misma versión.

## Convenciones para el equipo

1. Antes de aplicar cambios de `impeccable` (`/polish`, `/typeset`), revisa el diff en el navegador y en `git diff`.
2. Si una skill sugiere una práctica que contradice `SPEC.md`, abre un comentario en el PR y sigue el SPEC.
3. Actualiza `skills-lock.json` con `npx skills update` solo en un PR dedicado, y revisa los cambios de cada skill.
