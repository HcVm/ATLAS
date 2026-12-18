# ATLAS | Diagnóstico de rendimiento, uso y operación

Revisión del código en `6d8781d`. El inventario de app, components, hooks y lib comprende 478 archivos TypeScript y TSX, 144 páginas y 75 manejadores route.ts. De 74 páginas del panel fuera de documentation, 71 declaran ejecución en cliente. Esto orienta dónde medir el coste de JavaScript. Por sí solo no demuestra lentitud.

La revisión cubre la arquitectura transversal y profundiza en el recorrido comercial. No se ejecutó una sesión autenticada ni se consultaron datos de producción. No había archivos .env locales ni migraciones SQL versionadas con las que reproducir la base. Los tipos de Supabase describen estructuras y firmas, sin acreditar índices, restricciones, disparadores o políticas vigentes. Las cifras de consultas son deducciones del código. Las metas de tiempo son propuestas.

## Decisión recomendada

Priorizar la operación que empieza con una oportunidad de Perú Compras o un cliente privado y termina cuando se cobra y se conoce el margen. Aprovechar el CRM, las cotizaciones multiproducto, el Kanban, las series, los documentos y el seguimiento de cobros existentes. Para el piloto elegir una empresa, un equipo comercial, un responsable de despacho y otro de cobranza.

## 1. Corregir antes de ampliar

| Hallazgo y evidencia | Consecuencia posible | Cambio y prueba de aceptación |
|---|---|---|
| Ventas, Cotizaciones, Kanban y Cobranzas fijan 2026, ofrecen 2025 y marcan 2025 como solo lectura. Ver sales/page.tsx L187 y L845, quotations/page.tsx L234 y L683, sales/kanban/page.tsx L647 y L1255, collections/page.tsx L73 y L241 bajo app/(dashboard). | Al cambiar de año, una operación nueva puede quedar fuera de los filtros. Los cobros abiertos de ejercicios anteriores requieren cambiar de año. | Configurar ejercicios por empresa, separar fecha de venta de fecha de cobro y gobernar el cierre en servidor. Probar una venta de diciembre con abono en enero sin reabrir el ejercicio cerrado. Usar hora de Lima para los cortes de fecha y comprobar el tipo real de cada columna. |
| sales/page.tsx L329–351 cuenta como pendiente cualquier venta con fecha límite futura. | Puede incluir finalizadas y omitir atrasadas. | Acordar estados terminales y tratamiento de entregas parciales. Separar abiertas vencidas, para hoy, futuras y sin fecha. Probar también rechazadas y entregadas anticipadamente. Distinguir cantidad de pedidos y de entregas. |
| sales/kanban/page.tsx L947–990 y L1125–1168 actualiza entrega, crea cobranza al firmar la guía y escribe historial por separado. Hay errores que solo se registran en consola antes del mensaje de éxito. | Una guía firmada puede quedar fuera de la cartera. | Unificar arrastre y cambio manual en una operación transaccional con control de reintentos. Conciliar guías firmadas sin seguimiento y duplicados antes de migrar. Simular fallo de cobranza y doble clic. Debe existir una sola transición completa o quedar el estado previo. |
| components/sales/multi-product-sale-edit-form.tsx L277–299 y components/quotations/multi-product-quotation-edit-form.tsx L291–335 actualizan cabecera, eliminan líneas y las reinsertan. El alta de venta calcula el número leyendo el anterior en multi-product-sale-form.tsx L43–75. | Una interrupción puede dejar líneas incompletas. Dos altas pueden solicitar el mismo número. | Guardar cabecera y líneas en una transacción, mantener referencias y verificar versión al editar. Revisar las funciones existentes de numeración y garantizar unicidad por empresa y ejercicio. Probar dos altas simultáneas y una edición con una línea inválida. |
| warehouse/inventory/page.tsx L503–565 inserta movimiento, lee saldo, calcula en navegador, escribe y crea lotes. lib/lot-serial-generator.tsx L813–875 crea un lote y varias series por bloques. | Dos movimientos simultáneos pueden pisar el saldo. Un fallo puede dejar series incompletas. El mensaje de éxito confunde cantidad de lotes con unidades. | Verificar primero los disparadores existentes. Centralizar el ajuste atómico, validar disponibilidad y reconciliar kárdex, lotes y series. Con 10 unidades y dos salidas simultáneas de 7, aceptar solo una si no se permite stock negativo. Para una entrada de 20 mostrar un lote y 20 series cuando corresponda. |

