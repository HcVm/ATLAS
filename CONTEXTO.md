# ATLAS · Continuidad entre equipos

Este documento resume lo necesario para retomar ATLAS desde cualquier clon. El historial de Git conserva el detalle de cada cambio. Las reglas de actualización están en [agents.md](agents.md).

## Estado actual

Actualizado el 19 de diciembre de 2026 en `main`. **Fase 2 completada, TypeScript global en `0` errores (`370 → 0`) y primera entrega integral de Fase 3 (Usabilidad y experiencia de usuario) implementada y verificada.** Se eliminaron los `AuthProvider`/`ThemeProvider` duplicados, se centralizaron capacidades por rol/departamento, se incorporaron el buscador global `Ctrl+K`, el Expediente de Operación unificado, el panel de inicio por función y mejoras de accesibilidad/persistencia en Kanban. Validado con `next build` (188/188), `tsc --noEmit` (0 errores), **68/68** pruebas automatizadas y consultas de solo lectura en ATLASedu. Usar solo el repositorio personal y ATLASedu.

- **Objetivo** — Desarrollar ATLAS de forma independiente en el entorno de pruebas de ATLASedu. Mantenerlo separado de la base operativa original.
- **Base de datos** — ATLASedu tiene 83 tablas públicas con RLS activo y 12 buckets creados sin archivos. Usar únicamente datos y archivos ficticios. El equipo anterior informó de ocho usuarios ficticios y una prueba de inicio de sesión satisfactoria.
- **Aplicación** — Se verificaron sesiones temporales de administrador y usuario, panel, listado de conversaciones y consulta de usuarios. Auth tiene correo habilitado, registro abierto y confirmación de correo. No se enviaron mensajes. ATLASedu no tiene Edge Functions y el cliente revisado no las invoca. No se verificaron los ajustes privados del proyecto original.

## Plan de mejoras

1. Estabilidad e integridad de datos. Concurrencia verificada y pruebas de interfaz pendientes. Ver [pruebas y activación](docs/FASE_1_ESTABILIDAD.md).
2. **Rendimiento y velocidad** — Optimizaciones de código completadas en todos los módulos planificados de ATLAS (Cobranzas, Ventas, Cotizaciones, Almacén, Dashboard, Gestión Documental, Asistencia, Notificaciones, Chat, RR. HH., Personal, Departamentos, Usuarios, Entregas, Rutas, Seguimiento, Comprobantes, las 18 páginas de operación/análisis/cuenta y la tanda final de Datos Abiertos, Supervisión/Monitoreo, Almacén interno, Depreciación, Soporte detalle y Operaciones manuales). Validado con 62/62 pruebas automatizadas, benchmark local, build de producción y consultas de solo lectura en ATLASedu. Pendiente únicamente la verificación interactiva en navegador.
3. **Usabilidad y experiencia de usuario** — Primera entrega completa: sesión/tema únicos en `app/layout.tsx`, `lib/role-capabilities.ts`, buscador global `Ctrl+K` multi-entidad (`lib/global-search.ts` + `GlobalCommandPalette`), `OperationDossierDialog` (expediente unificado con línea de tiempo y siguiente acción), `RoleWorkspacePanel` en el inicio y mejoras de accesibilidad/persistencia en Kanban. Pendiente validación interactiva en navegador, borradores persistentes de formularios extensos y flujos móviles de escaneo rápido.
4. Integración de procesos empresariales.
5. Rentabilidad y gestión financiera.
6. Compras, proveedores y logística.
7. Inteligencia comercial.
8. Automatización e inteligencia artificial.

## Próximos pasos

