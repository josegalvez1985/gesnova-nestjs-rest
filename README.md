# Gesnova API — NestJS + PostgreSQL

Backend REST de Gesnova desarrollado con **NestJS 11, TypeScript y Node.js**.
Se conecta a PostgreSQL en Neon y actualmente implementa registro, login,
validación de sesión y logout.

## Estado actual

Actualizado el 16/12/2026.

- Backend: NestJS 11 + TypeScript.
- Base de datos: PostgreSQL en Neon, proyecto `gesnova`, esquema `gesnova`.
- Autenticación: registro, login, perfil y logout. Los usuarios suspendidos se
  desconectan y no pueden iniciar sesión.
- Contraseñas: bcrypt con 12 rondas.
- Sesiones: token aleatorio en `X-Gesnova-Token`; solo se guarda su SHA-256.
- Frontend compatible: usa `/api` y `X-Gesnova-Token`.
- Autorización: guards globales de sesión y de rol (`AuthGuard`, `RolesGuard`). Los endpoints de negocio
  filtran por la empresa de la sesión. El rol "Solo lectura" recibe 403 en toda escritura (POST/PATCH/PUT/DELETE)
  y `PATCH /empresa` es solo para `Administrador`; el resto de la matriz de permisos sigue pendiente.
- Endpoints de negocio (sin verificar contra una base real): catálogos, empresa, sucursales, clientes, proveedores,
  servicios, técnicos, productos, equipos, órdenes, mantenimientos, actividades, dashboard, calendario y reportes.
  Contrato en `docs/integracion-frontend.md` sección 4.7.
