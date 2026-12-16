---
name: modulo-nuevo
description: Proceso de punta a punta para sumar un módulo REST a GESNOVA — tabla en el esquema gesnova, módulo/controlador/servicio/DTO NestJS, aislamiento por empresa, pruebas, README y validación. Usar cuando se pida "un módulo nuevo", "endpoints para la tabla X" o "un CRUD de X".
---

# Módulo nuevo

## 1. Preguntas antes de empezar

Resolver con lo que ya hay en el repo; preguntar a Jose solo lo que no se pueda deducir:

- ¿La tabla ya existe en el esquema `gesnova` de Neon o es nueva? ¿Qué referencias tiene?
- ¿Qué operaciones hacen falta (listar, obtener, crear, actualizar, eliminar)?
- ¿Qué roles pueden leer y cuáles modificar?
- ¿Hay datos reales cargados? Si sí, todo cambio de esquema necesita verificación previa y
  rollback.

## 2. Equipo sugerido

| Paso | Agente |
| --- | --- |
| Tabla nueva o cambio de esquema | `database-architect` (script propuesto; Jose aprueba y ejecuta el DDL) |
| Contrato de endpoints | `api-specialist` |
| Módulo NestJS | `backend-developer` |
| Mensajes y nombres | `ux-ui-designer` (si el flujo no es un CRUD estándar) |
| Validación | `qa-engineer` |
| Revisión del diff | `code-reviewer` (+ `security-engineer` si toca sesión, roles o datos entre empresas) |
| Documentación | `technical-writer` |

## 3. Checklist

Datos:
- [ ] Tabla con `empresa_id` + FK a `gesnova.empresas` + índice; únicos por empresa.
- [ ] DDL aprobado por Jose **antes** de ejecutarse. Nunca `DROP`, `TRUNCATE` ni `DELETE` sin
      aprobación.

Backend (skill `backend-nestjs`):
- [ ] `src/<recurso>/<recurso>.module.ts`, `.controller.ts`, `.service.ts` y
      `dto/<recurso>.dto.ts` con `class-validator`.
- [ ] Módulo registrado en `src/app.module.ts`.
- [ ] SQL solo en el servicio, con `$1..$n`; escrituras relacionadas en transacción con
      `COMMIT`/`ROLLBACK` y `client.release()` en `finally`.
- [ ] `empresa_id` sale del usuario autenticado, nunca del cliente; toda consulta filtra por
      empresa; un id de otra empresa responde 404.
- [ ] Errores `{ error }` en español con el status correcto; `23505` → 409.
- [ ] Escrituras importantes en `gesnova.bitacora`.
- [ ] `<recurso>.service.spec.ts` con `DatabaseService` mockeado.

Documentación (skill `documentar-cambios`):
- [ ] Endpoints, cuerpos y respuestas en `README.md`.

Validación (skill `validar-cambios`):
- [ ] `npm run build`, `npm test -- --runInBand`, `npx tsc --noEmit` y prueba de runtime.

## 4. Orden de publicación

1. Jose ejecuta en Neon el DDL aprobado y verifica.
2. Se valida el backend local contra esa estructura.
3. Jose hace commit y push; Render despliega.
4. Recién entonces el frontend (otro repo) consume los endpoints nuevos.
