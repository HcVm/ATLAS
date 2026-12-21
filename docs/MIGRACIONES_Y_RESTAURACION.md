# ATLASedu · Trazabilidad de migraciones, excepciones de seguridad y protocolo de restauración

Este documento respalda las **condiciones 2 y 4** del [informe de evaluación para producción](INFORME_PRODUCCION.md). Aplica exclusivamente al proyecto de pruebas **ATLASedu** (`bvjzlwecejogzbsxwhhs`). No debe utilizarse para modificar ni consultar la base operativa original ni el fork empresarial.

## 1. Esquema base y marca de entorno

| # | Registro en ATLASedu | Origen y contenido |
|---|---|---|
| 1 | Esquema base clonado (solo metadatos) | Recreación estructural de metadatos de origen sin datos reales: **84 tablas públicas con RLS activo**, **14 vistas**, **106 funciones**, **54 triggers**, **352 índices**, **335 restricciones** y **12 buckets de Storage sin archivos** (tras el endurecimiento de Storage: 2 públicos `images` y `avatars`, y 10 privados). Las extensiones/esquemas de webhooks (`pg_net`, `net`, `supabase_functions`) se omitieron deliberadamente en desarrollo para impedir conexiones externas. |
| 2 | `20261218163513` · `atlas_demo_policy_compatibility` | Políticas de compatibilidad del entorno demo. Actúa como **marca de seguridad**: todos los scripts SQL de `database/` incluyen un bloque `do $guard$` que aborta si no existe esta migración en `supabase_migrations.schema_migrations` (evitando ejecuciones accidentales fuera de ATLASedu). |

> **Nota sobre reconstrucción desde cero:** Los dos registros iniciales anteriores no tienen un archivo `.sql` equivalente en `database/`. Para reconstruir una instancia aislada desde cero es necesario restaurar el volcado de esquema base (ver sección 4) junto con la tabla `supabase_migrations.schema_migrations` o crear la marca antes de reproducir las migraciones #3 a #19.

## 2. Correspondencia completa de las 19 migraciones de ATLASedu