1. El segundo equipo ya tiene la clave de servidor de desarrollo en `.env.local`. Comprobar la configuración del otro equipo y actualizar cada copia local al rotar las claves. Nunca usar credenciales de producción en desarrollo.
2. Completar una prueba en navegador con dos sesiones ficticias. Revisar navegación y filtros de Cobranzas, reintentos de adjuntos con interrupción real, supervisor y recepción de mensajes. La concurrencia ya se verificó con dos clientes autenticados a través de la API.
3. Comprobar en navegador las altas y ediciones simples y múltiples, cambios de estado, garantías, comprobantes, rutas y PDF de cada empresa. El último análisis global de TypeScript registró 383 errores, incluidos tipos de los generadores de PDF y la edición de Cotizaciones.
4. Con dos empresas ficticias revisar en navegador el filtro de stock bajo, altas y ediciones de movimientos, lotes, adjuntos, nota de ingreso y descargas Excel, CSV y PDF. Contrastar actividad y asistencia del Dashboard con cada perfil.
5. En dos sesiones ficticias comprobar recepción en chat y ventana flotante, cambio de sala, archivos, historial de más de 50 mensajes, presencia y avisos después de reconectar. Revisar también derivaciones, semáforo documental, descarga de CSV y calendario semanal de RR. HH. Medir latencias con historial de prueba representativo.
6. Con perfiles ficticios, validar en navegador las vistas de los tres directorios, la ficha y edición de Personal, el expediente con más de 25 archivos, la edición de departamentos y el restablecimiento de contraseña de una cuenta de pruebas. Revisar los bloqueos de eliminación con registros vinculados.
7. Probar en ATLASedu con datos ficticios el arrastre y edición de entregas, adjuntos múltiples, vínculos, notas, etiquetas por lote, avisos y doble aprobación o rechazo desde dos sesiones. Configurar `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` localmente para comprobar cálculo y guardado de rutas reales.
8. En navegador con datos ficticios de ATLASedu, validar la tanda final de Fase 2: importación Excel por lotes en Datos Abiertos, generación de PDF semanal, alertas de marca con reporte y motivos, carta CCI manual, ejecución de depreciación (mensual, diaria y retroactiva), comentarios y adjuntos en detalle de Soporte y filtro de stock bajo en Almacén interno. Contrastar la ventana de 1 000 movimientos de Estadísticas con volúmenes grandes antes de cambiar sus límites.
9. En navegador, probar cambios de empresa, búsquedas, Mostrar más, permisos de supervisor, asignaciones y arrastre de tareas y candidatos, calendario con recordatorios, aprobaciones, cambios de ubicación y descarga del JSON personal. Preparar datos ficticios con varios seguimientos por cliente, tableros antiguos sin empresa y equipos con series. Verificar escrituras solo en ATLASedu.
10. Revisar políticas de Storage y visibilidad de archivos antes de usar documentos sensibles. Mantener solo datos de prueba. Revisar advertencias de funciones, extensiones y contraseñas de Supabase.
11. En navegador con sesiones ficticias por rol/departamento, validar `Ctrl+K`, el Expediente de Operación (desde búsqueda y Kanban), el panel de inicio por función, el cambio de estado sin arrastre y la persistencia de vista en Kanban. Siguiente bloque opcional de Fase 3 (borradores persistentes en cotización/venta y escaneo rápido móvil) o avanzar a **Fase 4 — Integración de procesos empresariales**.

## Al cambiar de equipo

1. Abrir la carpeta del repositorio en Codex. Comprobar `git status -sb` y ejecutar `git fetch origin`. Elegir la rama donde se publicó el trabajo. Con el árbol limpio y sin divergencias, ejecutar `git pull --ff-only`.
2. Leer este archivo y `git log -5 --oneline`. Si hay trabajo paralelo, revisar también la rama correspondiente. Las dos copias locales comparten la base de pruebas, incluso cuando usan ramas distintas.
3. Actualizar dependencias con `npm ci --legacy-peer-deps` y seguir la [guía de instalación](README.md). Cada equipo necesita su propio `.env.local` de ATLASedu. Usar `NEXT_PUBLIC_ATLAS_DEVELOPMENT=true` y, para probar la fase 1 con las tres migraciones instaladas, `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`. Se activó en el segundo equipo. Reiniciar el servidor tras cambiar variables. Para volver al flujo anterior, usar `false` en la segunda variable.
4. Al terminar, actualizar el estado y los pendientes, añadir una entrada y publicar el avance. Consultar el hash del último cambio de contexto con `git log -1 --oneline -- CONTEXTO.md`.

