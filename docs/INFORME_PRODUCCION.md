# ATLAS · Evaluación para producción

**Actualizado el 23 de diciembre de 2026 · HcVm/ATLAS · main**

**Decisión recomendada — Mantener el piloto interno con datos ficticios. Aplazar la operación con datos reales.** La aplicación compila y tiene una base funcional amplia. Faltan garantías sobre el aislamiento entre empresas en el ciclo comercial completo, la seguridad de la versión desplegable y la recuperación ante fallos. Un error en cualquiera de esos puntos podría afectar documentos, saldos o existencias. El porcentaje de pruebas aprobadas mide la suite actual y no permite estimar un porcentaje de preparación.

## 23 de diciembre de 2026 · Controles del piloto

**Publicación.** La protección de `main` exige el check `verify` de GitHub Actions incluso a administradores. Se impiden excepciones, borrado y pushes forzados. No se exige revisión adicional. GitHub aceptó el mismo commit `06e1062` tras pasar [en la rama de trabajo](https://github.com/HcVm/ATLAS/actions/runs/51379321801) y volvió a [verificarlo en main](https://github.com/HcVm/ATLAS/actions/runs/51383258469).

**Ventas.** El objetivo acordado es p95 ≤ 2.000 ms y cero errores con cinco usuarios simultáneos. En Atlas se abrieron cinco sesiones ficticias distintas (Ventas y Contabilidad de DM1 y DM2 más Jefatura de Ventas de DM1). Se efectuaron seis tandas de cinco llamadas HTTP a atlas_sales_page_v2, sin excluir la primera. Las 30 respuestas contenían las siete ventas de la empresa esperada. P95 y máximo de 1.003 ms. El objetivo se cumple con este volumen.

**Historial ampliado.** En atlas-restore-test se ejecutó [el ensayo SQL](../tools/sales-load-restore.sql) en una transacción revertida. Se añadieron temporalmente 1.200 ventas, 2.400 artículos y 1.200 entregas por empresa. Para cada perfil de Ventas se comprobaron cuatro consultas de 25 filas por página (1.207 ventas en total o 1.200 por búsqueda), entre 62 y 151 ms por consulta, y el acceso cruzado devolvió cero. Tras revertir quedaron las 16 ventas, 16 artículos y 16 entregas originales. Esta medición secuencial excluye el transporte HTTP y la concurrencia.

**Continuidad.** Se acordaron 4 h de recuperación y 24 h de pérdida máxima. Se verificó una primera copia desde el Programador de tareas. [El protocolo](MIGRACIONES_Y_RESTAURACION.md) detalla límites y comprobaciones pendientes. Continúa el piloto ficticio.

## 23 de diciembre de 2026 · GitHub Actions y alertas

En HcVm/ATLAS se habilitaron los flujos del propietario y se limitaron las acciones externas a `actions/checkout@v4` y `actions/setup-node@v4`. El token predeterminado mantiene acceso de lectura. En `faa2dab` se verificaron tres ejecuciones manuales sobre `main`.

| Ejecución | Resultado |
|---|---|
| [ATLAS Quality Gates #1](https://github.com/HcVm/ATLAS/actions/runs/51377810975) | `verify` pasó en 3 min 36 s, incluidas auditoría, lint, tipos, pruebas y compilación. |
| [ATLAS disponibilidad #1](https://github.com/HcVm/ATLAS/actions/runs/51377926075) | Fallo simulado. GitHub anotó `/login HTTP 503` y se comprobó la notificación en la bandeja de GitHub del usuario que ejecutó el flujo. |
| [ATLAS disponibilidad #2](https://github.com/HcVm/ATLAS/actions/runs/51378085349) | Con el simulacro desactivado pasaron las dos comprobaciones reales. |

El ensayo acredita la notificación dentro de GitHub. No se comprobó entrega por correo. El control de disponibilidad se programa a los 17 minutos de cada hora. GitHub advierte que las acciones v4 declaran Node 20 y el ejecutor las inicia con Node 24. Para actualizar las versiones hay que coordinar los dos YAML y la lista de acciones permitidas.

## Seguimiento del 23 de diciembre · Ventas, recuperación y alertas

Se aplicaron las migraciones 25 y 26 en Atlas. La primera reutiliza el plan por conexión con PL/pgSQL y SECURITY INVOKER. Retira una política permisiva de Ventas que solo cubría un subconjunto de las filas ya autorizadas por empresa. Se preservó la restricción de empresa y se compararon ventas, artículos, entregas y JSON para nueve perfiles ficticios sin diferencias. Se repitió la medición HTTP descrita abajo con las mismas siete ventas por empresa.

| Ventas, cinco solicitudes simultáneas | p95 anterior | p95 actual | Máximo actual | HTTP 200 |
|---|---:|---:|---:|---:|
| DM1 | 7.414 ms | 761 ms | 776 ms | 30/30 |
| DM2 | 6.496 ms | 764 ms | 888 ms | 30/30 |

Queda por validar la carga con más historial y acordar umbrales. La segunda migración permite respaldar company_settings. [Ensayo de restauración](MIGRACIONES_Y_RESTAURACION.md) con 26 migraciones, 84 tablas, 690 filas, 12 buckets vacíos y 11/11 controles SQL. El historial dejó 33 tablas sin RLS al reconstruir. Se corrigieron en destino antes de cargar datos. Ejecutar siempre el control de solo lectura tools/verify-restore.sql antes de importar.

El flujo ATLAS disponibilidad comprueba cada hora /login y /terms-and-conditions de atlas-edu con un límite de 15 s por página. Ambas respondieron HTTP 200. La opción manual simulate_failure produce un 503 simulado sin afectar al sitio. Se comprobó localmente el código de salida 1 y la anotación de error. Recepción en GitHub confirmada en el ensayo anterior. Los términos muestran el nombre previsto de la empresa en formación si falta la variable oficial. Correo y teléfono pendientes.

## Ventas bajo carga · 23 de diciembre de 2026

Se aplicó la [migración 24](../database/20261223153650_atlas_edu_sales_performance.sql) en ATLASedu. La función atlas_sales_page_v2 reutiliza la fila autorizada, enumera los campos que devuelve y agrega los artículos una vez por venta de la página. Conserva SECURITY INVOKER y las políticas RLS. No cambia la vista compartida. Ocho comparaciones antes y después en una transacción revertida devolvieron el mismo JSON para Ventas DM1 y DM2, incluida la consulta de la empresa ajena sin resultados. Suite local de 198 pruebas aprobada.

Prueba HTTP con sesiones ficticias de Ventas, año 2026, solo ventas propias, página 1, todas las etapas y búsqueda vacía. Por empresa se excluyó una lectura inicial y se midieron seis grupos sucesivos de cinco solicitudes. Cada respuesta devolvió las siete ventas esperadas. Percentil 95 por rango más cercano.

| Empresa | HTTP 200 | p95 | Máximo |
|---|---:|---:|---:|
| DM1 | 30/30 | 7.414 ms | 7.720 ms |
| DM2 | 30/30 | 6.496 ms | 6.619 ms |

No se reprodujo el error 57014 del día 21. **La latencia sigue abierta** y la muestra es pequeña. Medir el coste de las políticas que vuelven a consultar Ventas desde artículos y entregas, probar la equivalencia por rol antes de modificar permisos y repetir con historial representativo. GitHub continúa con cero ejecuciones y main sin protección en la consulta pública del día 23.

## Mitigaciones para Supabase Free, CSP de mapas/Storage y prueba de carga · 21 de diciembre de 2026

**Decisión de plan.** El proyecto permanece en **Supabase Free** (sin subir a Pro). Las capacidades que Supabase reserva a Pro+ (bloqueo de contraseñas filtradas y PITR) se mitigan mediante controles propios en aplicación y operación.

**Contraseñas filtradas (HIBP k-Anonymity gratuito).** Se añadió `checkPwnedPassword` y `LEAKED_PASSWORD_ERROR` en `lib/password-policy.ts`: envía únicamente el prefijo SHA-1 de 5 caracteres hex a `https://api.pwnedpasswords.com/range/<5hex>` con `Add-Padding: true`, timeout de `4 s` y degradación controlada (`checked: false`) si HIBP no responde. Se aplica en servidor en `POST /api/users` y en el nuevo `POST /api/profile/password` (consumido desde `app/(dashboard)/profile/page.tsx`). Validado en `tests/password-security.test.cjs` y en vivo contra HIBP (`Password123456789` → filtrada `22.879` veces; aleatoria de 24 bytes → limpia).

**Respaldo lógico y verificación en plan Free.** Se añadió `tools/atlas-backup.mjs` (`npm run backup:atlas` y `npm run backup:verify`, `/backups/` en `.gitignore` y guarda estricta `bvjzlwecejogzbsxwhhs`). Ensayo real sobre ATLASedu: **83 tablas, 683 filas, 12 buckets, 0 objetos**, `34,3 s` de exportación y `10 ms` de verificación SHA-256 con `0` discrepancias (copia temporal eliminada). Sigue pendiente el ensayo de reconstrucción completa desde cero en una segunda instancia Postgres vacía para medir RTO/RPO completos de restauración.

**Storage privado real, logotipo en PDF, Google Maps bajo CSP y términos legales.**
- `delivery-attachments` (privado): subida real de PDF por Ventas DM1, descarga firmada con bytes idénticos por Ventas DM1 y Contabilidad DM1, HTTP `400` en acceso anónimo directo, firma rechazada y `0` filas visibles para Ventas DM2; fila y objeto eliminados.
- PDF privado con logotipo real del bucket público `images` de ATLASedu: HTTP `200`, cabecera `%PDF-`, `325.422` bytes; `12/12` buckets confirmados vacíos tras la limpieza.
- Google Maps embebido (`RoutePlanner`, pestaña **Planificar Ruta** en `/quotations`): mapa renderizado (`.gm-style` `680,8 × 398,4 px`, `csp_test=true` `200 OK`) con **0 errores de CSP** en consola.
- `/terms-and-conditions`: contactos migrados a `NEXT_PUBLIC_LEGAL_ENTITY_NAME`, `NEXT_PUBLIC_PRIVACY_EMAIL` y `NEXT_PUBLIC_PRIVACY_PHONE`, eliminando `+1 (555) 123-4567` y `privacidad@atlas-erp.pe` del código; **0 errores de CSP**.

**Prueba de carga y techo actual en Supabase Free (Nano).** Medición sobre el artefacto compilado de producción (`NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`) y llamadas directas a ATLASedu:

| Endpoint / RPC | Concurrencia | Muestras | Error % | p50 | p95 | p99 |
|---|---:|---:|---:|---:|---:|---:|
| `GET /login` | 5 | 60 | 0% | 16,1 ms | 33,4 ms | 34,4 ms |
| `GET /login` | 15 | 60 | 0% | 46,1 ms | 82,6 ms | 85,9 ms |
| `GET /terms-and-conditions` | 5 | 60 | 0% | 15,1 ms | 23,9 ms | 24,3 ms |
| `GET /terms-and-conditions` | 15 | 60 | 0% | 41,1 ms | 44,3 ms | 45,9 ms |
| `GET /api/users` (DM1 auth) | 5 | 60 | 0% | 760,1 ms | 2.111,0 ms | 2.653,7 ms |
| `GET /api/deliveries` (DM1 auth) | 5 | 60 | 0% | 572,9 ms | 886,5 ms | 1.412,3 ms |
| `RPC atlas_quotations_page_v2` (DM1) | 5 | 30 | 0% | 598,9 ms | 820,8 ms | 830,8 ms |
| **`RPC atlas_sales_page_v2` (DM1)** | 5 | 30 | **96,67%** | 10.192,8 ms | 12.011,9 ms | 12.013,0 ms |
| `RPC atlas_quotations_page_v2` (DM1, tras saturación) | 10 | 30 | 96,67% | 12.009,2 ms | 12.014,5 ms | 12.014,8 ms |
| `RPC atlas_sales_page_v2` (DM1, tras saturación) | 10 | 30 | 100% | 12.003,8 ms | 12.017,8 ms | 12.018,4 ms |

**Medición inicial de carga en Free Nano (ver repetición del 23 arriba)** en reposo `atlas_sales_page_v2` responde en `394–573 ms` (`atlas_quotations_page_v2`: `244–255 ms`; `atlas_sales_page`: `420–486 ms`), pero a concurrencia `5` devuelve `29/30` HTTP `500` (`57014 canceling statement due to statement timeout`), saturando CPU del plan Free y degradando también las consultas posteriores. Causa probable: `join public.sales_with_items` con RLS invoker sumado a 233 avisos de re-evaluación RLS y 369 políticas permisivas múltiples. Requiere optimización SQL en ATLASedu antes de admitir concurrencia comercial simultánea.

El 21 de diciembre se añadió `workflow_dispatch`. El estado actualizado de Actions figura al inicio del informe.

**Ensayo real de reversión (rollback) en Vercel (`atlas-edu`).** Con `dpl_HsTVJ8us6xYrFH87MujH9iJE59qu` (`ff603f7`) en `READY` y `0` errores de runtime (`1 h`), se revirtió el tráfico real de `atlas-edu-smoky.vercel.app` hacia `dpl_3E4nu7X5j4qTEkfw6PSPNNWxdV3j` (`702ee57`) mediante `request_rollback` (confirmado por `get_alias` en `~2,4 s`) y se restauró a `dpl_HsTVJ8us6xYrFH87MujH9iJE59qu` con `request_promote` (confirmado en `~1,4 s`), manteniendo `0` errores de runtime posteriores.

## Política de contraseñas y validación comercial en navegador · 21 de diciembre de 2026

**Política de contraseñas.** El mínimo de contraseña en Auth de ATLASedu subió de `6` a `15` caracteres (verificado con una cuenta QA eliminada: `14` caracteres rechazados con `weak_password`, `15` aceptados). La aplicación unifica la regla en `lib/password-policy.ts` (`PASSWORD_HINT` y `passwordError`: entre `15` puntos de código y `72` bytes UTF-8, rechazando secuencias comunes o repetidas) en `/api/users` y `/profile`. Las contraseñas temporales pasan a `20` caracteres aleatorios (`lib/company-config.ts`, `app/actions/reset-password.ts`, `app/(dashboard)/users/page.tsx`) y se retiraron con HTTP `410` las rutas heredadas `/api/admin-create-user` y `/api/admin-register` (manteniendo `requireAdmin()`). El aviso de política de contraseña se comprobó visible en `/profile` (pestaña **Seguridad**). El bloqueo de contraseñas filtradas sigue dependiendo del plan Pro o superior en el entorno destino.

**Circuito comercial DM1/DM2 en navegador.** Con seis cuentas ficticias (`Ventas`, `Almacén`, `Contabilidad` de DM1 y DM2) y `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`, se recorrió el ciclo completo sobre el servidor local compilado contra ATLASedu: productos (`10`→`6`/`8`), cotizaciones simple y multilínea editadas y aprobadas (`COT-2026-DM1-0013/14`, `COT-2026-DM2-0013/14`), conversión a ventas con replay idempotente (`VEN-2026-DM1-0009/10`, `VEN-2026-DM2-0009/10`, importes `S/ 40` y `S/ 80`), salidas de inventario con replay, entregas a `signed_guide` con replay (`1` historial por venta), notas de cobranza con replay (`1` nota por venta) y estado `pagado`, y adjuntos con datos presentes (`ATLASQA21X58DM11/12/21/22.pdf`). La comprobación `/pilot?check` en navegador confirmó en ambas empresas `1` fila propia y `0` filas visibles para la empresa ajena en `delivery_attachments`, `collection_tracking` y `collection_notes`, así como HTTP `403` cruzado en `/api/generate-quotation-pdf` y `/api/create-validation`.

**QR, PDF, Excel, preferencias y CSP.** El QR público `/validate-quotation/7eecc481...` devolvió `200 OK` mostrando `COT-2026-DM1-0013`, `Atlas Demo Norte` y `S/ 40.00` sin exponer cliente, RUC del cliente ni autor. Se generaron PDF privados reales con `puppeteer-core` (`346.526` y `346.122` bytes en la pasada DM1 verificada) y se comprobó la ida y vuelta Excel con `lib/spreadsheet.ts`. En `/settings`, las cinco preferencias persistieron tras recargar y quedaron aisladas entre DM1 (`Inventario` apagado, `Ventas` encendido) y DM2 (`Inventario` encendido, `Ventas` encendido). Bajo la nueva CSP se abrieron `/profile`, `/quotations`, `/sales`, `/collections`, `/attendance` y `/validate-quotation/...` sin violaciones de CSP ni errores de JS (solo avisos locales por `/_vercel/*` ausentes fuera de Vercel). Queda pendiente revisar mapas embebidos, carga de archivos reales y documentos con logotipos externos bajo CSP.

**Limpieza y controles locales.** Se detuvo el servidor temporal, se retiraron `pilot.cjs`, `pilot.js` y `policy-check.cjs`, y se eliminaron los registros `ATLASQA21X58` y las filas QA de `user_settings`. DM1 y DM2 volvieron exactamente a **`198` unidades, `12` cotizaciones y `8` ventas por `S/ 2.928,00`**, con `0` residuos y `12/12` buckets vacíos. Controles finales: auditoría npm `0` críticos/altos/moderados (`2` bajos), `lint` `0` errores, `typecheck` `0`, **193/193 pruebas** y compilación **`182/182`** con `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`.

## Validación QR, cabeceras y tablas internas · 21 de diciembre de 2026

**Cotizaciones.** El emisor contrasta la empresa, la cotización y sus líneas con la sesión del usuario. El enlace contiene un código aleatorio de 32 bytes y dura 90 días desde la emisión. El plazo es una decisión operativa revisable y no alarga la oferta comercial. El resultado permite comparar número, emisor, importe y fecha registrados al emitir el QR. No prueba la integridad de todo el PDF. La página antigua que aceptaba datos de la URL ya no muestra resultados válidos.

**Productos y series.** Solo un QR de producto activo permite consultar la ficha y validar la serie de ese producto en su empresa. La serie viaja en el cuerpo de POST. No se exponen el coste, el stock, identificadores internos ni teléfonos de configuración. Los productos sin QR siguen sin tener ficha pública. El contrato anterior de consulta por serie sola queda retirado.

**Límites iniciales.** Por minuto se admiten 10 consultas de series y 30 por cada una de las otras consultas por origen. La emisión permite 30 por usuario. Se usa la [cabecera normalizada de Vercel](https://vercel.com/docs/headers/request-headers) y se comparte la cuota anónima si no está disponible. Los contadores son comunes a las instancias, sin IP en claro. Los excesos devuelven 429 y los fallos del contador bloquean la consulta. Revisar los umbrales con carga de prueba.

**Cabeceras.** Se activaron HSTS para producción, CSP, protección de referencia y permisos de navegador. Continúan la protección de marcos y de tipo MIME. La CSP permite scripts en línea para el arranque de Next y limita los orígenes externos de scripts. No permite evaluación dinámica en producción. Comprobar mapas, asistencia, PDF, recursos multimedia e integraciones en navegador antes de abrir el piloto.

**Supabase.** Con las [migraciones 22 y 23](MIGRACIONES_Y_RESTAURACION.md) no quedan avisos por tablas con RLS sin políticas. Se mantienen dos excepciones de funciones privilegiadas, la extensión vector y la protección de contraseñas filtradas desactivada. ATLASedu usa el plan Free. [Supabase requiere Pro o superior para el bloqueo de contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security). El perfil y la ruta de Usuarios aceptan desde seis caracteres en la aplicación. Revisar el mínimo y activar la protección en el destino antes de admitir credenciales reales.

## Preferencias y funciones de Supabase · 21 de diciembre de 2026

La [migración 21](../database/20261221225910_atlas_edu_user_settings.sql) se aplicó en ATLASedu. Cada usuario puede consultar y modificar únicamente sus preferencias, incluido el administrador. Se añadieron columnas para Inventario y Ventas. Configuración espera a que se cargue la sesión, guarda solo el campo modificado y comprueba la fila devuelta. Si la base rechaza el cambio, conserva el valor previo y muestra un error. El alcance es la persistencia de preferencias. La entrega de mensajes y alertas por cada canal requiere verificación independiente.

Se revisaron las cuatro funciones con privilegios del propietario. El asesor de Supabase confirma que ahora quedan dos accesibles a perfiles autenticados. `is_admin` evita recursión sobre perfiles y `generate_document_number` incrementa el contador sin conceder al cliente escritura directa. RR. HH. y Soporte ya consultan con permisos del invocador y sus políticas limitan las filas por empresa y ticket. Ninguna de las cuatro funciones admite acceso anónimo. Véase la [revisión de permisos](MIGRACIONES_Y_RESTAURACION.md).

Se probaron DM1 y DM2 con reversión, incluidos perfiles de la misma empresa, terceros, administrador, RR. HH., tickets cerrados y numeración documental. Se verificó el comportamiento del formulario mediante pruebas de React con respuestas simuladas. Queda repetir el recorrido autenticado en navegador, cambiar de cuenta y recargar. El piloto continúa hasta completar los demás controles de salida.

## Cierre de altas públicas y restricciones de acceso · 21 de diciembre de 2026

El registro está cerrado en el proyecto Atlas de ATLASedu. Se desactivó la opción de altas en Auth y se verificó `disable_signup=true` por HTTP. El alta administrativa se mantiene en `/api/users`. El servidor local de producción respondió 403 a `POST /api/register`, 404 a `/register` y 200 a `/login`. Las altas administrativas sin sesión respondieron 401.

**Datos Abiertos.** La importación de este catálogo compartido queda reservada a administradores. El servidor comprueba la sesión y el perfil antes de procesar archivos, lotes o URL. La ruta de compatibilidad de Blob mantiene acceso público al archivo publicado, por lo que solo se deben enviar catálogos públicos. El panel normal importa por lotes. No se publicó ningún archivo de prueba. La [migración 20](../database/20261221224332_atlas_edu_open_data_admin.sql) restringe también las escrituras directas en la tabla. Se verificaron lectura, inserción, edición y rechazo de borrado no autorizado con datos ficticios y reversión.

**Diagnóstico.** Las once páginas de instalación y pruebas usan `page.dev.tsx` y solo se reconocen en desarrollo. No aparecen en el manifiesto de producción y sus once URL devolvieron 404. La compilación generó 181 páginas. Repetir la comprobación en el despliegue de destino y verificar con una sesión administrativa la importación de un catálogo ficticio.

## Verificación independiente · 21 de diciembre de 2026 · main · 51013a7

**Salida aplazada.** Se confirmaron los cambios de `6db3c48` y `51013a7`. Esta sección actualiza la evaluación inicial y distingue las comprobaciones locales de las que necesitan un entorno de despliegue.

| Condición | Evidencia verificada | Para cerrarla |
|---|---|---|
| 1. Dependencias | Mermaid 13.0.0. Auditoría de producción sin avisos. Los 28 diagramas generaron SVG en ambos temas. | Mantener la auditoría en CI. |
| 2. Permisos y aislamiento | Avanzado (compatible con Supabase Free). 26 migraciones, 84 tablas con RLS (0 sin políticas), 2 excepciones `SECURITY DEFINER`, mínimo de `15` caracteres en Auth + **HIBP k-Anonymity** en `POST /api/users` y `POST /api/profile/password`, rutas heredadas retiradas (`410`). Aislamiento cruzado DM1↔DM2 verificado en navegador, Storage privado `delivery-attachments` y preferencias `/settings`. | Mantener monitoreo de HIBP si hay degradación temporal. |
| 3. Ciclo comercial | Verificado en ATLASedu con datos ficticios y `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`: ciclo completo + replays idempotentes, Storage privado real (`delivery-attachments`), QR público sin PII, PDF privado real con logotipo de `images` (`325.422` bytes), Excel `lib/spreadsheet.ts` y Google Maps (`RoutePlanner`) sin errores CSP. Baseline restaurado (`198` uds, `12` cot., `8` ventas, `S/ 2.928,00`) y `12/12` buckets vacíos. | Combinar la carga HTTP de cinco usuarios con el historial ampliado. |
| 4. Recuperación | Respaldo de 84 tablas y restauración aislada verificada por SQL en atlas-restore-test. | Ensayar acceso, archivos no vacíos y recorrido comercial. Medir recuperación integral frente a 4 h de RTO y 24 h de RPO. |
| 5. Publicación | Actions y protección de main activas, también para administradores. 203/203 pruebas locales, lint y tipos sin errores, build 183/183. | Exigir verify en cada nuevo candidato y planificar la actualización de las acciones v4. |
| 6. Operación | Benchmark ejecutado (`p95`: `/login` `82,6 ms`, `/terms-and-conditions` `44,3 ms`, `/api/deliveries` `886,5 ms`, `atlas_quotations_page_v2` `820,8 ms` a conc `5`). Ventas pasó de 29/30 errores a 60/60 respuestas correctas en dos tandas, con p95 final de hasta 764 ms. **Rollback real ensayado** en Vercel (`atlas-edu`): `~2,4 s` reversión / `~1,4 s` restauración, `0` errores de runtime. Contactos legales migrados a variables de entorno. | Comprobar la primera ejecución programada y configurar los contactos legales cuando estén disponibles. |

### Hallazgos adicionales y criterios de aceptación

- **Entorno y privacidad.** Validar en el destino las claves propias del entorno, la configuración de cron y Blob y las escrituras atómicas. Sustituir los contactos de ejemplo en términos y aprobar la retención de datos y respaldos.

## Seguimiento del P0 · 21 de diciembre de 2026

Los resultados de las secciones posteriores corresponden al diagnóstico inicial en `453c125`. Este primer avance mantiene la recomendación de piloto.

| Área | Resultado posterior | Pendiente |
|---|---|---|
| Dependencias | Next.js y eslint-config-next 15.5.31, `@vercel/blob` 3.0.1, `puppeteer` y `puppeteer-core` 26.3.0, `overrides` para `postcss` 8.5.35 y `cross-spawn` 7.1.2, y migración completa de `xlsx` a `fflate` + `lib/spreadsheet.ts` (14 archivos migrados, sin soporte para `.xls` antiguo). La auditoría npm de producción pasó de 70 avisos a 18 y ahora a **2 avisos: 0 críticos, 0 altos, 0 moderados y 2 bajos** (`mermaid`/`katex`). | Revisar si se requiere actualizar `mermaid` (cambio mayor) para los 2 avisos bajos restantes. |
| Permisos de servidor | Nuevo helper `lib/server-auth.ts`. Rutas y Server Actions endurecidas con `auth.getUser()` (sin `getSession()`), roles y aislamiento por empresa: `/api/rpc` deshabilitado (`401`/`403`), `/api/departments*`, `/api/users`, `/api/requests/approvers`, `/api/open-data/reset-acuerdo`, `/api/open-data/test-sync` (SSRF bloqueado), `/api/create-validation`, `/api/system-status`, `/api/diagnostics/protected-users`, `/api/chat/*`, crons acotados por empresa para `supervisor`, `/api/calendar*`, `/api/support/*`, `/api/news*`, `/api/webhooks/scrape-news`, `/api/open-data*`, `/api/brand-alerts*`, `/api/deliveries` (lista blanca de campos), `fixed-assets*`, `internal-products*`, `warranty-check`, `reset-password`, `internal-products` action y `gap-analysis/actions.ts`. | Completar prueba funcional autenticada en navegador con DM1/DM2 para validar cada flujo de extremo a extremo. |
| ATLASedu | [Migración 19](../database/20261221163010_atlas_edu_tenant_security.sql) aplicada. Los 101 avisos de rutas de búsqueda desaparecieron. De 31 funciones privilegiadas accesibles a usuarios autenticados quedan cuatro para políticas y numeración. Correspondencia de las 19 migraciones, justificación de las 4 excepciones `SECURITY DEFINER` y protocolo de restauración aislada documentados en [MIGRACIONES_Y_RESTAURACION.md](MIGRACIONES_Y_RESTAURACION.md). | Ejecutar el ensayo práctico de restauración aislada (con RTO/RPO observados) y revisar la extensión pública, las tres tablas con RLS sin políticas y la protección de contraseñas en consola. Sin migraciones nuevas en este bloque. |
| Empresas | Siete verificaciones SQL pasaron antes y después de aplicar el cambio. La [prueba de aislamiento](../database/tenant-security-verify.sql) valida ambos sentidos entre empresas ficticias y revierte sus escrituras. | Comprobar en navegador los perfiles operativos, el administrador global y el flujo de negocio completo. Las reglas de nuevos vínculos no reparan inconsistencias históricas. |
| PDF privado | Sesión y cotización comprobadas en servidor. HTTP 401 real sin sesión. Prueba local con navegador simulado para permisos y recursos permitidos. | Verificar el PDF autenticado y sus logotipos tras la actualización a `puppeteer-core` 26.3.0. Las imágenes de dominios externos quedan bloqueadas. |
| Calidad | **0 errores de ESLint** (corregidos los 129 errores: `lib/database.types.ts` en UTF-8 sin BOM, 2 `react/display-name` y 126 `react/no-unescaped-entities`), `JetBrains_Mono`/`DM_Sans` pasadas a fuentes variables en `app/layout.tsx` para compilación reproducible con Google Fonts v24, `ignoreDuringBuilds: false` e `ignoreBuildErrors: false` activos en `next.config.mjs`, flujo `.github/workflows/ci.yml` (Node 24: `audit`, `lint`, `typecheck`, `test`, `build` con `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`), TypeScript sin errores, compilación 193/193 en modo CI y **180/180 pruebas locales** (incluye `tests/release-gates.test.cjs`). Prueba negativa verificada: un error de tipos detiene `next build` con código `1`. | Siguen pendientes mediciones de carga, alertas operativas y ensayo práctico de recuperación (Condición 6). |

## Qué puede hacer el sistema

ATLAS reúne procesos de varias empresas en una aplicación Next.js con TypeScript. El panel y los formularios usan React. Las rutas de servidor, las acciones y las funciones de PostgreSQL reparten la lógica de negocio. Supabase aporta identidad, datos y archivos. El repositorio contiene 148 archivos de página, incluidos los de documentación, y 75 manejadores de API en TypeScript. Vercel ejecuta tres tareas programadas para tareas pendientes, calendario y asistencia.

| Área | Evidencia favorable | Qué falta demostrar |
|---|---|---|
| Comercial y cobranzas | Cotizaciones, conversión a venta, Kanban y expediente. La bitácora registra pruebas de notas simultáneas y conflictos de estado en Cobranzas. | Completar altas y ediciones simples y múltiples, comprobantes, PDF, garantías y cobro en ambas empresas. |
| Almacén y distribución | Lotes, series, movimientos, reservas, compras sugeridas y entregas. En una prueba previa con saldo 10 solo se aceptó una de dos salidas de 7. | Conciliar venta, movimiento y saldo ante reintentos. Revisar etiquetas y adjuntos por empresa. |
| Finanzas y dirección | Proyecciones, rentabilidad e inteligencia comercial con pruebas de cálculo. | Cuadrar importes y exportaciones con ejemplos conocidos, incluyendo cambio de ejercicio y permisos de consulta. |
| Personal y colaboración | Asistencia, RR. HH., documentos, tareas, chat y soporte. Hay pruebas parciales de archivos privados. | Verificar acceso restringido, cambios de departamento y recuperación de cuenta con perfiles ficticios. |
| Automatización | Hay pruebas de autorización y antecedentes de rechazos HTTP 401 en tareas protegidas. | Comprobar ejecución programada, reintento sin duplicados y aviso al responsable ante una ejecución fallida. |

## Evidencia recogida en esta revisión

| Comprobación | Resultado |
|---|---|
| Git y entorno | Árbol inicialmente limpio y sincronizado con origin/main. La referencia de desarrollo en next.config.mjs coincide con ATLASedu. |
| Node 26.13.1 · `node --test tests/*.test.cjs` | 157 aprobadas, 0 fallidas, 0 omitidas. Incluye simulaciones y PGlite en memoria. |
| `tsc --noEmit --incremental false` | Finalizó sin errores. |
| `npm run build` | Compilación local de producción con configuración de ATLASedu, 193/193 páginas generadas. No equivale a 193 flujos probados. |
| `npm run lint` | Falló antes de analizar el código por una referencia circular en la configuración de React. |
| Supabase · solo lectura | 18 migraciones registradas hasta `20261221160821_atlas_edu_collection_notes`. Asesor de salud sin hallazgos en la consulta. Seguridad y rendimiento tienen avisos. |

La [bitácora](../CONTEXTO.md) documenta 84 tablas públicas con seguridad por fila (RLS), pruebas de dos empresas ficticias y despliegue de pruebas en Vercel con protección de acceso. No se repitieron sesiones de navegador ni se verificaron las variables del despliegue. No se consultó la base operativa ni el fork empresarial. Esta revisión no incluye pruebas de intrusión, carga o restauración.

## Condiciones para autorizar datos reales

| Prioridad y responsable sugerido | Riesgo y evidencia | Criterio de cierre |
|---|---|---|
| 1 · Desarrollo | Next.js 15.2.8 está en el intervalo afectado por el [aviso de Vercel sobre enlaces en App Router](https://github.com/vercel/next.js/security/advisories/GHSA-v7pf-f7p7-pj9g). La exposición concreta depende del origen de los destinos de los enlaces. | Actualizar a una versión mantenida con los parches vigentes, revisar dependencias y repetir pruebas. El aviso citado identifica 15.5.31 como corrección en la serie 15. |
| 2 · Base de datos y seguridad | ATLASedu registra 31 avisos de funciones con privilegios del propietario ejecutables por usuarios autenticados y 101 de rutas de búsqueda modificables. No prueban por sí solos acceso indebido. | Revisar permisos y ámbito por empresa de las funciones, fijar rutas seguras y documentar excepciones. Demostrar que un perfil restringido no puede leer ni modificar datos ajenos. |
| 3 · Desarrollo y QA | [Las transacciones](FASE_1_ESTABILIDAD.md) cubren parte del flujo. La edición simple, archivos y acciones posteriores requieren controles propios. La opción de escrituras atómicas está activa localmente y se decide al compilar. | Confirmar la opción en el artefacto candidato. Ejecutar el recorrido descrito abajo con dos empresas y reconciliar cada resultado. |
| 4 · Plataforma | Hay 15 SQL fechados en database y phase1.sql. Los nombres de las dos migraciones iniciales no tienen equivalentes directos allí y varias marcas de tiempo difieren. Falta evidencia de reconstrucción desde cero. | Documentar el esquema inicial y la correspondencia entre versiones. Ensayar restauración de base y archivos en un entorno aislado, comprobar permisos y medir tiempo de recuperación y pérdida máxima de datos aceptable. |
| 5 · Desarrollo | [next.config.mjs](../next.config.mjs) permite compilar con errores de tipos y lint. Next 15 convive con eslint-config-next 16. No se encontraron flujos de GitHub Actions versionados. | Resolver la configuración de lint y exigir lint, tipos, pruebas y compilación en cada candidato. Verificar que un fallo impide publicar. |
| 6 · Operaciones | Faltan mediciones representativas y evidencia de alertas y reversión ensayadas. | Acordar concurrencia, latencia p95 y tasa de error admisibles. Medirlas con historial ficticio, simular un fallo y comprobar aviso, diagnóstico y vuelta a una versión compatible. |

**Otros avisos de ATLASedu.** Revisar protección contra contraseñas filtradas, una extensión en el esquema público y tres avisos de RLS sin políticas. En rendimiento destacan 369 avisos de políticas permisivas múltiples, 209 de evaluación de RLS, 66 de claves foráneas sin índice y 8 de índices duplicados. Son recuentos de avisos que pueden coincidir sobre un mismo objeto. Priorizar las consultas que resulten lentas bajo carga. Evitar eliminar índices basándose solo en su poco uso en una base de demostración. Véase la [guía de producción de Supabase](https://supabase.com/docs/guides/platform/going-into-prod).

## Primera prueba de aceptación

1. Preparar en DM1 y DM2 un producto con diez unidades y cuentas ficticias de Ventas, Almacén y Cobranzas. Registrar el saldo inicial.
2. Crear y editar una cotización simple y otra de varias líneas, aprobarlas y convertirlas a ventas. Verificar numeración, totales, PDF y empresa. Repetir un envío tras una respuesta interrumpida.
3. Registrar la salida de inventario y el cobro. Contrastar cantidades, deuda y notas con el expediente. Comprobar que cada efecto se registra una sola vez.
4. Cambiar de empresa y de perfil. Verificar que el usuario sin permiso no ve documentos, adjuntos ni importes ajenos y que los intentos rechazados dejan intactos los saldos.
5. Registrar versión, perfil, resultado esperado y observado. Retirar las muestras y comprobar los saldos finales. Si falla una condición, corregir y repetir antes de ampliar el piloto.

**Decisión de salida.** Cuando se cierren las seis condiciones, iniciar un despliegue limitado con responsables de negocio y soporte identificados. Detenerlo ante cualquier cruce entre empresas, duplicación de cobros o descuadre de inventario. Ampliar solo tras conciliar las primeras operaciones.
