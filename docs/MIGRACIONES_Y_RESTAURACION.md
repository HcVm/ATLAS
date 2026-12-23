# ATLASedu · Trazabilidad de migraciones, excepciones de seguridad y protocolo de restauración

Este documento respalda las **condiciones 2 y 4** del [informe de evaluación para producción](INFORME_PRODUCCION.md). Aplica exclusivamente al proyecto de pruebas **ATLASedu** (`bvjzlwecejogzbsxwhhs`). No debe utilizarse para modificar ni consultar la base operativa original ni el fork empresarial.

## 1. Esquema base y marca de entorno

| # | Registro en ATLASedu | Origen y contenido |
|---|---|---|
| 1 | Esquema base clonado (solo metadatos) | Recreación estructural de metadatos de origen sin datos reales: **84 tablas públicas con RLS activo**, **14 vistas**, **106 funciones**, **54 triggers**, **352 índices**, **335 restricciones** y **12 buckets de Storage sin archivos** (tras el endurecimiento de Storage: 2 públicos `images` y `avatars`, y 10 privados). Las extensiones/esquemas de webhooks (`pg_net`, `net`, `supabase_functions`) se omitieron deliberadamente en desarrollo para impedir conexiones externas. |
| 2 | `20261218163513` · `atlas_demo_policy_compatibility` | Políticas de compatibilidad del entorno demo. Actúa como **marca de seguridad**: todos los scripts SQL de `database/` incluyen un bloque `do $guard$` que aborta si no existe esta migración en `supabase_migrations.schema_migrations` (evitando ejecuciones accidentales fuera de ATLASedu). |

> **Reconstrucción**. Los dos primeros SQL están en la columna statements del historial remoto, fuera de Git. Guardar una copia protegida del historial completo junto al respaldo. Un manifiesto de filas sin el esquema es insuficiente. No crear una marca ficticia para saltar los controles. En el ensayo del 23 de diciembre se recuperaron y reprodujeron los 26 SQL por versión en un destino vacío.

## 2. Correspondencia completa de las 26 migraciones de ATLASedu