## Bitácora

### 2026-12-19 · main · Fase 3: Usabilidad, expediente unificado, buscador Ctrl+K e inicio por función

- Siguiendo `docs/AUDITORIA_ATLAS.md` §2, §3 y §5, sin migraciones ni escrituras en ATLASedu, ni cambios en producción o el fork empresarial.
- **Sesión y tema únicos**: se eliminaron los `AuthProvider` y `ThemeProvider` redundantes de `app/(dashboard)/layout.tsx` y `app/(dashboard)/dashboard-layout-client.tsx`, dejando una única instancia en `app/layout.tsx` (`defaultTheme="system"`, `disableTransitionOnChange`).
- **Capacidades por rol y departamento (`lib/role-capabilities.ts`)**: normalización sin tildes, perfiles de trabajo (`gerencia`, `comercial`, `logistica`, `cobranza`, `jefatura`, `rrhh_soporte`, `general`), módulos accesibles para navegación rápida y etiquetas legibles en español para estados de venta y entrega (`pending`, `preparing`, `shipped`, `delivered`, `signed_guide`, `cancelled`).
- **Buscador global `Ctrl+K` y Expediente de Operación (`lib/global-search.ts`, `components/layout/global-command-palette.tsx`, `components/operations/operation-dossier-dialog.tsx`)**: búsqueda paralela con cancelación y sanitización por RUC, entidad, OCAM, SIAF, cotización, guía, serie y documento (tolerante a bloqueos RLS parciales), más expediente unificado con línea de tiempo cronológica, productos, series y siguiente acción sugerida. Integrado en el encabezado global de `dashboard-layout-client.tsx`.
- **Inicio por función (`components/dashboard/role-workspace-panel.tsx`)**: panel contextual en `app/(dashboard)/dashboard/page.tsx` con cola prioritaria, empresa activa, accesos directos por rol y disparador de búsqueda `Ctrl+K`.
- **Accesibilidad y persistencia en Kanban (`hooks/use-persisted-state.ts`, `app/(dashboard)/sales/kanban/page.tsx`)**: preferencia `kanban.viewMode` persistida por usuario y empresa, selector accesible **«Mover a:»** siempre visible con foco y sin arrastre obligatorio, etiquetas de estado en texto y acceso directo al Expediente desde detalle y vista lista.
- **Hallazgo real corregido en ATLASedu**: la verificación de solo lectura detectó que `sales.total_items` no existe (`42703`). `readOperationDossier` ahora calcula `total_items` desde `sale_items`; las **9/9 consultas** respondieron sin errores.
- **Verificación**: `npm.cmd run build` código `0` (**188/188** páginas), `tsc.cmd --noEmit --incremental false --pretty false` código `0` (**0 errores**), `npm.cmd --prefix tests test` (**68/68** aprobadas, 6 nuevas en `tests/phase3-ux.test.cjs`), `node tests/phase2-benchmark.cjs` código `0` y **5/5** rutas locales HTTP `200` (`/dashboard`, `/sales`, `/sales/kanban`, `/quotations`, `/collections`). Pendiente validación interactiva en navegador (punto 11).

### 2026-12-19 · main · Resolución total de errores de TypeScript (370 → 0)