- Producción: `https://gesnova-api.onrender.com/api` (Render). `api.gesnova.org` queda como dominio futuro.
- Pendiente: resto de la matriz de `@Roles`, cambio y recuperación de contraseña, módulo `usuarios`, correo, gastos,
  y notificaciones. Ver [Próximos pasos](#próximos-pasos).

## Requisitos

- Node.js 20 o superior.
- npm.
- Una base PostgreSQL en Neon.

## 1. Instalar dependencias

```bash
npm install
```

## 2. Configurar variables

Copiar `.env.example` como `.env` y completar `DATABASE_URL` con la cadena que proporciona Neon en **Neon Console → proyecto → Connect**.

Ejemplo de formato:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://usuario:contraseña@host/base?sslmode=verify-full
CORS_ORIGINS=http://localhost:5173,http://localhost:8080
```

No subir `.env` a GitHub. El archivo `.env` está excluido mediante `.gitignore`.

Si `DATABASE_URL` está vacía o no existe, la API arranca igual y muestra un
warning en consola. Los endpoints que consultan la base no podrán conectarse a
Neon hasta configurarla.

## 3. Ejecutar en desarrollo

```bash
npm run start:dev
```

La API queda disponible en:

- `GET http://localhost:3000/api/health` — comprueba que NestJS está activo.
- `GET http://localhost:3000/api/db/health` — comprueba la conexión con PostgreSQL.
- `POST http://localhost:3000/api/auth/registro` — crea una empresa y su administrador. Responde 201 `{ "email": "..." }`; no inicia sesión ni devuelve token. Para obtener el token, llamar a `auth/login`.
- `POST http://localhost:3000/api/auth/login` — verifica la contraseña y crea una sesión.
- `GET http://localhost:3000/api/auth/yo` — devuelve el perfil asociado al token.
- `POST http://localhost:3000/api/auth/logout` — elimina la sesión actual.
- `PATCH http://localhost:3000/api/auth/clave` — cambia la propia clave (`{ clave_actual, clave_nueva }`), 204. Abierta a cualquier rol; cierra las otras sesiones. Errores siempre 400 (clave incorrecta, bloqueo, misma clave).
- `GET|POST http://localhost:3000/api/usuarios`, `GET|PATCH /api/usuarios/:id` y `POST /api/usuarios/:id/restablecer-clave` (204) — gestión de usuarios de la empresa, solo `Administrador`. Detalle en `docs/integracion-frontend.md` (4.6.2).

Ejemplo de registro:

```json
{
  "empresa": "Servicios Técnicos S.A.",
  "ruc": "80012345-6",
  "moneda": "PYG",
  "zona_horaria": "America/Asuncion",
  "nombre": "Ana Pérez",
  "username": "ana",
  "email": "ana@empresa.com",
  "clave": "ClaveSegura123"
}
```

Ejemplo de login:

```json
{
  "usuario": "ana",
  "clave": "ClaveSegura123",
  "recordar": false
}
```

El login devuelve `token`, `vence_en` y `usuario`. Para `auth/yo` y `auth/logout`,
enviar el token en el header `X-Gesnova-Token`.

### Contrato de errores

Todos los errores responden `{ "error": "mensaje en español" }`, sin `statusCode`, con el status HTTP
correspondiente. El frontend muestra `error` tal cual. Los textos de la tabla siguiente son los que
devuelve el backend hoy.

| Status | Cuándo | Ejemplos de `error` |
| --- | --- | --- |
| 400 | Datos no válidos (DTO) | `"La contraseña debe tener entre 8 y 100 caracteres, con letras y números"`, `"El campo \"rol\" no está permitido"` |
| 401 | Sesión no iniciada | `"Sesión no iniciada"` (falta `X-Gesnova-Token`) |
| 401 | Sesión vencida o cerrada | `"Sesión vencida"` (token con formato inválido, inexistente, vencido o borrado con logout) |
| 401 | Credenciales | `"Usuario o contraseña incorrectos"`; tras 5 fallos, `"Ingreso bloqueado por 5 intentos fallidos. Probá de nuevo en 15 minutos."` |
| 401 | Usuario suspendido | `"Tu cuenta está suspendida. Comunicate con el administrador de tu empresa."` |
| 409 | Duplicados | `"Ya existe una empresa con ese RUC"`, `"Ese nombre de usuario ya está en uso"`, `"Ya existe una cuenta con ese correo"` |

Errores generales, también con `{ "error": "..." }` (filtro global `src/common/all-exceptions.filter.ts`):

| Status | Cuándo | `error` |
| --- | --- | --- |
| 400 | JSON del cuerpo malformado | `"El JSON enviado no es válido"` |
| 403 | Rol sin permiso, usuario sin rol o con cambio de clave pendiente | `"No tenés permiso para esta acción"`, `"Tu usuario todavía no tiene un rol asignado. ..."` |
| 404 | Ruta inexistente | `"No se encontró el recurso"` |
| 503 | `GET /api/db/health` con la base caída | `"No se pudo conectar con PostgreSQL"` |
| 500 | Error inesperado (incluido pg sin mapear) | `"Ocurrió un error, intentá de nuevo"` (el detalle real solo va al log) |

Errores de `pg` no capturados se traducen con `translatePgError` (`src/common/pg-errors.ts`):
`23503` y `23505` a 409, `23514`, `22P02` y `22007` a 400.

### Rutas protegidas

Un guard global (`AuthGuard`) exige `X-Gesnova-Token` en **todas** las rutas, salvo las marcadas con
`@Public()`: `GET /api/health`, `GET /api/db/health`, `POST /api/auth/registro`,
`POST /api/auth/login` y `POST /api/auth/logout` (esta valida su propio token). Una ruta nueva queda
protegida por defecto. `RolesGuard` (`src/auth/roles.guard.ts`) corre después de `AuthGuard`: responde 403
si el usuario tiene cambio de clave pendiente o no tiene rol, y si la ruta lleva `@Roles(...)` y el rol
no está permitido. Un usuario con rol "Solo lectura" recibe 403 en cualquier método distinto de
GET/HEAD/OPTIONS (las rutas `@Public` y `@AllowIncompleteUser` no se ven afectadas).
Solo `GET /api/auth/yo` se abre a usuarios sin rol (`@AllowIncompleteUser()`).
Decoradores en `src/common/decorators.ts`: `@Public()`, `@Roles(...)`, `@AllowIncompleteUser()`,
`@UsuarioActual()` y `@EmpresaId()`. La empresa se lee con `@EmpresaId()`, nunca del cliente.

Los 400 de validación toman el primer mensaje del DTO (`exceptionFactory` en
`src/app.setup.ts`). Si no hay mensaje, responden `"Datos no válidos"`.

### Usuarios suspendidos

Cuando `gesnova.usuarios.estado` es `Suspendido`, la API desconecta al usuario:

- `login` con la clave correcta borra todas sus sesiones y responde 401.
- `auth/yo` borra todas sus sesiones y responde 401. Las siguientes llamadas
  con el mismo token responden `"Sesión vencida"`.

Este backend no cambia el estado a `Suspendido`; solo lo lee. Un login con clave
incorrecta responde el mensaje genérico, sin revelar el estado de la cuenta.

### Prueba rápida en Postman

1. Iniciar `npm run start:dev`.
2. Crear `GET http://localhost:3000/api/health`.
3. Crear `GET http://localhost:3000/api/db/health`.
4. Crear `POST http://localhost:3000/api/auth/login` con cuerpo JSON.
5. Copiar `token` de la respuesta.
6. Crear `GET http://localhost:3000/api/auth/yo` con header
   `X-Gesnova-Token: <token>`.

No enviar `DATABASE_URL` a Postman: NestJS hace la conexión a Neon.

## 4. Compilar para producción

```bash
npm run build
npm run start:prod
```

Render puede ejecutar estos comandos:

- **Build Command:** `npm ci --include=dev && npm run build` (con `NODE_ENV=production`, `npm install` omite devDependencies y `nest build` falla)
- **Start Command:** `npm run start:prod`

Configurar en Render las variables `DATABASE_URL`, `NODE_ENV=production`, `NODE_VERSION=20.18.0` y `CORS_ORIGINS=https://josegalvez1985.github.io,http://localhost:8080`. Es un valor provisorio (el front se publica en GitHub Pages); cuando el front pase a gesnova.org habrá que agregar `https://gesnova.org` y `https://www.gesnova.org`. El origen va solo con esquema y host, sin ruta ni `/` final.

Render asigna automáticamente la variable `PORT`; la aplicación ya la utiliza.

## 5. Conectar React

Desde React, la URL base de producción es:

```text
https://gesnova-api.onrender.com/api
```

`api.gesnova.org` es el dominio previsto; cuando esté configurado, cambia solo la URL base.

Guía de integración para el frontend: [`docs/integracion-frontend.md`](docs/integracion-frontend.md).

Ejemplo con `fetch`:

```javascript
const respuesta = await fetch('https://gesnova-api.onrender.com/api/health');
const datos = await respuesta.json();
console.log(datos);
```

Durante desarrollo local, usar `http://localhost:3000/api`.

## 6. Base de datos y seguridad

- La conexión a Neon se realiza exclusivamente desde NestJS.
- Nunca colocar `DATABASE_URL`, contraseña de PostgreSQL ni credenciales privadas en React.
- El pool PostgreSQL está limitado a 5 conexiones.
- Las consultas usan parámetros `$1`, `$2`, etc.
- Las contraseñas se hashean con bcrypt; el token se guarda como SHA-256.
- Las escrituras relacionadas usan transacciones.
- Las tablas existentes no se modifican desde este backend.
- Antes de publicar endpoints de negocio, implementar autorización por rol y
  aislamiento por empresa.
- No habilitar permisos públicos generales en Neon como sustituto de la seguridad del backend.

## 7. Validación

```bash
npm run build
npm test -- --runInBand
npx tsc --noEmit
```

`npm test` ejecuta todos los `*.spec.ts` de `src/` (regex en `package.json`). `src/auth/auth.service.spec.ts`
tiene 4 pruebas con `DatabaseService` mockeado (no se conecta a Neon):

1. Registro: crea empresa y administrador dentro de una transacción (`BEGIN` y `COMMIT`).
2. Login correcto: devuelve un token de 64 caracteres y el perfil del usuario.
3. Login de usuario suspendido: borra sus sesiones y responde 401 con el mensaje de suspensión.
4. Perfil de usuario suspendido: `profile` borra sus sesiones y responde 401.

`src/negocio.http.spec.ts` reemplaza `DatabaseService` por un cliente simulado y tampoco toca Neon.
Las consultas SQL reales y el aislamiento entre empresas se verifican con `npm run test:e2e`
(`test/aislamiento-tenant.e2e-spec.ts`), que se omite salvo que `TEST_DATABASE_URL` apunte a
localhost y requiere una base de pruebas con el esquema cargado. El resto se verifica con `curl`
o Postman contra la API en marcha.

## Estructura

```text
src/
  auth/
    auth.controller.ts
    auth.guard.ts
    auth.module.ts
    auth.service.ts
    auth.service.spec.ts
    roles.guard.ts
    dto/
      auth.dto.ts
  database/
    database.controller.ts
    database.module.ts
    database.service.ts
    pg-types.ts
  app.controller.ts
  app.module.ts
  app.service.ts
  app.setup.ts
  common/
    all-exceptions.filter.ts
    bitacora.ts
    decorators.ts
    pg-errors.ts
  main.ts
```

## Próximos pasos

1. Completar la matriz de `@Roles(...)` en los endpoints de negocio (hoy: "Solo lectura" sin escrituras y
   `PATCH /empresa` solo Administrador). Es requisito antes de publicarlos.
2. Implementar cambio de contraseña y recuperación.
3. Crear módulos REST según las tablas reales de Gesnova.
4. Configurar el dominio `api.gesnova.org` sobre el servicio de Render (hoy responde en `gesnova-api.onrender.com`).
5. `ordenes_trabajo.numero`, `productos.codigo` y `equipos.codigo` son autonuméricos y de solo lectura: el front no los envía (400). El correlativo sale de `gesnova.contadores (empresa_id, entidad, ultimo)`, que debe existir y sembrarse con el máximo sufijo numérico actual de cada empresa antes del primer alta.
6. Aprobar y aplicar los cambios de esquema pendientes (rol_id NULL, cambiar_clave, zona horaria, tabla `gesnova.contadores`; `ot_ultimo_numero` ya no se usa) y cargar `database/seeds.sql`.
