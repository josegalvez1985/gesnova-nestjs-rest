---
name: backend-nestjs
description: Convenciones del backend NestJS + PostgreSQL de GESNOVA. Usar al crear o modificar módulos, controladores, DTO, servicios, consultas SQL o autenticación.
---

# Backend NestJS + PostgreSQL

Este repositorio contiene el backend REST actual de GESNOVA. Usa NestJS 11,
TypeScript, `pg` y PostgreSQL en Neon.

## Arquitectura

| Archivo | Responsabilidad |
| --- | --- |
| `src/main.ts` | Bootstrap: crea la app y llama a `configureApp` |
| `src/app.setup.ts` | Helmet, CORS, prefijo `/api`, filtro global y `ValidationPipe` (compartido con los e2e) |
| `src/app.module.ts` | Módulo raíz y módulos globales |
| `src/common/all-exceptions.filter.ts` | Filtro global: todo error sale como `{ error }` sin `statusCode` |
| `src/common/pg-errors.ts` | `translatePgError`: códigos `pg` a 409/400 con texto en español |
| `src/common/decorators.ts` | `@Public`, `@Roles`, `@AllowIncompleteUser`, `@UsuarioActual`, `@EmpresaId` |
| `src/common/bitacora.ts` | `registrarBitacora`: inserta en `gesnova.bitacora` con el cliente de la transacción |
| `src/database/pg-types.ts` | Convierte `BIGINT` y `NUMERIC` a `number` |
| `src/database/database.service.ts` | Pool `pg`, conexión, transacciones y cierre |
| `src/auth/auth.guard.ts` | Guard global de sesión (`X-Gesnova-Token`), salvo `@Public()` |
| `src/auth/roles.guard.ts` | Guard global de estado y rol: 403 por cambio de clave, sin rol o rol no permitido |
| `src/auth/auth.controller.ts` | Rutas de autenticación |
| `src/auth/auth.service.ts` | Registro, login, validación de sesión, perfil y logout |
| `src/auth/dto/auth.dto.ts` | Validación y transformación de entrada |
| `src/auth/auth.service.spec.ts` | Pruebas unitarias de autenticación |

El esquema PostgreSQL vive en `gesnova`. Las tablas principales son `empresas`,
`roles`, `usuarios` y `sesiones`.

## Convenciones

1. Usar módulos, controladores y servicios de NestJS. No poner SQL en el
   controlador.
2. Validar toda entrada con DTO + `class-validator`. Mantener `whitelist` y
   `forbidNonWhitelisted` activos.
3. Usar parámetros `$1`, `$2`, ... en todas las consultas. Nunca interpolar
   valores recibidos por el cliente.
4. Usar `PoolClient` y transacciones para escrituras relacionadas. Siempre
   hacer `COMMIT` o `ROLLBACK` y liberar el cliente.
5. Nunca aceptar `empresa_id` del cliente. La empresa sale de `@EmpresaId()` (usuario
   autenticado por `AuthGuard`).
6. Errores en español, con el status HTTP correcto, siempre como `{ error }` sin
   `statusCode`. Lanzar `HttpException` con `{ error: "..." }`; el filtro global
   (`src/common/all-exceptions.filter.ts`) lo deja igual. Errores de `pg` sin capturar:
   `translatePgError`. No devolver SQL, stack trace, credenciales ni estructura interna.
7. Contraseñas con bcrypt. El token se devuelve una sola vez al cliente; solo se
   guarda su SHA-256 en `gesnova.sesiones`.
8. Registrar escrituras importantes en `gesnova.bitacora` con `registrarBitacora`
   (`src/common/bitacora.ts`) cuando el flujo lo requiera. `auth.service.ts` aún inserta
   directo en la bitácora.
9. Rutas nuevas protegidas por defecto. Usar `@Public()` solo cuando la ruta deba ser
   pública; `@Roles(...)` para restringir por rol.
10. Mantener las respuestas compatibles con el frontend: `auth/login` devuelve
   `{ token, vence_en, usuario }`; `auth/yo` devuelve el perfil.

## Autenticación actual

- `POST /api/auth/registro`: crea empresa y administrador.
- `POST /api/auth/login`: verifica usuario/correo y contraseña.
- `GET /api/auth/yo`: valida `X-Gesnova-Token`.
- `POST /api/auth/logout`: elimina la sesión.

La contraseña se hashea con bcrypt (12 rondas). El login bloquea 15 minutos después
de cinco intentos fallidos. Una sesión dura 8 horas o 30 días con `recordar: true`.
Un usuario con `estado = 'Suspendido'` pierde sus sesiones y recibe 401 en `login`
(con clave correcta) y en `auth/yo`.

Guards globales (registrados con `APP_GUARD` en `src/auth/auth.module.ts`, en este orden):
`AuthGuard` valida `X-Gesnova-Token` y deja el usuario en la petición; `RolesGuard` aplica el
estado (cambio de clave, sin rol) y `@Roles`. Públicas: `GET /api/health`, `GET /api/db/health`,
`POST /api/auth/registro`, `POST /api/auth/login`, `POST /api/auth/logout`.

Errores: `{ error }` en español, sin `statusCode`. Los 400 de `ValidationPipe` los formatea
`exceptionFactory` en `src/app.setup.ts`. El JSON malformado también sale como `{ error }`
(`"El JSON enviado no es válido"`).

## Al terminar

- [ ] Build: `npm run build`.
- [ ] Tests: `npm test -- --runInBand`.
- [ ] Endpoint probado con una solicitud real o con una prueba enfocada.
- [ ] `README.md` actualizado si cambió configuración, ruta o contrato.
- [ ] No se agregó ningún secreto al repositorio.
- [ ] Consultas parametrizadas y transacciones cerradas.
