# ATLAS · Continuidad entre equipos

Este documento resume lo necesario para retomar ATLAS desde cualquier clon. El historial de Git conserva el detalle de cada cambio. Las reglas de actualización están en [agents.md](agents.md).

## Estado actual

Actualizado el 18 de diciembre de 2026 en `main`. La base de código revisada fue `6f380b7`, que incorpora seguimiento de cobranzas y mejoras en ventas.

- **Objetivo** — Desarrollar ATLAS de forma independiente en el entorno de pruebas de ATLASedu. Mantenerlo separado de la base operativa original.
- **Base de datos** — El proyecto de desarrollo Atlas respondió a una consulta de metadatos con 83 tablas en el esquema `public`. El equipo anterior informó de ocho usuarios ficticios y una prueba de inicio de sesión satisfactoria.
- **Aplicación** — La página inicial y Supabase Auth respondieron con HTTP 200 en el segundo equipo. Queda por comprobar una sesión autenticada en este clon.

## Próximos pasos

1. Comprobar en cada equipo si existe `SUPABASE_SERVICE_ROLE_KEY` en el entorno del servidor. Falta en el segundo equipo. Configurarla localmente antes de probar las funciones administrativas y el chat interno que la requieren.
2. Iniciar sesión con una cuenta de prueba y verificar el acceso al panel, al chat y a una ruta administrativa con los permisos adecuados. Registrar resultados y errores sin incluir credenciales.
3. Mantener las escrituras atómicas desactivadas hasta validar en desarrollo las funciones `atlas_save_order`, `atlas_move_delivery` y `atlas_record_movement` de [lib/stable-writes.ts](lib/stable-writes.ts).

## Al cambiar de equipo

1. Abrir la carpeta del repositorio en Codex. Comprobar `git status -sb` y ejecutar `git fetch origin`. Elegir la rama donde se publicó el trabajo. Con el árbol limpio y sin divergencias, ejecutar `git pull --ff-only`.
2. Leer este archivo y `git log -5 --oneline`. Si hay trabajo paralelo, revisar también la rama correspondiente. Las dos copias locales comparten la base de pruebas, incluso cuando usan ramas distintas.
3. Seguir la [guía de instalación](README.md). Cada equipo necesita su propio `.env.local` con la URL y la clave publicable de desarrollo. Usar `NEXT_PUBLIC_ATLAS_DEVELOPMENT=true` para activar la validación del proyecto en [next.config.mjs](next.config.mjs) y `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=false`. Reiniciar el servidor tras cambiar variables.
4. Al terminar, actualizar el estado y los pendientes, añadir una entrada y publicar el avance. Consultar el hash del último cambio de contexto con `git log -1 --oneline -- CONTEXTO.md`.

## Bitácora

### 2026-12-18 · main · Segundo equipo

- Se clonó el repositorio, se instalaron las dependencias y se comprobó el arranque local. Se incorporaron las instrucciones para mantener el contexto en GitHub.
- Se verificó que la configuración de Next.js acepta el entorno de desarrollo. Se mantuvieron las credenciales fuera de Git. Esta preparación no modificó tablas ni datos.
- El siguiente paso es comprobar las funciones que requieren la clave del servidor.