## 2. Reducir esperas y tráfico

| Área | Evidencia | Intervención |
|---|---|---|
| Inicio de sesión | app/layout.tsx y app/(dashboard)/layout.tsx montan AuthProvider y ThemeProvider dos veces. lib/auth-context.tsx L250–319 inicializa sesión, perfil y suscripción por instancia. | Conservar una fuente de sesión y tema. Medir lecturas de perfil por carga. Entregar la primera vista autorizada desde servidor donde sea viable y cargar bloques secundarios por separado. |
| Chat global | lib/chat-context.tsx L641 carga conversaciones al iniciar. app/api/chat/conversations/route.ts L23–130 hace tres consultas iniciales y cuatro o cinco por conversación en la ruta normal. Con 20 serían 83–103 consultas internas, sin contar autenticación. | Cargar solo contador al inicio. Paginar conversaciones al abrir y obtener participantes, último mensaje y no leídos en consultas agrupadas. Evaluar chat_conversations_with_details. Verificar pertenencia, conversaciones eliminadas y mensajes propios. La cantidad de consultas por página debe ser constante. |
| Notificaciones | components/notifications/notification-badge.tsx L38 y L76 consulta cada 10 s y suma otro intervalo de 3 s al abrir. notification-dropdown.tsx L48–54 y L91 realiza cuatro lecturas cada 5 s. lib/notifications.ts L95 devuelve listas completas. | Con el menú abierto durante un minuto son unas 74 lecturas periódicas programadas por usuario, sin eventos ni carga inicial. Compartir contador con el asistente, usar una suscripción, cargar una página y agrupar conteos. Resincronizar al reconectar o recuperar foco. Probar pérdida de conexión y cambio de empresa. |
| Ventas y cotizaciones | sales/page.tsx L273–351 trae comprobantes, vuelve a consultar garantías y busca cada una con find. Hay otra consulta anual para estadísticas. quotations/page.tsx L288–373 trae las líneas y sus precios. | Enviar 25–50 resúmenes ordenados por fecha e ID, filtrar en servidor y abrir detalle bajo demanda. Consultar indicadores agregados con el mismo alcance. get_sales_stats figura solo con company_uuid en lib/database.types.ts L7321. Revisar año y vendedor antes de reutilizarla. Resolver enlaces a comprobantes por ID fuera de la página visible y exportar el conjunto filtrado completo. |
| Despachos | sales/kanban/page.tsx L763–820 solicita entregas con adjuntos, historial y documentos antes de filtrar ventas por empresa y año. | Filtrar desde el origen por ventas autorizadas. Traer tarjetas abiertas por columna y recuperar adjuntos e historial al abrirlas. Mantener contadores globales por estado. |
| Cobranzas y documentos | collections/page.tsx L95–135 y L342–419 obtiene el año y construye versiones móvil y escritorio del listado. documents/page.tsx L213–310 pagina con slice tras la descarga. | Buscar y paginar en origen. Evitar dos árboles extensos de filas. Conservar filtros y posición al volver. Verificar que una búsqueda encuentre elementos de páginas posteriores. |
| Productos | warehouse/products/page.tsx L129–165 encadena productos, marcas y categorías. warehouse/internal/products/page.tsx L221 ya usa range. | Reutilizar la paginación interna, consultar catálogos independientes en paralelo y almacenarlos por empresa hasta que cambien. Dar prioridad a búsqueda exacta por código de barras. |
| Datos Abiertos | open-data/page.tsx L77–113 hace tres consultas y un conteo por acuerdo. app/api/open-data/brand-rankings/route.ts L78–92 acumula hasta 50 000 registros en bloques de 1000. | Agrupar por acuerdo en la base y preparar resúmenes por periodo, categoría y marca al completar la importación. Mostrar fecha de corte, cobertura y filtros. Comparar el ranking con un conjunto superior al límite. Evitar mezclar importaciones parciales con la última versión completa. |
| Estadísticas | statistics/page.tsx L242–330 consulta varias fuentes en serie y toma los últimos 1000 movimientos de inventario. | Agregar en la base por periodo y empresa. Etiquetar las muestras si se mantienen. Contrastar totales con el kárdex de un periodo con más de 1000 movimientos. |
| PDF y recursos | quotations/page.tsx L77–83 importa siete generadores. lib/pdf-generator-entity-arm.ts importa jsPDF y html2canvas. next.config.mjs desactiva optimización de imágenes. | Medir el paquete inicial. Cargar la plantilla elegida al solicitar el documento, compartir estilos y probar visualmente por empresa. Redimensionar miniaturas de productos y noticias. Preservar originales para impresión. |

