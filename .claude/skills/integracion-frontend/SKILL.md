---
name: integracion-frontend
description: Guía de integración entre este backend NestJS y el frontend React de GESNOVA (que vive en otro repositorio) — forma de respuestas, errores { error } en español, 401 de sesión, CORS, header X-Gesnova-Token y ejemplos fetch del README. Usar al crear o cambiar un endpoint que consume el frontend, o al revisar la API desde la perspectiva del consumidor.
---

# Integración con el frontend

El frontend React vive en **otro repositorio**: pantallas, componentes y estilos se cambian
allí. Este repo solo garantiza un contrato estable y fácil de consumir.

## URL base

| Entorno | URL |
| --- | --- |
| Desarrollo | `http://localhost:3000/api` |
| Producción | `https://gesnova-api.onrender.com/api` (`api.gesnova.org` previsto, no configurado) |

Todas las rutas llevan el prefijo global `/api` (`src/app.setup.ts`, aplicado desde `src/main.ts`).

## Respuestas

- JSON con claves `snake_case` en español (`vence_en`, `zona_horaria`).
- `POST auth/registro` → 201. `POST auth/login` → 200 con `{ token, vence_en, usuario }`.
  `GET auth/yo` → perfil. `POST auth/logout` → 204 sin cuerpo.
- Nunca devolver hashes, tokens guardados ni `empresa_id` que el cliente deba reenviar.
- Un cambio de forma en una respuesta que ya usa el frontend es **incompatible**: primero
  backend compatible, después el frontend, al final retirar lo viejo.

## Errores

- Forma única en todos los errores: `{ "error": "mensaje en español" }`, sin `statusCode`, con
  status 400, 401, 403, 404, 409, 500 o 503. El frontend muestra `error` tal cual al usuario.
- 401 distingue `"Sesión no iniciada"` (falta el token) de `"Sesión vencida"` (formato inválido,
  inexistente o vencido): en ambos casos el frontend borra la sesión y vuelve al login.
- 401 de usuario suspendido (`"Tu cuenta está suspendida. Comunicate con el administrador de tu empresa."`):
  el frontend borra la sesión, vuelve al login y muestra el mensaje tal cual.
- 403 (`"No tenés permiso para esta acción"`, o los mensajes de sin rol y cambio de clave pendiente):
  el frontend muestra el mensaje y **no cierra sesión**. Responde 403 "Solo lectura" en toda escritura y cualquier rol no Administrador en `PATCH /empresa`.
- 409 para duplicados (`"Ya existe una cuenta con ese correo"`), 400 para validación.
- JSON malformado: 400 `"El JSON enviado no es válido"`. Ruta inexistente: 404 `"No se encontró el recurso"`.
  Error no controlado: 500 `"Ocurrió un error, intentá de nuevo"`.
- El frontend debe leer `error` y, si no es texto, usar un mensaje genérico.

## Sesión

- El token se recibe una vez en `auth/login` y viaja en el header `X-Gesnova-Token`
  (no cookie). Dura 8 h o 30 días con `recordar: true`.
- El frontend nunca envía `empresa_id`: la empresa sale del usuario autenticado.

## CORS

- Orígenes permitidos en `CORS_ORIGINS` (separados por coma; por defecto
  `http://localhost:5173`), con `credentials: true`.
- Producción (`render.yaml`): `https://josegalvez1985.github.io` y `http://localhost:8080`.
  Desarrollo (`.env.example`): `http://localhost:5173` y `http://localhost:8080`.
- Un origen nuevo del frontend se agrega en `.env` local y en Render, no en el código.
- Métodos: `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`. El preflight debe aceptar `Content-Type`
  y `X-Gesnova-Token`.

## Rutas protegidas

- Por defecto, toda ruta exige `X-Gesnova-Token` (`AuthGuard`). Son públicas solo `GET /api/health`,
  `GET /api/db/health`, `POST /api/auth/registro`, `POST /api/auth/login` y `POST /api/auth/logout`.
- Ids y montos llegan como número JSON (no string).

## Ejemplo de consumo (mantener en `README.md`)

```javascript
const respuesta = await fetch(`${API}/auth/yo`, {
  headers: { 'X-Gesnova-Token': token },
});
const datos = respuesta.status === 204 ? null : await respuesta.json();
if (!respuesta.ok) throw new Error(datos?.error ?? 'Error inesperado');
```

## Al terminar

- [ ] Las respuestas y errores coinciden con `README.md`.
- [ ] Los ejemplos `fetch`/`curl` de `README.md` funcionan contra el código actual.
- [ ] Ningún secreto (`DATABASE_URL`) se expone al frontend.
