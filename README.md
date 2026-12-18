[![ATLAS · El recorrido de un documento, de un vistazo.](docs/readme/portada.svg)](https://hcvm-atlas-demo.vercel.app/login)

<div align="center">

**[▶ Entrar como invitado](https://hcvm-atlas-demo.vercel.app/login)** &nbsp; · &nbsp; [Arquitectura](docs/ARCHITECTURE.md) &nbsp; · &nbsp; [Portafolio de Héctor Vega](https://hvega-portfolio.vercel.app/)

Next.js · TypeScript · Supabase · Tailwind CSS

</div>

**¿En qué departamento quedó la solicitud de materiales?** En ATLAS puedes buscar el expediente por su código, identificar al responsable actual y reconstruir el recorrido del documento físico desde su ficha digital.

## Sigue el expediente AND-002

1. Pulsa **Entrar como invitado** en la demo. Explorarás el espacio de Andrea, supervisora.
2. Abre **Documentos** y busca `AND-002`. Revisa el estado, el departamento y los movimientos de la ficha.
3. En **Tareas diarias**, localiza *Conciliar la factura de suministros*. El código vincula el trabajo pendiente con la solicitud que lo originó.

[![Lista de documentos con estado, departamento y responsable](docs/readme/documentos.jpg)](https://hcvm-atlas-demo.vercel.app/login)

<details>
<summary><strong>Ver el tablero de tareas de recepción</strong></summary>

![Tablero de tareas de recepción con prioridades y avances](docs/readme/tareas.jpg)

</details>

## Del papel al historial

```mermaid
flowchart LR
    A[Registro] --> B[Ficha documental]
    B --> C[Código QR]
    C --> D[Consulta pública]
    B --> E[Traslado entre áreas]
    E --> F[Historial de movimientos]
```

El QR apunta a una URL con el identificador del documento. El enlace sigue siendo el mismo cuando el documento cambia de área. La ficha pública y el panel de gestión tienen rutas distintas.

| Para entender… | Empieza aquí |
| --- | --- |
| Cómo se construye el enlace del QR | [Generador de códigos](lib/qr-generator.ts) |
| Qué ve quien escanea el documento | [Consulta pública](app/public/document/%5Bid%5D/page.tsx) |
| Cómo se organiza el trabajo | [Listado documental](app/%28dashboard%29/documents/page.tsx) · [Tablero de tareas](app/%28dashboard%29/tasks/page.tsx) |
| Qué datos maneja el sistema | [Modelo de datos](docs/DATABASE_OVERVIEW.md) · [Tipos de Supabase](lib/database.types.ts) |

## Desarrollo local

La [demo de invitados](https://github.com/HcVm/ATLAS/tree/codex/portfolio-demo) contiene datos de ejemplo. Para trabajar en la aplicación principal necesitas Node.js 22, npm y una instancia de Supabase con el esquema de ATLAS y usuarios configurados.

<details>
<summary><strong>Instalar, configurar Supabase y comprobar un QR</strong></summary>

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

</details>

[Índice técnico](docs/INDEX.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Configuración y despliegue](docs/SETUP_AND_DEPLOY.md)

---

**[Héctor Vega](https://github.com/HcVm)** &nbsp; · &nbsp; [LinkedIn](https://www.linkedin.com/in/hvega96/) &nbsp; · &nbsp; [Volver a ATLAS ↗](https://hcvm-atlas-demo.vercel.app/login)