- Se eliminaron todos los errores globales de TypeScript (`tsc --noEmit --incremental false --pretty false`: **370 → 0**, incluyendo `.next/types/`), sin tocar producción, el fork empresarial ni aplicar migraciones o escrituras en ATLASedu.
- **Next.js 15 y `@supabase/ssr`**: se actualizaron `params`/`searchParams` asíncronos (`Promise<...>`) en 8 manejadores `route.ts` dinámicos y 6 páginas dinámicas (`departments/edit/[id]`, `news/edit/[id]`, `users/edit/[id]`, `open-data/[acuerdo]`, `warehouse/internal/products/edit/[id]`, `public/document/[id]`), además de `cookies()` con `getAll`/`setAll` en `app/actions/internal-products.ts`.
- **Bugs latentes reales corregidos**:
  - `app/api/open-data/{products-by-agreement,products-by-catalog}/route.ts`: columna `cantidad_entregada` → `cantidad_entrega`.
  - `app/api/support/tickets/route.ts` y `app/(dashboard)/support/new/page.tsx`: generación de `ticket_number` al insertar y reemplazo del `.union()` inválido por filtro sobre `profiles` + `departments`.
  - `components/sales/sale-form.tsx`: consulta de `quotations` con `quotation_items` en lugar de columnas eliminadas de `quotations`.
  - `components/open-data/export-buttons.tsx`: llamada a `exportToExcel`/`exportToCSV` con objetos y `ExportOptions` en lugar de arreglos/encabezados posicionales.
  - `app/(dashboard)/requests/admin/page.tsx`: estados reales en mayúsculas (`INGRESADA`, `EN_GESTION`, `APROBADA`, `DESAPROBADA`) y mapeo de `RequestStats.approved`.
  - `app/(dashboard)/settings/page.tsx`: lectura/escritura de columnas reales en `user_settings` y `documents.status = "cancelled"` en lugar de `deleted_at`.
  - `components/task-assignment-modal.tsx`: inserción en `task_history` usando `new_status`/`notes` en lugar de `action`/`details`.
  - `app/api/internal-products/route.ts`: obtención de `company_id` desde `profiles` en lugar de `user.company_id`.
- **Tipos compartidos y componentes**: creación de `types/sales.ts`, actualización de `components/ui/chart.tsx` (Recharts v3) y `components/ui/calendar.tsx` (`react-day-picker` v9), unificación de `RequestFormValues`, alineación de `zod` v4, nulabilidad segura en selectores/formularios/almacén/tareas y limpieza de `variants` de Framer Motion (`as const`).
- **Verificación**: `npm.cmd run build` código `0` (**188/188** páginas), `tsc.cmd --noEmit --incremental false --pretty false` código `0` (**0 errores**), `npm.cmd --prefix tests test` (**62/62** aprobadas) y `node tests/phase2-benchmark.cjs` código `0` con salida idéntica.

### 2026-12-19 · main · Cierre de Fase 2 (módulos restantes y validación integral)

- Se completaron y verificaron los cambios pendientes de la tanda final de Fase 2 sin aplicar migraciones ni escribir datos de negocio en ATLASedu. Producción y el fork empresarial permanecieron intactos.
- **Datos Abiertos**: `getMarketStats` agrega por bloques respetando el límite real del servidor sin acumular todo en memoria y con orden estable (`fecha_publicacion`, `id`). `Rankings` evita consultas innecesarias según vista/pestaña y `MarketStatsDashboard` reutiliza `initialStats` del servidor. `Upload` y `Weekly Analysis` cargan `xlsx`, `jspdf` y `jspdf-autotable` bajo demanda; se extrajo `lib/weekly-prices.ts` para compartir el cálculo entre vista y PDF. `Brand Alerts` añade cancelación, espera de 250 ms, mapa por `alertId`, carga diferida del PDF y filas progresivas de 50 en 50. `Gap Analysis` agrupa resultados con `useMemo` y usa `Map` para coincidencias visuales. `processDataChunk` extrae `Object.entries(columnIndexes)` fuera del bucle por fila.
- **Supervisión y Monitoreo**: `RealTimeAlerts` y `TaskAnalyticsDashboard` ejecutan lecturas paralelas paginadas con `readRows`, cancelación mediante `useLatestRead` y agrupaciones con `groupByKey`/`Map`. La ficha individual de empleado pagina pizarrones con `readRows` y `ProgressiveList`.
- **Almacén interno y Depreciación**: `internal/products` incrusta la última impresión (`latest:sticker_prints`) y extrae `lowStockIds` y `serialPrintStats` en `lib/internal-stock.ts`. `internal/movements` usa `readRows`, cancelación de series/categorías/departamentos y render progresivo de 50 filas. `api/fixed-assets/depreciation` reduce columnas, valida el último saldo antes de escribir, detecta períodos retroactivos duplicados y detiene escrituras ante errores de lectura.
- **Soporte detalle y Operaciones manuales**: `support/[id]` carga comentarios y adjuntos en paralelo con `readRows`, consulta técnicos solo al abrir edición y protege valores nulos. `ManualCCILetterForm` carga `generateCCILetter` bajo demanda y evita doble envío.
- **Verificación automatizada y solo lectura**: `npm.cmd --prefix tests test` pasó **62 de 62** pruebas (11 nuevas en `tests/phase2-final.test.cjs`). `node tests/phase2-benchmark.cjs` confirmó salida idéntica con medianas antes → después: `RealTimeAlerts` `8.68 → 0.97 ms`, `TaskAnalyticsDashboard` `31.45 → 13.57 ms` y `processDataChunk` `3.74 → 2.73 ms`. Las **10 consultas PostgREST** de solo lectura contra ATLASedu respondieron sin errores de esquema ni relaciones (`rows=0` en tablas de prueba vacías).
- **Build, rutas y TypeScript**: `npm.cmd run build` finalizó con código 0 (`188/188` páginas). Las **12 rutas verificadas** en servidor local (`127.0.0.1:3019`) devolvieron HTTP 200 sin errores 500. TypeScript global bajó de **383 a 347 errores** y registró **0 errores** en los archivos modificados y nuevos. Quedan pendientes las pruebas interactivas en navegador (punto 8).