Antes de crear índices, inspeccionar planes y cardinalidad en un entorno representativo. Revisar los filtros por empresa, vendedor y fecha de venta, fecha de cotización, entrega por venta, mensajes por conversación y fecha, y notificaciones por usuario y lectura. Invalidar datos al cambiar de empresa, usuario o permisos.

## 3. Cómo debería sentirse el trabajo diario

**Un expediente por operación.** Buscar por RUC, entidad, OCAM, SIAF, cotización, venta, serie o guía. Mostrar responsable, fecha límite, saldo, bloqueo y siguiente acción. Debajo, una línea de tiempo de cotizaciones, pedidos, entregas, comprobantes, conformidades y cobros. Admitir varias entregas y pagos por pedido. Vincular los registros existentes mediante identificadores estables, con revisión manual de coincidencias ambiguas.

**Inicio por función.** El inicio actual destaca documentos, asistencia, actividad, noticias y eventos en dashboard/page.tsx L421–680. Mantener accesos útiles y priorizar las siguientes colas.

| Equipo | Lo primero que necesita ver | Acción directa |
|---|---|---|
| Comercial y Acuerdos Marco | Oportunidades relevantes, ofertas por vencer y cotizaciones sin respuesta | Cotizar con precios recientes, duplicar una versión o programar seguimiento |
| Jefatura | Excepciones de margen, descuentos y aprobaciones detenidas | Comparar versiones y aprobar o devolver con motivo |
| Logística y almacén | Pedidos comprometidos sin existencias suficientes, entregas de hoy y faltantes | Reservar, preparar, escanear serie y registrar entrega parcial |
| Cobranza y contabilidad | Saldo abierto de todos los años, documentación faltante y promesas vencidas | Registrar abono, adjuntar sustento o programar gestión |
| Gerencia | Margen real, cartera vencida, entregas fuera de plazo y causas de pérdida | Abrir las operaciones que explican cada cifra |
| RR. HH. y soporte | Incidencias de asistencia, solicitudes detenidas, tickets sin asignar y equipos pendientes de devolución | Resolver, asignar o escalar desde la bandeja |

**Menos pasos.** Mantener empresa, periodo y filtros visibles. Guardar vistas personales. En escritorio permitir búsqueda por teclado y acciones por fila. En móvil dar prioridad a escaneo, foto de guía y confirmación. Ofrecer alternativa al arrastre del Kanban, foco visible y estado en texto además del color. Conservar borradores por usuario y empresa tras errores. Mostrar qué falta para avanzar y quién puede resolverlo.

## 4. Funciones que aportarían valor al negocio

1. **Decidir qué cotizar.** Conectar rankings y alertas de marca con el CRM. Comparar la misma ficha, unidad, destino, antigüedad y volumen. Mostrar muestra y rango de precios. Registrar decisión y motivo de pérdida. Medir conversión por acuerdo, entidad y vendedor.
2. **Proteger el margen.** Aprovechar precios de proveedor, oferta, techo y comisión ya presentes en las líneas. Calcular contribución estimada con costos comparables, flete, instalación, comisiones y financiación del plazo de cobro. Evitar duplicar costos incluidos en el precio. Señalar datos faltantes y comparar con el costo real al cierre. Definir umbrales con gerencia.
3. **Prometer cantidades disponibles.** Distinguir stock físico, reservado, bloqueado y disponible. Liberar reservas por cancelación o vencimiento. Vincular faltantes a compra, proveedor y fecha prevista. Mostrar riesgo de incumplimiento antes de confirmar.
4. **Convertir entrega en cobro.** Configurar por tipo de cliente los hitos de guía, conformidad, factura y vencimiento. No confundir antigüedad del estado con mora. Mantener pagos parciales, saldo conciliado, compromiso y próxima acción. Separar cartera documentariamente bloqueada de deuda vencida. Ajustar las reglas con el área responsable.
5. **Cerrar el ciclo posventa.** Al escanear una serie, recuperar lote, cliente, entrega, carta de garantía y ticket. Trazar cambios, devoluciones y costo de atención por producto y proveedor.

