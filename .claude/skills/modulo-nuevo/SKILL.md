---
name: modulo-nuevo
description: Proceso de punta a punta para sumar un módulo a GESNOVA — tabla, paquete y endpoints ORDS, pantalla, menú, documentación y orden de publicación — o para conectar una pantalla existente a la API. Usar cuando se pida "un módulo nuevo", "una pantalla para la tabla X" o "conectar X a la API". Es la versión de este repo de requirements-analysis.
---

# Módulo nuevo

## 1. Preguntas antes de empezar (requisitos)

Resolver con lo que ya hay en el repo; preguntar a Jose solo lo que no se pueda deducir:

- ¿Tabla existente en `database/gesnova_oracle.sql` o nueva? ¿Qué referencias tiene (cliente,
  técnico, equipo, usuario)?
- ¿Es un CRUD simple (encaja en `CrudPage`), una ficha con detalle (como `ordenes.$id.tsx`),
  un reporte o una mezcla?
- ¿Qué roles pueden modificarlo? (`escribir` o solo `admin`.)
- ¿Hay datos reales ya cargados? Si sí, el cambio de modelo va como `ALTER`, no reejecutando
  `gesnova_oracle.sql`.

## 2. Equipo sugerido

| Paso | Agente |
| --- | --- |
| Modelo de datos (tabla nueva o dudas de FK) | `database-architect` |
| Contrato de endpoints | `api-specialist` (si es más que un CRUD estándar) |
| `database/*.sql` | `backend-developer` |
| Propuesta de pantalla | `ux-ui-designer` (si no encaja en `CrudPage`) |
| Ruta y componentes | `frontend-developer` |
| Validación | `qa-engineer` |
| Revisión del diff | `code-reviewer` (+ `security-engineer` si toca sesión, roles o datos entre empresas) |
| Documentación | `technical-writer` |

Un CRUD estándar no necesita UX ni api-specialist: `PKG_CLIENTES` y `clientes.tsx` como modelo.

## 3. Checklist

Backend (skill `backend-ords`):
- [ ] Tabla con `EMPRESA_ID` + FK + índice, únicos por empresa.
- [ ] `PKG_<TABLA>` con `SESION`, filtro por `EMPRESA_ID`, `PROPIO` en cada FK, `REGISTRAR`.
- [ ] `crud('recurso', 'PKG_<TABLA>')` en el módulo, encabezado y verificación final al día.

Front (skill `frontend-sitio`):
- [ ] `src/routes/<ruta>.tsx` (con `CrudPage` si encaja) y `seo(...)`.
- [ ] Entrada en `NAV` (`components/app/nav.ts`) en el grupo que corresponda.
- [ ] Probado en 360px, 768px y 1920px, claro y oscuro.

Documentación (skill `documentar-cambios`):
- [ ] `docs/api.md`, `docs/base-de-datos.md` y, si cambia el estado, `README.md`.

## 4. Orden de publicación

1. Jose corre los `.sql` en APEX, en orden (`gesnova_oracle.sql` o el `ALTER`, después
   `gesnova_api.sql`) y revisa la verificación final.
2. Recién entonces, y solo si Jose lo pide, commit del front. El despliegue del front todavía
   no está definido.
