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
| `src/main.ts` | Bootstrap, prefijo `/api`, Helmet, CORS y `ValidationPipe` |
| `src/app.module.ts` | Módulo raíz y módulos globales |
| `src/database/database.service.ts` | Pool `pg`, conexión, transacciones y cierre |
| `src/auth/auth.controller.ts` | Rutas públicas de autenticación |
| `src/auth/auth.service.ts` | Registro, login, perfil y logout |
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
5. Nunca aceptar `empresa_id` del cliente. La empresa sale del usuario autenticado
   cuando exista el control de autorización.
6. Errores en español, con el status HTTP correcto. No devolver SQL, stack trace,
   credenciales ni estructura interna.
7. Contraseñas con bcrypt. El token se devuelve una sola vez al cliente; solo se
   guarda su SHA-256 en `gesnova.sesiones`.
8. Registrar escrituras importantes en `gesnova.bitacora` cuando el flujo lo
   requiera.
9. Mantener las respuestas compatibles con el frontend: `auth/login` devuelve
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

Errores: `{ error }` en español. Los 400 de `ValidationPipe` los formatea
`exceptionFactory` en `src/main.ts`; el JSON malformado es la excepción conocida.

## Al terminar

- [ ] Build: `npm run build`.
- [ ] Tests: `npm test -- --runInBand`.
- [ ] Endpoint probado con una solicitud real o con una prueba enfocada.
- [ ] `README.md` actualizado si cambió configuración, ruta o contrato.
- [ ] No se agregó ningún secreto al repositorio.
- [ ] Consultas parametrizadas y transacciones cerradas.