Las 17 migraciones posteriores (#3 a #19) sí están versionadas en `database/`. En las primeras ocho (#3 a #10), la marca de tiempo registrada en `supabase_migrations.schema_migrations` difiere del nombre del archivo local; de la #11 a la #19 coinciden exactamente.

| # | Versión remota (`schema_migrations`) | Nombre remoto | Archivo local en `database/` | Alcance resumido |
|---|---|---|---|---|
| 1 | *(esquema base)* | *(estructura clonada sin datos)* | — *(respaldo de esquema base)* | 84 tablas públicas, vistas, funciones, triggers, índices y restricciones. |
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

### Scripts de verificación SQL (no alteran estado permanente)

Los ocho archivos siguientes en `database/` son de solo lectura (`begin read only`) o ejecutan comprobaciones transaccionales que finalizan en `rollback`. Incluyen la guarda de entorno ATLASedu (excepto `phase1-checks.sql` que es solo lectura).

| Archivo | Propósito |
|---|---|
| [`phase1-checks.sql`](../database/phase1-checks.sql) | Solo lectura: detecta duplicados de numeración comercial y de `collection_tracking` antes/después de migrar. |
| [`phase1-verify.sql`](../database/phase1-verify.sql) | Con `rollback`: valida ventas, cotizaciones, lotes, series, stock, firma y cobros con ocho perfiles ficticios. |
| [`phase1-chat-verify.sql`](../database/phase1-chat-verify.sql) | Con `rollback`: verifica aislamiento de mensajes de chat frente a terceros y supervisores. |
| [`commercial-pages-verify.sql`](../database/commercial-pages-verify.sql) | Con `rollback`: compara 32 verificaciones de permisos e indicadores de Ventas y Cotizaciones. |
| [`warehouse-dashboard-verify.sql`](../database/warehouse-dashboard-verify.sql) | Con `rollback`: verifica lecturas de Almacén y Dashboard para ocho perfiles ficticios. |
| [`activity-verify.sql`](../database/activity-verify.sql) | Con `rollback`: comprueba funciones de lectura de Documentos, Asistencia, Notificaciones y Chat. |
| [`people-verify.sql`](../database/people-verify.sql) | Con `rollback`: valida funciones de lectura de RR. HH., Personal, Departamentos y Usuarios. |
| [`tenant-security-verify.sql`](../database/tenant-security-verify.sql) | Con `rollback`: verifica permisos de las 4 excepciones `SECURITY DEFINER` y aislamiento bidireccional DM1/DM2 en `sales`, `quotations`, `products`, `profiles` y `generate_document_number`. |

## 3. Auditoría de las 4 excepciones `SECURITY DEFINER` en `public`

La migración [`20261221163010_atlas_edu_tenant_security.sql`](../database/20261221163010_atlas_edu_tenant_security.sql) fijó `search_path = pg_catalog, public, extensions, pg_temp` en todas las funciones propias de `public` que no lo tenían (eliminando los 101 avisos de rutas mutables) y revocó `EXECUTE` para `public`, `anon` y `authenticated` en **27 de las 31 funciones `SECURITY DEFINER`**.

En el esquema expuesto `public` permanecen únicamente **4 excepciones justificadas**, todas inaccesibles para `anon` y verificadas por `tenant-security-verify.sql`:

| Función en `public` | Justificación | Controles activos |
|---|---|---|
| `public.is_admin(uuid)` | Utilizada por políticas RLS restrictivas para comprobar si la sesión pertenece a un administrador global sin recursión sobre `profiles`. | `search_path=''`; solo devuelve `true` si `user_id = auth.uid()` o `auth.role() = 'service_role'` (impide enumerar roles de terceros). |
| `public.is_hr_admin_or_manager()` | Auxiliar de políticas RLS del módulo de RR. HH. sobre la sesión autenticada actual. | `search_path` fijo; sin parámetros de entrada arbitrarios; sin acceso `anon`. |
| `public.is_ticket_closed(uuid)` | Auxiliar de políticas RLS en comentarios/adjuntos de Soporte para impedir modificaciones sobre tickets cerrados. | `search_path=''`; exige `public.is_admin(auth.uid())`, `t.company_id = atlas_private.my_company()` o `auth.role() = 'service_role'` (impide sondear tickets de otra empresa). |
| `public.generate_document_number(uuid,uuid,uuid)` | Necesaria para incrementar de forma atómica el contador de `document_number_sequences` en Documentos sin exponer escritura directa masiva sobre la secuencia. | `search_path=''`; exige `auth.uid() is not null`, `p_user_id = auth.uid()`, pertenencia del usuario a `p_company_id` (o admin) y coherencia `departments.company_id = companies.id`. |

Adicionalmente, el esquema **no expuesto** `atlas_private` contiene dos funciones auxiliares:
- `atlas_private.my_company()`: `security definer`, `search_path=''`, `EXECUTE` solo para `authenticated`, resuelve el `company_id` de `auth.uid()` sin recursión en las políticas de `profiles`.
- `atlas_private.validate_commercial_links()`: trigger `security definer`, `search_path=''`, sin permiso `EXECUTE` para `public`, `anon` ni `authenticated`; impide cruzar `product_id`, `quotation_id`, `sale_id` o `delivery_id` entre empresas distintas incluso para administradores globales.

### Tres revisiones pendientes en consola/CLI de Supabase

Estos puntos no requieren cambio de código previo pero deben verificarse directamente en el panel o CLI de Supabase antes de habilitar datos reales:
1. **Protección contra contraseñas filtradas** en Auth (HaveIBeenPwned / Password Security).
2. **Extensión ubicada en `public`** frente al esquema recomendado `extensions` (evaluar impacto en índices/operadores antes de mover).
3. **Tres tablas con RLS activo sin políticas**: confirmar si son tablas internas accedidas exclusivamente por `service_role`/triggers (denegación total por defecto, comportamiento deseado) o si algún módulo necesita política explícita.

## 4. Protocolo de ensayo de restauración aislada

Ejecutar en un **proyecto o instancia PostgreSQL + Storage vacía y aislada** (nunca sobre la base operativa ni sobrescribiendo ATLASedu).

1. **Preparación del respaldo origen (ATLASedu)**
   - Obtener un volcado lógico de esquema (roles/extensiones base excluyendo `pg_net`/`net`/`supabase_functions`, `public`, `atlas_private`, `supabase_migrations.schema_migrations`) y un respaldo separado de datos ficticios (empresas demo DM1/DM2 y sus cuentas de prueba).
   - Exportar el inventario de los **12 buckets de Storage** (nombre, `public`, `file_size_limit`, `allowed_mime_types`) y sus objetos de prueba si existen.
   - Registrar hora de inicio `T0` y fecha/hora del punto de corte de los datos (RPO base).

2. **Restauración en entorno aislado**
   - Restaurar el esquema base en la instancia limpia y verificar las 84 tablas públicas con RLS activo (`relrowsecurity = true`) y las 19 filas de `supabase_migrations.schema_migrations` en el orden de la sección 2.
   - Si se parte del esquema base previo a la migración #3, aplicar los 17 archivos `.sql` de `database/` en orden estricto (#3 → #19). Comprobar que todos los bloques `do $guard$` pasan por la existencia de `20261218163513`.
   - Restaurar los datos ficticios y recrear los 12 buckets (solo `images` y `avatars` con `public = true`; los 10 restantes con `public = false`).

3. **Verificación posterior a la restauración**
   - Ejecutar `database/phase1-checks.sql` (0 duplicados) y los 7 scripts transaccionales `*-verify.sql` (`phase1-verify.sql`, `phase1-chat-verify.sql`, `commercial-pages-verify.sql`, `warehouse-dashboard-verify.sql`, `activity-verify.sql`, `people-verify.sql`, `tenant-security-verify.sql`). Todos deben concluir en `ok` y revertir sus escrituras.
   - Compilar y apuntar una copia local aislada de la aplicación al entorno restaurado con `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`.
   - Ejecutar la [primera prueba de aceptación](INFORME_PRODUCCION.md#primera-prueba-de-aceptación) con DM1/DM2 (incluyendo descarga privada de PDF y subida/descarga de un adjunto en bucket privado).
   - Registrar `T1` (instancia restaurada, verificada y operativa) y calcular **RTO observado = T1 − T0** y **RPO observado = antigüedad del respaldo al corte**.

### Plantilla de registro del ensayo

| Campo | Valor observado |
|---|---|
| Fecha y responsable | *(pendiente)* |
| Origen del respaldo (solo ATLASedu) | *(pendiente)* |
| Entorno aislado de destino | *(pendiente)* |
| Migraciones verificadas (19/19) | *(pendiente)* |
| Buckets verificados (2 públicos / 10 privados) | *(pendiente)* |
| Scripts `*-verify.sql` (8/8) | *(pendiente)* |
| Prueba comercial DM1/DM2 con `ATOMIC_WRITES=true` | *(pendiente)* |
| RTO observado / objetivo acordado | *(pendiente)* |
| RPO observado / objetivo acordado | *(pendiente)* |
| Desviaciones detectadas | *(pendiente)* |

## 5. Criterios de aceptación para cerrar las condiciones 2 y 4

- Las **4 excepciones `SECURITY DEFINER`** y los 3 avisos de consola/extensión/tablas sin políticas están revisados y aceptados por escrito.
- Un ensayo completo de restauración aislada queda ejecutado con la plantilla anterior completada, `8/8` verificaciones SQL en verde y RTO/RPO dentro de los umbrales aprobados por Operaciones.