Las 24 migraciones posteriores (#3 a #26) sí están versionadas en `database/`. En las primeras ocho (#3 a #10), la marca de tiempo registrada en `supabase_migrations.schema_migrations` difiere del nombre del archivo local; de la #11 a la #26 coinciden exactamente.

| # | Versión remota (`schema_migrations`) | Nombre remoto | Archivo local en `database/` | Alcance resumido |
|---|---|---|---|---|
| 1 | `20261218163144` | `atlas_development_schema` | — *(respaldo de esquema base)* | Identificador y nombre confirmados en ATLASedu. La entrada del historial no sustituye al respaldo. |
| 2 | `20261218163513` | `atlas_demo_policy_compatibility` | — *(marca de entorno ATLASedu)* | Políticas de compatibilidad demo verificadas por `do $guard$`. |
| 3 | `20261218235000` *(difiere)* | `atlas_edu_isolation` | [`20261218234537_atlas_edu_isolation.sql`](../database/20261218234537_atlas_edu_isolation.sql) | Protección de perfiles (`atlas_protect_profile`), `search_path` fijo en helpers de admin e aislamiento por empresa en inventario. |
| 4 | `20261218235010` *(difiere)* | `atlas_edu_phase1` | [`phase1.sql`](../database/phase1.sql) | Tres funciones transaccionales (`atlas_save_order`, etc.) e índices de unicidad comercial/logística. |
| 5 | `20261218235319` *(difiere)* | `atlas_edu_views` | [`20261218235214_atlas_edu_views.sql`](../database/20261218235214_atlas_edu_views.sql) | Seguridad en 14 vistas y políticas de participación en chat. |
| 6 | `20261218235908` *(difiere)* | `atlas_edu_collections_page` | [`20261218235657_atlas_edu_collections_page.sql`](../database/20261218235657_atlas_edu_collections_page.sql) | Consulta paginada de Cobranzas con RLS y límites de año de Lima. |
| 7 | `20261219000848` *(difiere)* | `atlas_edu_commercial_pages` | [`20261219000453_atlas_edu_commercial_pages.sql`](../database/20261219000453_atlas_edu_commercial_pages.sql) | Consultas paginadas e indicadores de Ventas y Cotizaciones. |
| 8 | `20261219165923` *(difiere)* | `atlas_edu_warehouse_dashboard` | [`20261219035402_atlas_edu_warehouse_dashboard.sql`](../database/20261219035402_atlas_edu_warehouse_dashboard.sql) | Lecturas paginadas de Almacén y resumen del Dashboard. |
| 9 | `20261219171208` *(difiere)* | `atlas_edu_activity_reads` | [`20261219170544_atlas_edu_activity_reads.sql`](../database/20261219170544_atlas_edu_activity_reads.sql) | Lecturas optimizadas de Documentos, Asistencia, Notificaciones y Chat. |
| 10 | `20261219172320` *(difiere)* | `atlas_edu_people_reads` | [`20261219171925_atlas_edu_people_reads.sql`](../database/20261219171925_atlas_edu_people_reads.sql) | Lecturas de RR. HH., Personal, Departamentos y Usuarios e índices asociados. |
| 11 | `20261220181906` | `atlas_edu_delivery_files` | [`20261220181906_atlas_edu_delivery_files.sql`](../database/20261220181906_atlas_edu_delivery_files.sql) | Restricción de acceso a archivos de entregas (`delivery-attachments` privado). |
| 12 | `20261220183742` | `atlas_edu_company_settings` | [`20261220183742_atlas_edu_company_settings.sql`](../database/20261220183742_atlas_edu_company_settings.sql) | Configuración por empresa con políticas de aislamiento. |
| 13 | `20261220184631` | `atlas_edu_storage_scope` | [`20261220184631_atlas_edu_storage_scope.sql`](../database/20261220184631_atlas_edu_storage_scope.sql) | Alcance por empresa en buckets de Storage privados. |
| 14 | `20261221001155` | `atlas_edu_personnel_files` | [`20261221001155_atlas_edu_personnel_files.sql`](../database/20261221001155_atlas_edu_personnel_files.sql) | Políticas de expediente documental de Personal (exige migración #13). |
| 15 | `20261221153941` | `atlas_edu_commercial_stages` | [`20261221153941_atlas_edu_commercial_stages.sql`](../database/20261221153941_atlas_edu_commercial_stages.sql) | Recuentos e importes globales por etapa en Ventas y Cotizaciones (v2). |
| 16 | `20261221154522` | `atlas_edu_stock_counts` | [`20261221154522_atlas_edu_stock_counts.sql`](../database/20261221154522_atlas_edu_stock_counts.sql) | Conteos globales de stock en Productos por empresa, marca y categoría. |
| 17 | `20261221155703` | `atlas_edu_products_sales_read_only` | [`20261221155703_atlas_edu_products_sales_read_only.sql`](../database/20261221155703_atlas_edu_products_sales_read_only.sql) | Acceso de solo lectura a Productos para el departamento Ventas. |
| 18 | `20261221160821` | `atlas_edu_collection_notes` | [`20261221160821_atlas_edu_collection_notes.sql`](../database/20261221160821_atlas_edu_collection_notes.sql) | Función `atlas_add_collection_note` con bloqueo por fila e idempotencia. |
| 19 | `20261221163010` | `atlas_edu_tenant_security` | [`20261221163010_atlas_edu_tenant_security.sql`](../database/20261221163010_atlas_edu_tenant_security.sql) | Políticas restrictivas multi-empresa, `atlas_private`, validación de vínculos, `search_path` fijo y revocación de `SECURITY DEFINER`. |
| 20 | `20261221224332` | `atlas_edu_open_data_admin` | [`20261221224332_atlas_edu_open_data_admin.sql`](../database/20261221224332_atlas_edu_open_data_admin.sql) | Restringe las escrituras de Datos Abiertos a administradores. |
| 21 | `20261221225910` | `atlas_edu_user_settings` | [`20261221225910_atlas_edu_user_settings.sql`](../database/20261221225910_atlas_edu_user_settings.sql) | Preferencias propias, funciones de RR. HH. y Soporte con permisos del invocador y protección del contador documental. |
| 22 | `20261221231441` | `atlas_edu_qr_controls` | [`20261221231441_atlas_edu_qr_controls.sql`](../database/20261221231441_atlas_edu_qr_controls.sql) | Cierra acceso directo a registros internos y validaciones. Corrige la vigencia y añade cuotas compartidas. |
| 23 | `20261221231621` | `atlas_edu_qr_window_policy` | [`20261221231621_atlas_edu_qr_window_policy.sql`](../database/20261221231621_atlas_edu_qr_window_policy.sql) | Denegación explícita para clientes en el contador privado. |
| 24 | 20261223153650 | atlas_edu_sales_performance | [20261223153650_atlas_edu_sales_performance.sql](../database/20261223153650_atlas_edu_sales_performance.sql) | Ventas v2 reutiliza la fila filtrada y agrega los artículos una vez por venta de la página. Conserva RLS. |
| 25 | 20261223154907 | atlas_edu_sales_plan | [20261223154907_atlas_edu_sales_plan.sql](../database/20261223154907_atlas_edu_sales_plan.sql) | Plan reutilizable de Ventas y eliminación de una política permisiva redundante. |
| 26 | 20261223155404 | atlas_edu_backup_settings | [20261223155404_atlas_edu_backup_settings.sql](../database/20261223155404_atlas_edu_backup_settings.sql) | Lectura de company_settings para el respaldo del servidor. |

### Scripts de verificación SQL (no alteran estado permanente)

Los once archivos siguientes en `database/` son de solo lectura (`begin read only`) o ejecutan comprobaciones transaccionales que finalizan en `rollback`. Incluyen la guarda de entorno ATLASedu (excepto `phase1-checks.sql` que es solo lectura).

| Archivo | Propósito |
|---|---|
| [`phase1-checks.sql`](../database/phase1-checks.sql) | Solo lectura: detecta duplicados de numeración comercial y de `collection_tracking` antes/después de migrar. |
| [`phase1-verify.sql`](../database/phase1-verify.sql) | Con `rollback`: valida ventas, cotizaciones, lotes, series, stock, firma y cobros con ocho perfiles ficticios. |
| [`phase1-chat-verify.sql`](../database/phase1-chat-verify.sql) | Con `rollback`: verifica aislamiento de mensajes de chat frente a terceros y supervisores. |
| [`commercial-pages-verify.sql`](../database/commercial-pages-verify.sql) | Con `rollback`: compara 32 verificaciones de permisos e indicadores de Ventas y Cotizaciones. |
| [`warehouse-dashboard-verify.sql`](../database/warehouse-dashboard-verify.sql) | Con `rollback`: verifica lecturas de Almacén y Dashboard para ocho perfiles ficticios. |
| [`activity-verify.sql`](../database/activity-verify.sql) | Con `rollback`: comprueba funciones de lectura de Documentos, Asistencia, Notificaciones y Chat. |
| [`people-verify.sql`](../database/people-verify.sql) | Con `rollback`: valida funciones de lectura de RR. HH., Personal, Departamentos y Usuarios. |
| [`tenant-security-verify.sql`](../database/tenant-security-verify.sql) | Rechaza excepciones adicionales a las dos funciones privilegiadas y verifica el aislamiento de DM1 y DM2 con reversión. |
| [`open-data-admin-verify.sql`](../database/open-data-admin-verify.sql) | Prueba con reversión de importación administrativa y consulta sin modificación en DM1 y DM2. |
| [`user-settings-verify.sql`](../database/user-settings-verify.sql) | Preferencias propias y rechazo a terceros, permisos de las cuatro funciones, empresa y estado del ticket, visibilidad de RR. HH. Prueba con reversión. |
| [`qr-controls-verify.sql`](../database/qr-controls-verify.sql) | Comprueba privilegios de tablas y RPC, consumo de cuota y rechazo del exceso con reversión. |

## 3. Revisión de las cuatro funciones y dos excepciones vigentes

La migración [`20261221163010_atlas_edu_tenant_security.sql`](../database/20261221163010_atlas_edu_tenant_security.sql) fijó `search_path = pg_catalog, public, extensions, pg_temp` en todas las funciones propias de `public` que no lo tenían (eliminando los 101 avisos de rutas mutables) y revocó `EXECUTE` para `public`, `anon` y `authenticated` en **27 de las 31 funciones `SECURITY DEFINER`**.

Tras la migración 21 quedan **dos funciones públicas con privilegios del propietario** ejecutables por usuarios autenticados. Las otras dos se ejecutan con los permisos de quien llama. Ninguna de las cuatro admite acceso anónimo.

| Función en `public` | Justificación | Controles activos |
|---|---|---|
| `public.is_admin(uuid)` | `SECURITY DEFINER`. Utilizada por políticas RLS restrictivas para comprobar si la sesión pertenece a un administrador global sin recursión sobre `profiles`. | `search_path=''`; solo devuelve `true` si `user_id = auth.uid()` o `auth.role() = 'service_role'` (impide enumerar roles de terceros). |
| `public.is_hr_admin_or_manager()` | `SECURITY INVOKER`, estable, con ruta de búsqueda vacía. | Comprueba el perfil actual y la empresa del departamento. Las políticas restrictivas de fichas y permisos laborales limitan las filas por empresa salvo para el administrador global. |
| `public.is_ticket_closed(uuid)` | `SECURITY INVOKER`, estable, con ruta de búsqueda vacía. | Consulta el ticket con RLS. Las políticas de comentarios y adjuntos exigen un ticket visible y para altas comprueban también autor, estado y correspondencia del comentario. |
| `public.generate_document_number(uuid,uuid,uuid)` | `SECURITY DEFINER`. Sin escritura directa del cliente en el contador. Necesaria para incrementar de forma atómica el contador de `document_number_sequences` en Documentos sin exponer escritura directa masiva sobre la secuencia. | `search_path=''`; exige `auth.uid() is not null`, `p_user_id = auth.uid()`, pertenencia del usuario a `p_company_id` (o admin) y coherencia `departments.company_id = companies.id`. |

Adicionalmente, el esquema **no expuesto** `atlas_private` contiene dos funciones auxiliares:
- `atlas_private.my_company()`: `security definer`, `search_path=''`, `EXECUTE` solo para `authenticated`, resuelve el `company_id` de `auth.uid()` sin recursión en las políticas de `profiles`.
- `atlas_private.validate_commercial_links()`: trigger `security definer`, `search_path=''`, sin permiso `EXECUTE` para `public`, `anon` ni `authenticated`; impide cruzar `product_id`, `quotation_id`, `sale_id` o `delivery_id` entre empresas distintas incluso para administradores globales.

### Revisión de ATLASedu del 21 de diciembre de 2026

1. El proyecto permanece en **Supabase Free** (sin subir a Pro). Para sustituir la protección nativa de contraseñas filtradas ([Supabase Pro+](https://supabase.com/docs/guides/auth/password-security)), se implementó verificación gratuita por **k-anonimidad contra Have I Been Pwned** en `lib/password-policy.ts` (`Add-Padding: true`, solo envía prefijo SHA-1 de 5 caracteres hex), aplicada en `POST /api/users` y `POST /api/profile/password` junto con el mínimo de `15` caracteres en Auth. El registro público permanece cerrado. Verificar `disable_signup=true` tras restaurar.
2. La extensión en `public` es `vector`. Evaluar dependencias de índices, tipos y operadores antes de moverla.
3. `document_verifications` y `suspicious_download_attempts` son registros internos. Se revocaron los permisos directos a los clientes y se añadió denegación explícita, también en `quotation_validations` y `atlas_private.qr_windows`. El asesor ya no informa tablas con RLS sin políticas. Los contadores se descartan tras dos minutos al llegar nuevas consultas. Excluir sus datos efímeros del respaldo.

En el origen se ejecutaron los siete scripts con reversión y las ocho consultas de diagnóstico de `phase1-checks.sql` agrupadas por recuento. No se hallaron duplicados, guías firmadas sin seguimiento ni stock negativo. Los inventarios del diagnóstico devolvieron 38 entradas de triggers, 63 de políticas y una función de lotes. Estos resultados no acreditan una restauración.

## 4. Protocolo de ensayo de restauración aislada

### Programación del piloto en Windows

El objetivo de recuperación del servicio es 4 h y el de pérdida máxima 24 h. En el equipo de desarrollo se registró `ATLASedu-Respaldo-Verificado` a las 08:00 y 20:00 locales con privilegios limitados y sesión interactiva. Ejecuta `node tools/atlas-backup.mjs --verified` desde la raíz del clon. Requiere el equipo encendido, la sesión iniciada, red, dependencias instaladas y la versión del script y tipos de esta entrega. Reintenta dos veces con 15 min de intervalo. No guarda la contraseña de Windows ni elimina copias.

- Comprobar `Get-ScheduledTaskInfo -TaskName ATLASedu-Respaldo-Verificado` y el archivo `backups/atlas-*/verified.json` más reciente. Un directorio sin recibo no acredita éxito. Si el inicio de la última copia válida tiene 24 h o más, el objetivo de antigüedad deja de cumplirse.
- El 23 de diciembre, la ejecución inicial de las 11:39:55 finalizó con código 0. En unos 29 s exportó y verificó 84 tablas, 690 filas y 12 buckets vacíos. Una segunda comprobación dio cero discrepancias. Las pruebas locales detectaron tanto un archivo ficticio alterado como cambios en el manifiesto de Storage.
- La copia local no cubre la pérdida del equipo, las credenciales de Auth ni el esquema. No hay garantía de instantánea consistente durante escrituras. Acordar retención, proteger una copia externa y verificar la recuperación completa antes de aceptar datos reales.

### Procedimiento

Ejecutar en un **proyecto o instancia PostgreSQL + Storage vacía y aislada** (nunca sobre la base operativa ni sobrescribiendo ATLASedu).

1. **Preparación del respaldo origen (ATLASedu)**
   - **En Supabase Free (sin PITR):** ejecutar el respaldo lógico propio versionado `npm run backup:atlas -- --out backups/<etiqueta>` ([`tools/atlas-backup.mjs`](../tools/atlas-backup.mjs), carpeta `/backups/` excluida de Git) y validar integridad con `npm run backup:verify -- backups/<etiqueta>`. Exporta las tablas públicas enumeradas en lib/database.types.ts (contrastar con el catálogo antes de cada ensayo) y el manifiesto/objetos de los 12 buckets con checksums SHA-256. *(Ensayo verificado el 21 de diciembre de 2026: `83` tablas, `683` filas, `12` buckets, `0` objetos, `34,3 s` de respaldo y `10 ms` de verificación con `0` discrepancias.)*
   - Complementar periódicamente con un volcado lógico de esquema (roles/extensiones base excluyendo `pg_net`/`net`/`supabase_functions`, `public`, `atlas_private`, `supabase_migrations.schema_migrations`) y un respaldo separado de datos ficticios (empresas demo DM1/DM2 y sus cuentas de prueba).
   - Exportar el inventario de los **12 buckets de Storage** (nombre, `public`, `file_size_limit`, `allowed_mime_types`) y sus objetos de prueba si existen.
   - Registrar hora de inicio `T0` y fecha/hora del punto de corte de los datos (RPO base).

2. **Restauración en entorno aislado**
   - Restaurar el esquema base en la instancia limpia y verificar las 84 tablas públicas con RLS activo (`relrowsecurity = true`) y las 26 filas de `supabase_migrations.schema_migrations` en el orden de la sección 2.
   - Si se parte del esquema base previo a la migración #3, aplicar los 24 archivos `.sql` de `database/` en orden estricto (#3 → #26). Comprobar que todos los bloques `do $guard$` pasan por la existencia de `20261218163513`.
   - **Antes de cargar filas**, ejecutar [tools/verify-restore.sql](../tools/verify-restore.sql). El historial dejó 33 tablas sin RLS en el destino vacío. Si el control falla, detener la importación, contrastar las políticas con el origen y habilitar RLS únicamente en las tablas afectadas del destino aislado. Repetir el control y comparar las políticas antes de continuar.
   - Restaurar los datos ficticios y recrear los 12 buckets (solo `images` y `avatars` con `public = true`; los 10 restantes con `public = false`).

3. **Verificación posterior a la restauración**
   - Ejecutar `database/phase1-checks.sql` (0 duplicados) y los 10 scripts transaccionales `*-verify.sql` (`phase1-verify.sql`, `phase1-chat-verify.sql`, `commercial-pages-verify.sql`, `warehouse-dashboard-verify.sql`, `activity-verify.sql`, `people-verify.sql`, `tenant-security-verify.sql`, `open-data-admin-verify.sql`, `user-settings-verify.sql`, `qr-controls-verify.sql`). Todos deben concluir en `ok` y revertir sus escrituras.
   - Compilar y apuntar una copia local aislada de la aplicación al entorno restaurado con `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`.
   - Ejecutar la [primera prueba de aceptación](INFORME_PRODUCCION.md#primera-prueba-de-aceptación) con DM1/DM2 (incluyendo descarga privada de PDF y subida/descarga de un adjunto en bucket privado).
   - Registrar `T1` (instancia restaurada, verificada y operativa) y calcular **RTO observado = T1 − T0** y **RPO observado = antigüedad del respaldo al corte**.

### Ensayo del 23 de diciembre de 2026

| Campo | Valor observado |
|---|---|
| Fecha y responsable | 23 de diciembre de 2026 · equipo ATLAS |
| Origen del respaldo (solo ATLASedu) | Atlas de ATLASedu · 84 tablas, 690 filas, 18.401 ms de exportación y 26 ms de verificación SHA-256 |
| Entorno aislado de destino | atlas-restore-test en ATLASedu, us-east-1, sin conexión de la aplicación |
| Migraciones verificadas (26/26) | Historial reproducido por versión. 84 tablas con RLS y políticas, contenido coincidente por tabla |
| Buckets verificados (2 públicos / 10 privados) | 12 configuraciones idénticas, incluidos límites y tipos MIME. No había objetos que restaurar |
| Diagnóstico `phase1-checks.sql` y diez scripts `*-verify.sql` en el destino | 11/11. Cero incidencias en cinco consultas de integridad, 38 entradas de triggers, 62 políticas y una función en ambos entornos |
| Prueba comercial DM1/DM2 con `ATOMIC_WRITES=true` | Verificaciones SQL correctas. Pendiente el recorrido de navegador en destino. Nueve identidades ficticias bloqueadas, sin sesiones ni contraseñas copiadas |
| RTO observado / objetivo acordado | Unos 221 s desde el inicio de reproducción SQL hasta comparar datos y diagnósticos, incluido trabajo manual. Excluye aprovisionamiento, acceso y recuperación del servicio. Objetivo de 4 h para el servicio completo |
| RPO observado / objetivo acordado | Sin diferencias en las 84 tablas al comparar el contenido. Exportación secuencial sin instantánea transaccional. Objetivo de 24 h. No se ha verificado la pérdida efectiva ante un incidente |
| Desviaciones detectadas | Se corrigió la omisión de company_settings en el respaldo. Se habilitó RLS en 33 tablas del destino antes de importar. Se retiraron INSERT, UPDATE y DELETE sobrantes de service_role sobre company_settings en destino. Coincidieron los permisos de tabla de anon, authenticated y service_role. Persisten las limitaciones de Auth y Storage indicadas |

## 5. Criterios de aceptación para cerrar las condiciones 2 y 4

- Las **dos excepciones vigentes** y los avisos de contraseñas y extensión están revisados y aceptados por escrito.
- Un ensayo completo de restauración aislada queda ejecutado con la plantilla anterior completada, `11/11` verificaciones SQL en verde y RTO/RPO dentro de los umbrales aprobados por Operaciones.
