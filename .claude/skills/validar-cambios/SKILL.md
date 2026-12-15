---
name: validar-cambios
description: Validaciones del backend NestJS + PostgreSQL de GESNOVA. Usar al terminar cualquier cambio de código antes de entregar.
---

# Validar un cambio

## Validación automática

Correr en primer plano y reportar la salida real:

| Paso | Comando | Resultado esperado |
| --- | --- | --- |
| Build | `npm run build` | Compila NestJS sin errores |
| Tests | `npm test -- --runInBand` | Todas las pruebas pasan |
| Lint dirigido | `npx eslint <archivos .ts cambiados>` | No disponible sin `eslint.config.js` |
| Type-check | `npx tsc --noEmit` | Sin errores |

`npm run lint` y `npx eslint` fallan porque el repositorio no tiene
`eslint.config.js` para ESLint 9. Reportarlo como limitación del proyecto, no como
error del cambio.

## Prueba de runtime

1. Iniciar: `npm run start:prod`.
2. Verificar `GET /api/health`.
3. Verificar `GET /api/db/health`.
4. Probar los endpoints de autenticación con Postman o `curl`.

Para login inválido se espera `401` con:

```json
{ "error": "Usuario o contraseña incorrectos" }
```

Para `auth/yo` sin token se espera `401`.

## Base de datos

Usar MCP de Neon para:

- Confirmar el proyecto `gesnova`.
- Consultar tablas y datos sin modificar producción.
- Verificar que `gesnova.usuarios` y `gesnova.sesiones` existen.

No ejecutar `DELETE`, `DROP`, `TRUNCATE` ni cambios de esquema sin aprobación.

## Lo que no se puede verificar

- La disponibilidad de Render o el dominio público.
- El comportamiento del frontend si no se levanta el proyecto React.
- Una prueba con datos reales si Jose no aprobó escribir en Neon.

## Formato del reporte

| Verificación | Resultado |
| --- | --- |
| `npm run build` | ✅ / ❌ |
| Tests | ✅ / ❌ |
| ESLint dirigido | ✅ / ❌ |
| Runtime local | ✅ / ❌ |
| MCP Neon | ✅ / ❌ |
| Manual | pendiente / no aplica |
