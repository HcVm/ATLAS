# ATLAS · Continuidad entre equipos

Este documento resume lo necesario para retomar ATLAS desde cualquier clon. El historial de Git conserva el detalle de cada cambio. Las reglas de actualización están en [agents.md](agents.md).

## Estado actual

Actualizado el 18 de diciembre de 2026 en `main`. La base de código revisada fue `6f380b7`, que incorpora seguimiento de cobranzas y mejoras en ventas.

- **Objetivo** — Desarrollar ATLAS de forma independiente en el entorno de pruebas de ATLASedu. Mantenerlo separado de la base operativa original.
- **Base de datos** — ATLASedu tiene 83 tablas públicas con RLS activo y 12 buckets creados sin archivos. Usar únicamente datos y archivos ficticios. El equipo anterior informó de ocho usuarios ficticios y una prueba de inicio de sesión satisfactoria.
- **Aplicación** — La página inicial y Supabase Auth respondieron con HTTP 200 en el segundo equipo. Queda por comprobar una sesión autenticada en este clon.

## Próximos pasos

1. El segundo equipo ya tiene la clave de servidor de desarrollo en `.env.local`. Comprobar la configuración del otro equipo y actualizar cada copia local al rotar las claves. Nunca usar credenciales de producción en desarrollo.
2. Iniciar sesión con una cuenta de prueba y verificar el acceso al panel, al chat y a una ruta administrativa con los permisos adecuados. Registrar resultados y errores sin incluir credenciales.
3. Mantener las escrituras atómicas desactivadas hasta validar en desarrollo las funciones `atlas_save_order`, `atlas_move_delivery` y `atlas_record_movement` de [lib/stable-writes.ts](lib/stable-writes.ts).

## Al cambiar de equipo

1. Abrir la carpeta del repositorio en Codex. Comprobar `git status -sb` y ejecutar `git fetch origin`. Elegir la rama donde se publicó el trabajo. Con el árbol limpio y sin divergencias, ejecutar `git pull --ff-only`.
2. Leer este archivo y `git log -5 --oneline`. Si hay trabajo paralelo, revisar también la rama correspondiente. Las dos copias locales comparten la base de pruebas, incluso cuando usan ramas distintas.
3. Seguir la [guía de instalación](README.md). Cada equipo necesita su propio `.env.local` con la URL y la clave publicable de desarrollo. Usar `NEXT_PUBLIC_ATLAS_DEVELOPMENT=true` para activar la validación del proyecto en [next.config.mjs](next.config.mjs) y `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=false`. Reiniciar el servidor tras cambiar variables.
4. Al terminar, actualizar el estado y los pendientes, añadir una entrada y publicar el avance. Consultar el hash del último cambio de contexto con `git log -1 --oneline -- CONTEXTO.md`.

## Bitácora

### 2026-12-18 · main · Verificación de estructura y Storage

- Se consultaron solo metadatos del origen por TLS en transacciones de solo lectura. En ATLASedu se crearon 12 buckets mediante la API de Storage. Coinciden los nombres, identificadores, visibilidad, límites y tipos MIME. Se verificaron 11 públicos, uno privado y cero archivos.
- Coinciden los 54 triggers de aplicación comparados, los cuerpos de las 106 funciones de origen tras normalizar saltos de línea, 14 vistas, 352 índices y las cinco tablas de Realtime. Se compararon 1.316 columnas de tablas y vistas. De 335 restricciones, 12 expresan las conversiones de texto de forma distinta y conservan los mismos valores.
- Se mantuvo RLS activo en 33 tablas adicionales. Hay 32 políticas adicionales, siete con diferencias de definición y una función adicional para activar RLS. Revisar acceso por rol con usuarios ficticios antes de concluir que los permisos son equivalentes.
- El origen tiene `pg_net` y los esquemas de webhooks `net` y `supabase_functions`. No se detectaron triggers que invoquen las funciones de webhooks. Se dejaron desactivados en desarrollo para evitar conexiones externas. Revisar aparte si se necesitan integraciones con destinos de prueba.
- La comparación se limita al catálogo revisado y los buckets. Quedan fuera los ajustes del panel de Auth, Edge Functions y secretos. No copiar archivos, usuarios ni datos de producción.

### 2026-12-18 · main · Segundo equipo

- Se clonó el repositorio, se instalaron las dependencias y se comprobó el arranque local. Se incorporaron las instrucciones para mantener el contexto en GitHub.
- Se verificó que la configuración de Next.js acepta el entorno de desarrollo. Se mantuvieron las credenciales fuera de Git. Esta preparación no modificó tablas ni datos.
- El siguiente paso es comprobar las funciones que requieren la clave del servidor.
