# ATLAS · Gestión documental y operaciones

![Next.js 15](https://img.shields.io/badge/Next.js-15-24292f?logo=nextdotjs&logoColor=white) ![React 18](https://img.shields.io/badge/React-18-087EA4?logo=react&logoColor=white) ![TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white) ![Supabase PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL-16865a?logo=supabase&logoColor=white)

ATLAS conecta **expedientes físicos, movimientos entre áreas y tareas**. Una etiqueta QR identifica el expediente a lo largo de su recorrido. El equipo puede consultar quién lo tiene, qué ocurrió antes y qué trabajo queda pendiente. El panel también reúne ventas, almacén y recursos humanos.

[![ATLAS · El recorrido de un documento, de un vistazo.](docs/readme/portada.svg)](https://hcvm-atlas-demo.vercel.app/login)

**[▶ Entrar como invitado](https://hcvm-atlas-demo.vercel.app/login)** &nbsp; · &nbsp; [Arquitectura](docs/ARCHITECTURE.md) &nbsp; · &nbsp; [Portafolio de Héctor Vega](https://hvega-portfolio.vercel.app/)

[Arquitectura](#arquitectura) · [Inicio rápido](#inicio-rápido) · [Comprobación](#comprobación) · [Recorrido visual](#recorrido-visual)

## Arquitectura

**[Abrir el diagrama interactivo de ATLAS ↗](https://hcvm.github.io/MCONTROL/atlas/)** · [Descargar HTML](https://github.com/HcVm/ATLAS/raw/main/diagrams/index.html) · [Fuente JSON](diagrams/architecture.json)

<a href="https://hcvm.github.io/MCONTROL/atlas/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/dark.png">
    <img src="diagrams/light.png" alt="ATLAS · Trazabilidad de expedientes. Abrir el diagrama interactivo.">
  </picture>
</a>

Elige un recorrido en la barra superior o selecciona un componente para ver sus conexiones y abrir su código en GitHub.

- **Escanear QR** · El QR conserva la dirección de la ficha aunque el expediente cambie de área.
- **Seguir traslados** · Los movimientos del expediente se consultan en el panel interno.
- **Consultar adjuntos** · La ficha consulta los metadatos, solicita enlaces firmados y registra las descargas.

Para explorar el mapa sin conexión, descarga el HTML y ábrelo en el navegador. Los enlaces al código requieren conexión. Las explicaciones están en español y los controles del visor en inglés.

### Dos formas de consultar un expediente

**Qué cambia al trasladar un documento.** El [generador de QR](lib/qr-generator.ts) codifica la dirección `/public/document/{id}`. La etiqueta conserva el identificador mientras el [módulo de movimientos](app/%28dashboard%29/movements/page.tsx) consulta la tabla `document_movements`. Así se puede reconstruir el recorrido sin imprimir una etiqueta en cada traslado.

**Qué cambia al mover la aplicación de dominio.** El QR impreso conserva la URL original. Antes de imprimir un lote, configura `NEXT_PUBLIC_SITE_URL` y prueba una etiqueta desde un teléfono. Si migras el servicio, conserva una redirección desde el dominio anterior para que las etiquetas sigan funcionando.

### Mapa del repositorio

```text
ATLAS/
├── app/
│   ├── (dashboard)/         Panel interno por áreas
│   │   ├── documents/       Expedientes y responsables
│   │   ├── movements/       Traslados e historial
│   │   ├── tasks/           Seguimiento del trabajo diario
│   │   └── supervision/     Supervisión de actividades
│   ├── public/document/     Ficha accesible desde el QR
│   └── api/                 Rutas de servidor e integraciones
├── components/              Interfaz compartida
├── lib/                     Clientes Supabase, tipos y generación de QR
└── docs/                    Arquitectura, datos y despliegue
```

| Área | Puntos de entrada |
| --- | --- |
| Gestión documental | [Expedientes](app/%28dashboard%29/documents/page.tsx) · [Consulta pública](app/public/document/%5Bid%5D/page.tsx) · [Tareas](app/%28dashboard%29/tasks/page.tsx) |
| Operaciones | [Cotizaciones](app/%28dashboard%29/quotations) · [Ventas](app/%28dashboard%29/sales) · [Almacén](app/%28dashboard%29/warehouse) |
| Personal | [Recursos humanos](app/%28dashboard%29/hr) · [Asistencia](app/%28dashboard%29/attendance) |
| Persistencia | [Modelo de datos](docs/DATABASE_OVERVIEW.md) · [Tipos de Supabase](lib/database.types.ts) · [Cliente del servidor](lib/supabase-server.ts) |

## Inicio rápido

La [demo de invitados](https://github.com/HcVm/ATLAS/tree/codex/portfolio-demo) contiene datos de ejemplo. Para trabajar en la aplicación principal necesitas Node.js 22, npm y una instancia de Supabase con el esquema de ATLAS y usuarios configurados.

```bash
git clone https://github.com/HcVm/ATLAS.git
cd ATLAS
npm install
```

Crea `.env.local` en la raíz y completa las credenciales de desarrollo.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Usa la clave de servicio exclusivamente en el servidor. El repositorio incluye tipos de la base, pero la instalación de npm no crea las tablas ni las políticas de acceso.

```bash
npm run dev
```

Abre [localhost:3000](http://localhost:3000). Si pruebas el QR desde un teléfono, configura `NEXT_PUBLIC_SITE_URL` con una dirección de desarrollo accesible desde ese dispositivo **antes** de generar el código.

## Comprobación

En una instancia de pruebas, registra un expediente ficticio y abre su QR en una ventana privada. Trasládalo a otra área y vuelve a escanear la misma etiqueta. Comprueba que la ficha corresponde al mismo documento, que el historial interno refleja el traslado y que la vista pública solo muestra los campos previstos.

[Índice técnico](docs/INDEX.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Especificaciones por módulo](docs/MODULE_TECHNICAL_SPECS.md) · [Configuración y despliegue](docs/SETUP_AND_DEPLOY.md)

## Recorrido visual

### Sigue el expediente AND-002

1. Pulsa **Entrar como invitado** en la demo. Explorarás el espacio de Andrea, supervisora.
2. Abre **Documentos** y busca `AND-002`. Revisa el estado, el departamento y los movimientos de la ficha.
3. En **Tareas diarias**, localiza *Conciliar la factura de suministros*. El código vincula el trabajo pendiente con la solicitud que lo originó.

[![Lista de documentos con estado, departamento y responsable](docs/readme/documentos.jpg)](https://hcvm-atlas-demo.vercel.app/login)

<details>
<summary><strong>Ver el tablero de tareas de recepción</strong></summary>

![Tablero de tareas de recepción con prioridades y avances](docs/readme/tareas.jpg)

</details>

---

**[Héctor Vega](https://github.com/HcVm)** &nbsp; · &nbsp; [LinkedIn](https://www.linkedin.com/in/hvega96/) &nbsp; · &nbsp; [Volver a ATLAS ↗](https://hcvm-atlas-demo.vercel.app/login)