### 2026-12-19 · main · Fase 2 en 18 páginas

- Se revisaron las rutas del dashboard frente a la bitácora. Se priorizaron historiales completos, consultas por registro y filtros repetidos. No se aplicaron migraciones ni se escribieron datos de negocio. Se usaron sesiones temporales de ATLASedu.
- CRM trae como máximo un seguimiento por cliente, con filtro de empresa. Estadísticas ejecuta seis lecturas independientes en paralelo, reduce columnas y cuenta por clave. Datos Abiertos solapa las consultas iniciales de la portada.
- Tareas conserva la distinción entre tareas migradas, canceladas y completadas. Supervisión filtra por empresa y conserva el caso de tableros sin empresa que heredan la del perfil. Calendario agrupa por día local. Reclutamiento carga vacantes y postulaciones en paralelo.
- Soporte, Noticias, Solicitudes personales, Administración de solicitudes, Aprobaciones y Supervisión renderizan 24 tarjetas por bloque después de filtrar. Los contadores abarcan toda la lista recibida. Las lecturas paginadas usan orden estable y varias pantallas cancelan la consulta anterior.
- Almacén interno separa páginas de caché por empresa y conserva el total sin filtro. Equipos por departamento agrupa hasta 80 productos por consulta de series. Activos fijos carga cuentas y activos en paralelo. Lotes y series reutiliza filtros y orden de grupos.
- Perfil paraleliza conteos. En Configuración, la exportación consultaba una tabla inexistente (HTTP 404). Ahora usa `document_movements.moved_by` y pagina cada colección. Conserva las siete claves del JSON y evita descargar resultados parciales ante errores.
- `npm --prefix tests test` pasó 51 de 51 pruebas, 8 nuevas. Con 161 productos y 1 288 series simuladas, se hicieron 5 lecturas de series frente a 161, sin duplicados. TypeScript global bajó de 405 a 383 diagnósticos y sigue pendiente.
- Se verificaron 18 rutas locales con HTTP 200 para administrador y usuario, además de la exportación en memoria de cada perfil y sus filtros de autor. Coincidieron los clientes del CRM (12 y 0). La muestra carecía de seguimientos, tableros y equipos. Las respuestas HTTP no prueban la interacción. Retomar los puntos 8 y 9.

### 2026-12-19 · main · Fase 2 de Entregas, Rutas, Seguimiento y Comprobantes

