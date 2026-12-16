---
name: diagnosticar-error
description: Diagnóstico sistemático de un error en el backend NestJS + PostgreSQL de GESNOVA — ubicar si está en el request/DTO, la sesión, el servicio/SQL, la conexión a Neon, CORS, el build o Render — antes de corregir. Usar cuando Jose diga "no funciona", "da error", "no guarda", "me saca del login" o pegue un mensaje HTTP o de PostgreSQL.
---

# Diagnosticar un error

Primero ubicar la capa; después corregir. No proponer un arreglo sin evidencia de la causa.

## 0. ¿De qué capa hablamos?

Frontend React (otro repo) → CORS → NestJS (`src/app.setup.ts`: helmet, `ValidationPipe` con `exceptionFactory`;
guards globales `AuthGuard` y `RolesGuard`) → controlador → servicio (`pg`) → `DatabaseService` (Pool de 5) → Neon (`DATABASE_URL`).
Todo error sale como `{ "error": "..." }` sin `statusCode` (filtro `src/common/all-exceptions.filter.ts`).
Si el error se ve solo en el frontend, confirmar primero con `curl` o Postman contra la API.

## 1. Reproducir

Método, ruta, headers (¿lleva `X-Gesnova-Token`?), cuerpo, status y respuesta exactos.
Entorno: local (`npm run start:dev`) o Render. Logs de NestJS en la consola o en Render.

## 2. Mapa de síntomas frecuentes

| Síntoma | Capa probable | Dónde mirar |
| --- | --- | --- |
| 400 `{ "error": "..." }` en español | DTO / `ValidationPipe` | Mensaje del DTO en `src/**/dto/*.dto.ts`; campo de más (`forbidNonWhitelisted`) da `El campo "<prop>" no está permitido` |
| 400 `"El JSON enviado no es válido"` | JSON malformado | Body-parser; revisar el cuerpo enviado (JSON válido) |
| 401 "Sesión no iniciada" | Auth | Falta el header `X-Gesnova-Token`. Una ruta nueva sin `@Public()` también responde esto si el cliente no la envía |
| 401 "Sesión vencida" | Auth | Token con formato inválido, vencido (8 h / 30 días), borrado con logout, o usuario suspendido que ya fue desconectado |
| 403 "No tenés permiso para esta acción" / mensaje de sin rol o de cambio de clave | Guard de rol | `src/auth/roles.guard.ts`; el 403 no cierra sesión. "Solo lectura" recibe 403 en toda escritura; `@Roles` solo en `PATCH /empresa` (Administrador) |
| 401 "Tu cuenta está suspendida…" | Auth | `gesnova.usuarios.estado = 'Suspendido'`; login o `auth/yo` borran sus sesiones (`src/auth/auth.service.ts`) |
| 401 "Usuario o contraseña incorrectos" / bloqueo | Auth | Credenciales, o 5 fallos → 15 min de bloqueo (`src/auth/auth.service.ts`) |
| 409 "Ya existe…" | SQL | Código pg `23505` (único violado), mapeado en el servicio |
| 500 sin detalle | Servicio / SQL | Logs: código pg (`23503` FK, `23502` NOT NULL, `42P01` tabla inexistente, `42703` columna inexistente) |
| 503 `"No se pudo conectar con PostgreSQL"` en `/api/db/health` | Conexión a Neon | `DATABASE_URL` ausente o mal copiada, `sslmode=require`, Neon suspendido |
| Pedidos que quedan colgados | Pool agotado | Pool de 5: algún `getClient()` sin `client.release()` en `finally`, o transacción sin `ROLLBACK` |
| Error de CORS en el navegador | CORS | Origen no incluido en `CORS_ORIGINS` (local y Render) |
| 404 `"No se encontró el recurso"` en una ruta nueva | Nest | Módulo no registrado en `AppModule`, ruta sin prefijo `/api` o método HTTP equivocado |
| `npm run build` / `npx tsc --noEmit` falla | Build | Error de tipos: archivo:línea de la salida |
| Deploy en Render falla o 502 | Render | Logs de build/start, variables (`DATABASE_URL`, `CORS_ORIGINS`), health check `/api/health` |

## 3. Hipótesis y evidencia

Listar hipótesis ordenadas por probabilidad, con evidencia a favor y en contra de cada una y
qué prueba de solo lectura la descarta (`GET /api/health`, `GET /api/db/health`, consulta
`SELECT` en Neon, leer el servicio). No escribir datos en Neon para probar sin aprobación.

## 4. Entregar

Causa raíz (o la más probable, marcada como tal), evidencia, corrección propuesta y quién la
hace (backend, frontend en su repo, Jose en Neon o Render), y cómo verificar que quedó
resuelto.
