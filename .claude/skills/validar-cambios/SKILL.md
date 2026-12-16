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
| Tests | `npm test -- --runInBand` | Todas las pruebas `src/**/*.spec.ts` pasan (con `DatabaseService` mockeado) |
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

Para `auth/yo` sin token se espera `401` con `{ "error": "Sesión no iniciada" }`.

Para un registro con datos inválidos (por ejemplo, `clave` sin números) se espera
`400` con `{ "error": "La contraseña debe tener entre 8 y 100 caracteres, con letras y números" }`.
Un JSON malformado responde `400` con `{ "error": "El JSON enviado no es válido" }`. Una ruta
inexistente responde `404` con `{ "error": "No se encontró el recurso" }`. Ninguna respuesta de
error debe traer `statusCode`.

Un usuario suspendido (`gesnova.usuarios.estado = 'Suspendido'`) recibe `401` con
`{ "error": "Tu cuenta está suspendida. Comunicate con el administrador de tu empresa." }`
en `auth/login` (con clave correcta) y en `auth/yo`, y sus sesiones quedan borradas.
Probarlo requiere un usuario suspendido en Neon: lo prepara y aprueba Jose, porque
login y `auth/yo` escriben en la base.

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