- Entregas consulta ventas relacionadas por empresa, año y permisos en bloques de 250. Muestra 25 registros por columna o página y conserva los totales. Carga el detalle al abrirlo. Etiquetado obtiene productos, marcas y lotes sin consultas por línea.
- Seguimiento carga y reutiliza cada pestaña mientras siga abierto el detalle. Se cancelan búsquedas obsoletas y se actualiza la lista una vez por grupo de adjuntos.
- Rutas carga el planificador bajo demanda y comparte el cálculo entre mapa y resumen. Se añadió `@types/google.maps` como dependencia de desarrollo. Comprobantes comprueba el estado y ambas confirmaciones antes de escribir, recarga ante conflictos y agrupa el envío de avisos.
- En ATLASedu, solo lecturas y sin migraciones. Mismos identificadores de entregas en ambos perfiles (7 y 0). En la muestra de 7, el JSON pasó de 16 231 a 5 207 bytes y la mediana de tres lecturas tras calentamiento de 433 a 307 ms. Cinco páginas respondieron HTTP 200 con cada perfil.
- `npm --prefix tests test` pasó 43 de 43 pruebas, 9 nuevas con simulaciones, incluidas 1 203 entregas y revisiones concurrentes. TypeScript global pasó de 449 a 405 errores. Quedan 12 previos en PDF y edición de Cotizaciones entre los archivos modificados. Falta la prueba interactiva del punto 7, sin clave local de Maps ni escrituras, cargas o notificaciones reales durante esta verificación.

### 2026-12-19 · main · Fase 2 de RR. HH., Personal, Departamentos y Usuarios

- Aplicada en ATLASedu la migración remota `20261219172320 atlas_edu_people_reads`. [SQL local](database/20261219171925_atlas_edu_people_reads.sql) y [comprobación](database/people-verify.sql). No repetir desde el otro equipo. Cuatro funciones de lectura con permisos del invocador, sin acceso anónimo, e índices para miembros de departamentos y archivos de personal. Se verificaron ocho perfiles de prueba y las advertencias del asesor de seguridad no cambiaron.
- El panel conserva el alcance general permitido por RLS y el recuento previo de perfiles. La asistencia de los últimos cinco días usa el calendario de Lima y se incluyen los cinco documentos recientes. El directorio de Personal mantiene la asignación por departamento. Datos bancarios, salario y campos privados de la ficha se solicitan al abrirla. Archivos y directorios se paginan de 25 en 25.
- Departamentos agrupa miembros y conserva el total filtrado por empresa. Usuarios mantiene el acceso de administración y soporte. Las comprobaciones previas al borrado ahora se ejecutan en paralelo, consultan `documents.current_department_id` para departamentos e interrumpen la operación ante un fallo de lectura. No se ejecutaron borrados ni cambios de contraseña.
- Medianas de tres mediciones de API después del calentamiento en una sesión de administrador ficticio. Panel de RR. HH. con ocho perfiles, 4 solicitudes a 1 y 1.229 a 307 ms. Personal con cuatro empleados, 2 a 1 y 612 a 254 ms. Departamentos con ocho áreas, 9 a 1 y 1.022 a 288 ms. Usuarios con cuatro perfiles, 1 a 1 y 309 a 307 ms. Es una muestra pequeña del listado inicial.
- Pasaron 34 pruebas locales. Se comprobaron 1.204 usuarios de una empresa, 1.203 empleados con departamento, 52 departamentos en esa empresa, aislamiento de respuestas tardías y controles de vínculos simulados. Las cinco rutas locales devolvieron HTTP 200 con administrador y usuario. Las consultas administrativas no devolvieron datos al usuario común. TypeScript registró 449 errores globales y ninguno en los archivos modificados. Sigue pendiente la validación manual indicada arriba.

### 2026-12-19 · main · Fase 2 de Gestión Documental, Asistencia, Notificaciones y Chat

