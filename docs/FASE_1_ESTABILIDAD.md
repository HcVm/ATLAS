# Fase 1 de estabilidad

## Validación en ATLASedu

El 18 de diciembre de 2026 se aplicaron las migraciones registradas en [CONTEXTO.md](../CONTEXTO.md). Los dos equipos comparten la misma base de pruebas. No repetir las migraciones al cambiar de equipo.

- Con Node.js 24 o posterior, ejecutar `npm install --prefix tests --no-package-lock` y `npm --prefix tests test`.
- En el editor SQL de ATLASedu ejecutar el archivo completo [phase1-verify.sql](../database/phase1-verify.sql), incluido el `rollback`. Requiere los ocho perfiles ficticios y los productos y documentos de ejemplo. Comprueba las políticas con el rol `authenticated` y revierte todas las operaciones.
- El cliente local puede probar las transacciones con `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`. Dos sesiones autenticadas lanzaron solicitudes en paralelo. Se confirmaron dos ventas y dos cotizaciones con números distintos y líneas completas. Repetir los mismos identificadores no duplicó documentos. Con saldo 10 se confirmó una salida de 7, se rechazó la otra y quedaron 3 unidades. Se retiraron únicamente los datos de esta prueba.
- [Prueba de chat y supervisor](../database/phase1-chat-verify.sql) simula permisos dentro de una transacción y revierte los cambios. Verifica que un tercero no lea el mensaje. Los reintentos de archivos se comprueban con fallos simulados en [attachments.test.cjs](../tests/attachments.test.cjs). Falta repetir ambos recorridos visualmente en el navegador.
- El SQL exige la marca de la copia de desarrollo. Verificar también la referencia del proyecto. La marca se podría duplicar en otra copia de la base.

## Cambios disponibles sin migrar la base

- Ventas, Cotizaciones, Kanban y Cobranzas usan el año de Lima. Se conserva el cierre histórico de 2025. El paso a enero no cierra automáticamente 2026 ni los años posteriores. Las altas se ofrecen en el ejercicio actual.
- El filtro «Abiertas de todos los años» de Cobranzas excluye las pagadas y respeta la lectura de ejercicios cerrados. Desde la fase 2 usa la consulta paginada de ATLASedu con el año de Lima.
- «Entregas pendientes» cuenta ventas con al menos una entrega abierta. Excluye ventas rechazadas. Una venta sin entregas cuenta como pendiente salvo que esté firmada. Confirmar esta convención con Operaciones.
- El Kanban comparte la lógica de arrastre y cambio manual. Si falla la cobranza o el historial se avisa y se recarga el tablero. En el modo anterior las escrituras siguen siendo independientes.
- Los formularios de alta dejan de proponer el número 0001 si falla la lectura del correlativo. Tras un fallo de adjuntos, el diálogo de inventario reintenta solo los archivos pendientes mientras siga abierto.

## Activación de transacciones

El valor por defecto de `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES` es desactivado. La variable se incorpora al compilar Next.js. La migración se mantiene en database porque el repositorio excluye supabase del control de versiones.

1. Restaurar una copia aislada con las políticas, permisos, restricciones y disparadores de la base de destino. Ejecutar [las comprobaciones de lectura](../database/phase1-checks.sql). Resolver duplicados con el responsable de cada área antes de crear los índices. Conciliar guías sin cobranza y saldos anómalos. La migración no corrige registros históricos.
2. Comprobar que cada entrega admite un único seguimiento, que las funciones de lotes aceptan fecha y código, y que los disparadores no duplican movimientos, series, historial o cobros. Confirmar que los permisos de edición permiten sustituir todas las líneas y que ningún registro externo necesita conservar sus identificadores. Verificar que los vendedores pueden obtener el máximo correlativo de su empresa bajo las políticas vigentes. Si solo ven su propia numeración, el índice evita duplicados pero un alta puede fallar.
3. Aplicar [la migración](../database/phase1.sql) en la copia. Los índices pueden bloquear escrituras mientras se construyen. La migración usa una transacción y limita la espera por bloqueos a cinco segundos. Probar primero el cliente sin activar la variable.
4. Compilar la aplicación de prueba con `NEXT_PUBLIC_ATLAS_ATOMIC_WRITES=true`. Validar en dos sesiones y empresas distintas con roles de vendedor, almacén, supervisor y administrador. Las funciones utilizan los permisos del invocador. La interfaz de usuario por sí sola no garantiza el aislamiento.
5. Probar dos altas simultáneas, edición obsoleta, fallo de una línea, dos salidas de 7 con saldo 10, carga de archivos interrumpida, firma repetida y cambio de diciembre a enero. Comparar cabeceras, líneas, stock, series y cartera con el estado esperado. Repetir las comprobaciones de lectura.
6. Tras validar, desplegar en el mismo orden en la base de destino, con respaldo verificado y ventana de mantenimiento. Evitar sesiones antiguas durante el cambio. Para volver al cliente anterior, desactivar la variable y recompilar. Esto conserva las funciones, los índices y los datos confirmados. Revisar por separado los índices si el problema está en las restricciones.

Las transacciones cubren las altas y ediciones de los formularios multiproducto, el cambio de estado desde el Kanban y el alta de movimientos de inventario comercial. La edición simple de venta, los avisos, los archivos de Storage y las aprobaciones posteriores permanecen fuera de esas transacciones. Los identificadores de reintento duran mientras se mantiene abierto el formulario. Ante una respuesta incierta, comprobar el registro antes de abrir otro formulario.

## Pruebas locales

Con Node 24 y las dependencias de la aplicación instaladas, ejecutar desde la raíz

```powershell
npm --prefix tests install --ignore-scripts
npm --prefix tests test
node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false
```

Las pruebas usan PGlite en memoria con columnas derivadas de lib/database.types.ts. Simulan la sesión, los tipos SQL y el generador de lotes. Comprueban reintentos consecutivos y reversión ante fallos. Las políticas reales y la concurrencia entre conexiones requieren el entorno de prueba descrito arriba.
