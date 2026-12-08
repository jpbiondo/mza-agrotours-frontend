<p align="center">
  <img src="docs/assets/readme-logo.svg" width="420" alt="Mendoza AgroTours — Front">
</p>

# Mendoza AgroTours — Frontend

Plataforma de agroturismo de Mendoza. Conecta a visitantes que quieren conocer fincas, bodegas y establecimientos productivos con los productores que los abren al público.

Este repo es la aplicación web. El backend (Spring) vive en un repo aparte, `mza-agrotours-backend`.

## De qué trata

La app tiene tres espacios, cada uno con su propio layout y control de acceso:

| Espacio | Ruta | Para quién | Qué se hace |
|---|---|---|---|
| **Sitio** | `/` | Visitantes | Explorar actividades y establecimientos, reservar y pagar con Mercado Pago, ver sus reservas, recetas y cultivos, reportar incidencias |
| **Panel** | `/panel` | Productores | Gestionar sus establecimientos: actividades y disponibilidad, reservas, reembolsos, chats con visitantes, estadísticas, productores y roles del equipo |
| **Admin** | `/admin` | Administradores | Aprobar solicitudes de establecimientos, gestionar cultivos, recetas, FAQ, parámetros, roles, deudas e incidencias |

Los permisos de productor son **por establecimiento**: un mismo usuario puede tener roles distintos en cada finca, y el panel tiene un selector para cambiar de una a otra.

## Stack

- **Next.js 16** (App Router, Turbopack) + **React 19** + **TypeScript**
- **Tailwind CSS v4**, con primitivos de [shadcn](https://ui.shadcn.com) sobre `@base-ui/react`
- **Firebase**: Auth (sesión), Realtime Database (chats) y Cloud Messaging (push)
- **react-hook-form** + **zod** para formularios, **Zustand** para el estado de sesión
- **Playwright** para tests end-to-end

## Requisitos

- **Node.js 20 o superior** (CI usa 20, producción corre en 22) y npm.
- Un proyecto de **Firebase** con Authentication habilitado. Tiene que ser el mismo que usa el backend, porque el backend valida los ID tokens que emite. Del lado del back eso se configura con `GOOGLE_APPLICATION_CREDENTIALS` (la service account) y `FIREBASE_DATABASE_URL`: el `project_id` de esa service account tiene que coincidir con `NEXT_PUBLIC_FIREBASE_PROJECT_ID`.
- El **backend** corriendo (ver su README). Sin él, la app levanta pero no puede iniciar sesión ni cargar datos.

## Instalación

```bash
git clone <url-del-repo> mza-agrotours-frontend
cd mza-agrotours-frontend
npm install
cp .env.example .env.local
```

Completá `.env.local` (ver la sección siguiente) y levantá el servidor de desarrollo:

```bash
npm run dev
```

Queda en [http://localhost:3000](http://localhost:3000).

## Variables de entorno

Todas están documentadas en [`.env.example`](.env.example). Son `NEXT_PUBLIC_*`: Next las incrusta en el bundle al buildear, así que **no son secretos** y cambiar una requiere reiniciar `npm run dev` (o rebuildear en producción).

| Variable | Obligatoria | Para qué |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Sí | URL base del backend, sin `/` final |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` | Sí | Config web de Firebase |
| `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | Para chats | Realtime Database de los chats |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | No | Notificaciones push |
| `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` | No | Mapa del establecimiento en el detalle de una actividad |

Los valores de Firebase salen de **Firebase Console → Configuración del proyecto → General → Tus apps**. La VAPID key, de **Cloud Messaging → Certificados push web**.

Si una variable falta, el build **no** falla: queda `undefined` en el navegador y la función que la usa no anda. Ante un comportamiento raro, revisá primero el `.env.local`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm start` | Sirve el build de producción |
| `npm run lint` | ESLint |
| `npm run test:e2e` | Tests de Playwright (levanta el dev server solo) |
| `npm run test:e2e:ui` | Runner interactivo de Playwright |

La primera vez que corras los e2e, instalá los navegadores con `npx playwright install`.

Antes de abrir un PR: `npx tsc --noEmit && npm run lint && npm run build`. El build es el que suele encontrar errores de prerender que el lint y el chequeo de tipos no ven.

## Estructura

```
src/
├── app/
│   ├── (sitio)/        # sitio público (route group: no aparece en la URL)
│   ├── panel/          # panel del productor
│   ├── admin/          # administración
│   └── acceso/         # login y recuperación de contraseña
├── components/
│   ├── ui/             # primitivos reutilizables (botones, inputs, diálogos…)
│   └── admin/, panel/… # piezas de cada espacio
├── hooks/              # un hook use* por endpoint; acá vive todo el acceso al backend
├── lib/                # cliente HTTP, permisos, helpers
├── stores/             # Zustand (sesión)
├── types/
└── data/               # catálogos estáticos y mocks
e2e/                    # tests de Playwright
deploy/                 # scripts y config de producción
docs/                   # guías de UI
```

## Ramas y CI

- `main` es producción; `dev` es la rama de integración. Los cambios entran por PR a `dev`.
- GitHub Actions corre lint y build en cada push y PR a `main` y `dev`. Los e2e corren sólo en `main`.
- Un push a `main` que pasa CI se deploya solo a producción.

## Deploy

Producción corre en una EC2 (Next en modo `standalone` detrás de nginx), deployada desde GitHub Actions. El paso a paso, la operación y los problemas comunes están en [`deploy/README.md`](deploy/README.md).

## Para contribuir

- Las convenciones de código (formularios, hooks, estilos, diálogos, tests) están en [`CLAUDE.md`](CLAUDE.md).
- Las reglas de UI, en [`docs/ui-guidelines.md`](docs/ui-guidelines.md).
- Comentarios del código y textos de la interfaz van en español rioplatense.