- En ATLASedu se aplicó la migración remota `20261219171208 atlas_edu_activity_reads` con cuatro funciones de lectura e índice para el historial del chat. [SQL local](database/20261219170544_atlas_edu_activity_reads.sql) y [verificación](database/activity-verify.sql). No repetir la migración desde el otro equipo. Las funciones usan permisos del invocador. Se verificaron ocho perfiles de prueba. Sin cambios en las advertencias del asesor de seguridad.
- Documentos filtra en la base, entrega 9 tarjetas o 10 filas y conserva indicadores anuales, participación histórica y última llegada al departamento. Urgentes ahora filtra los documentos con semáforo rojo del propio departamento.
- Asistencia obtiene perfiles junto a los registros en lotes de 500. El análisis muestra 25 filas y aplica los filtros de empleado y departamento. El CSV conserva el período completo. El calendario semanal agrupa por día. No se modificaron las marcaciones.
- Una sola suscripción alimenta la campana. El menú abierto pide una página de 25 avisos y tres contadores en una consulta. Respaldo cada 30 segundos en pestaña visible y al recuperar visibilidad o conexión.
- La ruta del chat valida la sesión y usa una consulta exclusiva del servidor en lugar de consultas por conversación. El historial muestra primero los últimos 50 mensajes, permite cargar anteriores y descarta respuestas tardías. Se reutiliza el perfil del participante para mensajes en vivo.
- Se superaron 25 pruebas locales. Con datos ficticios se verificaron 1.012 documentos visibles, 1.003 asistencias, 103 avisos, bajas del chat, eventos duplicados y cambios rápidos de sala. Con administrador y usuario, las cuatro páginas y la API de conversaciones devolvieron HTTP 200. Una conversación sin participación y la consulta privada directa devolvieron 403. Ambas cuentas tenían listados vacíos. Queda pendiente la prueba de extremo a extremo descrita arriba. TypeScript registró 451 errores globales y ninguno en los archivos modificados.

### 2026-12-19 · main · Fase 2 de Almacén y Dashboard

- En ATLASedu se aplicó una sola vez la migración remota `20261219165923 atlas_edu_warehouse_dashboard`. El [SQL local](database/20261219035402_atlas_edu_warehouse_dashboard.sql) usa la marca de la copia de desarrollo. Las cuatro funciones de lectura usan permisos del invocador y RLS. Se comprobó el bloqueo anónimo y se ejecutó la [verificación](database/warehouse-dashboard-verify.sql) con ocho perfiles ficticios. Sin cambios en las advertencias de seguridad.
- Productos y movimientos se consultan de 25 en 25 con filtros en la base. Movimientos permite buscar más allá de las 100 filas anteriores e incluye adjuntos por página. La exportación recorre todo el filtro en lotes de 250 y rechaza duplicados o cambios en el total. No se modificó la lógica de escrituras, lotes o series.
- Almacén devuelve indicadores, cinco productos destacados y cinco movimientos. Dashboard recupera documentos recientes que antes solo se contaban, ordena la actividad antes de limitarla y calcula el día de asistencia en Lima. Noticias, eventos y el widget de asistencia conservan sus consultas.
- Medianas de tres mediciones tras calentamiento con un administrador ficticio, 12 productos, 12 movimientos y cero documentos. Productos pasó de 3 solicitudes a 1 (920 a 258 ms), movimientos de 13 a 1 (923 a 311 ms), resumen de almacén de 2 a 1 (614 a 308 ms) y consultas principales del Dashboard de 8 a 1 (328 a 309 ms, sin la antigua consulta de departamento). Son tiempos de API en una muestra pequeña.
- Pasaron las 19 pruebas locales, incluidas 1.203 filas por listado, cambios de empresa, respuestas tardías, fechas, adjuntos y permisos de documentos. Las cuatro rutas devolvieron HTTP 200 localmente. TypeScript bajó de 476 a 456 errores globales y no reportó errores en los archivos modificados. Pendiente la validación manual indicada arriba.

### 2026-12-18 · main · Ventas y Cotizaciones