## 5. Mantenimiento y validación

- La comprobación local con `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` informó dos TS1382 en app/(dashboard)/documentation/requests/manage-approvals/page.tsx L101 por signos mayor que en JSX. Corregir y repetir para descubrir cualquier diagnóstico posterior. next.config.mjs omite comprobaciones de tipos y lint durante build. Incorporar controles progresivos en integración continua. No se encontraron pruebas .test o .spec de TypeScript en los cuatro directorios inventariados.
- Centralizar capacidades por rol y departamento. El menú usa coincidencias parciales en components/layout/app-sidebar.tsx L521–542 y Ventas compara nombres exactos en sales/page.tsx L238. Verificar coherencia entre menú, acción y datos para administrador, supervisor y vendedor de dos empresas.
- Versionar esquema, políticas, vistas, funciones e índices junto con los cambios. Probar restauración y conciliación en una copia. Actualizar README y documentación para reflejar el alcance comercial y la autenticación real.
- Tareas comprueba migraciones desde el navegador en tasks/page.tsx L163–206 y vercel.json programa el mismo proceso. Consolidar la ejecución programada, hacerla repetible sin duplicar y registrar resultados. Revisar recordatorios de calendario con el navegador cerrado. En RR. HH. validar semana, empresa y zona horaria. En soporte y solicitudes medir tiempo en espera por responsable.

## 6. Orden de ejecución y medición

| Entrega | Responsable sugerido | Criterio para avanzar |
|---|---|---|
| 1. Línea base y exactitud | Desarrollo, operaciones y contabilidad | Resolver el error de sintaxis, acordar estados, verificar cambio de ejercicio y conciliar guías, cartera y existencias. Registrar tiempos antes de optimizar. |
| 2. Guardado fiable y carga inicial | Desarrollo y responsable de base de datos | Pasan pruebas simultáneas y de reintento. Una sesión por carga, sin consultas proporcionales al número de chats ni descargas periódicas de listas completas. |
| 3. Listados y análisis | Desarrollo y usuarios clave | Ventas, cotizaciones, entregas y cobranzas paginadas. Búsqueda, totales y exportaciones coinciden. Rankings con cobertura acreditada. |
| 4. Piloto de expediente y bandejas | Comercial, logística y cobranzas | Completar una operación con dos entregas y dos abonos sin reescribir datos. Comparar tiempo, errores y pasos frente al flujo anterior. |
| 5. Rentabilidad y planificación | Gerencia y compras | Validar margen estimado frente al real en pedidos cerrados. Usar los resultados para ajustar precios y reservas. |

Medir con los mismos datos, rol, dispositivo y red antes y después. Separar primera entrada de navegación posterior y móvil de escritorio. Aprovechar SpeedInsights ya integrado en app/layout.tsx y añadir eventos de lista utilizable, búsqueda completada, guardado confirmado y generación de PDF. Registrar duración, consultas, bytes y errores sin incluir nombres ni documentos. Comparar percentiles 50 y 95 y volumen de muestras.

Como metas iniciales de piloto, buscar una lista utilizable en menos de 2 s, resultados de búsqueda en menos de 500 ms y confirmación de guardado simple en menos de 1,5 s en el percentil 95 de la red habitual. Medir por separado carga de adjuntos. Para usabilidad, observar a usuarios localizar un pedido, cotizar cinco líneas, despachar parcialmente y conciliar un pago. Registrar tiempo, retrocesos y ayuda requerida. Acordar el objetivo de reducción después de la línea base.
