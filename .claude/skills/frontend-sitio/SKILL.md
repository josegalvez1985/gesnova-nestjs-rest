---
name: frontend-sitio
description: Convenciones del frontend de GESNOVA (src/) — TanStack Start/Router, React 19, Tailwind 4, shadcn/Radix, CrudPage, datos de la API ORDS vía proxy, sesión y roles, marca y temas, responsive y accesibilidad. Usar al diseñar, crear, modificar o revisar cualquier pantalla o componente. Reemplaza, para este repo, a react-development/typescript-engineering/responsive-design/modern-ui-ux/accessibility-audit.
---

# Frontend: convenciones

Fuentes de verdad: `ONBOARDING.md`, `RESPONSIVE.md`, `ACCESIBILIDAD.md`, `PERFORMANCE.md`.
Esta skill es el resumen operativo.

## Estructura

| Qué | Dónde |
| --- | --- |
| Pantallas (rutas por archivo) | `src/routes/<ruta>.tsx`, `ordenes.index.tsx` + `ordenes.$id.tsx` |
| Layout, menú lateral, header | `components/app/AppShell.tsx`, menú en `components/app/nav.ts` (`NAV`) |
| Listado + alta/edición genérico | `components/app/CrudPage.tsx` (`CrudPage`, `EntityForm`, tipos `Field`, `Column`) |
| Encabezado de página, estados | `components/app/PageHeader.tsx`, `StatusBadge.tsx` |
| Componentes base | `components/ui/*` (shadcn sobre Radix) |
| Proxy a ORDS (build normal) | `routes/api/ords/$.ts` → `ORDS_URL` (por defecto `https://oracleapex.com/ords/gesnova/api`). En GitHub Pages (`build:pages`) no hay proxy: `VITE_API_BASE` apunta a ORDS directo, con CORS en el módulo |
| Cliente HTTP | `lib/api.ts` (`api()`, `ApiError`, `mensajeError`; 401 → `/login`, 403 provisoria → `/cambiar-clave`) |
| Hooks de datos (React Query) | `lib/queries.ts` (`useLista`, `useDetalle`, `useConsulta`, `useCrud`, `useOpciones`, `useLogin`…) |
| Sesión y roles | `lib/auth.ts` (`useSession`: `undefined` mientras hidrata; `usePermisos`: `canWrite`, `isAdmin`) |
| Cambio de contraseña / provisoria | `routes/cambiar-clave.tsx`, `routes/olvide-clave.tsx`, `routes/perfil.tsx`, `components/app/CambiarClaveForm.tsx` |
| Formatos y constantes | `lib/format.ts` (`money`, `fdate`, `haceCuanto`…), `lib/constantes.ts` |
| `<head>` por ruta | `seo(título, descripción)` de `lib/seo.ts` |
| Marca y temas | `lib/brand.ts`, `src/styles.css` (tokens oklch, claro y `.dark`) |

`src/routeTree.gen.ts` es generado: no se edita.

## Pantalla CRUD nueva

Una ruta con `CrudPage`: `resource` (el recurso de la API), `title`, `entity`, `description`,
`searchKeys`, `filterKey` + `filterOptions`, `columns` (claves snake_case de la API; `badge`
para estados) y `fields` (`type`: `text`, `email`, `number`, `date`, `select`, `textarea`;
`required`, `full`, `hint`; `options` como texto o `{value,label}` de `useOpciones`; `blank`
para la opción vacía). `admin` exige rol Administrador para escribir. Modelo:
`src/routes/clientes.tsx`. Agregar la entrada en `NAV`.

## Reglas de diseño

- **Mobile-first**: bajo `md` (768px) las tablas pasan a tarjetas; sin scroll horizontal en
  360px. Contenido con `max-w-[1400px]` y padding alineado con el header (`lg:px-8`).
- **Táctil**: botones, inputs y selectores ≥ 44px con `pointer-coarse:min-h-11`.
- **Diálogos**: `max-h-[90dvh]`, cabecera y pie fijos, cuerpo con scroll (el botón Guardar
  siempre visible con el teclado abierto).
- Colores solo por tokens (`bg-primary`, `text-muted-foreground`, `success`, `warning`…), nunca
  hex sueltos; probar en claro y oscuro.
- Textos en español con voseo ("Ingresá", "Tenés"), como el resto de la app.

## Comportamiento

- **Estados**: carga, error (con reintento), vacío (que diga qué hacer), éxito (`sonner`).
- **SSR**: nada de `window`/`localStorage` fuera de `useEffect`; respetar el `undefined` de
  `useSession`.
- **Roles**: los botones de escritura siguen `usePermisos`; "Solo lectura" no ve Nuevo,
  Editar ni Eliminar. El control real está en el backend.
- **API**: siempre por `lib/api.ts` / `lib/queries.ts`, nunca `fetch` directo a ORDS; claves
  y formatos de `docs/api.md`; mostrar el `error` que devuelve; nunca enviar `empresa_id`.
  `npm run dev` pega al ORDS real: no hay ambiente de prueba.
- Recharts solo en `/` y `/reportes`; no importarlo en pantallas que no grafican.

## Accesibilidad mínima (WCAG 2.1 AA)

Foco `ring-2 ring-offset-2` visible, `aria-label` en botones de solo ícono, `label` asociado
a cada campo, errores con `aria-invalid` + `aria-describedby`, filtros con `aria-pressed`,
conteos con `aria-live="polite"`, tablas con `<caption className="sr-only">`, contraste
≥ 4.5:1 en texto.

## Ver también

La skill `frontend-design:frontend-design` para dirección estética cuando se rediseña.