- Se aplicó en ATLASedu la migración remota `20261219000848 atlas_edu_commercial_pages` ([SQL](database/20261219000453_atlas_edu_commercial_pages.sql)). No repetir al cambiar de equipo. Las dos funciones son de lectura, usan los permisos del invocador y requieren autenticación. Se mantuvieron las funciones de escritura.
- Una petición por listado normal devuelve 25 documentos como máximo y los indicadores de todo el ejercicio, con límites de año en Lima. Los enlaces a comprobantes consultan directamente la venta. Las búsquedas recorren también los productos de ventas múltiples. El orden combina fecha e identificador.
- Se compararon los datos de una empresa de prueba y coincidieron los campos devueltos para 7 ventas y 11 cotizaciones. Medianas de cinco cargas por versión tras calentamiento, con las consultas originales independientes en paralelo. Ventas pasó de 3 peticiones a 1, de 401 a 243 ms y de 7.975 a 7.110 bytes JSON. Cotizaciones pasó de 2 a 1, de 160 a 153 ms y de 31.283 a 19.231 bytes JSON. Son muestras pequeñas y no miden el renderizado.
- Las [32 comparaciones de permisos e indicadores](database/commercial-pages-verify.sql) pasaron para ocho perfiles. Las 12 pruebas locales cubren, entre otros casos, 1.201 documentos por módulo en un ejercicio, cierre de año, líneas, importes, entregas, comprobantes fuera de página y respuestas atrasadas. Para ejecutarlas en el otro equipo usar `npm install --prefix tests --no-package-lock` y `npm --prefix tests test` con Node 24 o posterior.

### 2026-12-18 · main · Concurrencia y primera mejora de rendimiento

- Las dos altas paralelas de cada tipo se confirmaron con números distintos. Dos salidas de 7 con saldo 10 dejaron un único movimiento y saldo 3. Tras retirar los registros de prueba se confirmaron los recuentos iniciales de ventas, cotizaciones, movimientos, productos y cobranzas.
- Se comprobó el acceso al chat con tres perfiles y un supervisor simulado en SQL con reversión. El diálogo de almacén conserva el identificador de cada adjunto al reintentar y comprueba duplicados. Nueve pruebas locales superadas.
- Migración remota `20261218235908 atlas_edu_collections_page` aplicada solo en ATLASedu. [Archivo de la consulta](database/20261218235657_atlas_edu_collections_page.sql). Respeta RLS, excluye al rol anónimo y limita el detalle a 25 filas. No repetir en el otro equipo.
- Prueba local con 1.204 cobranzas del ejercicio y 49 páginas. Se verificaron búsquedas, límites de año de Lima, contadores y última página. En ATLASedu ambas consultas devolvieron las mismas tres cobranzas abiertas. Medianas de cinco peticiones tras calentamiento, 172 ms antes y 161 ms después. El JSON pasó de 2.293 a 2.378 bytes por los contadores. Esta muestra no permite generalizar la mejora de latencia.

### 2026-12-18 · main · Estabilidad, Auth y aislamiento

- Migraciones remotas aplicadas en ATLASedu, en orden. No repetirlas en el otro equipo.
  1. `20261218235000 atlas_edu_isolation` — [perfiles e inventario](database/20261218234537_atlas_edu_isolation.sql).
  2. `20261218235010 atlas_edu_phase1` — [tres funciones transaccionales e índices](database/phase1.sql).
  3. `20261218235319 atlas_edu_views` — [14 vistas y participación en chat](database/20261218235214_atlas_edu_views.sql).
- Se corrigió la carga del panel con React 18 y se protegieron las rutas administrativas de altas y de gestión por identificador. Las peticiones sin sesión devuelven 401 y las de usuarios sin privilegios devuelven 403 en las rutas administrativas probadas.
- Seis pruebas locales superadas. [Verificación SQL con reversión](database/phase1-verify.sql) superada con ocho perfiles de dos empresas. Se probaron ventas, cotizaciones, firma repetida, cobro, lotes, series, saldo insuficiente, versión obsoleta, separación del inventario y lectura de vistas. El usuario ordinario vio 12 productos de su empresa y cero de la otra.
- Se probó el acceso por correo mediante sesiones temporales de prueba, sin cambiar contraseñas. El listado del chat estaba vacío. El análisis de seguridad posterior no devolvió errores críticos. Siguen pendientes las advertencias indicadas arriba.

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
