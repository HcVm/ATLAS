# ATLAS Platform - Agentic Architecture

## Continuidad entre equipos

**Entorno de trabajo** — Usar únicamente `HcVm/ATLAS` y el proyecto Atlas de ATLASedu. No consultar ni modificar la base operativa ni el fork empresarial. Verificar el remoto, la referencia del proyecto en `next.config.mjs` y el historial de migraciones antes de escribir. Mantener las pruebas con datos ficticios. Consultar el plan en [CONTEXTO.md](CONTEXTO.md).

Estas instrucciones se aplican a todas las sesiones de ATLAS, también a trabajos parciales.

1. **Al iniciar**, revisa `git status -sb`, identifica la rama y ejecuta `git fetch origin`. Si el árbol está limpio y la rama solo está atrasada, actualiza con `git pull --ff-only`. Lee [CONTEXTO.md](CONTEXTO.md), los commits recientes y el `agents.md` del módulo. Si no hay red, indica que el estado remoto sigue sin verificar.
2. **Antes de editar**, comprueba si el otro equipo dejó cambios pendientes. Conserva los cambios locales y ajenos. Si hay divergencia, revisa ambas versiones antes de integrarlas. Para trabajo simultáneo en tareas distintas, usa ramas separadas.
3. **Al completar un avance o interrumpir una tarea**, actualiza `CONTEXTO.md` en español. Revisa el estado actual, elimina pendientes resueltos y añade una entrada con fecha, rama, cambios, decisiones, pruebas y siguiente paso concreto. Distingue lo comprobado de lo pendiente. Registra los cambios de Supabase y las migraciones aplicadas. Omite claves, datos personales, conversaciones completas y archivos privados.
4. **Al cerrar**, revisa el diff y prepara solo los archivos de la tarea. Incluye el contexto en el commit y publícalo en la rama de trabajo de GitHub, salvo instrucción contraria del usuario. Si solo cambió el estado del trabajo, haz un commit de documentación. Evita entradas vacías o duplicadas.
5. **Verifica la publicación** con `git fetch origin` y comprueba que el commit esté en la rama remota. Informa de la rama, el commit y los pendientes. Si el push falla, conserva el trabajo local, comunica el bloqueo y evita forzar el push. Al integrar ramas, combina las entradas y reconcilia los pendientes.

## Overview
This file serves as the root index for the **Agentic Documentation** of the ATLAS platform.
The architecture is modular, and every major directory contains an `agents.md` file explaining its purpose, capabilities, and rules.

## Documentation Map

### 1. Frontend (App Router)
- **Dashboard Modules**: `app/(dashboard)/agents.md`
  - *Detailed breakdown of pages like Sales, Warehouse, HR, etc.*
- **UI & Components**: `components/agents.md`
  - *Design system, primitives, and reusable widgets.*

### 2. Backend & Logic
- **API Routes**: `app/api/agents.md`
  - *Server-side endpoints and integrations.*
- **Server Actions**: `app/actions/agents.md`
  - *Direct server mutations.*
- **Core Logic (Lib)**: `lib/agents.md`
  - *Utilities, Providers, Pdf Generators, and Business Logic.*

## General Principles for Agents
1. **Read First**: Before modifying a module, read its `agents.md` file.
2. **Context Matters**: Respect the boundaries of each module. Do not put "Sales" logic in "HR" unless it's a shared utility in `lib`.
3. **Database Integrity**: Always verify `database.types.ts` in `lib/` before writing SQL/Supabase queries.
4. **UI Consistency**: Use existing components from `components/ui` instead of creating new raw HTML elements.

## Tech Stack
- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript
- **Database**: Supabase (PostgreSQL)
- **Styling**: Tailwind CSS + Shadcn/UI
- **Icons**: Lucide React
